"""USAF part of the "Output Data And Plot" panel: the group/element output, the cross section plot and the details text."""
from __future__ import annotations

import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk

import cv2
import numpy as np
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from PIL import Image, ImageTk

from usaf_interface.core.results import AnalyzerResult, OverlayItem
from usaf_interface.result_ui.base import ResultUI

VERTICAL_PROFILE_COLOR_HEX = "#d81b60"
HORIZONTAL_PROFILE_COLOR_HEX = "#1e88e5"
# OpenCV draws on BGR images before they are converted to RGB for Tk/PIL display.
VERTICAL_PROFILE_COLOR_BGR = (96, 27, 216)
HORIZONTAL_PROFILE_COLOR_BGR = (229, 136, 30)


class UsafResultUI(ResultUI):
    """Also used for the targets without their own ui."""

    def __init__(self, app):
        super().__init__(app)
        self.plot_photo: ImageTk.PhotoImage | None = None       # Tkimage of the scanline plot for display purpose

        # output fields
        self.output_group_var = tk.StringVar(value="n/a")
        self.output_element_var = tk.StringVar(value="n/a")
        self.output_lp_mm_var = tk.StringVar(value="n/a")
        self.output_mm_var = tk.StringVar(value="n/a")

        # scanline plot fields
        self.plot_group_var = tk.IntVar(value=2)                      # spin box value for the group
        self.plot_element_var = tk.IntVar(value=1)                      # spin box value for the element
        # subtitle just below the group and element spin box
        self.plot_info_var = tk.StringVar(value="Select a USAF result, then choose a group and element to plot.")

    def build_result_ui(self, details_frame) -> None:
        # row 0 to 2 of the details frame
        self.frames = (
            self._build_usaf_output_frame(details_frame),
            self._build_usaf_plot_frame(details_frame),
            self._build_usaf_plot_image_frame(details_frame),
        )

    def update_result_ui(self, result: AnalyzerResult) -> None:
        self._set_output_fields(result)
        self._set_default_plot_selection(result)
        self._auto_update_output_plot(result)

    def clear_result_ui(self) -> None:
        self._set_output_fields(None)
        self.plot_label.configure(image="", text="")
        self.plot_photo = None
        self.current_plot_image = None
        self.plot_info_var.set("Select a USAF result, then choose a group and element to plot.")

    def _build_usaf_output_frame(self, details_frame) -> ttk.LabelFrame:
        # create the output frame as a label sub frame in the details frame
        output_frame = ttk.LabelFrame(details_frame, text="Output Data", padding=8)
        # let output frame fill the details frame width and at row 0 col 0
        output_frame.grid(row=0, column=0, sticky="ew")
        # keep the column 0 default width of the content
        # keep the column 1 fill the output frame width to align the output data labels
        output_frame.columnconfigure(1, weight=1)
        # keep the all row default height of the content

        # add output data labels in the output frame
        ttk.Label(output_frame, text="Group #").grid(row=0, column=0, sticky="w")
        ttk.Label(output_frame, textvariable=self.output_group_var).grid(row=0, column=1, sticky="w", padx=(8, 0))
        ttk.Label(output_frame, text="Element #").grid(row=1, column=0, sticky="w")
        ttk.Label(output_frame, textvariable=self.output_element_var).grid(row=1, column=1, sticky="w", padx=(8, 0))
        ttk.Label(output_frame, text="Resolution (lp/mm)").grid(row=2, column=0, sticky="w")
        ttk.Label(output_frame, textvariable=self.output_lp_mm_var).grid(row=2, column=1, sticky="w", padx=(8, 0))
        ttk.Label(output_frame, text="Resolution (mm)").grid(row=3, column=0, sticky="w")
        ttk.Label(output_frame, textvariable=self.output_mm_var).grid(row=3, column=1, sticky="w", padx=(8, 0))
        return output_frame

    def _build_usaf_plot_frame(self, details_frame) -> ttk.LabelFrame:
        # create the plot frame as a label sub frame in the details frame
        plot_frame = ttk.LabelFrame(details_frame, text="Cross Section Plot", padding=8)
        plot_frame.grid(row=1, column=0, sticky="ew", pady=(10, 0))
        # keep the column 5 fill the rest of the plot frame width, other column are default width
        plot_frame.columnconfigure(5, weight=1)
        # keep the row 0 default height of the content
        # keep the row 1 default height of the content

        # add plot frame labels and spinboxes
        ttk.Label(plot_frame, text="Group #").grid(row=0, column=0, sticky="w")
        self.group_spinbox = ttk.Spinbox(plot_frame, from_=1, to=10, width=6, textvariable=self.plot_group_var)
        self.group_spinbox.grid(row=0, column=1, sticky="w", padx=(6, 12))
        ttk.Label(plot_frame, text="Element #").grid(row=0, column=2, sticky="w")
        self.element_spinbox = ttk.Spinbox(plot_frame, from_=1, to=6, width=6, textvariable=self.plot_element_var)
        self.element_spinbox.grid(row=0, column=3, sticky="w", padx=(6, 12))
        self.plot_button = ttk.Button(plot_frame, text="Plot Selected Group/Element", command=self._plot_selected_group_element)
        self.plot_button.grid(row=0, column=4, sticky="w")
        ttk.Button(plot_frame, text="Export Plot", command=self.app._export_plot_image).grid(row=0, column=5, sticky="w", padx=(8, 0))
        ttk.Label(plot_frame, textvariable=self.plot_info_var).grid(row=1, column=0, columnspan=7, sticky="w", pady=(8, 0))
        return plot_frame

    def _build_usaf_plot_image_frame(self, details_frame) -> ttk.Frame:
        # create the plot image frame as a sub frame in the details frame
        plot_image_frame = ttk.Frame(details_frame)
        plot_image_frame.grid(row=2, column=0, sticky="nsew", pady=(10, 0))
        # keep the column 0 row 0 fill the plot image frame width and height
        plot_image_frame.columnconfigure(0, weight=1)
        plot_image_frame.rowconfigure(0, weight=1)
        # create the plot label as a label in the plot image frame
        self.plot_label = ttk.Label(plot_image_frame, anchor="center") # ui element for displaying the scanline plot image
        self.plot_label.grid(row=0, column=0, sticky="nsew")
        return plot_image_frame

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Result Output fields handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _set_output_fields(self, result: AnalyzerResult | None) -> None:
        if result is None or result.chart_type != "usaf" or not result.success:
            self.output_group_var.set("-")
            self.output_element_var.set("-")
            self.output_lp_mm_var.set("-")
            self.output_mm_var.set("-")
            return

        details = result.reading.details
        self.output_group_var.set(str(details.get("group", "n/a")))
        self.output_element_var.set(str(details.get("element", "n/a")))
        lp_mm = details.get("resolution_lp_mm")
        mm_value = details.get("resolution_mm")
        self.output_lp_mm_var.set(f"{lp_mm:.4f}" if isinstance(lp_mm, (int, float)) else "n/a")
        self.output_mm_var.set(f"{mm_value:.6f}" if isinstance(mm_value, (int, float)) else "n/a")

    def _set_default_plot_selection(self, result: AnalyzerResult) -> None:
        """
        Set the default scanline plot selection for the given USAF result.
        determine default value in the spin box for the group and element
        """
        if result.chart_type == "usaf" and result.success:
            details = result.reading.details
            group = details.get("group")
            element = details.get("element")
            if isinstance(group, int):
                self.plot_group_var.set(group)
            if isinstance(element, int):
                self.plot_element_var.set(element)
            self.plot_info_var.set("USAF result selected. Showing the best detected group/element plot.")
        else:
            self.plot_info_var.set("Cross-section plotting is currently available for USAF results only.")

    def _selected_payload(self):
        """
        quick helper function for retrieving result from analysis result based on the selection in result tree
        """
        selection = self.app.results_tree.selection()
        if not selection:
            return None
        return self.app.analysis_results[int(selection[0])]

    # -------------------------------------------------------------------------------------------------------------------------------------
    # scanline plot handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _auto_update_output_plot(self, result: AnalyzerResult) -> None:
        """
        update the scanline plot based on the selected result
        also change the value in the spin box for the group and element
        """
        if result.chart_type != "usaf" or not result.success:
            self.plot_label.configure(image="", text="Plot available for USAF results only.")
            self.plot_photo = None
            self.current_plot_image = None
            return

        group = result.reading.details.get("group")
        element = result.reading.details.get("element")

        # set the value in the spin box for the group and element
        if isinstance(group, int):
            self.plot_group_var.set(group)
        if isinstance(element, int):
            self.plot_element_var.set(element)

        self._plot_result_group_element(result, int(self.plot_group_var.get()), int(self.plot_element_var.get()), notify=False)

    def _plot_selected_group_element(self) -> None:
        payload = self._selected_payload()
        if payload is None:
            messagebox.showinfo("No result selected", "Select a result row before plotting a group and element.")
            return

        result: AnalyzerResult = payload["result"]
        if result.chart_type != "usaf":
            messagebox.showinfo("Unsupported chart type", "Group/element cross-section plotting is currently available for USAF results only.")
            return

        group = int(self.plot_group_var.get())
        element = int(self.plot_element_var.get())
        self._plot_result_group_element(result, group, element, notify=True)

    def _plot_result_group_element(self, result: AnalyzerResult, group: int, element: int, notify: bool) -> None:
        scanlines = result.metadata.get("scanlines", {})
        key = f"{group}:{element}"
        if key not in scanlines:
            if notify:
                messagebox.showinfo("Group/element unavailable", f"No scanline was available for group {group}, element {element}.")
            self.plot_label.configure(image="", text=f"No cross-section available for G{group} E{element}.")
            self.plot_photo = None
            self.current_plot_image = None
            self.plot_info_var.set(f"No cross-section available for G{group} E{element}.")
            return

        line_data = scanlines[key]
        normalized_gray = self._load_normalized_gray(result)
        plot_line_data = self._build_plot_line_data(line_data, normalized_gray.shape)
        plot_image_full = self._build_cross_section_plot_image(normalized_gray, plot_line_data, group, element)
        self.current_plot_image = plot_image_full.copy()
        plot_image = plot_image_full.copy()
        plot_image.thumbnail((520, 300))
        self.plot_photo = ImageTk.PhotoImage(plot_image)
        self.plot_label.configure(image=self.plot_photo, text="")

        lp_mm = line_data.get("lp_per_mm")
        mm_value = line_data.get("resolution_mm")
        self.plot_info_var.set(
            f"Plotting G{group} E{element} | {lp_mm:.4f} lp/mm | {mm_value:.6f} mm"
        )
        # adding overlay for display the extension of the line
        extra_overlay_items = [
            OverlayItem(
                kind="line",
                points=[tuple(plot_line_data["vertical"]["pt_a"]), tuple(plot_line_data["vertical"]["pt_b"])],
                color=VERTICAL_PROFILE_COLOR_BGR,
                thickness=1,
            ),
            OverlayItem(
                kind="line",
                points=[tuple(plot_line_data["horizontal"]["pt_a"]), tuple(plot_line_data["horizontal"]["pt_b"])],
                color=HORIZONTAL_PROFILE_COLOR_BGR,
                thickness=1,
            ),
        ]

        self.app._show_result_preview(result, extra_overlay_items=extra_overlay_items, preserve_view=True)

    def _load_normalized_gray(self, result: AnalyzerResult) -> np.ndarray:
        image = cv2.imread(str(result.image_path), cv2.IMREAD_UNCHANGED)
        if image is None:
            raise FileNotFoundError(f"Could not read image: {result.image_path}")

        if image.ndim == 2:
            gray = image
        elif image.ndim == 3:
            channel_count = image.shape[2]
            if channel_count == 1:
                gray = image[:, :, 0]
            elif channel_count == 3:
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            elif channel_count == 4:
                gray = cv2.cvtColor(image, cv2.COLOR_BGRA2GRAY)
            else:
                gray = image[:, :, 0]
        else:
            raise ValueError(f"Unsupported image shape for grayscale conversion: {image.shape}")

        brightest = float(np.max(gray))
        if brightest <= 0:
            return gray.astype(np.float32)
        return gray.astype(np.float32) / brightest

    def _sample_line_profile(self, gray_image: np.ndarray, pt_a: list[int], pt_b: list[int], sample_count: int = 320) -> tuple[np.ndarray, np.ndarray]:
        xs = np.linspace(pt_a[0], pt_b[0], sample_count, dtype=np.float32)
        ys = np.linspace(pt_a[1], pt_b[1], sample_count, dtype=np.float32)
        samples = cv2.remap(
            gray_image,
            xs.reshape(1, -1),
            ys.reshape(1, -1),
            interpolation=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REFLECT,
        ).reshape(-1)
        distance = np.linspace(0.0, float(np.hypot(pt_b[0] - pt_a[0], pt_b[1] - pt_a[1])), sample_count)
        return distance, samples

    def _plot_seed_points(self, orientation_data: dict) -> tuple[list[int], list[int]]:
        """
        retrieve the scanline points with an accessor and fallback
        """
        pt_a = orientation_data.get("plot_pt_a", orientation_data["pt_a"])
        pt_b = orientation_data.get("plot_pt_b", orientation_data["pt_b"])
        return list(pt_a), list(pt_b)

    def _extend_line(self, pt_a: list[int], pt_b: list[int], image_shape: tuple[int, ...], factor: float = 5.0, min_half_length: float = 12.0) -> tuple[list[int], list[int]]:
        point_a = np.array(pt_a, dtype=np.float32)
        point_b = np.array(pt_b, dtype=np.float32)
        delta = point_b - point_a
        length = float(np.linalg.norm(delta))
        if length < 1e-6:
            return pt_a, pt_b

        unit = delta / length
        midpoint = (point_a + point_b) / 2.0
        target_half_length = max((length * factor) / 2.0, min_half_length)

        if len(image_shape) < 2:
            return pt_a, pt_b
        height, width = image_shape[:2]
        max_distance = target_half_length
        for axis, limit in ((0, width - 1), (1, height - 1)):
            component = float(unit[axis])
            if abs(component) < 1e-6:
                continue
            distance_to_min = (0.0 - midpoint[axis]) / component
            distance_to_max = (limit - midpoint[axis]) / component
            positive_candidates = [value for value in (distance_to_min, distance_to_max) if value >= 0.0]
            negative_candidates = [-value for value in (distance_to_min, distance_to_max) if value <= 0.0]
            if positive_candidates:
                max_distance = min(max_distance, min(positive_candidates))
            if negative_candidates:
                max_distance = min(max_distance, min(negative_candidates))

        half_length = max(length / 2.0, max_distance)
        extended_a = midpoint - unit * half_length
        extended_b = midpoint + unit * half_length
        return [int(round(extended_a[0])), int(round(extended_a[1]))], [int(round(extended_b[0])), int(round(extended_b[1]))]

    def _build_plot_line_data(self, line_data: dict, image_shape: tuple[int, ...]) -> dict:
        """
        perform line extension on the line data to ensure the line is long enough for the plot
        """
        plot_line_data = dict(line_data)
        plot_vertical = dict(line_data["vertical"])
        plot_horizontal = dict(line_data["horizontal"])
        vertical_pt_a, vertical_pt_b = self._plot_seed_points(plot_vertical)
        horizontal_pt_a, horizontal_pt_b = self._plot_seed_points(plot_horizontal)
        plot_vertical["pt_a"], plot_vertical["pt_b"] = self._extend_line(
            vertical_pt_a,
            vertical_pt_b,
            image_shape,
            factor=1.5,
            min_half_length=1.0,
        )
        plot_horizontal["pt_a"], plot_horizontal["pt_b"] = self._extend_line(
            horizontal_pt_a,
            horizontal_pt_b,
            image_shape,
            factor=1.5,
            min_half_length=1.0,
        )
        plot_line_data["vertical"] = plot_vertical
        plot_line_data["horizontal"] = plot_horizontal
        return plot_line_data

    def _build_cross_section_plot_image(self, normalized_gray: np.ndarray, line_data: dict, group: int, element: int) -> Image.Image:
        fig = Figure(figsize=(5.6, 3.6), dpi=110)
        ax = fig.add_subplot(111)

        for orientation, color in (
            ("vertical", VERTICAL_PROFILE_COLOR_HEX),
            ("horizontal", HORIZONTAL_PROFILE_COLOR_HEX),
        ):
            pt_a = line_data[orientation]["pt_a"]
            pt_b = line_data[orientation]["pt_b"]
            line_length = float(np.hypot(pt_b[0] - pt_a[0], pt_b[1] - pt_a[1]))
            sample_count = max(320, int(line_length * 3))
            distance, samples = self._sample_line_profile(
                normalized_gray,
                pt_a,
                pt_b,
                sample_count=sample_count,
            )
            ax.plot(distance, samples, label=f"{orientation.title()} cross section", color=color, linewidth=1.8)

        ax.set_title(f"USAF Cross Section: Group {group}, Element {element}")
        ax.set_xlabel("Distance (pixels)")
        ax.set_ylabel("Normalized intensity")
        ax.set_ylim(0.0, 1.05)
        ax.grid(True, alpha=0.3)
        ax.legend(loc="best")
        fig.tight_layout()

        canvas = FigureCanvasAgg(fig)
        canvas.draw()
        buffer, (width, height) = canvas.print_to_buffer()
        image = Image.frombuffer("RGBA", (width, height), buffer, "raw", "RGBA", 0, 1).convert("RGB")
        return image

    # -------------------------------------------------------------------------------------------------------------------------------------
    # details handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _show_result_details(self, decision, result: AnalyzerResult) -> str:
        """
        building the details text for the result
        """

        lines = [
            f"Image: {Path(result.image_path).name}",
            f"Chart type: {result.chart_type}",
            f"Router reason: {decision.reason}",
            f"Reading: {result.reading.value} {result.reading.unit}".strip(),
            f"Threshold: {result.reading.threshold:.0%}",
            f"Confidence: {result.confidence:.2f}",
            f"Summary: {result.summary}",
        ]
        if result.chart_type == "usaf":
            flip_mode = result.reading.details.get("flip_mode")
            flipped_target = result.reading.details.get("flipped_target")
            if flip_mode is not None:
                lines.append(f"Flip mode: {flip_mode}")
            if flipped_target is not None:
                lines.append(f"Detected flipped target: {flipped_target}")
        if result.warnings:
            lines.append("Warnings:")
            lines.extend(f"- {warning}" for warning in result.warnings)
        if result.error:
            lines.append(f"Error: {result.error}")
        if result.contrast_curve:
            lines.append("")
            lines.append("Contrast curve:")
            for sample in result.contrast_curve[:30]:
                freq_text = f"{sample.frequency:.4f}" if sample.frequency is not None else "n/a"
                contrast_text = f"{sample.contrast:.3f}" if sample.contrast is not None else "n/a"
                lines.append(f"- {sample.label}: freq={freq_text}, contrast={contrast_text}, pass={sample.threshold_passed}")

        return "\n".join(lines)
