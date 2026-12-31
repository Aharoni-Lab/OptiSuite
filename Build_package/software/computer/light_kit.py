#!/usr/bin/env python3
"""OptiSuite light kit: computer side. Needs Python 3.8+ and pyserial (pip install pyserial).

  python light_kit.py check              self-test
  python light_kit.py zero               light source off, everything else as in use
  python light_kit.py color              which color is on
  python light_kit.py level              relative light level
  python light_kit.py ref                make the present level 100 %
  python light_kit.py log drift.csv --every 1 --minutes 30
  python light_kit.py linearity lin.csv  light source at 100, 80 ... 10 %
  python light_kit.py climate            temperature and humidity (needs the add-on board)
  python light_kit.py led on             white test light on the sensor board

With the temperature board connected, "log" also saves temperature and humidity.

Levels are relative. This kit cannot measure power in mW.
"""
import argparse
import csv
import json
import os
import sys
import time


class KitError(Exception):
    pass


class LightKit:
    """with LightKit() as k: print(k.level()["percent"])"""

    def __init__(self, port=None, timeout=10):
        import serial
        self.timeout = timeout
        self.ser = None
        tried = []
        for name in [port] if port else self.ports():
            try:
                self.ser = serial.Serial(name, 115200, timeout=0.2, write_timeout=2)
                self.ser.reset_input_buffer()
                self.ser.write(b"\nstop\n")
                time.sleep(0.2)
                self.ser.reset_input_buffer()
                self.info = self.ask("id", timeout=2)
                if "light kit" in self.info.get("device", ""):
                    self.port = name
                    return
            except (serial.SerialException, KitError, OSError) as e:
                tried.append("%s: %s" % (name, e))
            if self.ser:
                self.ser.close()
        raise KitError("no light kit found" + (" (" + "; ".join(tried) + ")" if tried else ": check the USB cable"))

    @staticmethod
    def ports():
        from serial.tools import list_ports
        return [p.device for p in list_ports.comports() if p.vid == 0x2E8A]      # Raspberry Pi RP2040

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()

    def close(self):
        self.ser.close()

    def read_line(self, timeout):
        """Next JSON line from the kit; other text is ignored"""
        end, buf = time.monotonic() + timeout, b""
        while time.monotonic() < end:
            buf += self.ser.readline()
            if buf.endswith(b"\n"):
                try:
                    d = json.loads(buf.decode("utf-8", "replace"))
                    if isinstance(d, dict):
                        return d
                except ValueError:
                    pass
                buf = b""
        raise KitError("the kit does not answer")

    def ask(self, command, timeout=None):
        """Send one command, return its answer. Raises KitError when the kit reports an error."""
        self.ser.write((command + "\n").encode())
        end = time.monotonic() + (timeout or self.timeout)
        while True:
            r = self.read_line(max(0.05, end - time.monotonic()))
            if r.get("cmd") == command.split()[0].lower() and "stream" not in r:
                if not r.get("ok"):
                    raise KitError(r.get("error", "unknown error"))
                return r

    def zero(self):
        return self.ask("zero")

    def color(self, readings=1):
        return self.ask("color %d" % readings)

    def level(self, readings=2):
        return self.ask("level %d" % readings)

    def reference(self):
        return self.ask("ref")

    def gain(self, setting):
        """"auto", "lock" (best gain for the light that is on now) or a number"""
        return self.ask("gain %s" % setting)

    def climate(self):
        """{"temperature_c": ..., "humidity_percent": ...}, from the add-on board"""
        return self.ask("climate")

    def led(self, on):
        return self.ask("led " + ("on" if on else "off"))


def open_new(path):
    if os.path.exists(path):
        raise KitError(path + " already exists: choose another name")
    return open(path, "w", newline="")


def fit(xs, ys):
    """Straight line; returns slope, offset, and each point's distance from it in % of the highest reading"""
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    a = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    b = my - a * mx
    return a, b, [100 * (y - a * x - b) / max(ys) for x, y in zip(xs, ys)]


def number(question):
    while True:
        s = input(question).strip()
        if not s:
            return None
        try:
            v = float(s)
            if v == v and abs(v) != float("inf"):
                return v
        except ValueError:
            pass
        print("Please type a number, or press Return to finish.")


def show_level(r):
    if r["over"]:
        return "too much light"
    return "%.4g" % r["level"] + (" = %.2f %% of the reference" % r["percent"] if r["percent"] is not None else "")


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--port", help="serial port, if the kit is not found by itself")
    sub = a.add_subparsers(dest="do", required=True)
    for n in ("check", "zero", "color", "level", "ref", "climate"):
        sub.add_parser(n)
    s = sub.add_parser("led"); s.add_argument("state", choices=("on", "off"))
    s = sub.add_parser("log"); s.add_argument("file"); s.add_argument("--every", type=float, default=1); s.add_argument("--minutes", type=float, default=10)
    s = sub.add_parser("linearity"); s.add_argument("file")
    o = a.parse_args(argv)
    with LightKit(o.port) as k:
        if o.do == "check":
            r = k.ask("selftest")
            for key, v in r.items():
                if key not in ("ok", "cmd"):
                    print("%-14s %s" % (key, v))
            return 0 if r["pass"] else 1
        if o.do == "zero":
            k.zero()
            print("Background saved until the kit is unplugged.")
        elif o.do == "level":
            r = k.level(5)
            print("Level " + show_level(r))
            if not r["zero_done"]:
                print("No zero reading yet: room light is included.")
        elif o.do == "climate":
            r = k.climate()
            print("Temperature %.2f C, humidity %.1f %%" % (r["temperature_c"], r["humidity_percent"]))
        elif o.do == "ref":
            print("Reference saved: %.4g = 100 %%" % k.reference()["reference"])
        elif o.do == "color":
            r = k.color(3)
            top = max(max(r["bands"]), 1e-12)
            for nm, v in zip(r["bands_nm"], r["bands"]):
                print("%4d nm  %5.1f %%  %s" % (nm, 100 * v / top, "#" * max(0, round(40 * v / top))))
            print("Too much light" if r["over"] else "Too little light" if not r["enough_light"] else "Strongest band %d nm; a single narrow light would be near %.0f nm" % (r["strongest_nm"], r["about_nm"]))
        elif o.do == "led":
            print("White light " + k.led(o.state == "on")["led"])
        elif o.do == "log":
            if o.every < 0.5:
                raise KitError("--every must be at least 0.5 s")
            climate = k.info.get("climate_board", False)      # older kit software does not report it
            temps, missed = [], 0
            with open_new(o.file) as f:
                w = csv.writer(f)
                w.writerow(["seconds", "level", "percent_of_reference", "gain", "over"] + ["temperature_c", "humidity_percent"] * climate)
                k.gain("lock")                                # changing the gain would look like a small jump
                t0 = time.monotonic(); n = 0; vals = []; over = 0
                print("Logging to %s; Control-C stops." % o.file)
                try:
                    while n * o.every <= o.minutes * 60:
                        time.sleep(max(0, t0 + n * o.every - time.monotonic()))
                        r = k.level(1); n += 1
                        row = ["%.2f" % (time.monotonic() - t0), r["level"], r["percent"], r["gain"], r["over"]]
                        if climate:
                            try:
                                c = k.climate()
                                row += ["%.3f" % c["temperature_c"], "%.2f" % c["humidity_percent"]]
                                temps.append(c["temperature_c"])
                            except KitError:                  # keep logging the light; the two cells stay empty
                                row += ["", ""]
                                missed += 1
                        w.writerow(row); f.flush()
                        if r["over"]:
                            over += 1
                        else:
                            vals.append(r["level"])
                except KeyboardInterrupt:
                    pass
                finally:
                    k.gain("auto")
            if vals:
                m = sum(vals) / len(vals)
                print("%d readings, mean %.4g" % (len(vals), m) + (", change over the run %.2f %%" % (100 * (max(vals) - min(vals)) / m) if m > 0 else ""))
            if temps:
                print("Temperature %.2f to %.2f C" % (min(temps), max(temps)))
            if missed:
                print("%d temperature readings failed: check the cable" % missed)
            if over:
                print("%d readings had too much light" % over)
        elif o.do == "linearity":
            input("Turn the light source off, then press Return. ")
            k.zero()
            input("Now set it to the highest setting you will test, then press Return. ")
            k.gain("lock")                                    # one gain for all points: the gain steps are not exact
            xs, ys = [], []
            print("Type each setting in %, starting with the highest, and press Return. An empty line finishes.")
            try:
                with open_new(o.file) as f:
                    w = csv.writer(f); w.writerow(["setting_percent", "level", "gain"])
                    while True:
                        x = number("Setting (%): ")
                        if x is None:
                            break
                        r = k.level(5)
                        if r["over"]:
                            print("   too much light: start again with the highest setting first")
                            continue
                        print("   level %.4g" % r["level"])
                        xs.append(x); ys.append(r["level"]); w.writerow([x, r["level"], r["gain"]]); f.flush()
            finally:
                k.gain("auto")
            if len(set(xs)) >= 3 and max(ys) > 0:
                d = fit(xs, ys)[2]
                for x, e in zip(xs, d):
                    print("%6g %%  off the line by %+.2f %%" % (x, e))
                print("Largest deviation %.2f %% of the highest reading" % max(abs(e) for e in d))
            else:
                print("At least 3 different settings are needed for the result.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KitError as e:
        sys.exit("Error: %s" % e)
    except KeyboardInterrupt:
        sys.exit("\nStopped")
