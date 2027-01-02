from __future__ import annotations

import sys
import os
import socket
import signal
import cv2
import queue
import subprocess
import threading
import time
from datetime import datetime, timezone
from typing import Any, Callable, TYPE_CHECKING
import json

from PyQt5.QtWidgets import QMessageBox
from PyQt5.QtWidgets import QDialog, QDoubleSpinBox, QWidget
from PyQt5.QtCore import QTimer, Qt
from PyQt5.QtGui import QCloseEvent, QImage, QPixmap, QPainter, QPen, QColor

from camera_manager_class_import_120425 import CameraManager #camera manager class
from camera_source_router import CharacterizationCameraRouter
from stage_routine_import_013026 import StageRoutine #stage routine class
from zmq_push_worker import ZMQWorker
from zmq_pull_listener import ZMQPullListener
from stage_seq_editor import StageSequenceEditorDialog
from projection_settings import ProjectionSettingsDialog
from empty_cam_mgr import EmptyCameraManager
from power_meter import PowerMeterBus
from spectro_meter import SpectrometerBus

import constants as C

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost, CameraBackend, StageEvent





#main pytHON gui FOR CAM, STAGE CONNECTION
#import the camera functinality from another file
# -------- Main GUI Application -------- #
# Parent of CameraAppHost (camera_app_protocol.py), which adds the mixins and UI classes and is the class to run.
# Every method annotates self as CameraAppHost.
class CameraApp(QWidget):
    
    
    
    
    
    
    #---------------------------------------------------------------------------------------------------------------------------------
    # Configuration Functions
    #---------------------------------------------------------------------------------------------------------------------------------
    def _stage_ports_for_backend(self: CameraAppHost, backend: str) -> tuple[str, int, int]:
        """Return the ZMQ command and event ports for the selected hardware backend."""
        if backend == C.BACKEND_PYCRO:
            return self.pycro_stage_host, self.pycro_stage_cmd_port, self.pycro_stage_event_port
        return self.native_stage_host, self.native_stage_cmd_port, self.native_stage_event_port

    def _stage_status_prefix(self: CameraAppHost) -> str:
        """Return the stage label prefix shown for the active hardware backend."""
        return "Pycro stage" if getattr(self, "hardware_backend", C.BACKEND_NATIVE) == C.BACKEND_PYCRO else "C# stage"

    def _apply_microscope_default_exposure(self: CameraAppHost, manager: CameraBackend) -> None:
        """Apply the default microscope exposure to camera slot 1 if available."""
        if getattr(manager, "num_cameras", 0) <= 0:
            return
        try:
            ok, applied = manager.set_exposure(0, C.MICROSCOPE_DEFAULT_EXPOSURE_US)
            print(f"[Camera] Microscope default exposure set to {applied:.2f} us (ok={ok})")
        except Exception as e:
            print(f"[Camera] Could not set microscope default exposure: {e}")

    def _create_camera_manager(self: CameraAppHost, backend: str) -> CameraBackend:
        """Create the camera manager or fallback manager for the requested backend."""
        if backend == C.BACKEND_PYCRO:
            try:
                from pycro_camera_client import PycroManagerCameraManager

                manager = PycroManagerCameraManager(save_dir=self.save_dir)
                self._apply_microscope_default_exposure(manager)
                return manager
            except Exception as e:
                msg = f"Pycro-Manager camera unavailable: {e}"
                print(f"[Backend] {msg}")
                return EmptyCameraManager(save_dir=self.save_dir, reason=msg)

        try:
            base_manager = CameraManager(save_dir=self.save_dir)
            router = CharacterizationCameraRouter(base_manager, save_dir=self.save_dir)
            if getattr(self, "characterization_camera_source", "daheng") != "daheng":
                try:
                    router.set_characterization_source(self.characterization_camera_source)
                except Exception as e:
                    print(f"[Backend] Characterization camera fallback to Daheng/current: {e}")
                    self.characterization_camera_source = "daheng"
            self._apply_microscope_default_exposure(router)
            return router
        except Exception as e:
            msg = f"Native camera unavailable: {e}"
            print(f"[Backend] {msg}")
            return EmptyCameraManager(save_dir=self.save_dir, reason=msg)




    #---------------------------------------------------------------------------------------------------------------------------------
    # Initialization Functions
    #---------------------------------------------------------------------------------------------------------------------------------
    def __init__(self: CameraAppHost):
        """Build the main OptiSuite camera, stage, instrument, and routine UI."""
        
        #---------------------------------------------------------------------------------------------------------------------------------
        # stage event and ZMQ Setup
        #---------------------------------------------------------------------------------------------------------------------------------
        
        # initialize the super class QWidget
        super().__init__()
        self.setWindowTitle("OptiSuite GUI interface")
        # We set a fixed size later after building the layout.

        # load the configuration file stored from the previous session
        self.startup_config()
        # config path
        self.config_path = None

        # ZMQ Setup
        self.zmq_thread = None
        self.zmq_events = None
        self.miniscope_zmq_thread = None
        self.miniscope_zmq_events = None

        # hard coded TCP setup, only accesses via config functions
        self.native_stage_host = C.NATIVE_STAGE_HOST
        self.native_stage_cmd_port = C.NATIVE_STAGE_CMD_PORT
        self.native_stage_event_port = C.NATIVE_STAGE_EVENT_PORT
        self.pycro_stage_host = C.PYCRO_STAGE_HOST
        self.pycro_stage_cmd_port = C.PYCRO_STAGE_CMD_PORT
        self.pycro_stage_event_port = C.PYCRO_STAGE_EVENT_PORT
        self.miniscope_host = C.MINISCOPE_HOST
        self.miniscope_cmd_port = C.MINISCOPE_CMD_PORT
        self.miniscope_event_port = C.MINISCOPE_EVENT_PORT

        # get the hardware backend from the environment variable, if not set, use the default
        self.hardware_backend = os.environ.get("OPTISUITE_BACKEND", C.BACKEND_NATIVE).strip().lower()
        if self.hardware_backend not in C.BACKEND_LABELS:
            self.hardware_backend = C.BACKEND_NATIVE
        # pycro helper processes if backend is pycro
        self._pycro_headless_proc = None
        self._pycro_bridge_proc = None
        if self.hardware_backend == C.BACKEND_PYCRO:
            try:
                headless_ready = self._start_pycro_headless()
            except Exception as e:
                headless_ready = False
                print(f"[Backend] failed to start headless MM: {e}")

            if headless_ready:
                try:
                    self._start_pycro_bridge()
                except Exception as e:
                    print(f"[Backend] failed to start pycro stage bridge: {e}")


        self.characterization_camera_source = os.environ.get("OPTISUITE_CHAR_CAMERA", "dmk:0").strip().lower()

        # get the stage ports for the selected backend, will be used for the stage event
        self.stage_host, self.stage_cmd_port, self.stage_event_port = self._stage_ports_for_backend(self.hardware_backend)


        self.stage_event_queue = queue.Queue(maxsize=2000)
        self._stage_seq_lock = threading.Lock()
        self._stage_last_seq = 0
        # stage event bus for the stage event signals
        self.stage_event_bus = C.StageEventBus()
        self.stage_event_bus.message.connect(self.on_stage_event)
        self.stage_event_bus.stage_routine_finished.connect(self._on_stage_routine_finished)

        #---------------------------------------------------------------------------------------------------------------------------------
        # Functionality Bus Setup
        #---------------------------------------------------------------------------------------------------------------------------------

        # ui bus for the ui event signals
        self.ui_bus = C.UiBus()
        self.ui_bus.log.connect(self.append_local_log)
        self.ui_bus.autofocus_finished.connect(self._on_autofocus_finished)
        self.ui_bus.auto_solid_apply.connect(self._on_auto_solid_apply)
        self.ui_bus.auto_solid_finished.connect(self._on_auto_solid_finished)
        self.ui_bus.power_meter_finished.connect(self._on_power_meter_finished)
        self.ui_bus.spectro_meter_finished.connect(self._on_spectrometer_finished)

        # autofocus related variables
        # autofocus cancel flag
        self.af_cancel = threading.Event()
        # autofocus thread
        self.af_thread = None
        # autofocus best image paths, used to store the best image paths for the autofocus routine
        self.autofocus_best_image_paths = []

        # auto solid related variables
        self.auto_solid_thread = None
        self.auto_solid_applied = threading.Event()
        self.auto_solid_finished_callback = None

        # finished 
        # power meter variables
        self.power_meter_bus = PowerMeterBus()
        self.power_meter_bus.sample.connect(self._on_power_meter_sample)
        self.power_meter_bus.status.connect(self._on_power_meter_status)
        self.power_meter_bus.error.connect(self._on_power_meter_error)
        self.power_meter_thread = None
        self.power_meter_window = None
        self.power_meter_finished_callback = None

        # spectrometer variables
        self.spectrometer_bus = SpectrometerBus()
        self.spectrometer_bus.spectrum.connect(self._on_spectrometer_spectrum)
        self.spectrometer_bus.status.connect(self._on_spectrometer_status)
        self.spectrometer_bus.error.connect(self._on_spectrometer_error)
        self.spectrometer_thread = None
        self.spectrometer_window = None
        self.spectro_meter_finished_callback = None

        # projection settings variables
        self.projection_settings = {}
        self.projection_windows = {}
        self.projection_sequence_running = False
        self.custom_stage_sequence = None

        # save directory for the screenshots
        self.save_dir = str(C.SCREENSHOT_DIR)

        #---------------------------------------------------------------------------------------------------------------------------------
        # Camera Manager and Zoom Setup
        #---------------------------------------------------------------------------------------------------------------------------------

        # create the camera manager for the selected backend
        # use the class instead
        self.cam_mgr = self._create_camera_manager(self.hardware_backend)
        self.camera_slot_count = max(2, self.cam_mgr.num_cameras)
        # Per-camera view state for software zoom/pan
        # zoom: >= 1.0, cx/cy are normalized [0..1] center coordinates in the source frame
        # track zoom level and center coordinates for each camera in the current view
        self.view_states = [{"zoom": 1.0, "cx": 0.5, "cy": 0.5} for _ in range(self.camera_slot_count)]
        # Track last mouse position in label coords (for button zoom anchoring)
        self.last_mouse_pos = [None] * self.camera_slot_count
        self.pan_active = [False] * self.camera_slot_count
        self.pan_last_pos = [None] * self.camera_slot_count
        # Track last seen frame sizes (w, h) per camera
        self.last_frame_sizes = [None] * self.camera_slot_count
        self.frame_fps = [0.0] * self.camera_slot_count
        self.frame_last_ts = [None] * self.camera_slot_count
        self.frame_last_ids = [None] * self.camera_slot_count

        #---------------------------------------------------------------------------------------------------------------------------------
        # UI (ui_construct/camera_app_ui.py)
        #---------------------------------------------------------------------------------------------------------------------------------

        self.build_ui()
        self._load_saved_config()

        # Timer to update frames
        self.timer = QTimer()
        self.timer.timeout.connect(self.update_frames)
        self.timer.start(30)

        #013026 add this for stageRoutine
        self.stage_routine = StageRoutine(
            send_move_callback=self.send_stage_move,
            log_callback=print,  # for now, just print to console
            finished_callback=lambda: self.stage_event_bus.stage_routine_finished.emit(),
        )


















    # ---------------------------------------------------------------------------------------------------------------------------------
    # Camera Source and Backend Switching Functions
    # ---------------------------------------------------------------------------------------------------------------------------------

    def on_characterization_camera_changed(self: CameraAppHost, _index: int | None = None) -> None:
        """Switch the Cam 2 characterization source in native backend mode."""
        if self.hardware_backend != C.BACKEND_NATIVE:
            return
        if not hasattr(self, "characterization_camera_select"):
            return

        source_id = self.characterization_camera_select.currentData()
        if source_id == self.characterization_camera_source:
            return

        if not hasattr(self.cam_mgr, "set_characterization_source"):
            self.append_local_log("[Camera] current manager does not support Cam 2 source switching")
            return

        try:
            self.characterization_camera_source = source_id
            self.cam_mgr.set_characterization_source(source_id)
            self.view_states[1] = {"zoom": 1.0, "cx": 0.5, "cy": 0.5}
            self.last_frame_sizes[1] = None
            self._refresh_camera_ui_state()
            self.append_local_log(
                f"[Camera] Cam 2 source selected: {self.characterization_camera_select.currentText()}"
            )
        except Exception as e:
            self.append_local_log(f"[Camera] failed to select Cam 2 source: {e}")
            self.characterization_camera_source = "daheng"
            try:
                self.cam_mgr.set_characterization_source("daheng")
            except Exception:
                pass
            self.characterization_camera_select.blockSignals(True)
            self.characterization_camera_select.setCurrentIndex(0)
            self.characterization_camera_select.blockSignals(False)
            self._refresh_camera_ui_state()

    def on_backend_changed(self: CameraAppHost, _index: int | None = None) -> None:
        """Switch between native and Pycro hardware backends."""
        backend = self.backend_select.currentData()
        if backend == self.hardware_backend:
            return

        if self.zmq_thread or self.zmq_events:
            self.disconnect_zmq()

        try:
            self.cam_mgr.close()
        except Exception:
            pass

        self._stop_pycro_helper_processes()

        self.hardware_backend = backend
        self.stage_host, self.stage_cmd_port, self.stage_event_port = self._stage_ports_for_backend(backend)
        self.stage_event_queue = queue.Queue(maxsize=2000)
        with self._stage_seq_lock:
            self._stage_last_seq = 0

        if backend == C.BACKEND_PYCRO:
            try:
                headless_ready = self._start_pycro_headless()
            except Exception as e:
                headless_ready = False
                self.append_local_log(f"[Backend] failed to start headless MM: {e}")

            if headless_ready:
                try:
                    self._start_pycro_bridge()
                except Exception as e:
                    self.append_local_log(f"[Backend] failed to start pycro stage bridge: {e}")

        self.cam_mgr = self._create_camera_manager(backend)
        self._refresh_camera_ui_state()
        self.stage_status.setText(f"{self._stage_status_prefix()}: backend selected")
        self.append_local_log(
            f"[Backend] selected {C.BACKEND_LABELS.get(backend, backend)} "
            f"(stage tcp://{self.stage_host}:{self.stage_cmd_port}, events {self.stage_event_port})"
        )

    #---------------------------------------------------------------------------------------------------------------------------------
    # Pycro Helper Processes Functions
    #---------------------------------------------------------------------------------------------------------------------------------

    def _stop_pycro_helper_processes(self: CameraAppHost) -> None:
        """Terminate headless MM and stage-bridge subprocesses if they are running."""
        for attr in ("_pycro_bridge_proc", "_pycro_headless_proc"):
            proc = getattr(self, attr, None)
            if proc is None:
                continue
            try:
                if proc.poll() is None:
                    if attr == "_pycro_headless_proc" and sys.platform == "win32":
                        # Ask the child to run stop_headless() via SIGBREAK.
                        try:
                            print("Sending SIGBREAK to pycro_server_headless.py")
                            proc.send_signal(signal.CTRL_BREAK_EVENT)
                            proc.wait(timeout=15)
                            print("SIGBREAK sent to pycro_server_headless.py")
                        except Exception:
                            pass
                    else:
                        proc.terminate()
                        try:
                            proc.wait(timeout=3)
                        except Exception:
                            proc.kill()
            except Exception:
                pass
            setattr(self, attr, None)

    def _wait_for_local_port(self: CameraAppHost, port: int, timeout_s: float = 20.0) -> bool:
        """Return True once a local TCP port accepts connections."""
        deadline = time.time() + float(timeout_s)
        while time.time() < deadline:
            try:
                with socket.create_connection((C.PYCRO_LOCAL_HOST, int(port)), timeout=0.35):
                    return True
            except OSError:
                time.sleep(0.25)
        return False

    def _start_pycro_headless(self: CameraAppHost) -> bool:
        """Launch pycro_server_headless.py and wait until Micro-Manager Core is ready."""
        ready_file = C.PYCRO_READY_PATH
        try:
            ready_file.unlink()
        except OSError:
            pass
        kwargs = {"cwd": str(C.APP_DIR)}
        if sys.platform == "win32":
            # Needed so we can send CTRL_BREAK_EVENT for graceful stop_headless().
            kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        self._pycro_headless_proc = subprocess.Popen(
            [sys.executable, str(C.PYCRO_SERVER_PATH)],
            **kwargs,
        )
        deadline = time.monotonic() + 180
        while time.monotonic() < deadline:
            if ready_file.exists():
                return True
            if self._pycro_headless_proc.poll() is not None:
                if self._wait_for_local_port(C.DEFAULT_MM_PORT, timeout_s=1.0):
                    print(f"[Backend] headless exited but port {C.DEFAULT_MM_PORT} is open; starting the stage bridge")
                    return True
                break
            time.sleep(0.25)
        msg = "[Backend] headless MM Core was not ready"
        if hasattr(self, "stage_log"):
            self.append_local_log(msg)
        else:
            print(msg)
        return False

    def _start_pycro_bridge(self: CameraAppHost) -> None:
        """Launch pycro_manager_zmq_bridge.py after headless MM is up."""
        self._pycro_bridge_proc = subprocess.Popen(
            [sys.executable, str(C.PYCRO_BRIDGE_PATH)],
            cwd=str(C.APP_DIR),
        )

 

    #---------------------------------------------------------------------------------------------------------------------------------
    # Camera Exposure and Gain Functions
    #---------------------------------------------------------------------------------------------------------------------------------

    def apply_exposure(self: CameraAppHost, cam_index: int, widget: QDoubleSpinBox, config_exposure: float | None = None) -> None:
        """Apply the exposure value from the UI to the selected camera."""
        if cam_index < 0 or cam_index >= self.cam_mgr.num_cameras:
            self.append_local_log(f"[Camera] cam={cam_index+1} not available")
            return
        if config_exposure is not None:
            desired = config_exposure
        else:
            desired = float(widget.value())
        ok, applied = self.cam_mgr.set_exposure(cam_index, desired)
        # reflect clamping / rejection in UI without crashing
        widget.blockSignals(True)
        widget.setValue(float(applied))
        widget.blockSignals(False)
        if not ok:
            print(f"[UI] Exposure rejected cam{cam_index}, kept {applied}")

    def apply_gain(self: CameraAppHost, cam_index: int, widget: QDoubleSpinBox, config_gain: float | None = None) -> None:
        """Apply the gain value from the UI to the selected camera."""
        if cam_index < 0 or cam_index >= self.cam_mgr.num_cameras:
            self.append_local_log(f"[Camera] cam={cam_index+1} not available")
            return
        if config_gain is not None:
            desired = config_gain
        else:
            desired = float(widget.value())
        ok, applied = self.cam_mgr.set_gain(cam_index, desired)
        widget.blockSignals(True)
        widget.setValue(float(applied))
        widget.blockSignals(False)
        if not ok:
            print(f"[UI] Gain rejected cam{cam_index}, kept {applied}")

    #---------------------------------------------------------------------------------------------------------------------------------
    # Main Utility Functions
    #---------------------------------------------------------------------------------------------------------------------------------

    def on_stage_event(self: CameraAppHost, msg: str) -> None:
        """Display stage events and advance routines when stage moves complete."""
        # Called on the Qt thread via StageEventBus
        try:
            data = json.loads(msg)
        except Exception:
            line = f"{self._now_hhmmss()} raw: {msg}"
            self.stage_status.setText(f"{self._stage_status_prefix()}: {line}")
            self.stage_log.appendPlainText(line)
            return

        evt = str(data.get("event", "") or "")
        cmd = str(data.get("command", "") or "")
        ts = data.get("ts_utc_ms")

        # During autofocus, suppress noisy per-move stage events (AF prints its own lines).
        if self.af_thread and self.af_thread.is_alive():
            if evt in {"CommandStarted", "CommandCompleted"} and cmd == "MoveToXYZ":
                return

        # Filter noisy events by default
        if evt in {"CommandQueued", "CommandReceived"}:
            return

        payload = data.get("payload")
        message = data.get("message")

        extras = ""
        if isinstance(payload, dict):
            if "X" in payload or "Y" in payload or "Z" in payload:
                try:
                    x = float(payload.get("X"))
                    y = float(payload.get("Y"))
                    z = float(payload.get("Z"))
                    extras = f" x={x:.3f} y={y:.3f} z={z:.3f}"
                except Exception:
                    extras = f" x={payload.get('X')} y={payload.get('Y')} z={payload.get('Z')}"
            elif "axis" in payload or "target" in payload:
                extras = f" axis={payload.get('axis')} target={payload.get('target')}"
            elif "pos" in payload:
                extras = f" axis={payload.get('axis')} pos={payload.get('pos')}"

        if message:
            extras = (extras + f" msg={message}").strip()

        t = self._fmt_ts(ts)
        line = f"{t} {evt} {cmd}{extras}".strip()
        self.stage_status.setText(f"{self._stage_status_prefix()}: {line}")
        self.stage_log.appendPlainText(line)

        # Add a blank line after completion/errors to improve readability
        if evt in {"CommandCompleted", "CommandError", "ParseError", "PositionError"}:
            self.stage_log.appendPlainText("")
        elif evt in {"Position", "StopRun", "ServerStarted", "ServerStopped"}:
            self.stage_log.appendPlainText("")

        routine_waiting = bool(getattr(self.stage_routine, "awaiting_step_completion", False))
        stage_move_completed = evt == "CommandCompleted" and (cmd == "MoveToXYZ" or routine_waiting)
        if stage_move_completed:
            if not self._handle_completed_stage_stop_actions():
                self.stage_routine.StepCompleted()


    def _now_hhmmss(self: CameraAppHost) -> str:
        """Return the current local time formatted for UI log lines."""
        return datetime.now().strftime("%H:%M:%S")

    def _fmt_ts(self: CameraAppHost, ts_utc_ms: Any) -> str:
        """Format a stage event timestamp, falling back to local time."""
        try:
            ms = int(ts_utc_ms)
            dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).astimezone()
            return dt.strftime("%H:%M:%S.%f")[:-3]
        except Exception:
            return self._now_hhmmss()

    def send_zmq_command(self: CameraAppHost) -> None:
        """Send the selected manual stage command over ZMQ."""
        if not (self.zmq_thread and self.zmq_thread.running):
            print("[ZMQ] Not connected.")
            return

        command = self.cmd_select.currentText()

        # Local StageRoutine helpers (still send ZMQ MoveToXYZ under the hood)
        if command in {
            "RunToAlign",
            "RunToFlr",
            "RunToEmpty",
            "RunToImg",
            "RunToPSF",
            "RunToSpectrom",
            "RunToPwr",
            "RunToSlide",
        }:
            getattr(self.stage_routine, command)()
            return
        if command == "AutoFocusRes":
            self.start_autofocus(cam_index=0)
            return

        # Build JSON
        if command == "RunToTarget":
            axis = int(self.axis_spin.value())
            msg = {
                "command": "RunToTarget",
                "axis": axis,
                "target": float(self.target_spin.value())
            }
        elif command == "GetCurrentPosition":
            msg = {"command": "GetCurrentPosition"}
        else:
            msg = {"command": command}

        json_msg = json.dumps(msg)
        self.zmq_thread.send_message(json_msg)

    def update_frames(self: CameraAppHost) -> None:
        """Refresh live camera previews and write recording frames."""
        # Display each camera live feed
        for i in range(self.cam_mgr.num_cameras):
            frame = self.cam_mgr.get_frame(i)
            if frame is None:
                continue
            now = time.monotonic()
            frame_id = None
            if hasattr(self.cam_mgr, "get_frame_counter"):
                try:
                    frame_id = self.cam_mgr.get_frame_counter(i)
                except Exception:
                    frame_id = None

            should_update_fps = frame_id is None or frame_id != self.frame_last_ids[i]
            if should_update_fps:
                last_ts = self.frame_last_ts[i]
                if last_ts is not None:
                    dt = max(1e-6, now - last_ts)
                    instant_fps = 1.0 / dt
                    prev = float(self.frame_fps[i])
                    self.frame_fps[i] = instant_fps if prev <= 0.0 else (0.85 * prev + 0.15 * instant_fps)
                self.frame_last_ts[i] = now
                self.frame_last_ids[i] = frame_id

            h0, w0 = frame.shape[:2]
            self.last_frame_sizes[i] = (w0, h0)
            frame = self.apply_zoom(frame, i)

            # Convert BGR → RGB for Qt
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            h, w, ch = rgb.shape

            qimg = QImage(rgb.data, w, h, ch * w, QImage.Format_RGB888)
            pix = QPixmap.fromImage(qimg)

            target_size = self.cam_labels[i].size()
            if target_size.width() <= 0 or target_size.height() <= 0:
                continue

            scaled = pix.scaled(target_size, Qt.KeepAspectRatio, Qt.SmoothTransformation)
            canvas = QPixmap(target_size)
            canvas.fill(QColor(0, 0, 0))
            painter = QPainter(canvas)
            x = int((target_size.width() - scaled.width()) / 2)
            y = int((target_size.height() - scaled.height()) / 2)
            painter.drawPixmap(x, y, scaled)
            fps_text = f"{self.frame_fps[i]:.1f} fps" if self.frame_fps[i] > 0 else "-- fps"
            painter.setPen(QPen(QColor(255, 255, 255), 1))
            painter.fillRect(8, 8, 72, 22, QColor(0, 0, 0, 150))
            painter.drawText(8, 8, 72, 22, Qt.AlignCenter, fps_text)
            painter.end()
            self.cam_labels[i].setPixmap(canvas)

        # Write recording frames per camera
        for cam_index in range(self.cam_mgr.num_cameras):
            self.cam_mgr.write_record_frame(cam_index)



    # ---- ZMQ Controls ---- #
    #---------------------------------------------------------------------------------------------------------------------------------
    # ZMQ Stage Connection Functions
    #---------------------------------------------------------------------------------------------------------------------------------

    def connect_zmq(self: CameraAppHost) -> None:
        """Start ZMQ stage command/event connections and verify the stage responds."""
        if self.zmq_thread and self.zmq_thread.running:
            print("[ZMQ] Already connected.")
            return
        self.stage_host, self.stage_cmd_port, self.stage_event_port = self._stage_ports_for_backend(self.hardware_backend)
        self.status_label.setText("Checking stage...")
        self.append_local_log(
            f"[Backend] checking {C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)} "
            f"stage tcp://{self.stage_host}:{self.stage_cmd_port}"
        )
        self.zmq_thread = ZMQWorker(self.stage_host, self.stage_cmd_port)
        self.zmq_thread.start()
        # Start C# -> Python status listener
        if not self.zmq_events:
            self.zmq_events = ZMQPullListener(
                self.stage_host,
                self.stage_event_port,
                on_message=self._handle_stage_event_from_thread,
            )
            self.zmq_events.start()

        if not self._probe_stage_connection(timeout_s=3.0):
            self.disconnect_zmq()
            return

        self.status_label.setText(f"Connected ({C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)})")
        self.append_local_log(
            f"[Backend] connected to {C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)} "
            f"stage tcp://{self.stage_host}:{self.stage_cmd_port}"
        )

    def disconnect_zmq(self: CameraAppHost) -> None:
        """Stop ZMQ stage command/event connections."""
        if self.zmq_thread:
            self.zmq_thread.stop()
            self.zmq_thread = None
        if self.zmq_events:
            self.zmq_events.stop()
            self.zmq_events = None
        self.status_label.setText("Disconnected")

    def _show_stage_connection_error(self: CameraAppHost, detail: str) -> None:
        """Show a modal error explaining why stage connection failed."""
        QMessageBox.critical(
            self,
            "Stage Connection Failed",
            (
                f"{detail}\n\n"
                "Please check that:\n"
                "- SC3U_stage_control is running\n"
                "- The stage controller is connected in the SC3U window\n"
                "- The selected backend/ports are correct"
            ),
        )

    def _probe_stage_connection(self: CameraAppHost, timeout_s: float = 3.0) -> bool:
        """Send a position query to confirm the stage backend is alive."""
        deadline = time.monotonic() + float(timeout_s)
        while time.monotonic() < deadline:
            if self.zmq_thread and self.zmq_thread.running:
                break
            time.sleep(0.02)

        if not (self.zmq_thread and self.zmq_thread.running):
            self.status_label.setText("Disconnected")
            detail = "Stage connection failed: ZMQ command socket did not start."
            self.append_local_log(f"[Backend] {detail}")
            self._show_stage_connection_error(detail)
            return False

        min_seq = self._get_stage_seq()
        self.zmq_thread.send_message(json.dumps({"command": "GetCurrentPosition"}))

        try:
            ev = self._wait_for_stage_event(
                lambda e: e.get("command") == "GetCurrentPosition"
                and e.get("event") in {"Position", "PositionError", "CommandError", "ParseError"},
                min_seq=min_seq,
                timeout_s=timeout_s,
            )
        except TimeoutError:
            self.status_label.setText("Disconnected")
            detail = "Stage connection failed: no response from the stage script."
            self.append_local_log(f"[Backend] {detail}")
            self._show_stage_connection_error(detail)
            return False

        if ev.get("event") != "Position":
            message = ev.get("message") or "Stage did not return a valid position."
            self.status_label.setText("Disconnected")
            self.append_local_log(f"[Backend] stage connection failed: {message}")
            self._show_stage_connection_error(f"Stage connection failed: {message}")
            return False

        return True








    def _handle_stage_event_from_thread(self: CameraAppHost, msg: str) -> None:
        """Queue background stage events and forward them to the UI thread."""
        # Called on ZMQPullListener thread
        try:
            data = json.loads(msg)
        except Exception:
            data = None

        if isinstance(data, dict):
            seq = data.get("seq")
            if isinstance(seq, int):
                with self._stage_seq_lock:
                    if seq > self._stage_last_seq:
                        self._stage_last_seq = seq

            try:
                self.stage_event_queue.put_nowait(data)
            except queue.Full:
                try:
                    _ = self.stage_event_queue.get_nowait()
                except Exception:
                    pass
                try:
                    self.stage_event_queue.put_nowait(data)
                except Exception:
                    pass

        # Always emit raw message to UI logger
        self.stage_event_bus.message.emit(msg)

    def _get_stage_seq(self: CameraAppHost) -> int:
        """Return the latest received stage event sequence number."""
        with self._stage_seq_lock:
            return int(self._stage_last_seq)

    def _wait_for_stage_event(self: CameraAppHost, predicate: Callable[[StageEvent], bool], *, min_seq: int, timeout_s: float) -> StageEvent:
        """Wait until a queued stage event newer than min_seq matches a predicate."""
        deadline = time.monotonic() + float(timeout_s)
        while time.monotonic() < deadline:
            remaining = max(0.05, deadline - time.monotonic())
            try:
                ev = self.stage_event_queue.get(timeout=min(0.25, remaining))
            except queue.Empty:
                continue
            if not isinstance(ev, dict):
                continue
            seq = ev.get("seq")
            if isinstance(seq, int) and seq <= min_seq:
                continue
            if predicate(ev):
                return ev
        raise TimeoutError("Timed out waiting for stage event")

    def stage_get_position_xyz(self: CameraAppHost, timeout_s: float = 5.0) -> tuple[float, float, float]:
        """Request and return the current stage XYZ position."""
        if not (self.zmq_thread and self.zmq_thread.running):
            raise RuntimeError("Not connected to stage (ZMQ)")
        min_seq = self._get_stage_seq()
        self.zmq_thread.send_message(json.dumps({"command": "GetCurrentPosition"}))

        ev = self._wait_for_stage_event(
            lambda e: e.get("event") == "Position" and e.get("command") == "GetCurrentPosition",
            min_seq=min_seq,
            timeout_s=timeout_s,
        )
        payload = ev.get("payload") or {}
        x = float(payload.get("X"))
        y = float(payload.get("Y"))
        z = float(payload.get("Z"))
        return x, y, z

    def stage_move_to_xyz_and_wait(self: CameraAppHost, x: float, y: float, z: float, timeout_s: float = 30.0) -> None:
        """Move the stage to XYZ and block until the matching completion event arrives."""
        if not (self.zmq_thread and self.zmq_thread.running):
            raise RuntimeError("Not connected to stage (ZMQ)")
        if self.af_cancel.is_set():
            raise RuntimeError("Autofocus cancelled")

        min_seq = self._get_stage_seq()
        self.zmq_thread.send_message(json.dumps({"command": "MoveToXYZ", "x": float(x), "y": float(y), "z": float(z)}))

        def _match_completed(e: StageEvent) -> bool:
            if e.get("event") != "CommandCompleted":
                return False
            if e.get("command") != "MoveToXYZ":
                return False
            payload = e.get("payload") or {}
            try:
                zx = float(payload.get("X"))
                zy = float(payload.get("Y"))
                zz = float(payload.get("Z"))
            except Exception:
                return False
            # Payload currently echoes commanded targets; allow small tolerance.
            tol = 1e-3
            return abs(zx - float(x)) < tol and abs(zy - float(y)) < tol and abs(zz - float(z)) < tol

        self._wait_for_stage_event(_match_completed, min_seq=min_seq, timeout_s=timeout_s)

    def append_local_log(self: CameraAppHost, line: str) -> None:
        """Append a timestamped message to the local stage/status log."""
        t = self._now_hhmmss()
        txt = f"{t} {line}".strip()
        self.stage_log.appendPlainText(txt)
        self.stage_status.setText(f"{self._stage_status_prefix()}: {txt}")













    #make the json & pass it to the zmq class to send
    def send_message(self: CameraAppHost) -> None:
        """Parse the free-text command box and send a JSON stage command."""
        if not (self.zmq_thread and self.zmq_thread.running):
            print("[ZMQ] Not connected.")
            return

        text = self.msg_input.text().strip()
        if not text:
            print("[ZMQ] No message entered.")
            return

        # Build JSON command from text
        if text == "run_test":
            msg = {"command": "RunTestRoute"}
        elif text.startswith("move"):
            # Example: move 1 5000
            try:
                _, a, t = text.split()
                msg = {"command": "RunToTarget", "axis": int(a), "target": float(t)}
            except Exception as e:
                print("[ZMQ] Invalid syntax. Use: move <axis> <target>")
                return
        elif text == "stop":
            msg = {"command": "StopRun"}
        elif text == "origin":
            msg = {"command": "SetOrigin"}
        else:
            msg = {"command": text}

        json_msg = json.dumps(msg)
        self.zmq_thread.send_message(json_msg)

    def _on_stage_routine_finished(self: CameraAppHost) -> None:
        """Run end-of-routine actions after the stage sequence completes."""
        self.append_local_log("[StageRoutine] Routine finished.")
        self.resolution_app_after_routine()
        self.power_meter_after_routine()
        self.spectro_meter_after_routine()

    def resolution_app_after_routine(self: CameraAppHost) -> None:
        """launch a final multi-image USAF run if finished."""
        if getattr(self.stage_routine, "running", False) or not self.autofocus_best_image_paths:
            return
        image_paths = list(self.autofocus_best_image_paths)
        self.autofocus_best_image_paths.clear()

        resolution_cmd = [sys.executable, "-m", str(C.RESOLUTION_APP_PATH), *image_paths]
        if self.config_path is not None:
            resolution_cmd.append("--usaf-config-path")
            resolution_cmd.append(str(self.config_path))
        subprocess.Popen(
            resolution_cmd,
            cwd=str(C.ROOT_DIR),
        )
        self.append_local_log(f"[AF] launched final USAF UI for {len(image_paths)} image(s)")

    def _handle_completed_stage_stop_actions(self: CameraAppHost) -> bool:
        """Run stop-specific actions after a custom stage stop completes."""
        stop = self.stage_routine.CurrentCompletedStop()
        if not stop or len(stop) < 4:
            return False

        prop = str(stop[3]).strip().lower()
        if prop == "projection":
            projector_index = stop[4] if len(stop) >= 5 else None
            if projector_index is None:
                self.append_local_log("[Projection] projection stop has no projector selected")
                return False
            try:
                projector_index = int(projector_index)
            except Exception:
                self.append_local_log(f"[Projection] invalid projector selected for projection stop: {projector_index}")
                return False

            role, patterns = self._projection_patterns_for_projector(projector_index)
            if not patterns:
                self.append_local_log(
                    f"[Projection] no saved projection patterns for Display {projector_index + 1}; continuing"
                )
                return False

            started = self._start_projection_sequence(
                projector_index,
                patterns,
                role,
                on_finished=self.stage_routine.StepCompleted,
            )
            return started
        elif prop == "resolution":
            return self.start_autofocus(cam_index=0, on_finished=self.stage_routine.StepCompleted, no_ui=True)
        elif prop == "auto solid projection":
            return self.start_auto_solid_projection(cam_index=0, on_finished=self.stage_routine.StepCompleted)
        elif prop in {"project red", "project blue", "project green"}:
            projector_index = self._solid_display_index()
            self._apply_stage_projection_color(prop.rsplit(" ", 1)[-1], projector_index)
            return False
        elif prop == "powermeter":
            self.open_power_meter_plot(show_window=False, on_finished=self.stage_routine.StepCompleted)
            return self.power_meter_window.power_meter_measure()
        elif prop == "spectrometer":
            self.open_spectrometer_plot(show_window=False, on_finished=self.stage_routine.StepCompleted)
            return self.spectrometer_window.spectrometer_measure()
        else:
            return False








    #------------------------------------------------------------------------------------------------------------------
    #stage sequence editor functions
    #------------------------------------------------------------------------------------------------------------------


    def open_stage_sequence_editor(self: CameraAppHost) -> None:
        """Open the custom stage sequence editor and save its stops."""
        dialog = StageSequenceEditorDialog(getattr(self, "custom_stage_sequence", None), self)
        if dialog.exec_() != QDialog.Accepted:
            return
        self.custom_stage_sequence = dialog.get_stops()
        self.append_local_log(f"[StageSequence] saved {len(self.custom_stage_sequence)} stop(s)")

    def open_projection_settings_editor(self: CameraAppHost) -> None:
        """Open the projection settings editor and save display/pattern settings."""
        dialog = ProjectionSettingsDialog(getattr(self, "projection_settings", None), self)
        if dialog.exec_() != QDialog.Accepted:
            return
        self.projection_settings = dialog.get_settings()
        microscope_count = len(self.projection_settings.get("microscope_patterns", []))
        plate_count = len(self.projection_settings.get("plate_patterns", []))
        applied = self._show_live_solid_projection(
            self.projection_settings.get("solid_display"),
            self._solid_color_from_settings(self.projection_settings),
        )
        self.append_local_log(
            "[Projection] settings saved "
            f"(microscope display={self.projection_settings.get('microscope_display')}, "
            f"plate display={self.projection_settings.get('plate_display')}, "
            f"microscope patterns={microscope_count}, plate patterns={plate_count}, "
            f"solid display={self.projection_settings.get('solid_display')}, "
            f"solid color={self.projection_settings.get('solid_color')}, "
            f"solid intensity={self.projection_settings.get('solid_intensity')}%)"
        )
        if applied:
            self.append_local_log("[Projection] solid color projection updated on screen")

    def _resume_pause_enabled(self: CameraAppHost) -> bool:
        """Return whether stage routines should pause after each stop."""
        if hasattr(self, "resumePauseMode_check"):
            return self.resumePauseMode_check.isChecked()
        return True

    def _refresh_resume_button_state(self: CameraAppHost) -> None:
        """Enable Resume only when allowed and autofocus is not running."""
        if not hasattr(self, "resumeRoutine_btn"):
            return
        autofocus_running = bool(self.af_thread and self.af_thread.is_alive())
        self.resumeRoutine_btn.setEnabled(self._resume_pause_enabled() and not autofocus_running)

    def start_stage_routine(self: CameraAppHost) -> None:
        """Start the configured custom or fallback stage routine."""
        # For now, use your hardcoded test values
        self.autofocus_best_image_paths.clear()
        custom_stops = getattr(self, "custom_stage_sequence", None)
        pause_after_each_step = self._resume_pause_enabled()
        self.stage_routine.SetPauseAfterEachStep(pause_after_each_step)
        if pause_after_each_step:
            self.append_local_log("[StageSequence] resume pause enabled")
        else:
            self.append_local_log("[StageSequence] resume pause disabled; auto-advancing through sequence")
        if custom_stops:
            self.stage_routine.SetCustomStops(custom_stops)
            self.append_local_log(f"[StageSequence] using custom sequence with {len(custom_stops)} stop(s)")
        else:
            self.stage_routine.SetAlignPt(66.8, 4, 60.875)
            self.stage_routine.ClearCustomStops()
        self.stage_routine.StartRoutine()

    def resume_stage_routine(self: CameraAppHost) -> None:
        """Resume a paused stage routine."""
        self.stage_routine.Resume()

    def send_stage_move(self: CameraAppHost, x: float, y: float, z: float) -> None:
        """Send a MoveToXYZ command for StageRoutine callbacks."""
        if not (self.zmq_thread and self.zmq_thread.running):
            print("[ZMQ] Not connected (cannot send stage move).")
            self.append_local_log("[Stage] Not connected (cannot send move).")
            return
        msg = {
            "command": "MoveToXYZ",
            "x": float(x),
            "y": float(y),
            "z": float(z),
        }
        self.zmq_thread.send_message(json.dumps(msg))







    def closeEvent(self: CameraAppHost, event: QCloseEvent) -> None:
        """Clean up cameras, workers, ZMQ threads, and windows on exit."""
        try:
            self.af_cancel.set()
        except Exception:
            pass
        self.timer.stop()
        try:
            self.cam_mgr.close()
        except Exception:
            pass
        self._stop_pycro_helper_processes()
        if self.zmq_thread:
            self.zmq_thread.stop()
        if self.zmq_events:
            self.zmq_events.stop()
            self.zmq_events = None
        self.stop_power_meter_stream()
        if self.power_meter_window is not None:
            self.power_meter_window.close()
            self.power_meter_window = None
        self.stop_spectrometer_stream()
        if self.spectrometer_window is not None:
            self.spectrometer_window.close()
            self.spectrometer_window = None
        for window in self.projection_windows.values():
            window.close()
        self.projection_windows.clear()
        event.accept()

    def _on_screenshot(self: CameraAppHost, cam_index: int) -> None:
        """Capture and log a screenshot from the selected camera."""
        if cam_index < 0 or cam_index >= self.cam_mgr.num_cameras:
            self.append_local_log(f"[Screenshot] cam={cam_index+1} not available")
            return
        try:
            fname = self.cam_mgr.take_screenshot(cam_index)
            if fname:
                self.append_local_log(f"[Screenshot] saved: {fname}")
            else:
                self.append_local_log(f"[Screenshot] failed cam={cam_index+1}")
        except Exception as e:
            self.append_local_log(f"[Screenshot] error: {e}")
