"""
What a model is, to this benchmark.

A model (a USAF reader) is one `Model` record: a name, how to run it on one image, and the few facts the
scorer needs to compare it fairly with the others. Adapters live next to this file, one module per reader,
and each exposes `MODELS` (a list, so a reader with variants can offer several).

`run(image, out_dir, hints)` returns the reader's answer in the benchmark's own shape:

    result     [group, element], or None for "no answer"
    pixel_size µm per pixel at the sample that the reader fitted, or None
    polarity   "bright-bars" / "dark-bars" / None
    notes      list of strings the reader emitted (the scorer mines these for failure kinds)
    contrast   {"<group>:<element>": [contrast_H, contrast_V]} for the bar sets it measured

Anything a reader cannot provide is simply absent: a reader that only names the limit returns `result`
alone, and the contrast and pixel-size tables skip it. A raised exception is a result too ("no answer"):
the runner records it rather than letting it stop the run.
"""
from __future__ import annotations

import json
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

HERE = Path(__file__).resolve().parent
BENCH = HERE.parent                      # USAF_synthetic_benchmark/
ROOT = BENCH.parent                      # repo root

#: Hints a reader can be given. The benchmark's headline runs give none, as a deployed tool gets none.
HINTS = ("pixel_size", "coarsest_group")


@dataclass
class Model:
    """One reader, as the benchmark sees it."""

    name: str                            #: short key, used on the command line and in results.jsonl
    label: str                           #: human name for the tables
    run: Callable[[Path, Path, dict], dict]
    color: str = "tab:gray"              #: colour in the per-image report pictures
    axes: str = "slide"                  #: "image" if it names H/V by the image's axes, not the bars' own
    accepts: tuple[str, ...] = ()        #: which of HINTS it can be given
    init: Callable[[], None] | None = None          #: per-worker-process setup, once
    available: Callable[[], str | None] = lambda: None   #: None if runnable, else why not
    overlay: Callable[[Path, str], Path | None] | None = None  #: its overlay picture, for the report

    def __post_init__(self):
        bad = set(self.accepts) - set(HINTS)
        if bad:
            raise ValueError(f"{self.name}: unknown hints {sorted(bad)}")
        if self.axes not in ("slide", "image"):
            raise ValueError(f"{self.name}: axes must be 'slide' or 'image'")


def contrast_rows(elements, keep) -> dict:
    """{"g:e": [H, V]} for the elements `keep` accepts."""
    return {f"{e['group']}:{e['element']}": [e.get("contrast_H"), e.get("contrast_V")]
            for e in elements if keep(e)}


def hint_args(hints: dict, accepts: tuple[str, ...]) -> list[str]:
    """The hints this reader accepts, as `--pixel-size` / `--coarsest-group` arguments."""
    out = []
    if "pixel_size" in accepts and hints.get("pixel_size") is not None:
        out += ["--pixel-size", str(hints["pixel_size"])]
    if "coarsest_group" in accepts and hints.get("coarsest_group") is not None:
        out += ["--coarsest-group", str(int(hints["coarsest_group"]))]
    return out


def run_json(cmd: list[str], timeout: int = 900, cwd: Path | None = None) -> dict:
    """Run a helper that prints one `@@{...}` line, and return that object.

    The marker keeps the answer apart from whatever the reader prints on its way (progress, warnings, a
    torch banner). Used by the adapters that drive a reader living in another checkout.
    """
    p = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, timeout=timeout,
                       cwd=None if cwd is None else str(cwd))
    out = p.stdout + p.stderr
    lines = [l for l in out.splitlines() if l.startswith("@@")]
    if not lines:
        tail = [l for l in out.strip().splitlines() if l.strip()]
        raise RuntimeError(tail[-1][:300] if tail else f"no output (exit {p.returncode})")
    return json.loads(lines[-1][2:])


def helper(name: str) -> Path:
    """Path to one of the `helpers/` scripts that run a reader from another checkout."""
    return HERE / "helpers" / name


def python() -> str:
    """The interpreter to run helper processes with."""
    return sys.executable
