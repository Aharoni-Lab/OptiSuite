"""The whole CameraApp window. See ui_doc.txt for the full tree.

CameraAppHost inherits the UI classes, and CameraApp calls build_ui() once its camera manager exists. The widgets are
stored on the app (self.stage_log, self.cam_labels, ...), and are declared with their types in CameraAppHost.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from PyQt5.QtWidgets import QApplication, QGridLayout, QHBoxLayout, QVBoxLayout

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost


class CameraAppUI:
    """Puts the camera grid on the left and the stage panel on the right."""

    def build_ui(self: CameraAppHost) -> None:
        """Build every widget and set the initial window size."""
        # Layout is intentionally 1 camera per row (less cramped).
        cols = 1
        rows = (self.camera_slot_count + cols - 1) // cols

        # Fit to screen so the bottom panel doesn't get pushed off-screen.
        # set the initial window size relative to the available geometry of the primary screen
        screen = QApplication.primaryScreen().availableGeometry()
        max_win_w = int(screen.width() * 0.95)
        max_win_h = int(screen.height() * 0.95)

        # Reserve enough vertical space for stacked bottom control rows.
        # Keep the initial preview size modest; resizing can then grow it.
        stage_log_w = min(400, max(320, int(max_win_w * 0.32)))
        bottom_panel_h = 320
        caption_h = 22
        control_h = 220
        preview_h = int((max_win_h - bottom_panel_h) / rows) - caption_h - control_h
        preview_h = max(140, min(260, preview_h))
        preview_w = min(520, max_win_w - stage_log_w - 80)
        preview_w = max(360, preview_w)

        self._build_camera_grid(cols, preview_w, preview_h)
        stage_panel = self._build_stage_panel(stage_log_w)

        # Top area: camera grid + C# stage status/log
        top_layout = QHBoxLayout()
        top_layout.addLayout(self.grid, 3)
        top_layout.addLayout(stage_panel, 2)

        self.layout = QVBoxLayout()
        self.layout.addLayout(top_layout)
        self.layout.setStretch(0, 1)
        self.setLayout(self.layout)

        # Set a comfortable initial size; child widgets remain resizable.
        win_w = cols * preview_w + self.stage_log.width() + 80
        win_h = rows * (preview_h + caption_h + control_h) + bottom_panel_h
        self.resize(win_w, win_h)

        self._refresh_camera_ui_state()
        self._refresh_resume_button_state()

    def _build_camera_grid(self: CameraAppHost, cols: int, preview_w: int, preview_h: int) -> None:
        """Build one slot per camera. Each takes two grid rows: the preview, then its controls."""
        self.grid = QGridLayout()
        self.zoom_labels = [None] * self.camera_slot_count
        self.cam_labels = []
        self.cam_title_labels = []
        self.camera_control_widgets = []
        self.control_panels = []
        self.exposure_inputs = []
        self.gain_inputs = []

        # Keep fixed camera slots so downstream instrument controls do not move when cameras are missing.
        for i in range(self.camera_slot_count):
            cam_box, control_stack = self._build_camera_slot(i, preview_w, preview_h)
            if i == 1:
                self._build_characterization_camera_select()
                control_stack.addWidget(self._build_characterization_plate())

            row = i // cols * 2
            self.grid.addLayout(cam_box, row, i % cols)
            self.grid.addLayout(control_stack, row + 1, i % cols)
            # the preview takes the extra height, the controls keep their size
            self.grid.setRowStretch(row, 1)
            self.grid.setRowStretch(row + 1, 0)
