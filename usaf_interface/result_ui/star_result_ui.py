"""Star part of the "Output Data And Plot" panel: the MTF output, the MTF plot and the details text."""
from __future__ import annotations

import tkinter as tk
from pathlib import Path
from tkinter import ttk

import numpy as np
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from PIL import Image, ImageTk

from usaf_interface.core.results import AnalyzerResult
from usaf_interface.result_ui.base import ResultUI

# output fields, top to bottom
STAR_OUTPUT_FIELDS = (
    ("mtf50", "MTF50"),
    ("mtf10", "MTF10"),
    ("cycles", "Spoke pairs"),
    ("center", "Center"),
    ("aspect", "Aspect"),
    ("confidence", "Reader confidence"),
)
# the reader's words when a frequency is outside what the star can show
FREQUENCY_FLAGS = {
    "above": "beyond the measured range",
    "below": "below the coarsest spokes",
    "gap": "not measured",
}
DIRECTION_COLORS = ("#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f")


class StarResultUI(ResultUI):
    def build_result_ui(self, details_frame) -> None:
        """Build the whole star ui in one frame."""
        self.star_result_frame = ttk.Frame(details_frame)
        # covers row 0 to 2 of the details frame, the same place as the USAF frames
        self.star_result_frame.grid(row=0, column=0, rowspan=3, sticky="nsew")
        self.star_result_frame.columnconfigure(0, weight=1)
        # the plot takes the extra height
        self.star_result_frame.rowconfigure(1, weight=1)
        self.frames = (self.star_result_frame,)

        self._build_star_output_frame()
        self._build_star_plot_frame()

    def clear_result_ui(self) -> None:
        for var in self.star_output_vars.values():
            var.set("-")
        self.star_plot_photo = None
        self.current_plot_image = None
        self.star_plot_label.configure(image="", text="No MTF plot available.")

    def update_result_ui(self, result: AnalyzerResult) -> None:
        if not result.success:
            self.clear_result_ui()
            return

        metrics = result.metrics
        center = metrics.get("center_xy") or [None, None]
        values = {
            "mtf50": self._frequency_text(metrics.get("mtf50"), metrics.get("mtf50_flag"), metrics.get("mtf50_lp_per_mm")),
            "mtf10": self._frequency_text(metrics.get("mtf10"), metrics.get("mtf10_flag"), metrics.get("mtf10_lp_per_mm")),
            "cycles": str(metrics.get("cycles", "-")),
            "center": f"({center[0]:.1f}, {center[1]:.1f}) px" if None not in center else "-",
            "aspect": f"{metrics['aspect']:.3f}" if isinstance(metrics.get("aspect"), (int, float)) else "-",
            "confidence": metrics.get("confidence", "-"),
        }
        for key, value in values.items():
            self.star_output_vars[key].set(value)

        self.current_plot_image = self._build_star_plot_image(result)
        plot_image = self.current_plot_image.copy()
        plot_image.thumbnail((520, 200))
        self.star_plot_photo = ImageTk.PhotoImage(plot_image)       # keep a reference, or Tk shows an empty label
        self.star_plot_label.configure(image=self.star_plot_photo, text="")

    def _build_star_output_frame(self) -> None:
        output_frame = ttk.LabelFrame(self.star_result_frame, text="Star Output Data", padding=8)
        output_frame.grid(row=0, column=0, sticky="ew")
        output_frame.columnconfigure(1, weight=1)
        output_frame.columnconfigure(3, weight=1)

        self.star_output_vars = {}
        for row, (key, label) in enumerate(STAR_OUTPUT_FIELDS):
            self.star_output_vars[key] = tk.StringVar(value="-")
            if row < 3:
                ttk.Label(output_frame, text=label).grid(row=row, column=0, sticky="w")
                ttk.Label(output_frame, textvariable=self.star_output_vars[key]).grid(row=row, column=1, sticky="w", padx=(8, 0))
            else:
                ttk.Label(output_frame, text=label).grid(row=row - 3, column=2, sticky="w")
                ttk.Label(output_frame, textvariable=self.star_output_vars[key]).grid(row=row - 3, column=3, sticky="w", padx=(8, 0))

    def _build_star_plot_frame(self) -> None:
        plot_frame = ttk.LabelFrame(self.star_result_frame, text="MTF Plot", padding=8)
        plot_frame.grid(row=1, column=0, sticky="nsew", pady=(10, 0))
        plot_frame.columnconfigure(0, weight=1)
        plot_frame.rowconfigure(0, weight=1)

        ttk.Button(plot_frame, text="Export Plot", command=self.app._export_plot_image).grid(row=0, column=1, sticky="n")
        self.star_plot_label = ttk.Label(plot_frame, anchor="n")
        self.star_plot_label.grid(row=0, column=0, sticky="nsew", pady=(8, 0))

    def _build_star_plot_image(self, result: AnalyzerResult) -> Image.Image:
        """The mean MTF and the 8 directions, against spatial frequency."""
        metrics = result.metrics
        freq = np.array(metrics["freq"], float)
        mean = self._curve(metrics["mtf_mean"])

        fig = Figure(figsize=(5.6, 3.6), dpi=110)
        ax = fig.add_subplot(111)
        for index, curve in enumerate(metrics["mtf_dir"]):
            ax.plot(freq, self._curve(curve), color=DIRECTION_COLORS[index], linewidth=1.0, label=f"{index * 22.5:g}°")
        ax.plot(freq, mean, color="black", linewidth=2.0, label="Mean")
        for level, key, color in ((0.5, "mtf50", "#d81b60"), (0.1, "mtf10", "#1e88e5")):
            ax.axhline(level, color="gray", linewidth=0.8, linestyle=":")
            value = metrics.get(key)
            if isinstance(value, (int, float)):
                ax.plot([value], [level], "o", color=color, markersize=5)
        ax.set_title("Star MTF")
        ax.set_xlabel("Spatial frequency (cycles/px)")
        ax.set_ylabel("MTF")
        ax.set_xlim(0, 0.5)
        ax.set_ylim(0, 1.05)
        ax.grid(True, alpha=0.3)
        ax.legend(loc="upper right", fontsize=7, ncol=3)
        fig.tight_layout()

        canvas = FigureCanvasAgg(fig)
        canvas.draw()
        return Image.fromarray(np.asarray(canvas.buffer_rgba())).convert("RGB")

    def _show_result_details(self, decision, result: AnalyzerResult) -> str:
        """Build the details text for a star result: mainly the measurements the output fields leave out."""
        lines = [
            f"Image: {Path(result.image_path).name}",
            f"Chart type: {result.chart_type}",
            f"Router reason: {decision.reason}",
            f"Summary: {result.summary}",
        ]
        if result.success:
            metrics = result.metrics
            lines.append(f"Method: {metrics.get('method', '-')}")
            if isinstance(metrics.get("pixel_size_um"), (int, float)):
                lines.append(f"Pixel size: {metrics['pixel_size_um']:.4g} µm/px")
            directions = metrics.get("mtf50_dir") or []

            if directions:
                lines.append("MTF50 by direction:")
                for index, value in enumerate(directions):
                    text = f"{value:.4f} cycles/px" if isinstance(value, (int, float)) else "-"
                    lines.append(f"- {index * 22.5:g}°: {text}")
            aberrations = metrics.get("aberrations")
            if isinstance(aberrations, dict):
                coefficients = aberrations.get("coefficients_waves", {})
                lines.append("Aberrations (waves):")
                for name, value in coefficients.items():
                    lines.append(f"- {name}: {value:+.3f}")
                wavefront = aberrations.get("wavefront_at_star", {})
                if isinstance(wavefront.get("rms_waves"), (int, float)):
                    lines.append(f"RMS wavefront at the star: {wavefront['rms_waves']:.3f} waves")
                if isinstance(wavefront.get("strehl"), (int, float)):
                    lines.append(f"Strehl ratio: {wavefront['strehl']:.2f}")
        if result.warnings:
            lines.append("Warnings:")
            lines.extend(f"- {warning}" for warning in result.warnings)
        if result.error:
            lines.append(f"Error: {result.error}")
        return "\n".join(lines)

    def _frequency_text(self, value, flag, lp_per_mm) -> str:
        if isinstance(value, (int, float)):
            text = f"{value:.4f} cycles/px"
            if isinstance(lp_per_mm, (int, float)):
                text += f" ({lp_per_mm:.1f} lp/mm)"
            return text
        return FREQUENCY_FLAGS.get(flag, "-")

    def _curve(self, values) -> np.ndarray:
        return np.array([np.nan if value is None else value for value in values], float)
