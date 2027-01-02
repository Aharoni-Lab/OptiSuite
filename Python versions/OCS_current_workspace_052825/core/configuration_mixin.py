from __future__ import annotations

from pathlib import Path
import json
from typing import Any, TYPE_CHECKING

from configuration_dialog import ConfigurationDialog
from PyQt5.QtWidgets import QDialog
import constants as C

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost



class ConfigurationMixin:
    """Mixin for configuration loading and saving."""
    


    #------------------------------------------------------------------------------------------------------------------
    #configuration functions
    #------------------------------------------------------------------------------------------------------------------

    #013026 add this for importing stage routine
    def _load_default_stage_sequence(self: CameraAppHost, path: Path) -> None:
        """Load default stage stops from config.json."""
        try:
            with open(path, "r", encoding="utf-8") as file:
                payload = json.load(file)
            if isinstance(payload, dict):
                self.custom_stage_sequence = payload.get("default_routine")
        except Exception as e:
            print(f"[StageSequence] failed to load default routine from {path}: {e}")
        return None

    def _current_configuration_payload(self: CameraAppHost) -> dict[str, Any]:
        """Build the current app configuration for saving."""
        payload = {}
        payload["default_routine"] = self.custom_stage_sequence or []
        try:
            with open(self.config_path, "r", encoding="utf-8") as file:
                current_config = json.load(file)
            if isinstance(current_config, dict):
                payload["resolution"] = current_config.get("resolution", {})
        except Exception as e:
            print(f"[Configuration] failed to load current configuration from {self.config_path}: {e}")
            payload["resolution"] = {}

        payload["camera"] = [
            {
                "exposure": float(self.camera_control_widgets[cam_index]["exposure_input"].value()) if cam_index < self.cam_mgr.num_cameras else None,
                "gain": float(self.camera_control_widgets[cam_index]["gain_input"].value()) if cam_index < self.cam_mgr.num_cameras else None,
            }
            for cam_index in range(self.cam_mgr.num_cameras)
        ]

        return payload

    def open_configuration_dialog(self: CameraAppHost) -> None:
        """Open JSON configuration editor and reload default routine after save."""
        dialog = ConfigurationDialog(self.config_path, self._current_configuration_payload(), self)
        if dialog.exec_() != QDialog.Accepted:
            return
        if dialog.load_config:
            self._apply_loaded_config(dialog.config_path)
            self._store_loaded_config_path(dialog.config_path)
        elif dialog.save_config:
            self.append_local_log(f"[Configuration] saved {dialog.save_path}")

    def _apply_loaded_config(self: CameraAppHost, path: Path) -> None:
        """Load camera, USAF, and stage settings from a configuration file."""
        self.config_path = path
        self._load_default_cam_config(self.config_path)
        self._load_default_usaf_config(self.config_path)
        self._load_default_stage_sequence(self.config_path)
        self.append_local_log(f"[Configuration] loaded {self.config_path};")

    def _load_base_config(self: CameraAppHost, path: Path) -> None:
        """
        Apply the base section of a configuration file to the configurable constants.
        not yet tested on hot reload. need to restart the app to apply the changes.
        """
        try:
            with open(path, "r", encoding="utf-8") as file:
                payload = json.load(file)
            base = payload.get("base") if isinstance(payload, dict) else None
            if not isinstance(base, dict):
                return

            if "project_interval_ms" in base:
                C.PROJECTION_PATTERN_INTERVAL_MS = int(base["project_interval_ms"])

            screenshot_dir = str(base.get("screenshot_dir", "") or "").strip()
            if screenshot_dir:
                screenshot_path = Path(screenshot_dir)
                if not screenshot_path.is_absolute():
                    screenshot_path = C.ROOT_DIR / screenshot_path
                C.SCREENSHOT_DIR = screenshot_path
                self.save_dir = str(C.SCREENSHOT_DIR)
                if hasattr(self.cam_mgr, "save_dir"):
                    self.cam_mgr.save_dir = self.save_dir

            if "pycro_host" in base:
                C.PYCRO_LOCAL_HOST = str(base["pycro_host"])
            if "mm_port" in base:
                C.DEFAULT_MM_PORT = int(base["mm_port"])
            if "mm_app_path" in base:
                C.DEFAULT_MM_APP_PATH = str(base["mm_app_path"])
            if "mm_config" in base:
                mm_config = Path(str(base["mm_config"]))
                C.DEFAULT_MM_CONFIG = mm_config if mm_config.is_absolute() else C.APP_DIR / mm_config

            if "native_stage_host" in base:
                C.NATIVE_STAGE_HOST = str(base["native_stage_host"])
                self.native_stage_host = C.NATIVE_STAGE_HOST
            if "native_stage_cmd_port" in base:
                C.NATIVE_STAGE_CMD_PORT = int(base["native_stage_cmd_port"])
                self.native_stage_cmd_port = C.NATIVE_STAGE_CMD_PORT
            if "native_stage_event_port" in base:
                C.NATIVE_STAGE_EVENT_PORT = int(base["native_stage_event_port"])
                self.native_stage_event_port = C.NATIVE_STAGE_EVENT_PORT
            if "pycro_stage_host" in base:
                C.PYCRO_STAGE_HOST = str(base["pycro_stage_host"])
                self.pycro_stage_host = C.PYCRO_STAGE_HOST
            if "pycro_stage_cmd_port" in base:
                C.PYCRO_STAGE_CMD_PORT = int(base["pycro_stage_cmd_port"])
                self.pycro_stage_cmd_port = C.PYCRO_STAGE_CMD_PORT
            if "pycro_stage_event_port" in base:
                C.PYCRO_STAGE_EVENT_PORT = int(base["pycro_stage_event_port"])
                self.pycro_stage_event_port = C.PYCRO_STAGE_EVENT_PORT

            if "spectrometer_dll_candidates" in base:
                C.TLCCS_DLL_CANDIDATES = tuple(str(item) for item in base["spectrometer_dll_candidates"])

            self.stage_host, self.stage_cmd_port, self.stage_event_port = self._stage_ports_for_backend(self.hardware_backend)
        except Exception as e:
            print(f"[Configuration] failed to load base configuration from {path}: {e}")

    def _store_loaded_config_path(self: CameraAppHost, path: Path) -> None:
        """Save the loaded configuration file path for the next startup."""
        try:
            C.LAST_LOADED_CONFIG_PATH_FILE.write_text(str(Path(path).resolve()), encoding="utf-8")
        except Exception as e:
            print(f"[Configuration] failed to store loaded config path: {e}")

    def _load_saved_config(self: CameraAppHost) -> None:
        """Load the configuration file stored from the previous session."""
        try:
            if not C.LAST_LOADED_CONFIG_PATH_FILE.is_file():
                return
            saved_path = Path(C.LAST_LOADED_CONFIG_PATH_FILE.read_text(encoding="utf-8").strip())
        except Exception as e:
            print(f"[Configuration] failed to read saved config path: {e}")
            return
        if not saved_path.is_file():
            print(f"[Configuration] saved config file not found: {saved_path}")
            return
        self._apply_loaded_config(saved_path)

    def startup_config(self: CameraAppHost) -> None:
        """
        Load the configuration file stored from the previous session.
        Happen right after the app starts loading ip and port settings.
        """
        try:
            if not C.LAST_LOADED_CONFIG_PATH_FILE.is_file():
                return
            saved_path = Path(C.LAST_LOADED_CONFIG_PATH_FILE.read_text(encoding="utf-8").strip())
        except Exception as e:
            print(f"[Configuration] failed to read saved config path: {e}")
            return
        if not saved_path.is_file():
            print(f"[Configuration] saved config file not found: {saved_path}")
            return
        self._load_base_config(saved_path)

    def _load_default_cam_config(self: CameraAppHost, path: Path) -> None:
        """Load default camera configuration from config.json."""
        try:
            with open(path, "r", encoding="utf-8") as file:
                payload = json.load(file)
            if isinstance(payload, dict):
                cam_config = payload.get("camera", [])
                valid_cam_config = min(len(cam_config), self.cam_mgr.num_cameras)
                for cam_index in range(valid_cam_config):
                    exposure = cam_config[cam_index].get("exposure", None)
                    gain = cam_config[cam_index].get("gain", None)
                    if exposure is not None:
                        self.apply_exposure(cam_index, self.camera_control_widgets[cam_index]["exposure_input"], exposure)
                    if gain is not None:
                        self.apply_gain(cam_index, self.camera_control_widgets[cam_index]["gain_input"], gain)
        except Exception as e:
            print(f"[Camera] failed to load camera configuration from {path}: {e}")





