from PyQt5.QtCore import QObject, pyqtSignal
import pathlib

BACKEND_NATIVE = "native"                                               # fixed
BACKEND_PYCRO = "pycro"                                                 # fixed
BACKEND_MINISCOPE = "miniscope"                                         # fixed
BACKEND_LABELS = {                                                      # fixed
    BACKEND_NATIVE: "OptiSuite native",
    BACKEND_PYCRO: "Pycro-Manager",
    BACKEND_MINISCOPE: "Miniscope",
}
# default values of gain and exposure for all cameras and backends
# will be overridden by the json config setting if avaliable
MICROSCOPE_DEFAULT_EXPOSURE_US = 33333.33                               # fixed
CAMERA_DEFAULT_GAIN = 0.0                                               # fixed

PROJECTION_PATTERN_INTERVAL_MS = 1000                                   # configurable

APP_DIR = pathlib.Path(__file__).resolve().parent                       # fixed
ROOT_DIR = pathlib.Path(__file__).resolve().parents[2]                  # fixed
CORE_DIR = APP_DIR / "core"                                             # unused
UI_DIR = APP_DIR / "ui_construct"                                       # unused
PYCRO_READY_PATH = APP_DIR / ".pycro_core_ready"                        # fixed
PYCRO_SERVER_PATH = APP_DIR / "pycro_server_headless.py"                # fixed
PYCRO_BRIDGE_PATH = APP_DIR / "pycro_manager_zmq_bridge.py"             # fixed
RESOLUTION_APP_PATH = "usaf_interface.resolution_app"                   # fixed
DEFAULT_CONFIG_PATH = APP_DIR                                           # fixed
LAST_LOADED_CONFIG_PATH_FILE = APP_DIR / ".last_loaded_config_path"     # fixed
SCREENSHOT_DIR = ROOT_DIR / "screenshots"                               # configurable: need reset all camera manager and reset the CameraApp variable
DEFAULT_CAPTURE_DIR = APP_DIR / "captures"                              # fixed

# pycro server:
# configurable: need restart the pycro server and bridge and reset pycro camera manager
PYCRO_LOCAL_HOST = "localhost"                                          # pycro headless server host
DEFAULT_MM_PORT = 4827
DEFAULT_MM_APP_PATH = r"C:\Program Files\Micro-Manager-2.0"
DEFAULT_MM_CONFIG = APP_DIR / "inSiliScope_Basic.cfg"
# DEFAULT_MM_CONFIG = APP_DIR / "MMConfig_Optsuite.cfg"

# stage connection:
# configurable: need restart the stage connection and backend and reset the CameraApp variable
NATIVE_STAGE_HOST = "localhost"                                         # native stage host
NATIVE_STAGE_CMD_PORT = 5555
NATIVE_STAGE_EVENT_PORT = 5556
PYCRO_STAGE_HOST = "localhost"                                          # pycro stage host  
PYCRO_STAGE_CMD_PORT = 5655
PYCRO_STAGE_EVENT_PORT = 5656

# miniscope connection: independent host, ports different from the stage ZMQ
MINISCOPE_HOST = "localhost"
MINISCOPE_CMD_PORT = 5557
MINISCOPE_EVENT_PORT = 5558

# miniscope camera settings:
MINISCOPE_CAMERA_NAME = "Miniscope"
MINISCOPE_SHM_NAME = "optisuite_miniscope_frame"
MINISCOPE_SHM_MAGIC = 0x4D53434F
MINISCOPE_SHM_VERSION = 1
MINISCOPE_SHM_DTYPE_UINT8 = 0
MINISCOPE_SHM_DTYPE_UINT16 = 1
MINISCOPE_CMD_SET_EXPOSURE = "set_exposure"
MINISCOPE_CMD_SET_GAIN = "set_gain"
MINISCOPE_CMD_SET_LED = "set_led"
MINISCOPE_CMD_SET_EWL = "set_ewl"
MINISCOPE_EXPOSURE_MIN_US = 1.0
MINISCOPE_EXPOSURE_MAX_US = 1000000.0
MINISCOPE_GAIN_MIN = 0.0
MINISCOPE_GAIN_MAX = 100.0
MINISCOPE_LED_MIN = 0.0
MINISCOPE_LED_MAX = 100.0
MINISCOPE_EWL_MIN = -127.0
MINISCOPE_EWL_MAX = 127.0
MINISCOPE_DEFAULT_EXPOSURE_US = MICROSCOPE_DEFAULT_EXPOSURE_US
MINISCOPE_DEFAULT_GAIN = CAMERA_DEFAULT_GAIN
MINISCOPE_DEFAULT_LED = 0.0
MINISCOPE_DEFAULT_EWL = 0.0

# configurable: need restart the spectrometer
TLCCS_DLL_CANDIDATES = (
    "TLCCS_64.dll",
    r"C:\Program Files\IVI Foundation\VISA\Win64\Bin\TLCCS_64.dll",
    r"C:\Program Files\IVI Foundation\VISA\Win64\TLCCS\Bin\TLCCS_64.dll",
    r"C:\Program Files\Thorlabs\Scientific Imaging\ThorSpectra\TLCCS_64.dll",
)










class StageEventBus(QObject):
    message = pyqtSignal(str)
    stage_routine_finished = pyqtSignal()


class UiBus(QObject):
    log = pyqtSignal(str)
    autofocus_finished = pyqtSignal()
    auto_solid_apply = pyqtSignal(int)
    auto_solid_finished = pyqtSignal()
    power_meter_finished = pyqtSignal(float)
    spectro_meter_finished = pyqtSignal(object)