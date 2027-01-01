# OptiSuite light kit: color and relative light level (MicroPython, Adafruit QT Py RP2040 + Adafruit AS7341 board)
import json, os, time
from machine import ADC, I2C, Pin, unique_id
from neurons import DisplayError, Neurons, settings

VERSION = "1.2"
FILE = "kit_settings.json"
PIN_SDA, PIN_SCL = 22, 23                        # the plug-in (STEMMA QT) connector
PIN_RGB, PIN_RGB_POWER = 12, 11                  # the MCU board's own RGB light


class KitError(Exception):
    pass


class AS7341:
    ADDR = 0x39
    GAINS = (0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512)
    ATIME, ASTEP = 35, 999                       # 36 x 1000 x 2.78 us = 100 ms: whole 50 and 60 Hz cycles
    FULL = 36000
    MS = 100.08
    BANDS = (415, 445, 480, 515, 555, 590, 630, 680)
    LOW = bytes((0x30, 1, 0, 0, 0, 0x42, 0, 0, 0x50, 0, 0, 0, 0x20, 4, 0, 0x30, 1, 0x50, 0, 6))     # F1-F4, clear, NIR
    HIGH = bytes((0, 0, 0, 0x40, 2, 0, 0x10, 3, 0x50, 0x10, 3, 0, 0, 0, 0x24, 0, 0, 0x50, 0, 6))    # F5-F8, clear, NIR

    def __init__(self, i2c):
        self.i2c = i2c
        self.gain = 7
        self.auto = True
        self.ready = False

    def reg(self, r, v=None):
        if v is None:
            return self.i2c.readfrom_mem(self.ADDR, r, 1)[0]
        self.i2c.writeto_mem(self.ADDR, r, bytes((v,)))

    def wait(self, r, mask, want, ms):
        t0 = time.ticks_ms()
        while bool(self.reg(r) & mask) != want:
            if time.ticks_diff(time.ticks_ms(), t0) > ms:
                raise KitError("color sensor does not answer in time")
            time.sleep_ms(1)

    def setup(self):
        if self.reg(0x92) >> 2 != 0x09:
            raise KitError("wrong color sensor ID")
        self.reg(0x80, 0x01)                     # power on
        self.reg(0x81, self.ATIME)
        self.i2c.writeto_mem(self.ADDR, 0xCA, self.ASTEP.to_bytes(2, "little"))
        self.led(False)
        self.ready = True

    def led(self, on):
        """White light on the sensor board, at its lowest current (4 mA)"""
        self.reg(0xA9, 0x10)                     # registers below 0x80 are in the second bank
        self.reg(0x70, 0x08)                     # the chip controls the light
        self.reg(0x74, 0x80 if on else 0x00)
        self.reg(0xA9, 0x00)

    def half(self, table):
        self.reg(0x80, 0x01)
        self.reg(0xAF, 0x10)                     # next SMUX command: load the table
        self.i2c.writeto_mem(self.ADDR, 0x00, table)
        self.reg(0x80, 0x11)
        self.wait(0x80, 0x10, False, 100)
        self.reg(0x80, 0x03)                     # start measuring
        self.wait(0xA3, 0x40, True, 500)
        sat = bool(self.reg(0xA3) & 0x18)
        d = self.i2c.readfrom_mem(self.ADDR, 0x94, 13)
        self.reg(0x80, 0x01)
        return [d[1 + 2 * k] | d[2 + 2 * k] << 8 for k in range(6)], sat

    def read(self):
        """Returns (8 bands, clear, near-infrared) in counts, the gain, and the saturation flag."""
        if not self.ready:
            self.setup()
        for _ in range(12):
            self.reg(0xAA, self.gain)
            a, s1 = self.half(self.LOW)
            b, s2 = self.half(self.HIGH)
            top = max(max(a), max(b))
            sat = s1 or s2 or top >= self.FULL
            if not self.auto:
                break
            if sat and self.gain > 0:
                self.gain = max(0, self.gain - 3)
            elif not sat and top < 0.1 * self.FULL and self.gain < 10:
                up = 1
                while self.gain + up < 10 and top * 2 ** (up + 1) < 0.5 * self.FULL:
                    up += 1
                self.gain += up
            else:
                break
        return a[:4] + b[:4], (a[4] + b[4]) / 2, (a[5] + b[5]) / 2, self.GAINS[self.gain], sat


class SHT45:
    """Optional add-on board: temperature and humidity"""
    ADDR = 0x44

    def __init__(self, i2c):
        self.i2c = i2c

    def found(self):
        return self.ADDR in self.i2c.scan()

    @staticmethod
    def crc(d):
        c = 0xFF
        for b in d:
            c ^= b
            for _ in range(8):
                c = (c << 1 ^ 0x31) & 0xFF if c & 0x80 else c << 1
        return c

    def read(self):
        """Returns (temperature in C, relative humidity in %)"""
        for _ in range(3):                       # a disturbed reading is repeated
            try:
                self.i2c.writeto(self.ADDR, b"\xfd")     # high precision, takes up to 8.2 ms
                time.sleep_ms(10)
                d = self.i2c.readfrom(self.ADDR, 6)
            except OSError:
                continue
            if self.crc(d[0:2]) == d[2] and self.crc(d[3:5]) == d[5]:
                t = -45 + 175 * (d[0] << 8 | d[1]) / 65535
                h = -6 + 125 * (d[3] << 8 | d[4]) / 65535
                return t, max(0.0, min(100.0, h))
        if self.found():
            raise KitError("the temperature board gives damaged readings: check the cable")
        raise KitError("no temperature board found: check the cable")


class Kit:
    def __init__(self):
        self.rgb_power = Pin(PIN_RGB_POWER, Pin.OUT, value=0)     # RGB light stays off
        self.i2c = I2C(1, sda=Pin(PIN_SDA), scl=Pin(PIN_SCL), freq=400000)
        self.chip = AS7341(self.i2c)
        self.climate_board = SHT45(self.i2c)
        self.neurons = Neurons(self.i2c)         # optional add-on display
        self.temp_adc = ADC(4)
        self.light = False
        self.zero = None                         # background, 10 values, until power-off
        self.ref = None                          # level that counts as 100 %
        self.name = ""
        self.scale = None                        # micrometers per display pixel in the picture, measured by the user
        self.auto = None                         # neuron settings to start with at power-on
        try:
            with open(FILE) as f:
                d = json.load(f)
            self.name = str(d["name"])
            self.ref = None if d["ref"] is None else float(d["ref"])
            self.scale = None if d.get("scale") is None else float(d["scale"])
            if d.get("auto") is not None:
                self.auto = settings(d["auto"])
        except (OSError, ValueError, KeyError, TypeError, AttributeError, DisplayError):
            pass                                 # first start or damaged file: use defaults
        try:
            self.chip.setup()                    # also turns the white light off
        except (OSError, KitError):
            pass                                 # reported by the first command

    def save(self):
        with open(FILE + ".new", "w") as f:      # a power cut never leaves half a file
            json.dump({"name": self.name, "ref": self.ref, "scale": self.scale, "auto": None if self.auto is None else
                       ["%s=%s" % q for q in self.auto.items()]}, f)
        os.rename(FILE + ".new", FILE)

    def read(self, n=1):
        """Average of n readings: 8 bands, clear and near-infrared, per ms at gain 1, background removed.
        Returns (values, gain, over, highest raw count)"""
        c = self.chip
        try:
            bands, clear, nir, gain, over = c.read()
            for _ in range(3):                   # one gain for the whole average
                raw = bands + [clear, nir]
                total, hi, same = raw, max(raw), True
                for _ in range(n - 1):
                    bands, clear, nir, g, o = c.read()
                    raw = bands + [clear, nir]
                    if g != gain:
                        gain, over, same = g, o, False
                        break
                    total = [a + b for a, b in zip(total, raw)]
                    hi, over = max(hi, max(raw)), over or o
                if same:
                    break
            else:
                raise KitError("the light changes too much, try again")
        except (OSError, KitError):
            c.ready = False                      # set the chip up again after a loose cable
            raise
        v = [x / n / gain / c.MS for x in total]
        if self.zero:
            v = [a - b for a, b in zip(v, self.zero)]
        return v, gain, over, hi

    def color(self, n=1):
        v, gain, over, hi = self.read(n)
        bands = v[:8]
        k = max(range(8), key=lambda j: bands[j])
        ok = not over and bands[k] * gain * self.chip.MS >= 50
        r = {"bands_nm": self.chip.BANDS, "bands": bands, "clear": v[8], "nir": v[9], "gain": gain, "over": over,
             "enough_light": ok, "zero_done": self.zero is not None}
        if ok:
            js = range(max(0, k - 1), min(8, k + 2))
            w = [max(0, bands[j]) for j in js]
            r["strongest_nm"] = self.chip.BANDS[k]
            r["about_nm"] = sum(a * self.chip.BANDS[j] for a, j in zip(w, js)) / sum(w)
        return r

    def level(self, n=2):
        """Relative light level from the clear channel"""
        v, gain, over, hi = self.read(n)
        x = None if over else v[8]
        return {"level": x, "percent": 100 * x / self.ref if x is not None and self.ref else None, "over": over,
                "gain": gain, "gain_locked": not self.chip.auto, "zero_done": self.zero is not None}

    def take_zero(self):
        keep, self.zero, self.zero_old = self.chip.auto, None, self.zero
        gain = self.chip.gain
        self.chip.auto = True
        try:
            v, _, over, _ = self.read(5)
            if over:
                raise KitError("too much light: turn the light source off")
            self.zero = v
        except (OSError, KitError):
            self.zero = self.zero_old
            raise
        finally:
            self.chip.auto = keep
            if not keep:
                self.chip.gain = gain
        return {"background": v[8]}

    def set_ref(self):
        r = self.level(5)
        if r["over"]:
            raise KitError("too much light")
        if r["level"] * r["gain"] * self.chip.MS < 50:
            raise KitError("too little light")
        self.ref = r["level"]
        self.save()
        return {"reference": self.ref}

    def set_gain(self, word):
        c = self.chip
        if word == "auto":
            c.auto = True
        elif word == "lock":                     # best gain for the light that is on now
            c.auto = True
            try:
                if c.read()[4]:
                    raise KitError("too much light")
            finally:
                c.auto = True
            c.auto = False
        else:
            c.gain = c.GAINS.index(float(word))
            c.auto = False
        return {"gain": c.GAINS[c.gain], "gain_locked": not c.auto}

    def set_led(self, on):
        if not self.chip.ready:
            self.chip.setup()
        self.chip.led(on)
        self.light = on
        return {"led": "on" if on else "off"}

    def temperature(self):
        v = sum(self.temp_adc.read_u16() for _ in range(16)) / 16 * 3.3 / 65535
        return 27 - (v - 0.706) / 0.001721       # inside the MCU, runs warmer than the plate

    def climate(self):
        t, h = self.climate_board.read()
        return {"temperature_c": t, "humidity_percent": h}

    def neuron_state(self):
        n = self.neurons
        r = {"showing": n.what, "um_per_pixel": self.scale, "autostart": self.auto is not None}
        if n.playing:
            r.update({"settings": n.s, "seconds_played": n.t / 1000, "fired": n.fired, "late_ms": n.late})
        return r

    def neuron_map(self, first):
        """Pixel positions, 50 cells at a time"""
        n = self.neurons
        if not n.playing:
            raise KitError("the neurons are not playing")
        return {"first": first, "cells": len(n.xy), "xy": n.xy[first:first + 50]}

    def selftest(self):
        r = {"sensor_found": AS7341.ADDR in self.i2c.scan(), "sensor_id_ok": False, "sensor_reads": False}
        if r["sensor_found"]:
            r["sensor_id_ok"] = self.chip.reg(0x92) >> 2 == 9
        if r["sensor_id_ok"]:
            self.chip.setup()
            self.light = False
            self.read()
            r["sensor_reads"] = True
        r["temperature_c"] = self.temperature()
        r["pass"] = r["sensor_reads"]
        r["climate_board"] = "not connected"     # optional, so this is not a failure
        if self.climate_board.found():
            try:
                self.climate_board.read()
                r["climate_board"] = "ok"
            except KitError:
                r["climate_board"], r["pass"] = "damaged readings", False
        r["neuron_display"] = "connected" if self.neurons.d.found() else "not connected"
        return r

    def info(self):
        return {"device": "OptiSuite light kit", "firmware": VERSION, "serial": "".join("%02x" % b for b in unique_id()),
                "name": self.name, "reference": self.ref, "zero_done": self.zero is not None,
                "climate_board": self.climate_board.found(), "neuron_display": self.neurons.d.found()}


HELP = ("id | selftest | zero | color [readings] | level [readings] | ref | ref clear | gain auto|lock|0.5...512 | "
        "led on|off | stream seconds [count] | stop | climate | temp | name [text] | neurons [start name=value ... | stop | "
        "show grid|cells|full | map [first] | scale um | scale clear | autostart on|off] | help")


class Commands:
    """One text line in, one dictionary out."""

    def __init__(self, kit):
        self.k = kit
        self.every = None
        self.auto = time.ticks_ms() if kit.auto else None  # next try to start the neurons by itself

    def run(self, line):
        w = line.split()
        if not w:
            return None
        try:
            r = self.do(w[0].lower(), w[1:], line)
            r["ok"] = True
        except (KitError, DisplayError) as e:
            r = {"ok": False, "error": str(e)}
        except (ValueError, IndexError, TypeError, OverflowError):
            r = {"ok": False, "error": "wrong command or value; send: help"}
        except OSError:
            r = {"ok": False, "error": "the %s does not answer: check the cable" % ("neuron display" if w[0].lower() == "neurons" else "sensor board")}
        r["cmd"] = w[0].lower()
        return r

    def do(self, c, a, line):
        k = self.k
        if c == "help":
            return {"commands": HELP}
        if c == "neurons":
            return self.neurons(a)
        if c in ("selftest", "zero", "color", "level", "ref", "gain", "stream") and k.neurons.playing:
            raise KitError("the neurons are playing: send neurons stop first")   # a light reading would stop them for a moment
        if c == "id":
            return k.info()
        if c == "selftest":
            return k.selftest()
        if c == "zero":
            return k.take_zero()
        if c == "color":
            return k.color(max(1, min(20, int(a[0]))) if a else 1)
        if c == "level":
            return k.level(max(1, min(20, int(a[0]))) if a else 2)
        if c == "ref":
            if not a:
                return k.set_ref()
            if a[0] == "clear":
                k.ref = None
                k.save()
                return {"reference": None}
        if c == "gain":
            return k.set_gain(a[0].lower())
        if c == "led":
            if a:
                return k.set_led(("off", "on").index(a[0].lower()) == 1)
            return {"led": "on" if k.light else "off"}
        if c == "climate":                       # add-on board; "temp" is inside the MCU
            return k.climate()
        if c == "temp":
            return {"temperature_c": k.temperature()}
        if c == "name":
            if a:
                k.name = line.strip()[4:].strip()[:40]
                k.save()
            return {"name": k.name}
        if c == "stream":
            s = float(a[0])
            if not 0.5 <= s <= 3600:
                raise KitError("time between readings must be 0.5 to 3600 s")
            n = int(a[1]) if len(a) > 1 else -1
            self.every, self.left, self.count, self.next = int(s * 1000), n, 0, time.ticks_ms()
            return {"every_s": s}
        if c == "stop":
            self.every = None
            return {}
        raise ValueError

    def neurons(self, a):
        k, n = self.k, self.k.neurons
        what = a[0].lower() if a else ""
        if what == "start":
            if self.every is not None:
                raise KitError("light readings are streaming: send stop first")
            n.start(settings(a[1:]))
        elif what == "stop":
            self.auto = None
            n.stop()
        elif what == "show":
            n.show(a[1].lower())
        elif what == "map":
            return k.neuron_map(max(0, int(a[1])) if len(a) > 1 else 0)
        elif what == "scale":
            v = None if a[1].lower() == "clear" else float(a[1])
            if v is not None and not 1 <= v <= 500:
                raise KitError("the scale must be 1 to 500 um per pixel")
            k.scale = v
            k.save()
        elif what == "autostart":
            on = ("off", "on").index(a[1].lower()) == 1
            if on and not n.playing:
                raise KitError("start the neurons the way you want them first")
            k.auto = dict(n.s, seconds=0, log=0) if on else None
            k.save()
        elif what:
            raise ValueError
        if what in ("start", "show"):
            self.auto = None
        return k.neuron_state()

    def tick(self):
        """Next streamed reading or neuron report, or None"""
        n = self.k.neurons
        if self.auto is not None and time.ticks_diff(time.ticks_ms(), self.auto) >= 0:
            try:
                n.start(dict(self.k.auto))
                self.auto = None
            except (OSError, DisplayError):                # the display may need a moment, or is plugged in later
                self.auto = time.ticks_add(time.ticks_ms(), 2000)
        if n.playing:
            try:
                return n.tick()
            except OSError:
                n.playing, n.what = False, "off"
                if self.k.auto:
                    self.auto = time.ticks_add(time.ticks_ms(), 2000)
                return {"neurons": "error", "error": "the neuron display does not answer: check the cable"}
        if self.every is None or time.ticks_diff(time.ticks_ms(), self.next) < 0:
            return None
        self.next = time.ticks_add(self.next, self.every)
        if time.ticks_diff(time.ticks_ms(), self.next) > 0:
            self.next = time.ticks_ms()
        r = self.run("level 1")
        r["stream"] = self.count
        self.count += 1
        if self.count == self.left:
            self.every = None
            r["last"] = True
        return r
