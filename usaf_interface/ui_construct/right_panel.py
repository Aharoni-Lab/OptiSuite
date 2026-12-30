"""Right side of the window: the results table on top, the overlay preview and the output data and plot below it."""
from __future__ import annotations

import tkinter as tk
from tkinter import ttk
from tkinter.scrolledtext import ScrolledText


def build_right_panel(app, container) -> None:
    # create the right panel as a sub frame in the container
    right_panel = ttk.Frame(container)
    right_panel.grid(row=1, column=1, rowspan=2, sticky="nsew")
    # keep the column 0 fill the right panel width
    right_panel.columnconfigure(0, weight=1)
    # row 0 and 1 share the extra height equally
    right_panel.rowconfigure(0, weight=1)
    right_panel.rowconfigure(1, weight=1)

    build_results_frame(app, right_panel)
    build_lower_panel(app, right_panel)


# -------------------------------------------------------------------------------------------------------------------------------------
# Results table
# -------------------------------------------------------------------------------------------------------------------------------------

def build_results_frame(app, right_panel) -> None:
    # create the results treeview frame as a label sub frame in the right panel
    results_frame = ttk.LabelFrame(right_panel, text="Results", padding=10)
    results_frame.grid(row=0, column=0, sticky="nsew")
    # keep the column 0 fill the results frame width
    results_frame.columnconfigure(0, weight=1)
    # keep the row 0 fill the results frame height
    results_frame.rowconfigure(0, weight=1)

    # treeview columns
    columns = ("image", "chart_type", "reading", "confidence", "status")
    # ui element that is mainly for display the result for a image and let user select a result for display
    # different from analysis result variable
    app.results_tree = ttk.Treeview(results_frame, columns=columns, show="headings", height=10)
    # configure treeview layout
    for column, heading, width in (
        ("image", "Image", 220),
        ("chart_type", "Chart Type", 120),
        ("reading", "Reading", 220),
        ("confidence", "Confidence", 90),
        ("status", "Status", 100),
    ):
        app.results_tree.heading(column, text=heading)
        app.results_tree.column(column, width=width, anchor="w")
    app.results_tree.grid(row=0, column=0, sticky="nsew")
    app.results_tree.bind("<<TreeviewSelect>>", app._on_result_selected)
    # create the result treeview scrollbar as a vertical scrollbar in the results frame
    result_scrollbar = ttk.Scrollbar(results_frame, orient="vertical", command=app.results_tree.yview)
    result_scrollbar.grid(row=0, column=1, sticky="ns")
    app.results_tree.configure(yscrollcommand=result_scrollbar.set)


def build_lower_panel(app, right_panel) -> None:
    # create the right lower panel as a paned window in the right panel
    lower_panel = ttk.Panedwindow(right_panel, orient="horizontal")
    lower_panel.grid(row=1, column=0, sticky="nsew", pady=(12, 0))

    build_preview_frame(app, lower_panel)
    build_details_frame(app, lower_panel)


# -------------------------------------------------------------------------------------------------------------------------------------
# Overlay preview
# -------------------------------------------------------------------------------------------------------------------------------------

def build_preview_frame(app, lower_panel) -> None:
    # create the preview frame as a label sub frame in the lower panel
    preview_frame = ttk.LabelFrame(lower_panel, text="Overlay Preview", padding=10)
    # added with add() instead of grid() because lower panel is a paned window
    lower_panel.add(preview_frame, weight=3)
    # keep the column 0 fill the preview frame width
    preview_frame.columnconfigure(0, weight=1)
    # keep the row 0 fill the preview frame height
    preview_frame.rowconfigure(0, weight=1)

    # create the preview canvas as a canvas in the preview frame
    app.preview_canvas = tk.Canvas(preview_frame, background="#1e1e1e", highlightthickness=0)

    # arrange the preview canvas and scrollbars in the preview frame
    app.preview_canvas.grid(row=0, column=0, sticky="nsew")
    preview_y_scrollbar = ttk.Scrollbar(preview_frame, orient="vertical", command=app.preview_canvas.yview)
    preview_y_scrollbar.grid(row=0, column=1, sticky="ns")
    preview_x_scrollbar = ttk.Scrollbar(preview_frame, orient="horizontal", command=app.preview_canvas.xview)
    preview_x_scrollbar.grid(row=1, column=0, sticky="ew")
    app.preview_canvas.configure(xscrollcommand=preview_x_scrollbar.set, yscrollcommand=preview_y_scrollbar.set)
    # bind mousewheel events to the preview canvas, function defined in the app class
    app.preview_canvas.bind("<MouseWheel>", app._on_preview_mousewheel)
    app.preview_canvas.bind("<Button-4>", app._on_preview_mousewheel)
    app.preview_canvas.bind("<Button-5>", app._on_preview_mousewheel)
    app.preview_canvas.bind("<ButtonPress-1>", app._on_preview_pan_start)
    app.preview_canvas.bind("<B1-Motion>", app._on_preview_pan_move)
    app.preview_canvas.bind("<Configure>", app._on_preview_canvas_configure)

    build_preview_controls(app, preview_frame)


def build_preview_controls(app, preview_frame) -> None:
    # create the preview controls frame as a sub frame in the preview frame
    preview_controls = ttk.Frame(preview_frame)
    preview_controls.grid(row=2, column=0, columnspan=2, sticky="ew", pady=(8, 0))
    # add preview controls buttons in the preview controls frame
    ttk.Button(preview_controls, text="Reset Zoom", command=app._reset_preview_zoom).grid(row=0, column=0, padx=(0, 8))
    ttk.Button(preview_controls, text="Export Overlay", command=app._export_overlay_preview).grid(row=0, column=1, padx=(0, 8))
    ttk.Label(preview_controls, textvariable=app.preview_zoom_var).grid(row=0, column=2, sticky="w")


# -------------------------------------------------------------------------------------------------------------------------------------
# Output data and plot
# -------------------------------------------------------------------------------------------------------------------------------------

def build_details_frame(app, lower_panel) -> None:
    # create the details frame as a label sub frame in the lower panel
    details_frame = ttk.LabelFrame(lower_panel, text="Output Data And Plot", padding=10)
    lower_panel.add(details_frame, weight=2)
    # column 0 fill the details frame width
    details_frame.columnconfigure(0, weight=1)
    # row 2 and 3 share the extra height equally, other row are default height
    details_frame.rowconfigure(2, weight=1)
    details_frame.rowconfigure(3, weight=1)

    # row 0 to 2: one ui per target, defined in the result_ui folder, only one is visible at a time
    for result_ui in app.result_uis.values():
        result_ui.build_result_ui(details_frame)
        result_ui.hide_result_ui()
    app.active_result_ui.show_result_ui()
    # row 3: shared by every target
    build_details_text(app, details_frame)


def build_details_text(app, details_frame) -> None:
    # create the details text as a scrolled text in the details frame
    app.details_text = ScrolledText(details_frame, wrap="word", state="disabled", height=10)
    app.details_text.grid(row=3, column=0, sticky="nsew", pady=(10, 0))
