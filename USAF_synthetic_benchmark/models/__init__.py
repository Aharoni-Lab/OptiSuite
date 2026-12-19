"""
The models (USAF readers) the benchmark can score.

Adding one is a module next to this file that exposes `MODELS`, a list of `base.Model`, plus its name in
`_ADAPTERS` below. Nothing else in the benchmark needs to change: the runner takes the name on the command
line, and the scorer picks the models out of `results.jsonl` and labels them from here.

    from models import resolve, get, table
    for m in resolve(["reg", "mf"]):
        rec = m.run(image, out_dir, hints={})

Importing this is cheap: an adapter imports its reader only when it runs, so `--list` works without
ultralytics, a template build or an exported branch.
"""
from __future__ import annotations

from .base import HINTS, Model
from . import mf, reg, regfm, sift, yolo

_ADAPTERS = (reg, mf, regfm, yolo, sift)

#: name -> Model, in the order the tables should show them
REGISTRY: dict[str, Model] = {m.name: m for mod in _ADAPTERS for m in mod.MODELS}

#: the two merged readers; the benchmark's headline results
DEFAULT = ("reg", "mf")


def names() -> list[str]:
    return list(REGISTRY)


def get(name: str) -> Model:
    try:
        return REGISTRY[name]
    except KeyError:
        raise KeyError(f"unknown model {name!r}; known: {', '.join(REGISTRY)}") from None


def resolve(wanted) -> list[Model]:
    """Models for these names, keeping the registry's order. "all" means every model."""
    if not wanted or list(wanted) == ["all"]:
        wanted = names()
    want = {w for w in wanted}
    unknown = want - set(REGISTRY)
    if unknown:
        raise KeyError(f"unknown model(s) {sorted(unknown)}; known: {', '.join(REGISTRY)}")
    return [m for m in REGISTRY.values() if m.name in want]


def label(name: str) -> str:
    """The human name for a model, falling back to the key for a model no longer in the registry."""
    m = REGISTRY.get(name)
    return m.label if m else name


def table() -> str:
    """One line per model: whether it can run here, and what it needs if not."""
    w = max(len(n) for n in REGISTRY)
    out = []
    for m in REGISTRY.values():
        why = m.available()
        hints = ", ".join(m.accepts) or "none"
        out.append(f"{m.name:<{w}}  {'ready' if why is None else 'NOT READY':9}  {m.label}"
                   f"   [hints: {hints}]" + (f"\n{'':<{w}}  {why}" if why else ""))
    return "\n".join(out)
