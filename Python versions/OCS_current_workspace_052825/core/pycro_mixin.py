from __future__ import annotations

import signal
import socket
import subprocess
import sys
import time
from typing import TYPE_CHECKING

import constants as C

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost


class PycroMixin:
    """Mixin for the Pycro-Manager headless server and stage-bridge processes."""

    #------------------------------------------------------------------------------------------------------------------
    # Pycro helper processes
    #------------------------------------------------------------------------------------------------------------------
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
