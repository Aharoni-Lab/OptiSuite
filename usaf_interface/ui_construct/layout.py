"""Top level of the window: container, header, the two panels and the status line. See ui_doc.txt for the full tree.

Every function in this folder takes the frame to build into, and the ResolutionApp when it needs its variables or
callbacks. Widgets the app uses later are stored on it (app.results_tree, app.preview_canvas, ...).
"""
from __future__ import annotations

from tkinter import ttk

from usaf_interface.ui_construct.left_panel import build_left_panel
from usaf_interface.ui_construct.right_panel import build_right_panel


def build_ui(app) -> None:
    container = build_container(app.root)
    build_header(container)
    build_left_panel(app, container)
    build_right_panel(app, container)
    build_status(app, container)


def build_container(root) -> ttk.Frame:
    # layout of the ui
    # +------------------------------------------------+
    # | Header text (row 0, spans both columns)        |
    # +----------------+-------------------------------+
    # | row 1, col 0   | row 1, col 1                  |
    # | (min 380 px)   | (expands)                     |
    # +----------------+-------------------------------+
    # | row 2, col 0   | row 2, col 1                  |
    # +----------------+-------------------------------+
    # | Status text (row 3, spans both columns)        |
    # +------------------------------------------------+
    container = ttk.Frame(root, padding=12)
    container.pack(fill="both", expand=True)
    # the left panel is at least 380px wide and does not grow with the window
    container.columnconfigure(0, weight=0, minsize=380)
    container.columnconfigure(1, weight=1)
    container.rowconfigure(1, weight=1)
    container.rowconfigure(2, weight=1)
    return container


def build_header(container) -> None:
    header = ttk.Label(
        container,
        text="Drop microscopy resolution-chart images, detect the target style, and report the highest feature above 20% contrast.",
    )
    header.grid(row=0, column=0, columnspan=2, sticky="w")


def build_status(app, container) -> None:
    # create the status label as a label in the container
    ttk.Label(container, textvariable=app.status_var).grid(row=3, column=0, columnspan=2, sticky="ew", pady=(10, 0))
