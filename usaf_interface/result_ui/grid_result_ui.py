"""Grid part of the "Output Data And Plot" panel: the distortion output, the distortion plot and the details text."""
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
GRID_OUTPUT_FIELDS = (
    ("max", "Max distortion"),
    ("type", "Distortion type"),
    ("corner", "Corner distortion"),
    ("pattern", "Grid pattern"),
    ("nodes", "Nodes used"),
    ("confidence", "Reader confidence"),
)


class GridResultUI(ResultUI):
    def build_result_ui(self, details_frame) -> None:
        """Build the whole grid ui in one frame."""
        self.grid_result_frame = ttk.Frame(details_frame)
        # covers row 0 to 2 of the details frame, the same place as the USAF frames
        self.grid_result_frame.grid(row=0, column=0, rowspan=3, sticky="nsew")
        self.grid_result_frame.columnconfigure(0, weight=1)
        # the plot takes the extra height
        self.grid_result_frame.rowconfigure(1, weight=1)
        self.frames = (self.grid_result_frame,)

        self._build_grid_output_frame()
        self._build_grid_plot_frame()

    def clear_result_ui(self) -> None:
        for var in self.grid_output_vars.values():
            var.set("-")
        self.grid_plot_photo = None
        self.current_plot_image = None
        self.grid_plot_label.configure(image="", text="No distortion plot available.")

    def update_result_ui(self, result: AnalyzerResult) -> None:
        if not result.success:
            self.clear_result_ui()
            return

        distortion = result.metrics["distortion"]
        extrapolated = " (extrapolated)" if distortion["corner_extrapolated"] else ""
        values = {
            "max": f"{distortion['max_percent']:+.3f} ± {distortion['max_uncertainty_percent']:.3f} %",
            "type": distortion["type"],
            "corner": f"{distortion['corner_percent']:+.3f} ± {distortion['corner_uncertainty_percent']:.3f} %{extrapolated}",
            "pattern": f"{result.metrics['pattern']} ({result.metrics['polarity']})",
            "nodes": f"{result.metrics['nodes_used']} of {len(result.metadata['nodes']['used'])}",
            "confidence": result.metrics["confidence"],
        }
        for key, value in values.items():
            self.grid_output_vars[key].set(value)

        self.current_plot_image = self._build_grid_plot_image(result)
        plot_image = self.current_plot_image.copy()
        plot_image.thumbnail((520, 300))
        self.grid_plot_photo = ImageTk.PhotoImage(plot_image)       # keep a reference, or Tk shows an empty label
        self.grid_plot_label.configure(image=self.grid_plot_photo, text="")

    def _build_grid_output_frame(self) -> None:
        output_frame = ttk.LabelFrame(self.grid_result_frame, text="Grid Output Data", padding=8)
        output_frame.grid(row=0, column=0, sticky="ew")
        output_frame.columnconfigure(1, weight=1)
        output_frame.columnconfigure(3, weight=1)

        self.grid_output_vars = {}
        for row, (key, label) in enumerate(GRID_OUTPUT_FIELDS):
            self.grid_output_vars[key] = tk.StringVar(value="-")
            if row < 3:
                ttk.Label(output_frame, text=label).grid(row=row, column=0, sticky="w")
                ttk.Label(output_frame, textvariable=self.grid_output_vars[key]).grid(row=row, column=1, sticky="w", padx=(8, 0))
            else:
                ttk.Label(output_frame, text=label).grid(row=row - 3, column=2, sticky="w")
                ttk.Label(output_frame, textvariable=self.grid_output_vars[key]).grid(row=row - 3, column=3, sticky="w", padx=(8, 0))

    def _build_grid_plot_frame(self) -> None:
        plot_frame = ttk.LabelFrame(self.grid_result_frame, text="Distortion Plot", padding=8)
        plot_frame.grid(row=1, column=0, sticky="nsew", pady=(10, 0))
        plot_frame.columnconfigure(0, weight=1)
        plot_frame.rowconfigure(0, weight=1)

        ttk.Button(plot_frame, text="Export Plot", command=self.app._export_plot_image).grid(row=0, column=1, sticky="n")
        self.grid_plot_label = ttk.Label(plot_frame, anchor="n")
        self.grid_plot_label.grid(row=0, column=0, sticky="nsew", pady=(8, 0))

    def _build_grid_plot_image(self, result: AnalyzerResult) -> Image.Image:
        """Distortion against the distance from the distortion center: every used node, and the fitted curve."""
        distortion = result.metrics["distortion"]
        nodes = {name: np.array(values) for name, values in result.metadata["nodes"].items()}
        center = np.array(distortion["center_px"])
        actual = np.column_stack([nodes["x_px"], nodes["y_px"]]) - center
        ideal = np.column_stack([nodes["ideal_x_px"], nodes["ideal_y_px"]]) - center
        ideal_radius = np.hypot(ideal[:, 0], ideal[:, 1])
        # close to the center a tiny position error is a large percentage, so those nodes are left out of the plot
        shown = nodes["used"] & (ideal_radius > 0.12 * distortion["radius_unit_px"])
        measured = 100 * ((actual * ideal).sum(axis=1)[shown] / ideal_radius[shown] ** 2 - 1)
        order = np.argsort(nodes["field_height_percent"])

        fig = Figure(figsize=(5.6, 3.6), dpi=110)
        ax = fig.add_subplot(111)
        ax.plot(nodes["field_height_percent"][shown], measured, ".", markersize=4, color="#86b6ef", label="Nodes")
        ax.plot(nodes["field_height_percent"][order], nodes["distortion_percent"][order], color="#1e88e5", linewidth=1.8, label="Fitted curve")
        ax.axhline(0, color="gray", linewidth=0.8)
        ax.set_title("Grid Distortion")
        ax.set_xlabel("Distance from distortion center (% of half diagonal)")
        ax.set_ylabel("Distortion (%)")
        ax.grid(True, alpha=0.3)
        ax.legend(loc="best")
        fig.tight_layout()

        canvas = FigureCanvasAgg(fig)
        canvas.draw()
        return Image.fromarray(np.asarray(canvas.buffer_rgba())).convert("RGB")

    def _show_result_details(self, decision, result: AnalyzerResult) -> str:
        """Build the details text for a grid result: mainly the measurements the output fields leave out."""
        lines = [
            f"Image: {Path(result.image_path).name}",
            f"Chart type: {result.chart_type}",
            f"Router reason: {decision.reason}",
            f"Summary: {result.summary}",
        ]
        if result.success:
            metrics = result.metrics
            distortion, geometry = metrics["distortion"], metrics["geometry"]
            (center_x, center_y), (error_x, error_y) = distortion["center_px"], distortion["center_uncertainty_px"]
            lines += [
                f"Largest distortion at: ({distortion['max_at_px'][0]:.1f}, {distortion['max_at_px'][1]:.1f}) px",
                f"TV distortion: {distortion['tv_vertical_percent']:+.3f} % vertical, {distortion['tv_horizontal_percent']:+.3f} % horizontal",
                f"Distortion center: ({center_x:.1f}, {center_y:.1f}) ± ({error_x:.1f}, {error_y:.1f}) px",
                f"Grid pitch: {metrics['pitch_px']:.3f} px",
                f"Rotation: {metrics['rotation_deg']:.2f}°",
                f"X/Y scale ratio: {geometry['aspect_ratio']:.5f}",
                f"Skew: {geometry['skew_deg']:.3f}°",
                f"Scale change by tilt: {geometry['tilt_scale_change_percent']:.3f} %",
            ]
        if result.warnings:
            lines.append("Warnings:")
            lines.extend(f"- {warning}" for warning in result.warnings)
        if result.error:
            lines.append(f"Error: {result.error}")
        return "\n".join(lines)
