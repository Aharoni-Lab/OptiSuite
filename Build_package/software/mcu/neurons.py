# OptiSuite light kit: fake active neurons on the Adafruit 1.5" grayscale OLED (4741, SSD1327, 128 x 128 pixels)
import time
from math import exp, log

STEP = 50                                        # ms between two pictures
FLASH, WAIT = 500, 1000                          # all cells on at the start, then dark, then activity


class DisplayError(Exception):
    pass


class SSD1327:
    """Settings as in Adafruit's driver, except the gray scale: 15 even steps in short pulses. That raises the
    refresh from about 113 to about 245 Hz (595 kHz / (19 x 128)), so a camera sees less flicker."""
    INIT = bytes((0xFD, 0x12, 0xAE, 0xA0, 0x51, 0xA1, 0, 0xA2, 0, 0xA4, 0xA8, 0x7F, 0xB1, 0x11, 0xB3, 0, 0xAB, 1,
                  0xB6, 4, 0xBE, 0x0F, 0xBC, 8, 0xD5, 0x62, 0xB8)) + bytes(range(1, 16))

    def __init__(self, i2c):
        self.i2c = i2c
        self.addr = None

    def found(self):
        a = self.i2c.scan()
        self.addr = 0x3D if 0x3D in a else 0x3C if 0x3C in a else None
        return self.addr is not None

    def cmd(self, *b):
        self.i2c.writeto(self.addr, b"\x00" + bytes(b))

    def setup(self, bright):
        """Cleared, then switched on"""
        if not self.found():
            raise DisplayError("no neuron display found: check the cable")
        self.i2c.writeto(self.addr, b"\x00" + self.INIT)
        self.cmd(0x81, bright)
        self.clear()
        self.cmd(0xAF)

    def off(self):
        if self.found():
            self.cmd(0xAE)

    def window(self, x0, x1, y0, y1):
        self.cmd(0x15, x0 >> 1, x1 >> 1, 0x75, y0, y1)     # two pixels share one byte

    def clear(self, level=0):
        self.window(0, 127, 0, 127)
        b = b"\x40" + bytes((level * 17,)) * 512
        for _ in range(16):
            self.i2c.writeto(self.addr, b)

    def square(self, x, y, n, level):
        """n x n pixels. The other pixel of a shared byte goes dark, so squares need 2 dark pixels between them."""
        x1 = x + n - 1
        row = bytearray()
        for c in range(x >> 1, (x1 >> 1) + 1):
            row.append((level << 4 if x <= 2 * c <= x1 else 0) | (level if x <= 2 * c + 1 <= x1 else 0))
        self.window(x, x1, y, y + n - 1)
        self.i2c.writeto(self.addr, b"\x40" + bytes(row) * n)


class Random:
    """Same seed, same neurons, on every kit"""

    def __init__(self, seed):
        self.s = (seed * 2654435761 + 1) & 0xFFFFFFFF or 1

    def __call__(self):
        s = self.s
        s ^= s << 13 & 0xFFFFFFFF
        s ^= s >> 17
        s ^= s << 5 & 0xFFFFFFFF
        self.s = s
        return (s >> 8) / 16777216               # 0 to just below 1, exact in the board's 32-bit numbers

    def wait(self, mean):
        return -log(max(self(), 1e-9)) * mean


# name: (default, lowest, highest, whole number)
LIMITS = {"cells": (100, 1, 250, True), "rate": (6, 0, 120, False), "fade": (1.0, 0.1, 10, False),
          "rise": (0.1, 0, 2, False), "base": (2, 0, 10, True), "burst": (0, 0, 600, False), "size": (1, 1, 4, True),
          "area": (128, 16, 128, True), "seed": (1, 0, 999999, True), "bright": (128, 1, 255, True),
          "seconds": (0, 0, 86400, False), "log": (0, 0, 1, True)}


def settings(words):
    """["cells=50", "rate=3"] -> complete settings"""
    d = {k: v[0] for k, v in LIMITS.items()}
    for w in words:
        k, v = w.lower().split("=")
        if k not in LIMITS:
            raise DisplayError("unknown setting: " + k)
        _, lo, hi, whole = LIMITS[k]
        v = float(v)
        if not lo <= v <= hi or whole and v != int(v):
            raise DisplayError("%s must be %g to %g%s" % (k, lo, hi, ", a whole number" if whole else ""))
        d[k] = int(v) if whole else v
    return d


class Neurons:
    """Each cell brightens when it fires and fades again. Events come at random (Poisson), one rate for all cells;
    with burst=30, most cells also fire together about every 30 s."""

    def __init__(self, i2c):
        self.d = SSD1327(i2c)
        self.playing = False
        self.what = "off"
        self.s = settings(())

    def place(self, s):
        r = Random(s["seed"])
        n, a = s["size"], s["area"]
        lo, span, gap = (128 - a) // 2, a - n + 1, (n + 2)
        xy = []
        for _ in range(s["cells"]):
            for _ in range(300):
                x, y = lo + int(r() * span), lo + int(r() * span)
                if all(abs(x - p) >= gap or abs(y - q) >= gap for p, q in xy):
                    break
            else:
                raise DisplayError("the cells do not fit: use fewer or smaller cells, or a larger area")
            xy.append((x, y))
        return xy, r

    def start(self, s):
        xy, r = self.place(s)
        self.playing = False
        self.d.setup(s["bright"])
        n = len(xy)
        self.s, self.xy, self.r, self.what = s, xy, r, "neurons"
        self.amp = [0.5 + 0.5 * r() for _ in xy]           # some cells are brighter than others
        self.glow = [0.0] * n                              # 0 to 1
        self.push = [0.0] * n                              # part of the rise still to come
        self.shown = [0] * n
        mean = 60000 / s["rate"] if s["rate"] else 0
        self.mean = mean
        self.next = [WAIT + r.wait(mean) if mean else 1e12 for _ in xy]
        self.burst = WAIT + s["burst"] * 1000 * (0.8 + 0.4 * r()) if s["burst"] else 1e12
        self.extra = []                                    # (time, cell) of a burst still to come
        self.keep = exp(-STEP / 1000 / s["fade"])
        self.rest = exp(-STEP / 1000 / s["rise"]) if s["rise"] else 0
        self.end = s["seconds"] * 1000 or 1e12
        self.t, self.fired, self.late = 0, 0, 0
        for i in range(n):
            self.draw(i, 15)
        self.due = time.ticks_add(time.ticks_ms(), STEP)   # time 0 = the flash is complete
        self.playing = True

    def draw(self, i, level):
        if level != self.shown[i]:
            x, y = self.xy[i]
            self.d.square(x, y, self.s["size"], level)
            self.shown[i] = level

    def step(self, out):
        """Moves the activity on by one step; adds [time in ms, cell] to out"""
        self.t += STEP
        t, r, nxt = self.t, self.r, self.next
        if t >= self.end:
            return
        hits = [i for i in range(len(nxt)) if nxt[i] <= t]
        for i in hits:
            nxt[i] += r.wait(self.mean)
            if nxt[i] <= t:                                # never twice in one step
                nxt[i] = t + 1
        if t >= self.burst:
            self.burst += self.s["burst"] * 1000 * (0.8 + 0.4 * r())
            self.extra = [(t + 300 * r(), i) for i in range(len(nxt)) if r() < 0.8]
        if self.extra:
            hits += [i for q, i in self.extra if q <= t and i not in hits]
            self.extra = [e for e in self.extra if e[0] > t]
        glow, push, keep, rest = self.glow, self.push, self.keep, self.rest
        for i in range(len(glow)):
            if glow[i] or push[i]:
                p = push[i]
                g = glow[i] * keep + p * (1 - rest)
                push[i] = p * rest if p > 0.01 else 0.0
                glow[i] = g if g > 0.005 else 0.0
        for i in hits:
            self.fired += 1
            out.append([t, i])
            a = self.amp[i]
            glow[i] = min(1.0, glow[i] + a * (1 - rest))
            push[i] = min(1.0, push[i] + a * rest)

    def tick(self):
        """Call often. Returns None or a dictionary to report."""
        if not self.playing:
            return None
        late = time.ticks_diff(time.ticks_ms(), self.due)
        if late < 0:
            return None
        self.late = max(self.late, late)
        out = []
        while late >= 0 and self.t < self.end:             # after a delay: catch up, draw only the newest state
            self.step(out)
            self.due = time.ticks_add(self.due, STEP)
            late -= STEP
        t, base = self.t, self.s["base"]
        if t >= self.end:                                  # the same flash marks the end
            self.playing = False
            for i in range(len(self.xy)):
                self.draw(i, 15)
            self.due = time.ticks_add(time.ticks_ms(), FLASH)
            while time.ticks_diff(self.due, time.ticks_ms()) > 0:
                time.sleep_ms(5)
            self.stop()
            return {"neurons": "done", "t": t, "fired": self.fired, "late_ms": self.late, "events": out}
        for i, g in enumerate(self.glow):
            self.draw(i, 15 if t < FLASH else 0 if t < WAIT else min(15, int(base + (15 - base) * g + 0.5)))
        return {"neurons": "fired", "events": out} if out and self.s["log"] else None

    def stop(self):
        self.playing = False
        self.what = "off"
        self.d.off()

    def show(self, what):
        """Still pictures for focus and scale"""
        self.playing = False
        if what == "grid":                                 # one pixel every 16; a second one marks the first corner
            self.d.setup(self.s["bright"])
            for y in range(8, 128, 16):
                for x in range(8, 128, 16):
                    self.d.square(x, y, 1, 15)
            self.d.square(12, 8, 1, 15)
        elif what == "full":
            self.d.setup(self.s["bright"])
            self.d.clear(15)
        elif what == "cells":
            xy, _ = self.place(self.s)
            self.d.setup(self.s["bright"])
            for x, y in xy:
                self.d.square(x, y, self.s["size"], 15)
        else:
            raise ValueError
        self.what = what
