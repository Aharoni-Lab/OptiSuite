"""
Contact sheet of the first 15 images of images_lab, not selected: results/images_lab/gallery.jpg.

    python make_benchmark.py      # once, to make the images
    python lab_gallery.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

HERE = Path(__file__).resolve().parent


def main():
    fig, axs = plt.subplots(3, 5, figsize=(15, 9.6))
    for ax, meta in zip(axs.ravel(), sorted((HERE / "images_lab").glob("*.json"))):
        d = json.loads(meta.read_text())
        p = d["params"]
        im = cv2.imread(str(meta.parent / d["image"]), cv2.IMREAD_UNCHANGED).astype(float)
        if im.ndim == 3:
            im = im[..., 2::-1]
        top = float(2 ** p["bits"] - 1)
        top = top if im.max() <= top else 65535.0 if im.max() > 255 else 255.0
        k = max(1, max(im.shape) // 700)
        ax.imshow((im[::k, ::k] / top).clip(0, 1), cmap="gray", vmin=0, vmax=1)
        ax.set_axis_off()
        o, s = p["objective"], p["sigma"]
        ax.set_title(f"{o['magnification']}x/{o['NA']}, {p['light']}" + ("" if s is None else f" (σ {s:.2f})"), fontsize=8.5)
    fig.tight_layout()
    out = HERE / "results" / "images_lab" / "gallery.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=100, pil_kwargs={"quality": 88})
    print(out)


if __name__ == "__main__":
    main()
