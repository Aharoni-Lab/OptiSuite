"""Entry point of the app: CameraAppHost is the class that is run.

CameraAppHost inherits CameraApp, the mixins and the UI classes in
ui_construct. All of them annotate ``self`` as CameraAppHost, which lets a type
checker follow attributes and methods across the classes. Only attributes are
declared here: a method stub would override the real method of a parent.
"""

from __future__ import annotations

# APP_DIR: OCS_current_workspace_052825, holds the other modules and the pycro scripts
# ROOT_DIR: OptiSuite, holds usaf_interface
import sys
import constants as C
for folder in (C.ROOT_DIR, C.APP_DIR):
    if str(folder) not in sys.path:
        sys.path.insert(0, str(folder))

import queue
import subprocess
import threading
from collections.abc import Callable
from typing import Any, TypedDict
from pathlib import Path

from PyQt5.QtCore import QPoint, QTimer
from PyQt5.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QDoubleSpinBox,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QPlainTextEdit,
    QSpinBox,
    QVBoxLayout,
)

from core.camera_app import CameraApp
from core.autofocus_mixin import AutofocusMixin
from core.camera_focus_scoring_mixin import CameraFocusScoringMixin
from core.configuration_mixin import ConfigurationMixin
from core.camera_preview_mixin import CameraPreviewMixin
from core.power_meter_mixin import PowerMeterMixin
from core.projection_mixin import ProjectionMixin
from core.spectrometer_mixin import SpectrometerMixin
from core.miniscope_mixin import MiniscopeMixin
from core.pycro_mixin import PycroMixin

from camera_source_router import CharacterizationCameraRouter
from camera_manager_class_import_120425 import CameraManager
from pycro_camera_client import PycroManagerCameraManager
from empty_cam_mgr import EmptyCameraManager
from miniscope_manager import MiniscopeCameraManager

from ui_construct import CameraAppUI, CameraPanelUI, CharacterizationPlateUI, StagePanelUI

from power_meter import PowerMeterBus, PowerMeterWindow, PowerMeterWorker
from spectro_meter import SpectrometerBus, SpectrometerWindow, SpectrometerWorker
from projection_settings import ProjectionWindow
from stage_routine_import_013026 import StageRoutine
from zmq_pull_listener import ZMQPullListener
from zmq_push_worker import ZMQWorker

CameraBackend = CameraManager | CharacterizationCameraRouter | EmptyCameraManager | PycroManagerCameraManager | MiniscopeCameraManager
FinishedCallback = Callable[[], None]
StageEvent = dict[str, Any]
ViewState = dict[str, float]


class CameraControlWidgets(TypedDict):
    zoom_out: QPushButton
    zoom_in: QPushButton
    zoom_reset: QPushButton
    zoom_label: QLabel
    exposure_input: QDoubleSpinBox
    exposure_apply: QPushButton
    gain_input: QDoubleSpinBox
    gain_apply: QPushButton
    screenshot: QPushButton
    record: QPushButton


# CameraApp is the QWidget, so it must stay last or the mixin eventFilter is not used.
class CameraAppHost(
    AutofocusMixin,
    CameraFocusScoringMixin,
    ConfigurationMixin,
    PowerMeterMixin,
    ProjectionMixin,
    SpectrometerMixin,
    MiniscopeMixin,
    PycroMixin,
    CameraPreviewMixin,
    CameraAppUI,
    CameraPanelUI,
    CharacterizationPlateUI,
    StagePanelUI,
    CameraApp,
):
    config_path: Path | None
    zmq_thread: ZMQWorker | None
    zmq_events: ZMQPullListener | None
    miniscope_zmq_thread: ZMQWorker | None
    miniscope_zmq_events: ZMQPullListener | None
    miniscope_host: str
    miniscope_cmd_port: int
    miniscope_event_port: int
    native_stage_host: str
    native_stage_cmd_port: int
    native_stage_event_port: int
    pycro_stage_host: str
    pycro_stage_cmd_port: int
    pycro_stage_event_port: int
    hardware_backend: str
    _pycro_headless_proc: subprocess.Popen[Any] | None
    _pycro_bridge_proc: subprocess.Popen[Any] | None
    characterization_camera_source: str
    stage_host: str
    stage_cmd_port: int
    stage_event_port: int
    stage_event_queue: queue.Queue[StageEvent]
    _stage_seq_lock: threading.Lock
    _stage_last_seq: int
    stage_event_bus: C.StageEventBus
    preview_status: QLabel
    stage_status: QLabel
    stage_log: QPlainTextEdit
    ui_bus: C.UiBus
    af_cancel: threading.Event
    af_thread: threading.Thread | None
    autofocus_best_image_paths: list[str]
    autofocus_finished_callback: FinishedCallback | None
    auto_solid_thread: threading.Thread | None
    auto_solid_applied: threading.Event
    auto_solid_finished_callback: FinishedCallback | None
    power_meter_bus: PowerMeterBus
    power_meter_thread: PowerMeterWorker | None
    power_meter_window: PowerMeterWindow | None
    power_meter_finished_callback: FinishedCallback | None
    spectrometer_bus: SpectrometerBus
    spectrometer_thread: SpectrometerWorker | None
    spectrometer_window: SpectrometerWindow | None
    spectro_meter_finished_callback: FinishedCallback | None
    projection_settings: dict[str, Any]
    projection_windows: dict[int, ProjectionWindow]
    projection_sequence_running: bool
    custom_stage_sequence: list[Any] | None
    save_dir: str
    cam_mgr: CameraBackend
    camera_slot_count: int
    zoom_labels: list[QLabel | None]
    view_states: list[ViewState]
    last_mouse_pos: list[QPoint | None]
    pan_active: list[bool]
    pan_last_pos: list[QPoint | None]
    last_frame_sizes: list[tuple[int, int] | None]
    frame_fps: list[float]
    frame_last_ts: list[float | None]
    frame_last_ids: list[int | None]
    layout: QVBoxLayout
    grid: QGridLayout
    cam_labels: list[QLabel]
    cam_title_labels: list[QLabel]
    camera_control_widgets: list[CameraControlWidgets]
    control_panels: list[QHBoxLayout]
    exposure_inputs: list[QDoubleSpinBox]
    gain_inputs: list[QDoubleSpinBox]
    slide_selections: dict[str, str | None]
    resolution_slide_selection: str | None
    slide1_btn: QPushButton
    slide2_btn: QPushButton
    plate_sensor_btn: QPushButton
    fluorescence_slide_btn: QPushButton
    resolution_slide_btn: QPushButton
    t_btn: QPushButton
    start_marker: QLabel
    spectrometer_btn: QPushButton
    power_meter_btn: QPushButton
    characterization_camera_select: QComboBox
    stage_controls_layout: QVBoxLayout
    cmd_select: QComboBox
    axis_spin: QSpinBox
    target_spin: QDoubleSpinBox
    score_cam_select: QComboBox
    score_n: QSpinBox
    score_btn: QPushButton
    autofocus_btn: QPushButton
    cancel_af_btn: QPushButton
    resumeRoutine_btn: QPushButton
    setStageSequence_btn: QPushButton
    setProjectionSettings_btn: QPushButton
    configuration_btn: QPushButton
    autoSolidProjection_btn: QPushButton
    startRoutine_btn: QPushButton
    resumePauseMode_check: QCheckBox
    connect_btn: QPushButton
    disconnect_btn: QPushButton
    status_label: QLabel
    msg_input: QLineEdit
    backend_select: QComboBox
    timer: QTimer
    stage_routine: StageRoutine


if __name__ == "__main__":
    app = QApplication(sys.argv)
    win = CameraAppHost()
    win.show()
    sys.exit(app.exec_())
