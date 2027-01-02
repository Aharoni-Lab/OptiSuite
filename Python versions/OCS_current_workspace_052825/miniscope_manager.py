import json
import os
import struct
import threading
from datetime import datetime
from multiprocessing import shared_memory

import cv2
import numpy as np

import constants as C

# magic, version, width, height, channels, dtype, frame_id, exposure_us, gain, writing
MINISCOPE_SHM_HEADER = struct.Struct("<IIIIIIQddI")
MINISCOPE_SHM_HEADER_SIZE = MINISCOPE_SHM_HEADER.size


class MiniscopeCameraManager:
    """CameraManager-compatible backend for the miniscope acquisition process.

    Frames are read from a shared memory buffer written by that process.
    Exposure, gain, excitation LED, and EWL focus are changed by sending
    ZMQ commands through the miniscope worker created by the GUI.
    """

    def __init__(self, save_dir=C.DEFAULT_CAPTURE_DIR, send_command=None, shm_name=C.MINISCOPE_SHM_NAME):
        self.save_dir = save_dir
        os.makedirs(self.save_dir, exist_ok=True)
        self.send_command = send_command
        self.shm_name = shm_name
        self.cameras = [C.MINISCOPE_CAMERA_NAME]
        self.camera_names = [C.MINISCOPE_CAMERA_NAME]
        self.num_cameras = 1
        self._cam_locks = [threading.Lock()]
        self.recording = [False]
        self.video_writers = [None]
        self._shm = None
        self._attach_logged = False
        self._exposure = float(C.MINISCOPE_DEFAULT_EXPOSURE_US)
        self._gain = float(C.MINISCOPE_DEFAULT_GAIN)
        self._led = float(C.MINISCOPE_DEFAULT_LED)
        self._ewl = float(C.MINISCOPE_DEFAULT_EWL)
        self._frame_id = 0
        self._try_attach()
        print(f"[MiniscopeCamera] Ready, shared memory '{self.shm_name}'")

    def _safe_name(self, s: str) -> str:
        return "".join(ch if (ch.isalnum() or ch in ("-", "_")) else "_" for ch in str(s)).strip("_")

    def _try_attach(self) -> bool:
        if self._shm is not None:
            return True
        try:
            self._shm = shared_memory.SharedMemory(name=self.shm_name, create=False)
            self._attach_logged = False
            print(f"[MiniscopeCamera] Attached to shared memory '{self.shm_name}'")
            return True
        except FileNotFoundError:
            if not self._attach_logged:
                print(f"[MiniscopeCamera] Shared memory '{self.shm_name}' is not available yet")
                self._attach_logged = True
            return False
        except Exception as e:
            if not self._attach_logged:
                print(f"[MiniscopeCamera] Shared memory attach failed: {e}")
                self._attach_logged = True
            return False

    def _detach(self) -> None:
        shm = self._shm
        self._shm = None
        if shm is None:
            return
        try:
            shm.close()
        except Exception:
            pass

    def _read_header(self):
        if self._shm is None or self._shm.size < MINISCOPE_SHM_HEADER_SIZE:
            return None
        values = MINISCOPE_SHM_HEADER.unpack_from(self._shm.buf, 0)
        magic, version, width, height, channels, dtype, frame_id, exposure, gain, writing = values
        if magic != C.MINISCOPE_SHM_MAGIC or version != C.MINISCOPE_SHM_VERSION:
            return None
        if width <= 0 or height <= 0 or channels not in (1, 3):
            return None
        if dtype not in (C.MINISCOPE_SHM_DTYPE_UINT8, C.MINISCOPE_SHM_DTYPE_UINT16):
            return None
        return {
            "width": int(width),
            "height": int(height),
            "channels": int(channels),
            "dtype": int(dtype),
            "frame_id": int(frame_id),
            "exposure": float(exposure),
            "gain": float(gain),
            "writing": int(writing),
        }

    def _pixel_nbytes(self, header) -> int:
        itemsize = 1 if header["dtype"] == C.MINISCOPE_SHM_DTYPE_UINT8 else 2
        return header["width"] * header["height"] * header["channels"] * itemsize

    def _copy_frame_array(self, header):
        nbytes = self._pixel_nbytes(header)
        start = MINISCOPE_SHM_HEADER_SIZE
        if self._shm is None or self._shm.size < start + nbytes:
            return None
        dtype = np.uint8 if header["dtype"] == C.MINISCOPE_SHM_DTYPE_UINT8 else np.uint16
        shape = (header["height"], header["width"]) if header["channels"] == 1 else (header["height"], header["width"], header["channels"])
        view = np.ndarray(shape, dtype=dtype, buffer=self._shm.buf, offset=start)
        return np.array(view, copy=True)

    def _as_uint8(self, img):
        if img.dtype == np.uint8:
            return img
        img_f = img.astype(np.float32)
        low = float(np.min(img_f))
        high = float(np.max(img_f))
        if high <= low:
            return np.zeros(img.shape, dtype=np.uint8)
        return np.clip((img_f - low) * (255.0 / (high - low)), 0, 255).astype(np.uint8)

    def _to_bgr(self, img):
        img = self._as_uint8(np.asarray(img))
        if img.ndim == 2:
            return cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
        if img.ndim == 3 and img.shape[2] >= 3:
            return img[:, :, :3]
        return None

    def _sync_settings_from_header(self, header) -> None:
        if header is None:
            return
        if header["exposure"] > 0:
            self._exposure = header["exposure"]
        self._gain = header["gain"]
        self._frame_id = header["frame_id"]

    def get_frame(self, cam_index):
        if cam_index != 0:
            return None
        try:
            with self._cam_locks[0]:
                if not self._try_attach():
                    return None
                for _ in range(8):
                    header = self._read_header()
                    if header is None:
                        return None
                    if header["writing"]:
                        continue
                    frame_id = header["frame_id"]
                    img = self._copy_frame_array(header)
                    header_after = self._read_header()
                    if img is None or header_after is None:
                        return None
                    if header_after["writing"] or header_after["frame_id"] != frame_id:
                        continue
                    self._sync_settings_from_header(header_after)
                    return self._to_bgr(img)
                return None
        except Exception as e:
            print(f"[MiniscopeCamera] get_frame error: {e}")
            self._detach()
            return None

    def get_frame_counter(self, cam_index):
        if cam_index != 0:
            return None
        return int(self._frame_id)

    def get_exposure_range(self, cam_index):
        return {"min": float(C.MINISCOPE_EXPOSURE_MIN_US), "max": float(C.MINISCOPE_EXPOSURE_MAX_US)}

    def get_gain_range(self, cam_index):
        return {"min": float(C.MINISCOPE_GAIN_MIN), "max": float(C.MINISCOPE_GAIN_MAX)}

    def is_gain_supported(self, cam_index):
        return cam_index == 0

    def get_exposure(self, cam_index):
        if self._try_attach():
            header = self._read_header()
            self._sync_settings_from_header(header)
        return float(self._exposure)

    def get_gain(self, cam_index):
        if self._try_attach():
            header = self._read_header()
            self._sync_settings_from_header(header)
        return float(self._gain)

    def get_led_range(self, cam_index):
        return {"min": float(C.MINISCOPE_LED_MIN), "max": float(C.MINISCOPE_LED_MAX)}

    def get_ewl_range(self, cam_index):
        return {"min": float(C.MINISCOPE_EWL_MIN), "max": float(C.MINISCOPE_EWL_MAX)}

    def get_led(self, cam_index):
        return float(self._led)

    def get_ewl(self, cam_index):
        return float(self._ewl)

    def _send_setting(self, command, value) -> bool:
        if self.send_command is None:
            print("[MiniscopeCamera] No ZMQ command sender is attached")
            return False
        payload = json.dumps({"command": command, "value": float(value)})
        try:
            return bool(self.send_command(payload))
        except Exception as e:
            print(f"[MiniscopeCamera] command send failed: {e}")
            return False

    def set_exposure(self, cam_index, value):
        if cam_index != 0:
            return False, self.get_exposure(0)
        try:
            v = float(value)
            v = max(float(C.MINISCOPE_EXPOSURE_MIN_US), min(float(C.MINISCOPE_EXPOSURE_MAX_US), v))
            self._exposure = v
            if not self._send_setting(C.MINISCOPE_CMD_SET_EXPOSURE, v):
                return False, self._exposure
            print(f"[MiniscopeCamera] Exposure → {v}")
            return True, self._exposure
        except Exception as e:
            print(f"[MiniscopeCamera] set_exposure error: {e}")
            return False, self.get_exposure(0)

    def set_gain(self, cam_index, value):
        if cam_index != 0:
            return False, self.get_gain(0)
        try:
            v = float(value)
            v = max(float(C.MINISCOPE_GAIN_MIN), min(float(C.MINISCOPE_GAIN_MAX), v))
            self._gain = v
            if not self._send_setting(C.MINISCOPE_CMD_SET_GAIN, v):
                return False, self._gain
            print(f"[MiniscopeCamera] Gain → {v}")
            return True, self._gain
        except Exception as e:
            print(f"[MiniscopeCamera] set_gain error: {e}")
            return False, self.get_gain(0)

    def set_led(self, cam_index, value):
        if cam_index != 0:
            return False, self.get_led(0)
        try:
            v = float(value)
            v = max(float(C.MINISCOPE_LED_MIN), min(float(C.MINISCOPE_LED_MAX), v))
            self._led = v
            if not self._send_setting(C.MINISCOPE_CMD_SET_LED, v):
                return False, self._led
            print(f"[MiniscopeCamera] LED → {v}")
            return True, self._led
        except Exception as e:
            print(f"[MiniscopeCamera] set_led error: {e}")
            return False, self.get_led(0)

    def set_ewl(self, cam_index, value):
        if cam_index != 0:
            return False, self.get_ewl(0)
        try:
            v = float(value)
            v = max(float(C.MINISCOPE_EWL_MIN), min(float(C.MINISCOPE_EWL_MAX), v))
            self._ewl = v
            if not self._send_setting(C.MINISCOPE_CMD_SET_EWL, v):
                return False, self._ewl
            print(f"[MiniscopeCamera] EWL → {v}")
            return True, self._ewl
        except Exception as e:
            print(f"[MiniscopeCamera] set_ewl error: {e}")
            return False, self.get_ewl(0)

    def handle_miniscope_event(self, msg: str) -> None:
        """Update cached exposure, gain, LED, and EWL from a miniscope event message."""
        try:
            data = json.loads(msg)
        except Exception:
            return
        if not isinstance(data, dict):
            return
        if "exposure" in data:
            try:
                self._exposure = float(data["exposure"])
            except Exception:
                pass
        if "gain" in data:
            try:
                self._gain = float(data["gain"])
            except Exception:
                pass
        if "led" in data:
            try:
                self._led = float(data["led"])
            except Exception:
                pass
        if "ewl" in data:
            try:
                self._ewl = float(data["ewl"])
            except Exception:
                pass
        command = str(data.get("command") or data.get("event") or "")
        if "value" in data and command in (C.MINISCOPE_CMD_SET_EXPOSURE, "exposure"):
            try:
                self._exposure = float(data["value"])
            except Exception:
                pass
        if "value" in data and command in (C.MINISCOPE_CMD_SET_GAIN, "gain"):
            try:
                self._gain = float(data["value"])
            except Exception:
                pass
        if "value" in data and command in (C.MINISCOPE_CMD_SET_LED, "led0", "led", "excitation"):
            try:
                self._led = float(data["value"])
            except Exception:
                pass
        if "value" in data and command in (C.MINISCOPE_CMD_SET_EWL, "ewl"):
            try:
                self._ewl = float(data["value"])
            except Exception:
                pass

    def take_screenshot(
        self,
        cam_index,
        save_dir=None,
        prefix="screenshot",
        warmup_frames: int = 0,
        simple_name: bool = False,
    ):
        for _ in range(max(0, int(warmup_frames))):
            _ = self.get_frame(cam_index)
        frame = self.get_frame(cam_index)
        if frame is None:
            print("[MiniscopeCamera] Screenshot failed")
            return None

        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        out_dir = save_dir if save_dir is not None else self.save_dir
        os.makedirs(out_dir, exist_ok=True)
        prefix_safe = self._safe_name(prefix) if prefix else "screenshot"
        model = self._safe_name(self.camera_names[0])
        if simple_name:
            fname = os.path.join(out_dir, f"{prefix_safe}_{ts}.png")
        else:
            fname = os.path.join(out_dir, f"{prefix_safe}_cam1_{model}_{ts}.png")
        cv2.imwrite(fname, frame)
        print(f"[MiniscopeCamera] Saved {fname}")
        return fname

    def start_recording(self, cam_index):
        if self.recording[0]:
            return
        frame = self.get_frame(0)
        if frame is None:
            print("[MiniscopeCamera] Cannot start recording: no frame")
            return
        h, w = frame.shape[:2]
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        model = self._safe_name(self.camera_names[0])
        fname = os.path.join(self.save_dir, f"video_cam1_{model}_{ts}.avi")
        self.video_writers[0] = cv2.VideoWriter(fname, cv2.VideoWriter_fourcc(*"XVID"), 20.0, (w, h))
        self.recording[0] = True
        print(f"[MiniscopeCamera] Recording -> {fname}")

    def stop_recording(self, cam_index):
        writer = self.video_writers[0]
        if writer:
            writer.release()
        self.video_writers[0] = None
        self.recording[0] = False

    def write_record_frame(self, cam_index):
        if not self.recording[0]:
            return
        frame = self.get_frame(0)
        writer = self.video_writers[0]
        if frame is not None and writer is not None:
            writer.write(frame)

    def close(self):
        self.stop_recording(0)
        self._detach()
        self.num_cameras = 0
        self.cameras = []
        self.camera_names = []
        print("[MiniscopeCamera] Closed.")
