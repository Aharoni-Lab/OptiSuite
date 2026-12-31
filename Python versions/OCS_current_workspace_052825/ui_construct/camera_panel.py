"""Left side of the window: the title, preview, overlay buttons and exposure/gain row of each camera."""
from __future__ import annotations

from typing import TYPE_CHECKING

from PyQt5.QtCore import Qt
from PyQt5.QtWidgets import QDoubleSpinBox, QGridLayout, QHBoxLayout, QLabel, QPushButton, QSizePolicy, QVBoxLayout, QWidget

from constants import BACKEND_NATIVE

if TYPE_CHECKING:
    from camera_app_protocol import CameraAppHost

OVERLAY_BTN_STYLE = (
    "QPushButton { background: rgba(255, 255, 255, 210); color: #111; "
    "border: 1px solid rgba(0, 0, 0, 110); border-radius: 13px; "
    "font-weight: 700; font-size: 15px; } "
    "QPushButton:hover { background: rgba(232, 240, 255, 235); } "
    "QPushButton:pressed { background: rgba(207, 224, 255, 245); } "
    "QPushButton:disabled { color: #888; background: rgba(230, 230, 230, 180); }"
)
RECORD_BTN_STYLE = (
    "QPushButton { background: rgba(255, 255, 255, 220); color: #dc2626; "
    "border: 1px solid rgba(220, 38, 38, 180); border-radius: 13px; "
    "font-weight: 900; font-size: 16px; } "
    "QPushButton:hover { background: rgba(254, 226, 226, 245); } "
    "QPushButton:pressed { background: rgba(254, 202, 202, 245); } "
    "QPushButton:disabled { color: #999; background: rgba(230, 230, 230, 180); }"
)
RECORDING_BTN_STYLE = (
    "QPushButton { background: rgba(220, 38, 38, 235); color: white; "
    "border: 2px solid rgba(127, 29, 29, 220); border-radius: 13px; "
    "font-weight: 900; font-size: 15px; } "
    "QPushButton:hover { background: rgba(185, 28, 28, 245); }"
)
ZOOM_LABEL_STYLE = (
    "QLabel { background: rgba(0, 0, 0, 145); color: white; "
    "border-radius: 10px; padding: 2px 6px; font-weight: 600; }"
)


class CameraPanelUI:
    """One camera slot: cam_box (title and preview) and the panel row (exposure and gain)."""

    # ---------------------------------------------------------------------------------------------------------------------------------
    # Camera UI Construction Functions
    # ---------------------------------------------------------------------------------------------------------------------------------

    def _build_camera_slot(self: CameraAppHost, cam_index: int, preview_w: int, preview_h: int) -> tuple[QVBoxLayout, QVBoxLayout]:
        """Build one camera slot. Returns its cam_box and its control_stack."""
        camera_detected = cam_index < self.cam_mgr.num_cameras

        # camera title, based on the camera index
        title = QLabel(self._camera_title(cam_index, camera_detected))
        title.setStyleSheet("font-weight: 600;")

        # camera preview label
        label = QLabel("" if camera_detected else "Camera not detected")
        label.setAlignment(Qt.AlignCenter)
        label.setStyleSheet("border:1px solid gray; background:black; color:white;")
        label.setMinimumSize(180, 80)
        label.resize(preview_w, preview_h)
        # Ignore pixmap size hints while streaming so live frames do not block window shrinking.
        label.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Ignored)
        label.setMouseTracking(camera_detected)
        label.setProperty("cam_index", cam_index)
        label.installEventFilter(self)

        zoom_overlay, overlay_widgets = self._build_zoom_overlay(cam_index)

        # view container for the camera preview and zoom overlay
        # contain both the preview label and the zoom overlay
        view_container = QWidget()
        view_container.setMinimumSize(180, 80)
        view_container.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)
        view_layout = QGridLayout(view_container)
        view_layout.setContentsMargins(0, 0, 0, 0)
        view_layout.setSpacing(0)
        view_layout.addWidget(label, 0, 0)
        view_layout.addWidget(zoom_overlay, 0, 0, Qt.AlignTop | Qt.AlignRight)

        cam_box = QVBoxLayout()
        cam_box.addWidget(title)
        cam_box.addWidget(view_container)
        cam_box.setStretch(0, 0)
        cam_box.setStretch(1, 1)

        # store the camera preview label and title label
        self.cam_labels.append(label)
        self.cam_title_labels.append(title)

        # created two row for preview control panel
        # only panel 1 was used, panel 2 was unused
        panel, setting_widgets = self._build_camera_settings_row(cam_index, camera_detected)
        panel2 = QHBoxLayout()
        panel2.setContentsMargins(0, 0, 0, 0)
        panel2.setSpacing(6)

        self.control_panels.append(panel)
        self.camera_control_widgets.append({**overlay_widgets, **setting_widgets})

        control_stack = QVBoxLayout()
        control_stack.addLayout(panel)
        control_stack.addLayout(panel2)
        return cam_box, control_stack

    def _build_zoom_overlay(self: CameraAppHost, cam_index: int) -> tuple[QWidget, dict[str, QWidget]]:
        """Build the buttons that sit on top of one preview: zoom, screenshot and record."""
        zoom_out_btn = QPushButton("−")
        zoom_in_btn = QPushButton("+")
        zoom_reset_btn = QPushButton("⟳")
        ss_btn = QPushButton("▣")
        rec_btn = QPushButton("●")
        zoom_lbl = QLabel("1.0x")
        self.zoom_labels[cam_index] = zoom_lbl

        for btn, tip in (
            (zoom_out_btn, "Zoom out"),
            (zoom_in_btn, "Zoom in"),
            (zoom_reset_btn, "Reset zoom"),
            (ss_btn, "Screenshot"),
        ):
            btn.setFixedSize(28, 28)
            btn.setToolTip(tip)
            btn.setStyleSheet(OVERLAY_BTN_STYLE)

        # record button
        rec_btn.setFixedSize(28, 28)
        rec_btn.setToolTip("Record video")
        rec_btn.setStyleSheet(RECORD_BTN_STYLE)

        zoom_lbl.setFixedHeight(28)
        zoom_lbl.setMinimumWidth(46)
        zoom_lbl.setAlignment(Qt.AlignCenter)
        zoom_lbl.setStyleSheet(ZOOM_LABEL_STYLE)

        zoom_out_btn.clicked.connect(lambda _, c=cam_index: self.adjust_zoom(c, 1 / 1.25))
        zoom_in_btn.clicked.connect(lambda _, c=cam_index: self.adjust_zoom(c, 1.25))
        zoom_reset_btn.clicked.connect(lambda _, c=cam_index: self.reset_zoom(c))
        ss_btn.clicked.connect(lambda _, c=cam_index: self._on_screenshot(c))

        def toggle_rec(cam_index=cam_index, btn=rec_btn):
            if cam_index >= self.cam_mgr.num_cameras:
                return
            if not self.cam_mgr.recording[cam_index]:
                self.cam_mgr.start_recording(cam_index)
                btn.setText("■")
                btn.setToolTip("Stop recording")
                btn.setStyleSheet(RECORDING_BTN_STYLE)
            else:
                self.cam_mgr.stop_recording(cam_index)
                btn.setText("●")
                btn.setToolTip("Record video")
                btn.setStyleSheet(RECORD_BTN_STYLE)
        rec_btn.clicked.connect(toggle_rec)

        zoom_overlay = QWidget()
        zoom_overlay.setAttribute(Qt.WA_TranslucentBackground)
        zoom_overlay_layout = QHBoxLayout(zoom_overlay)
        zoom_overlay_layout.setContentsMargins(6, 6, 6, 6)
        zoom_overlay_layout.setSpacing(5)
        for widget in (zoom_out_btn, zoom_in_btn, zoom_reset_btn, ss_btn, rec_btn, zoom_lbl):
            zoom_overlay_layout.addWidget(widget)

        return zoom_overlay, {
            "zoom_out": zoom_out_btn,
            "zoom_in": zoom_in_btn,
            "zoom_reset": zoom_reset_btn,
            "zoom_label": zoom_lbl,
            "screenshot": ss_btn,
            "record": rec_btn,
        }

    def _build_camera_settings_row(self: CameraAppHost, cam_index: int, camera_detected: bool) -> tuple[QHBoxLayout, dict[str, QWidget]]:
        """Build the exposure and gain row below one preview."""
        # Exposure input box (µs)
        exp_input = QDoubleSpinBox()
        exp_input.setDecimals(2)
        exp_input.setKeyboardTracking(False)
        exp_rng = self.cam_mgr.get_exposure_range(cam_index) if camera_detected else None
        if exp_rng:
            exp_input.setRange(float(exp_rng["min"]), float(exp_rng["max"]))
        else:
            exp_input.setRange(0.0, 1e9)
        # Daheng typically uses µs; let user type any value, step is convenience only
        exp_input.setSingleStep(1000.0)
        exp_input.setValue(float(self.cam_mgr.get_exposure(cam_index)) if camera_detected else 0.0)
        exp_input.setFixedWidth(110)

        # apply button for the exposure input box
        exp_apply = QPushButton("Set Exp")
        exp_apply.clicked.connect(lambda _, c=cam_index, w=exp_input: self.apply_exposure(c, w))
        exp_apply.setFixedWidth(64)

        # exposure label
        exp_label = QLabel("Exposure (us):")
        exp_label.setFixedWidth(92)
        exp_label.setAlignment(Qt.AlignRight | Qt.AlignVCenter)

        # exposure group for the exposure input box and apply button and label
        exp_group = QHBoxLayout()
        exp_group.setContentsMargins(0, 0, 0, 0)
        exp_group.setSpacing(4)
        exp_group.addWidget(exp_label)
        exp_group.addWidget(exp_input)
        exp_group.addWidget(exp_apply)
        self.exposure_inputs.append(exp_input)

        # Gain input box
        gain_input = QDoubleSpinBox()
        gain_input.setDecimals(2)
        gain_input.setKeyboardTracking(False)
        gain_rng = self.cam_mgr.get_gain_range(cam_index) if camera_detected else None
        if gain_rng:
            gain_input.setRange(float(gain_rng["min"]), float(gain_rng["max"]))
        else:
            gain_input.setRange(0.0, 100.0)
        gain_input.setSingleStep(0.5)
        gain_input.setValue(float(self.cam_mgr.get_gain(cam_index)) if camera_detected else 0.0)
        gain_input.setFixedWidth(90)

        # apply button for the gain input box
        gain_apply = QPushButton("Set Gain")
        gain_apply.clicked.connect(lambda _, c=cam_index, w=gain_input: self.apply_gain(c, w))
        gain_apply.setFixedWidth(68)

        # gain label
        gain_label = QLabel("Gain:")
        gain_label.setFixedWidth(42)
        gain_label.setAlignment(Qt.AlignRight | Qt.AlignVCenter)

        # gain group for the gain input box and apply button and label
        gain_group = QHBoxLayout()
        gain_group.setContentsMargins(0, 0, 0, 0)
        gain_group.setSpacing(4)
        gain_group.addWidget(gain_label)
        gain_group.addWidget(gain_input)
        gain_group.addWidget(gain_apply)
        self.gain_inputs.append(gain_input)

        panel = QHBoxLayout()
        panel.setContentsMargins(0, 0, 0, 0)
        panel.setSpacing(14)
        panel.addLayout(exp_group)
        panel.addLayout(gain_group)
        panel.addStretch(1)

        return panel, {
            "exposure_input": exp_input,
            "exposure_apply": exp_apply,
            "gain_input": gain_input,
            "gain_apply": gain_apply,
        }

    # ---------------------------------------------------------------------------------------------------------------------------------
    # Camera UI Refresh Functions
    # ---------------------------------------------------------------------------------------------------------------------------------

    def _camera_title(self: CameraAppHost, cam_index: int, camera_detected: bool) -> str:
        """Build the display title for a camera slot."""
        if cam_index == 0:
            cam_title = "Cam 1: Microscope"
        elif cam_index == 1:
            cam_title = "Cam 2: Characterization plate"
        else:
            cam_title = f"Cam {cam_index + 1}"

        if camera_detected and hasattr(self.cam_mgr, "camera_names") and cam_index < len(self.cam_mgr.camera_names):
            model = str(self.cam_mgr.camera_names[cam_index])
            return cam_title + (f" ({model})" if model else "")
        return cam_title + " (camera not detected)"

    def _set_camera_controls_enabled(self: CameraAppHost, cam_index: int, enabled: bool) -> None:
        """Enable or disable camera controls for one camera slot."""
        if cam_index >= len(self.camera_control_widgets):
            return
        widgets = self.camera_control_widgets[cam_index]
        for key in (
            "zoom_out",
            "zoom_in",
            "zoom_reset",
            "exposure_input",
            "exposure_apply",
            "gain_input",
            "gain_apply",
            "screenshot",
            "record",
        ):
            widgets[key].setEnabled(enabled)
        gain_supported = enabled
        if enabled and hasattr(self.cam_mgr, "is_gain_supported"):
            try:
                gain_supported = bool(self.cam_mgr.is_gain_supported(cam_index))
            except Exception:
                gain_supported = enabled
        widgets["gain_input"].setEnabled(gain_supported)
        widgets["gain_apply"].setEnabled(gain_supported)
        widgets["zoom_label"].setText("1.0x" if enabled else "--")

    def _refresh_camera_ui_state(self: CameraAppHost) -> None:
        """Refresh camera labels, controls, exposure, gain, and score choices."""
        print("-------------4-------------------")
        if hasattr(self, "characterization_camera_select"):
            self.characterization_camera_select.setEnabled(self.hardware_backend == BACKEND_NATIVE)
        print("-------------5-------------------")

        for i, label in enumerate(self.cam_labels):
            camera_detected = i < self.cam_mgr.num_cameras
            self.cam_title_labels[i].setText(self._camera_title(i, camera_detected))
            label.setMouseTracking(camera_detected)
            if not camera_detected:
                label.clear()
                label.setText("Camera not detected")
            else:
                label.setText("")
            self._set_camera_controls_enabled(i, camera_detected)

            if i < len(self.exposure_inputs):
                self.exposure_inputs[i].setValue(float(self.cam_mgr.get_exposure(i)) if camera_detected else 0.0)
            if i < len(self.gain_inputs):
                self.gain_inputs[i].setValue(float(self.cam_mgr.get_gain(i)) if camera_detected else 0.0)

        self._refresh_score_camera_choices()
