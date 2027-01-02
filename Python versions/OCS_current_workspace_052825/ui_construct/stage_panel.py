"""Right side of the window: the preview status, the controls box and the stage log."""
from __future__ import annotations

from typing import TYPE_CHECKING

from PyQt5.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDoubleSpinBox,
    QGridLayout,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QPlainTextEdit,
    QPushButton,
    QSizePolicy,
    QSpinBox,
    QVBoxLayout,
)

import constants as C

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost

STAGE_COMMANDS = (
    "RunToAlign",
    "RunToFlr",
    "RunToEmpty",
    "RunToImg",
    "RunToPSF",
    "RunToSpectrom",
    "RunToPwr",
    "RunToSlide",
    "AutoFocusRes",
)
CONTROLS_BOX_STYLE = (
    "QGroupBox { font-weight: 600; border: 1px solid #8a8a8a; border-radius: 5px; "
    "margin-top: 8px; padding-top: 10px; background: #f7f7f7; } "
    "QGroupBox::title { subcontrol-origin: margin; left: 10px; padding: 0 4px; }"
)


class StagePanelUI:
    """stage_panel: every row of the controls box has its own build function, top to bottom."""

    def _build_stage_panel(self: CameraAppHost, stage_log_w: int) -> QVBoxLayout:
        """Build the whole right side."""
        self._build_status_widgets(stage_log_w)

        # stage controls box for the stage controls
        stage_controls_box = QGroupBox("Controls")
        stage_controls_box.setMinimumWidth(220)
        stage_controls_box.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)
        stage_controls_box.setStyleSheet(CONTROLS_BOX_STYLE)
        self.stage_controls_layout = QVBoxLayout(stage_controls_box)
        self.stage_controls_layout.setContentsMargins(8, 12, 8, 8)
        self.stage_controls_layout.setSpacing(6)

        for row in (
            self._build_stage_routine_row(),
            self._build_autofocus_row(),
            self._build_backend_row(),
            self._build_stage_connection_row(),
            self._build_command_row(),
            self._build_command_target_row(),
        ):
            row.setContentsMargins(0, 0, 0, 0)
            row.setSpacing(6)
            self.stage_controls_layout.addLayout(row)
        self.stage_controls_layout.addStretch(1)

        # stage panel for the stage status, controls, and log
        stage_panel = QVBoxLayout()
        stage_panel.addWidget(self.preview_status)
        stage_panel.addWidget(stage_controls_box)
        stage_panel.addWidget(self.stage_log)
        stage_panel.setStretch(0, 0)
        stage_panel.setStretch(1, 1)
        stage_panel.setStretch(2, 1)
        return stage_panel

    def _build_status_widgets(self: CameraAppHost, stage_log_w: int) -> None:
        """Build the preview status label, the stage status label and the stage log."""
        # preview status label, used to indicate preview is paused
        self.preview_status = QLabel("")
        self.preview_status.setStyleSheet("color: #b45309; font-weight: 600;")
        self.preview_status.setWordWrap(True)
        self.preview_status.hide()

        # stage status label, updated by the stage events but not shown: it is in no layout
        self.stage_status = QLabel(f"{self._stage_status_prefix()}: (no events)")
        self.stage_status.setWordWrap(True)
        self.stage_status.hide()

        # stage log text edit, used to display the stage event log
        self.stage_log = QPlainTextEdit()
        self.stage_log.setReadOnly(True)
        self.stage_log.setMaximumBlockCount(500)
        self.stage_log.setMinimumWidth(260)
        self.stage_log.resize(stage_log_w, self.stage_log.height())
        self.stage_log.setSizePolicy(QSizePolicy.Preferred, QSizePolicy.Expanding)

    # ---------------------------------------------------------------------------------------------------------------------------------
    # Rows of the Controls Box
    # ---------------------------------------------------------------------------------------------------------------------------------

    def _build_stage_routine_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the sequence, projection, configuration, start and resume buttons."""
        #013026 add these buttons for the stageRoutine
        self.setStageSequence_btn = QPushButton("Set Stage Sequence")
        self.setProjectionSettings_btn = QPushButton("Set Projection Settings")
        self.configuration_btn = QPushButton("Configuration")
        self.autoSolidProjection_btn = QPushButton("Auto Solid Projection")
        self.startRoutine_btn = QPushButton("Start Characterization")
        self.resumeRoutine_btn = QPushButton("Resume")
        self.autoSolidProjection_btn.setEnabled(self.cam_mgr.num_cameras > 0)

        self.resumePauseMode_check = QCheckBox("Enable Resume")
        self.resumePauseMode_check.setChecked(True)
        self.resumePauseMode_check.setToolTip("Checked pauses after each characterization stop so Resume is required. Unchecked runs through the sequence automatically.")

        self.setStageSequence_btn.clicked.connect(self.open_stage_sequence_editor)
        self.setProjectionSettings_btn.clicked.connect(self.open_projection_settings_editor)
        self.configuration_btn.clicked.connect(self.open_configuration_dialog)
        self.autoSolidProjection_btn.clicked.connect(lambda: self.start_auto_solid_projection(cam_index=0))
        self.startRoutine_btn.clicked.connect(self.start_stage_routine)
        self.resumeRoutine_btn.clicked.connect(self.resume_stage_routine)
        self.resumePauseMode_check.stateChanged.connect(lambda _=None: self._refresh_resume_button_state())

        stage_sequence_buttons = QGridLayout()
        stage_sequence_buttons.setContentsMargins(0, 0, 0, 0)
        stage_sequence_buttons.setHorizontalSpacing(6)
        stage_sequence_buttons.setVerticalSpacing(4)
        for widget, row, column in (
            (self.setStageSequence_btn, 0, 0),
            (self.setProjectionSettings_btn, 0, 1),
            (self.configuration_btn, 0, 2),
            (self.startRoutine_btn, 1, 0),
            (self.resumeRoutine_btn, 1, 1),
            (self.autoSolidProjection_btn, 1, 2),
            (self.resumePauseMode_check, 2, 0),
        ):
            widget.setMinimumWidth(136)
            widget.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)
            stage_sequence_buttons.addWidget(widget, row, column)
        for column in range(3):
            stage_sequence_buttons.setColumnStretch(column, 1)

        stage_routine_panel = QHBoxLayout()
        stage_routine_panel.addLayout(stage_sequence_buttons)
        stage_routine_panel.addStretch(1)
        return stage_routine_panel

    def _build_autofocus_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the autofocus buttons and the focus scoring tool (noise check)."""
        self.autofocus_btn = QPushButton("Autofocus")
        self.cancel_af_btn = QPushButton("Cancel AF")
        self.autofocus_btn.setEnabled(self.cam_mgr.num_cameras > 0)
        self.cancel_af_btn.setEnabled(False)
        self.autofocus_btn.clicked.connect(lambda: self.start_autofocus(cam_index=0))
        self.cancel_af_btn.clicked.connect(self.cancel_autofocus)

        # filled by _refresh_score_camera_choices
        self.score_cam_select = QComboBox()
        self.score_cam_select.setMinimumWidth(74)

        self.score_n = QSpinBox()
        self.score_n.setRange(1, 50)
        self.score_n.setValue(5)
        self.score_n.setFixedWidth(46)

        self.score_btn = QPushButton("Score")
        self.score_btn.clicked.connect(self.score_current_frame)
        self.score_btn.setFixedWidth(58)

        autofocus_panel = QHBoxLayout()
        autofocus_panel.addWidget(self.autofocus_btn)
        autofocus_panel.addWidget(self.cancel_af_btn)
        autofocus_panel.addWidget(QLabel("Score:"))
        autofocus_panel.addWidget(self.score_cam_select)
        autofocus_panel.addWidget(QLabel("N:"))
        autofocus_panel.addWidget(self.score_n)
        autofocus_panel.addWidget(self.score_btn)
        return autofocus_panel

    def _build_backend_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the hardware backend select box."""
        self.backend_select = QComboBox()
        self.backend_select.addItem(C.BACKEND_LABELS[C.BACKEND_NATIVE], C.BACKEND_NATIVE)
        self.backend_select.addItem(C.BACKEND_LABELS[C.BACKEND_PYCRO], C.BACKEND_PYCRO)
        self.backend_select.addItem(C.BACKEND_LABELS[C.BACKEND_MINISCOPE], C.BACKEND_MINISCOPE)
        backend_index = self.backend_select.findData(self.hardware_backend)
        self.backend_select.setCurrentIndex(max(0, backend_index))
        self.backend_select.currentIndexChanged.connect(self.on_backend_changed)
        self.backend_select.setMinimumWidth(104)
        self.backend_select.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)

        backend_panel = QHBoxLayout()
        backend_panel.addWidget(QLabel("Backend:"))
        backend_panel.addWidget(self.backend_select)
        backend_panel.addStretch(1)
        return backend_panel

    def _build_stage_connection_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the stage connect/disconnect buttons and the connection status."""
        self.connect_btn = QPushButton("Connect Stage")
        self.disconnect_btn = QPushButton("Disconnect Stage")
        self.connect_btn.clicked.connect(self.connect_zmq)
        self.disconnect_btn.clicked.connect(self.disconnect_zmq)

        self.status_label = QLabel("Disconnected")
        self.status_label.setWordWrap(False)
        self.status_label.setMinimumWidth(230)
        self.status_label.setSizePolicy(QSizePolicy.Fixed, QSizePolicy.Fixed)

        stage_connection_panel = QHBoxLayout()
        stage_connection_panel.addWidget(self.connect_btn)
        stage_connection_panel.addWidget(self.disconnect_btn)
        stage_connection_panel.addWidget(self.status_label)
        stage_connection_panel.addStretch(1)
        return stage_connection_panel

    def _build_command_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the stage command select box."""
        # Convenience: allow user to go to individual instruments using StageRoutine
        self.cmd_select = QComboBox()
        self.cmd_select.addItems(STAGE_COMMANDS)
        self.cmd_select.setMinimumWidth(112)
        self.cmd_select.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)

        command_panel = QHBoxLayout()
        command_panel.addWidget(QLabel("Stage Command:"))
        command_panel.addWidget(self.cmd_select)
        command_panel.addStretch(1)
        return command_panel

    def _build_command_target_row(self: CameraAppHost) -> QHBoxLayout:
        """Build the axis and target inputs and the send button."""
        self.axis_spin = QSpinBox()
        self.axis_spin.setRange(0, 5)
        self.axis_spin.setValue(0)
        self.axis_spin.setFixedWidth(46)

        self.target_spin = QDoubleSpinBox()
        self.target_spin.setDecimals(4)
        self.target_spin.setRange(-50000.0, 50000.0)
        self.target_spin.setSingleStep(0.1)
        self.target_spin.setKeyboardTracking(False)
        self.target_spin.setValue(0.0)
        self.target_spin.setFixedWidth(82)

        send_btn = QPushButton("Send")
        send_btn.clicked.connect(self.send_zmq_command)
        send_btn.setFixedWidth(58)

        command_target_panel = QHBoxLayout()
        command_target_panel.addWidget(QLabel("Axis:"))
        command_target_panel.addWidget(self.axis_spin)
        command_target_panel.addWidget(QLabel("Target:"))
        command_target_panel.addWidget(self.target_spin)
        command_target_panel.addWidget(send_btn)
        command_target_panel.addStretch(1)
        return command_target_panel

    # ---------------------------------------------------------------------------------------------------------------------------------
    # Stage UI Refresh Functions
    # ---------------------------------------------------------------------------------------------------------------------------------

    def _refresh_score_camera_choices(self: CameraAppHost) -> None:
        """Refresh the focus-score camera dropdown based on available cameras."""
        if not hasattr(self, "score_cam_select"):
            return
        self.score_cam_select.blockSignals(True)
        self.score_cam_select.clear()
        if self.cam_mgr.num_cameras:
            self.score_cam_select.addItems([f"Cam {i + 1}" for i in range(min(self.cam_mgr.num_cameras, self.camera_slot_count))])
            self.score_cam_select.setCurrentIndex(0)
            self.score_cam_select.setEnabled(True)
            self.score_btn.setEnabled(True)
            self.autofocus_btn.setEnabled(True)
        else:
            self.score_cam_select.addItem("No camera detected")
            self.score_cam_select.setEnabled(False)
            self.score_btn.setEnabled(False)
            self.autofocus_btn.setEnabled(False)
        self.score_cam_select.blockSignals(False)
