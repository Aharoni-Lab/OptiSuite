from __future__ import annotations

import time
from typing import TYPE_CHECKING

from zmq_pull_listener import ZMQPullListener
from zmq_push_worker import ZMQWorker
import constants as C

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost


class MiniscopeMixin:
    """Mixin for the miniscope ZMQ connection."""

    #------------------------------------------------------------------------------------------------------------------
    # miniscope ZMQ
    #------------------------------------------------------------------------------------------------------------------
    def connect_miniscope_zmq(self: CameraAppHost) -> None:
        """Start miniscope command and event connections."""
        if self.miniscope_zmq_thread and self.miniscope_zmq_thread.running:
            print("[Miniscope] Already connected.")
            return

        self.stage_host, self.stage_cmd_port, self.stage_event_port = self._stage_ports_for_backend(self.hardware_backend)
        self.append_local_log(
            f"[Miniscope] connecting tcp://{self.stage_host}:{self.stage_cmd_port}, "
            f"events {self.stage_event_port}"
        )
        self.miniscope_zmq_thread = ZMQWorker(self.stage_host, self.stage_cmd_port)
        self.miniscope_zmq_thread.start()
        if not self.miniscope_zmq_events:
            self.miniscope_zmq_events = ZMQPullListener(
                self.stage_host,
                self.stage_event_port,
                on_message=self._handle_miniscope_event_from_thread,
            )
            self.miniscope_zmq_events.start()

        deadline = time.monotonic() + 1.0
        while self.miniscope_zmq_thread and not self.miniscope_zmq_thread.running and time.monotonic() < deadline:
            time.sleep(0.01)

        self.status_label.setText(f"Connected ({C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)})")
        self.append_local_log(f"[Miniscope] connected to {C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)}")
        self.append_local_log(f"tcp://{self.stage_host}:{self.stage_cmd_port}")
        
        if self.config_path is not None and self.config_path.is_file():
            self._load_default_cam_config(self.config_path)
        else:
            self._initialize_camera_settings()



    def disconnect_miniscope_zmq(self: CameraAppHost) -> None:
        """Stop miniscope ZMQ command and event connections."""
        if self.miniscope_zmq_thread:
            self.miniscope_zmq_thread.stop()
            self.miniscope_zmq_thread = None
        if self.miniscope_zmq_events:
            self.miniscope_zmq_events.stop()
            self.miniscope_zmq_events = None
        self.status_label.setText("Disconnected")
        self.append_local_log("[Miniscope] disconnected")

    def send_miniscope_message(self: CameraAppHost, msg: str) -> bool:
        """Send one miniscope command string over ZMQ."""
        if not (self.miniscope_zmq_thread and self.miniscope_zmq_thread.running):
            print("[Miniscope] Not connected.")
            return False
        if not msg:
            print("[Miniscope] No message entered.")
            return False
        self.miniscope_zmq_thread.send_message(msg)
        return True

    def _handle_miniscope_event_from_thread(self: CameraAppHost, msg: str) -> None:
        """Log a miniscope event received on the listener thread."""
        handler = getattr(self.cam_mgr, "handle_miniscope_event", None)
        if callable(handler):
            try:
                handler(msg)
            except Exception as e:
                print(f"[Miniscope] event handler error: {e}")
        self.ui_bus.log.emit(f"[Miniscope] {msg}")




