"""Left side of the window: the inputs, the settings and the action buttons, in a scrollable panel."""
from __future__ import annotations

import tkinter as tk
from tkinter import ttk

from usaf_interface.core.router import SUPPORTED_CHART_TYPES

try:
    from tkinterdnd2 import DND_FILES
except ImportError:
    DND_FILES = None


def build_left_panel(app, container) -> None:
    left_panel = build_scrollable_panel(container)
    build_input_frame(app, left_panel)
    build_settings_frame(app, left_panel)
    build_action_frame(app, left_panel)


def build_scrollable_panel(container) -> ttk.Frame:
    """Returns left_panel, the frame the controls go into: container->left_panel_container->left_canvas->left_panel"""
    # Create a sub frame for col 0
    left_panel_container = ttk.Frame(container)
    left_panel_container.grid(row=1, column=0, rowspan=2, sticky="nsew", padx=(0, 12))
    left_panel_container.columnconfigure(0, weight=1)           # the canvas takes the width the scrollbar leaves
    left_panel_container.rowconfigure(0, weight=1)              # 1 weight because only one row in it

    # Create scrollable canvas for col 0
    left_canvas = tk.Canvas(left_panel_container, highlightthickness=0, bg="#f0f0f0")
    left_scrollbar = ttk.Scrollbar(left_panel_container, orient="vertical", command=left_canvas.yview)
    left_canvas.configure(yscrollcommand=left_scrollbar.set)
    # arrange the canvas and scrollbar in the left_panel_container
    # +---------------------------------------------------------------+
    # | left_canvas (row 0, col 0)  |  left_scrollbar (row 0, col 1)  |
    # +---------------------------------------------------------------+
    left_canvas.grid(row=0, column=0, sticky="nsew")
    left_scrollbar.grid(row=0, column=1, sticky="ns")

    # Frame inside canvas for content
    left_panel = ttk.Frame(left_canvas)
    left_canvas_window = left_canvas.create_window(0, 0, window=left_panel, anchor="nw")
    # the column 0 fill the left_panel width
    left_panel.columnconfigure(0, weight=1)
    # the row 0 can be the default height of the content

    # Bind mousewheel events for scrolling
    def _on_mousewheel(event):
        left_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")

    def _on_linux_scroll(event):
        if event.num == 5:
            left_canvas.yview_scroll(1, "units")
        elif event.num == 4:
            left_canvas.yview_scroll(-1, "units")

    left_canvas.bind_all("<MouseWheel>", _on_mousewheel)
    left_canvas.bind_all("<Button-4>", _on_linux_scroll)
    left_canvas.bind_all("<Button-5>", _on_linux_scroll)

    # Update scroll region after left_panel and left_canvas is added or resized
    def _update_scroll_region(event=None):
        left_canvas.configure(scrollregion=left_canvas.bbox("all"))
        # Make the inner frame match canvas width for proper display
        canvas_width = left_canvas.winfo_width()
        if canvas_width > 1:
            left_canvas.itemconfig(left_canvas_window, width=canvas_width)

    left_panel.bind("<Configure>", _update_scroll_region)
    left_canvas.bind("<Configure>", _update_scroll_region)
    return left_panel


# -------------------------------------------------------------------------------------------------------------------------------------
# Inputs
# -------------------------------------------------------------------------------------------------------------------------------------

def build_input_frame(app, left_panel) -> None:
    # create the input frame as a label sub frame in the left_panel
    input_frame = ttk.LabelFrame(left_panel, text="Inputs", padding=10)
    input_frame.grid(row=0, column=0, sticky="nsew")
    # keep the column 0 fill the input frame width
    input_frame.columnconfigure(0, weight=1)
    # keep the row 1 default height of the content

    build_drop_label(app, input_frame)
    build_input_list(app, input_frame)
    build_input_controls(app, input_frame)


def build_drop_label(app, input_frame) -> None:
    drop_text = "DROP IMAGES OR FOLDERS HERE\n\nDrag and drop files or folders into this box\nor click here to choose images."
    if DND_FILES is None:
        drop_text += "\n\nDrag and drop is unavailable because tkinterdnd2 is not installed."
    # create the drop label as a label in the input frame
    app.drop_label = tk.Label(
        input_frame,
        text=drop_text,
        anchor="center",
        justify="center",
        relief="solid",
        borderwidth=2,
        background="#1f3550",
        foreground="#ffffff",
        activebackground="#274264",
        activeforeground="#ffffff",
        padx=24,
        pady=28,
        font=("Segoe UI", 10, "bold"),
        cursor="hand2",
    )
    app.drop_label.grid(row=0, column=0, sticky="ew", pady=(0, 6), ipady=8)
    app.drop_label.bind("<Button-1>", lambda _event: app._choose_images())
    if DND_FILES is not None:
        app.drop_label.drop_target_register(DND_FILES)
        app.drop_label.dnd_bind("<<Drop>>", app._handle_drop)


def build_input_list(app, input_frame) -> None:
    # create the list frame as a sub frame in the input frame
    list_frame = ttk.Frame(input_frame)
    list_frame.grid(row=1, column=0, sticky="nsew", pady=(10, 0))
    # keep the column 0 fill the list frame width
    list_frame.columnconfigure(0, weight=1)
    # keep the row 0 default height of the content

    # create the scrollable listbox in the list frame
    app.input_listbox = tk.Listbox(list_frame, width=42, height=10)
    app.input_listbox.grid(row=0, column=0, sticky="nsew")
    input_scrollbar = ttk.Scrollbar(list_frame, orient="vertical", command=app.input_listbox.yview)
    input_scrollbar.grid(row=0, column=1, sticky="ns")
    app.input_listbox.configure(yscrollcommand=input_scrollbar.set)


def build_input_controls(app, input_frame) -> None:
    # create the input controls frame as a sub frame in the input frame
    input_controls = ttk.Frame(input_frame)
    input_controls.grid(row=2, column=0, sticky="ew", pady=(10, 0))
    # add input controls buttons in the input controls frame
    ttk.Button(input_controls, text="Add Images", command=app._choose_images, width=16).grid(row=0, column=0, padx=(0, 8))
    ttk.Button(input_controls, text="Add Folder", command=app._choose_folder, width=16).grid(row=0, column=1, padx=(0, 8))
    ttk.Button(input_controls, text="Clear", command=app._clear_inputs).grid(row=0, column=2)


# -------------------------------------------------------------------------------------------------------------------------------------
# Settings
# -------------------------------------------------------------------------------------------------------------------------------------

def build_settings_frame(app, left_panel) -> None:
    # create the settings frame as a label sub frame in the left_panel
    settings_frame = ttk.LabelFrame(left_panel, text="Settings", padding=10)
    settings_frame.grid(row=1, column=0, sticky="ew", pady=(12, 0))
    # keep the column 1 fill the settings frame width
    settings_frame.columnconfigure(1, weight=1)
    # keep the row 0 default height of the content

    # create the chart type override label and combobox in the settings frame
    ttk.Label(settings_frame, text="Chart type").grid(row=0, column=0, sticky="w")
    override_menu = ttk.Combobox(
        settings_frame,
        textvariable=app.override_var,
        values=SUPPORTED_CHART_TYPES,
        state="readonly",
    )
    override_menu.grid(row=0, column=1, sticky="ew", padx=(8, 0))

    # create the contrast threshold label and spinbox in the settings frame
    ttk.Label(settings_frame, text="Contrast threshold").grid(row=1, column=0, sticky="w", pady=(8, 0))
    threshold_spinbox = ttk.Spinbox(settings_frame, from_=0.05, to=0.95, increment=0.05, textvariable=app.threshold_var)
    threshold_spinbox.grid(row=1, column=1, sticky="ew", padx=(8, 0), pady=(8, 0))

    # create the flip mode label and combobox in the settings frame
    ttk.Label(settings_frame, text="USAF flip").grid(row=2, column=0, sticky="w", pady=(8, 0))
    flip_menu = ttk.Combobox(
        settings_frame,
        textvariable=app.flip_mode_var,
        values=("auto", "not_flipped", "flipped"),
        state="readonly",
    )
    flip_menu.grid(row=2, column=1, sticky="ew", padx=(8, 0), pady=(8, 0))

    # create the preview debug checkbuttons in the settings frame
    ttk.Checkbutton(settings_frame, text="Preview OpenCV debug windows", variable=app.preview_var).grid(row=3, column=0, columnspan=2, sticky="w", pady=(8, 0))
    ttk.Checkbutton(settings_frame, text="Verbose debug mode", variable=app.debug_var).grid(row=4, column=0, columnspan=2, sticky="w")
    ttk.Checkbutton(settings_frame, text="Allow model assist inside analyzers", variable=app.model_assist_var).grid(row=5, column=0, columnspan=2, sticky="w")
    ttk.Checkbutton(settings_frame, text="Allow model fallback in router", variable=app.fallback_var).grid(row=6, column=0, columnspan=2, sticky="w")


# -------------------------------------------------------------------------------------------------------------------------------------
# Actions
# -------------------------------------------------------------------------------------------------------------------------------------

def build_action_frame(app, left_panel) -> None:
    # create the action frame as a sub frame in the left_panel
    action_frame = ttk.Frame(left_panel)
    action_frame.grid(row=2, column=0, sticky="ew", pady=(12, 0))
    # add action buttons in the action frame
    app.run_button = ttk.Button(action_frame, text="Run Analysis", command=app._run_analysis)
    app.run_button.grid(row=0, column=0, sticky="ew")
    ttk.Button(action_frame, text="Export JSON", command=app._export_json).grid(row=1, column=0, sticky="ew", pady=(8, 0))
    ttk.Button(action_frame, text="Export CSV", command=app._export_csv).grid(row=2, column=0, sticky="ew", pady=(8, 0))
