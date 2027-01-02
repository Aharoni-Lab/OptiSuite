from __future__ import annotations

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

        self.append_local_log(
            f"[Miniscope] connecting tcp://{self.miniscope_host}:{self.miniscope_cmd_port}, "
            f"events {self.miniscope_event_port}"
        )
        self.miniscope_zmq_thread = ZMQWorker(self.miniscope_host, self.miniscope_cmd_port)
        self.miniscope_zmq_thread.start()
        if not self.miniscope_zmq_events:
            self.miniscope_zmq_events = ZMQPullListener(
                self.miniscope_host,
                self.miniscope_event_port,
                on_message=self._handle_miniscope_event_from_thread,
            )
            self.miniscope_zmq_events.start()
        
        self.append_local_log(f"[Miniscope] connected to {C.BACKEND_LABELS.get(self.hardware_backend, self.hardware_backend)}")
        self.append_local_log(f"tcp://{self.miniscope_host}:{self.miniscope_cmd_port}")


    def disconnect_miniscope_zmq(self: CameraAppHost) -> None:
        """Stop miniscope ZMQ command and event connections."""
        if self.miniscope_zmq_thread:
            self.miniscope_zmq_thread.stop()
            self.miniscope_zmq_thread = None
        if self.miniscope_zmq_events:
            self.miniscope_zmq_events.stop()
            self.miniscope_zmq_events = None
        self.append_local_log("[Miniscope] disconnected")

    def send_miniscope_message(self: CameraAppHost, msg: str) -> None:
        """Send one miniscope command string over ZMQ."""
        if not (self.miniscope_zmq_thread and self.miniscope_zmq_thread.running):
            print("[Miniscope] Not connected.")
            return
        if not msg:
            print("[Miniscope] No message entered.")
            return
        self.miniscope_zmq_thread.send_message(msg)

    def _handle_miniscope_event_from_thread(self: CameraAppHost, msg: str) -> None:
        """Log a miniscope event received on the listener thread."""
        self.ui_bus.log.emit(f"[Miniscope] {msg}")




