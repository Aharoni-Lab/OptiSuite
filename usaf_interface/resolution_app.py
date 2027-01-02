from __future__ import annotations

import csv
import io
import json
import os
import argparse
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox

from PIL import Image, ImageTk

from usaf_interface.core.results import AnalyzerConfig, AnalyzerResult, ChartType, OverlayItem
from usaf_interface.core.router import TargetRouter
from usaf_interface.core.visualization import render_result_image
from usaf_interface.result_ui import GridResultUI, ResultUI, StarResultUI, UsafResultUI
from usaf_interface.ui_construct import build_ui

try:
    from tkinterdnd2 import TkinterDnD
except ImportError:
    TkinterDnD = None


SUPPORTED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".gif", ".tif", ".tiff"}






class ResolutionApp:
    def __init__(self, root: tk.Tk, usaf_config_path: Path | None = None):
        self.root = root
        self.root.title("Multi-target Resolution App")
        self.root.geometry("1280x840")
        self.root.minsize(900, 600)

        self.selected_items: list[str] = []                     # list of selected image paths
        self.analysis_results: list[dict[str, object]] = []     # contain the results of the analysis for each image and 
                                                                # the reason for the automatic selection of the chart type
                                                                # if not overridden by the user

        self.preview_photo: ImageTk.PhotoImage | None = None   # Tkimage of the preview image for display purpose
        self.current_overlay_image: Image.Image | None = None   # a Pillow Image copy of the preview image for export purpose

        # one result ui per target, targets without their own use the USAF one
        self.result_uis: dict[str, ResultUI] = {
            "usaf": UsafResultUI(self),
            "grid": GridResultUI(self),
            "siemens": StarResultUI(self),
        }
        self.active_result_ui = self.result_uis["usaf"]         # the one that is visible

        self.usaf_config_path_var = tk.StringVar(value=str(usaf_config_path) if usaf_config_path else "")
        self.override_var = tk.StringVar(value="usaf")          # user override variable
        self.threshold_var = tk.DoubleVar(value=0.2)

        # check box options
        self.preview_var = tk.BooleanVar(value=False)
        self.debug_var = tk.BooleanVar(value=False)
        self.model_assist_var = tk.BooleanVar(value=False)
        self.fallback_var = tk.BooleanVar(value=False)
        self.flip_mode_var = tk.StringVar(value="flipped")

        # status fields
        self.status_var = tk.StringVar(value="Add images or folders, then run analysis.")
        self.preview_base_image: Image.Image | None = None   # a Pillow Image copy of the preview image for display purpose
                                                             # will be resized and set to Tkimage for preview photo variable
        self.preview_scale = 1.0
        self.preview_min_scale = 0.1
        self.preview_max_scale = 8.0
        self.preview_zoom_step = 1.08
        self.preview_zoom_var = tk.StringVar(value="100%")

        # creates every widget; the ones used below (self.results_tree, self.preview_canvas, ...) are set there
        build_ui(self)

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Image input handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _handle_drop(self, event) -> None:
        paths = [path.strip("{}") for path in self.root.tk.splitlist(event.data)]
        self._add_items(paths)

    def _choose_images(self) -> None:
        paths = filedialog.askopenfilenames(
            title="Select chart images",
            filetypes=[("Image files", "*.png *.jpg *.jpeg *.bmp *.gif *.tif *.tiff"), ("All files", "*.*")],
        )
        self._add_items(paths)

    def _choose_folder(self) -> None:
        folder = filedialog.askdirectory(title="Select folder with chart images")
        if folder:
            self._add_items([folder])

    def _add_items(self, paths: list[str] | tuple[str, ...]) -> None:
        added = 0
        for raw_path in paths:
            path = Path(raw_path).expanduser()
            if not path.exists():
                continue
            if path.is_dir() or path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                resolved = str(path.resolve())
                if resolved not in self.selected_items:
                    self.selected_items.append(resolved)
                    added += 1
        self._refresh_input_list()
        self.status_var.set(f"Added {added} item(s)." if added else "No new valid files or folders were added.")

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Input listbox handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _refresh_input_list(self) -> None:
        self.input_listbox.delete(0, tk.END)
        for item in self.selected_items:
            self.input_listbox.insert(tk.END, item)

    def _clear_inputs(self) -> None:
        """
        Clear all inputs and reset the UI to the initial state.
        """
        self.selected_items.clear()
        self.analysis_results.clear()
        self._refresh_input_list()
        for row in self.results_tree.get_children():
            self.results_tree.delete(row)
        self._set_details("")
        self.preview_canvas.delete("all")
        self.preview_canvas.configure(scrollregion=(0, 0, 0, 0))
        self.preview_base_image = None
        self.current_overlay_image = None
        for result_ui in self.result_uis.values():
            result_ui.clear_result_ui()
        self._show_target_ui("usaf")
        self.preview_zoom_var.set("100%")
        self.status_var.set("Inputs cleared.")

    def _collect_image_paths(self) -> list[str]:
        """
        convert a list of paths into a list of individual image paths
        """
        collected: list[str] = []
        for item in self.selected_items:
            path = Path(item)
            if path.is_file() and path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                collected.append(str(path))
            elif path.is_dir():
                for root_dir, _dirs, filenames in os.walk(path):
                    for filename in filenames:
                        file_path = Path(root_dir) / filename
                        if file_path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                            collected.append(str(file_path))
        return sorted(dict.fromkeys(collected))

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Router building and analysis functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _build_router(self) -> TargetRouter:
        return TargetRouter(
            AnalyzerConfig(
                contrast_threshold=float(self.threshold_var.get()),
                show_preview=self.preview_var.get(),
                debug_mode=self.debug_var.get(),
                use_detection_fallback=self.fallback_var.get(),
                allow_model_assist=self.model_assist_var.get(),
                flip_mode=self.flip_mode_var.get(),
                config_file_path=Path(self.usaf_config_path_var.get()) if self.usaf_config_path_var != "" else None,
            )
        )

    def _run_analysis(self, auto_mode: bool = False) -> None:
        image_paths = self._collect_image_paths()
        if not image_paths:
            messagebox.showinfo("No images", "Add one or more image files or folders before running.")
            return

        self.analysis_results.clear()
        for row in self.results_tree.get_children():
            self.results_tree.delete(row)

        router = self._build_router()
        # override the chart type in router if the user has selected a different chart type
        override = self.override_var.get()
        if auto_mode:
            override = "auto"
        self.run_button.configure(state="disabled")
        self.status_var.set("Running analysis...")
        self.root.update_idletasks()

        success_count = 0
        try:
            for image_path in image_paths:
                decision, result = router.analyze_image(image_path, override_chart_type=override)
                self.analysis_results.append({"decision": decision, "result": result})
                if result.success:
                    success_count += 1
                self._insert_result_row(result)
        finally:
            self.run_button.configure(state="normal")

        self.status_var.set(f"Finished. {success_count} of {len(image_paths)} image(s) analyzed successfully.")
        if self.analysis_results:
            first_id = self.results_tree.get_children()[0]
            self.results_tree.selection_set(first_id)
            self._on_result_selected()

    def _insert_result_row(self, result: AnalyzerResult) -> None:
        """
        insert a new row into the results tree with the given result
        for future selection and display of the result
        """
        row_id = str(len(self.analysis_results) - 1)
        self.results_tree.insert(
            "",
            "end",
            iid=row_id,
            values=(
                Path(result.image_path).name,
                result.chart_type,
                result.reading.value,
                f"{result.confidence:.2f}",
                "ok" if result.success else "error",
            ),
        )

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Result selection handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _on_result_selected(self, _event=None) -> None:
        """
        assemble the result and display it in the preview canvas and the output fields
        """
        selection = self.results_tree.selection()
        if not selection:
            return
        index = int(selection[0])
        payload = self.analysis_results[index]

        decision = payload["decision"]
        result: AnalyzerResult = payload["result"]

        self._show_target_ui(result.chart_type)
        self._show_result_preview(result)
        self._set_details(self.active_result_ui._show_result_details(decision, result))
        self.active_result_ui.update_result_ui(result)

    def _show_target_ui(self, chart_type: ChartType) -> None:
        """
        show the result ui of the given target and hide the other one
        targets without their own ui use the USAF one
        """
        self.active_result_ui.hide_result_ui()
        self.active_result_ui = self.result_uis.get(chart_type, self.result_uis["usaf"])
        self.active_result_ui.show_result_ui()

    def _show_result_preview(
        self,
        result: AnalyzerResult,
        extra_overlay_items: list[OverlayItem] | None = None,
        preserve_view: bool = False,
    ) -> None:
        image = render_result_image(result, extra_overlay_items=extra_overlay_items)
        self._set_preview_image(image, preserve_view=preserve_view)

    def _set_preview_image(self, image: Image.Image, preserve_view: bool = False) -> None:
        previous_x = self.preview_canvas.xview()[0] if preserve_view and self.preview_base_image is not None else 0.0
        previous_y = self.preview_canvas.yview()[0] if preserve_view and self.preview_base_image is not None else 0.0
        previous_scale = self.preview_scale if preserve_view and self.preview_base_image is not None else None

        self.current_overlay_image = image.copy()
        self.preview_base_image = image
        self.preview_canvas.update_idletasks()
        canvas_width = max(self.preview_canvas.winfo_width(), 1)
        canvas_height = max(self.preview_canvas.winfo_height(), 1)
        self.preview_min_scale = min(canvas_width / image.width, canvas_height / image.height)
        self.preview_min_scale = max(self.preview_min_scale, 0.05)
        if previous_scale is None:
            self.preview_scale = self.preview_min_scale
            self._render_preview()
        else:
            self.preview_scale = min(max(previous_scale, self.preview_min_scale), self.preview_max_scale)
            self._render_preview(scroll_fraction=(previous_x, previous_y))

    # -------------------------------------------------------------------------------------------------------------------------------------
    # Preview canvas handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _render_preview(
        self,
        anchor_image_point: tuple[float, float] | None = None,
        anchor_canvas_point: tuple[float, float] | None = None,
        scroll_fraction: tuple[float, float] | None = None,
    ) -> None:
        if self.preview_base_image is None:
            return

        width = max(1, int(round(self.preview_base_image.width * self.preview_scale)))
        height = max(1, int(round(self.preview_base_image.height * self.preview_scale)))
        display_image = self.preview_base_image.resize((width, height), Image.Resampling.LANCZOS)
        self.preview_photo = ImageTk.PhotoImage(display_image)

        self.preview_canvas.delete("all")
        self.preview_canvas.create_image(0, 0, image=self.preview_photo, anchor="nw")
        self.preview_canvas.configure(scrollregion=(0, 0, width, height))
        self.preview_canvas.update_idletasks()
        self.preview_zoom_var.set(f"Zoom: {self.preview_scale * 100:.0f}%")

        if anchor_image_point is None or anchor_canvas_point is None:
            if scroll_fraction is not None:
                self.preview_canvas.xview_moveto(min(max(scroll_fraction[0], 0.0), 1.0))
                self.preview_canvas.yview_moveto(min(max(scroll_fraction[1], 0.0), 1.0))
            else:
                self.preview_canvas.xview_moveto(0.0)
                self.preview_canvas.yview_moveto(0.0)
            return

        canvas_width = max(self.preview_canvas.winfo_width(), 1)
        canvas_height = max(self.preview_canvas.winfo_height(), 1)
        target_x = anchor_image_point[0] * self.preview_scale
        target_y = anchor_image_point[1] * self.preview_scale
        left = target_x - anchor_canvas_point[0]
        top = target_y - anchor_canvas_point[1]
        max_left = max(0.0, width - canvas_width)
        max_top = max(0.0, height - canvas_height)
        left = min(max(left, 0.0), max_left)
        top = min(max(top, 0.0), max_top)

        if width > canvas_width:
            self.preview_canvas.xview_moveto(min(max(left / width, 0.0), 1.0))
        else:
            self.preview_canvas.xview_moveto(0.0)
        if height > canvas_height:
            self.preview_canvas.yview_moveto(min(max(top / height, 0.0), 1.0))
        else:
            self.preview_canvas.yview_moveto(0.0)

    def _on_preview_canvas_configure(self, _event=None) -> None:
        if self.preview_base_image is not None and self.preview_scale <= self.preview_min_scale + 1e-6:
            self._set_preview_image(self.preview_base_image)

    def _on_preview_mousewheel(self, event) -> None:
        if self.preview_base_image is None:
            return

        ctrl_pressed = bool(getattr(event, "state", 0) & 0x0004)
        if not ctrl_pressed:
            if getattr(event, "delta", 0):
                self.preview_canvas.yview_scroll(-1 if event.delta > 0 else 1, "units")
            elif getattr(event, "num", None) == 4:
                self.preview_canvas.yview_scroll(-1, "units")
            elif getattr(event, "num", None) == 5:
                self.preview_canvas.yview_scroll(1, "units")
            return

        if getattr(event, "delta", 0):
            wheel_steps = event.delta / 120.0
        elif getattr(event, "num", None) == 4:
            wheel_steps = 1.0
        elif getattr(event, "num", None) == 5:
            wheel_steps = -1.0
        else:
            return

        factor = self.preview_zoom_step ** wheel_steps
        new_scale = min(max(self.preview_scale * factor, self.preview_min_scale), self.preview_max_scale)
        if abs(new_scale - self.preview_scale) < 1e-9:
            return

        pointer_x = self.preview_canvas.winfo_pointerx() - self.preview_canvas.winfo_rootx()
        pointer_y = self.preview_canvas.winfo_pointery() - self.preview_canvas.winfo_rooty()
        pointer_x = min(max(pointer_x, 0), max(self.preview_canvas.winfo_width() - 1, 0))
        pointer_y = min(max(pointer_y, 0), max(self.preview_canvas.winfo_height() - 1, 0))

        image_x = self.preview_canvas.canvasx(pointer_x) / self.preview_scale
        image_y = self.preview_canvas.canvasy(pointer_y) / self.preview_scale
        self.preview_scale = new_scale
        self._render_preview(anchor_image_point=(image_x, image_y), anchor_canvas_point=(pointer_x, pointer_y))

    def _reset_preview_zoom(self) -> None:
        if self.preview_base_image is None:
            return
        self.preview_scale = self.preview_min_scale
        self._render_preview()

    def _on_preview_pan_start(self, event) -> None:
        self.preview_canvas.scan_mark(event.x, event.y)

    def _on_preview_pan_move(self, event) -> None:
        self.preview_canvas.scan_dragto(event.x, event.y, gain=1)


    # -------------------------------------------------------------------------------------------------------------------------------------
    # export handling functions and details handling functions
    # -------------------------------------------------------------------------------------------------------------------------------------

    def _export_image_asset(self, image: Image.Image | None, title: str) -> None:
        """
        export the image asset to a file
        """
        if image is None:
            messagebox.showinfo("Nothing to export", f"There is no {title.lower()} available yet.")
            return

        path = filedialog.asksaveasfilename(
            title=title,
            defaultextension=".png",
            filetypes=[
                ("PNG image", "*.png"),
                ("TIFF image", "*.tif *.tiff"),
                ("JPEG image", "*.jpg *.jpeg"),
                ("Bitmap image", "*.bmp"),
            ],
        )
        if not path:
            return

        save_path = Path(path)
        format_map = {
            ".png": "PNG",
            ".tif": "TIFF",
            ".tiff": "TIFF",
            ".jpg": "JPEG",
            ".jpeg": "JPEG",
            ".bmp": "BMP",
        }
        image_format = format_map.get(save_path.suffix.lower())
        if image_format is None:
            image.save(save_path)
        else:
            image.save(save_path, format=image_format)
        self.status_var.set(f"Exported {title.lower()} to {save_path}")

    def _export_overlay_preview(self) -> None:
        self._export_image_asset(self.current_overlay_image, "Export Overlay Preview")

    def _export_plot_image(self) -> None:
        self._export_image_asset(self.active_result_ui.current_plot_image, "Export Plot")

    def _set_details(self, text: str) -> None:
        """
        set the details text in the details text widget
        """
        self.details_text.configure(state="normal")
        self.details_text.delete("1.0", tk.END)
        self.details_text.insert(tk.END, text)
        self.details_text.configure(state="disabled")


    def _export_json(self) -> None:
        if not self.analysis_results:
            messagebox.showinfo("No results", "Run at least one analysis before exporting.")
            return
        path = filedialog.asksaveasfilename(title="Export JSON", defaultextension=".json", filetypes=[("JSON files", "*.json")])
        if not path:
            return
        payload = [
            {
                "decision": {
                    "chart_type": item["decision"].chart_type,
                    "confidence": item["decision"].confidence,
                    "reason": item["decision"].reason,
                    "candidates": item["decision"].candidates,
                },
                "result": item["result"].to_dict(),
            }
            for item in self.analysis_results
        ]
        Path(path).write_text(json.dumps(payload, indent=2), encoding="utf-8")
        self.status_var.set(f"Exported JSON to {path}")

    def _export_csv(self) -> None:
        if not self.analysis_results:
            messagebox.showinfo("No results", "Run at least one analysis before exporting.")
            return
        path = filedialog.asksaveasfilename(title="Export CSV", defaultextension=".csv", filetypes=[("CSV files", "*.csv")])
        if not path:
            return
        with Path(path).open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(
                handle,
                fieldnames=[
                    "image_name",
                    "chart_type",
                    "group",
                    "element",
                    "resolution_lp_mm",
                    "resolution_mm",
                    "reading",
                    "reading_unit",
                    "confidence",
                    "success",
                    "summary",
                    "error",
                ],
            )
            writer.writeheader()
            for item in self.analysis_results:
                result: AnalyzerResult = item["result"]
                details = result.reading.details
                writer.writerow(
                    {
                        "image_name": Path(result.image_path).name,
                        "chart_type": result.chart_type,
                        "group": details.get("group", ""),
                        "element": details.get("element", ""),
                        "resolution_lp_mm": details.get("resolution_lp_mm", ""),
                        "resolution_mm": details.get("resolution_mm", ""),
                        "reading": result.reading.value,
                        "reading_unit": result.reading.unit,
                        "confidence": f"{result.confidence:.2f}",
                        "success": result.success,
                        "summary": result.summary,
                        "error": result.error or "",
                    }
                )
        self.status_var.set(f"Exported CSV to {path}")

















def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("image_paths", nargs="*")
    parser.add_argument("--no-ui", action="store_true")
    parser.add_argument("--usaf-config-path", type=Path, default=None)
    args = parser.parse_args()

    if args.no_ui and not args.image_paths:
        return

    root_class = TkinterDnD.Tk if TkinterDnD is not None else tk.Tk
    root = root_class()
    if args.no_ui:
        root.withdraw()

    app = ResolutionApp(root, args.usaf_config_path)
    if args.image_paths:
        if args.no_ui:
            app._add_items(args.image_paths)
            app._run_analysis()
            root.destroy()
            return
        root.after(0, lambda: (app._add_items(args.image_paths), app._run_analysis(auto_mode=True)))
    root.mainloop()


if __name__ == "__main__":
    main()

