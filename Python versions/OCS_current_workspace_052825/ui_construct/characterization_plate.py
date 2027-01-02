"""The characterization plate drawn below the Cam 2 preview: slides, sensor, targets, spectrometer and power meter."""
from __future__ import annotations

from typing import TYPE_CHECKING

import numpy as np
from PyQt5.QtCore import QPoint, QRectF, Qt, QTimer
from PyQt5.QtGui import QColor, QIcon, QPainter, QPen, QPixmap
from PyQt5.QtWidgets import QAction, QComboBox, QGroupBox, QHBoxLayout, QLabel, QMenu, QPushButton, QVBoxLayout

if TYPE_CHECKING:
    from core.camera_app_protocol import CameraAppHost

SLIDE_OPTIONS = ("PSF", "Slices", "Resolution target", "Fluorescence slide", "PSFcheck", "MicroLED pannel")
RESOLUTION_SLIDE_OPTIONS = ("R1S1L1N", "R1L1S1P")

PLATE_BOX_STYLE = (
    "QGroupBox { font-weight: 600; border: 1px solid #8a8a8a; border-radius: 5px; "
    "margin-top: 12px; padding-top: 10px; background: #f7f7f7; } "
    "QGroupBox::title { subcontrol-origin: margin; left: 10px; padding: 0 4px; }"
)
CIRCULAR_BTN_STYLE = (
    "QPushButton { border: 2px solid #555; border-radius: 52px; background: #ffffff; "
    "font-weight: 600; padding: 4px; } "
    "QPushButton:hover { background: #e8f0ff; } "
    "QPushButton:pressed { background: #cfe0ff; } "
    "QPushButton:disabled { color: #777; background: #e5e5e5; }"
)
RAINBOW_BTN_STYLE = (
    "QPushButton { border: 2px solid #555; border-radius: 52px; color: #111; "
    "font-weight: 700; padding: 4px; "
    "background: qconicalgradient(cx:0.5, cy:0.5, angle:0, "
    "stop:0 #ff3b30, stop:0.16 #ff9500, stop:0.32 #ffcc00, "
    "stop:0.48 #34c759, stop:0.64 #007aff, stop:0.80 #5856d6, stop:1 #ff2d55); } "
    "QPushButton:hover { border: 3px solid #333; } "
    "QPushButton:pressed { background: qconicalgradient(cx:0.5, cy:0.5, angle:45, "
    "stop:0 #ff3b30, stop:0.16 #ff9500, stop:0.32 #ffcc00, "
    "stop:0.48 #34c759, stop:0.64 #007aff, stop:0.80 #5856d6, stop:1 #ff2d55); } "
    "QPushButton:disabled { color: #777; background: #e5e5e5; }"
)
SLIDE_BTN_STYLE = (
    "QPushButton { border: 2px solid #6a6a6a; border-radius: 12px; "
    "background: #f9fbff; color: #1f2937; font-weight: 700; padding: 8px; } "
    "QPushButton:hover { background: #edf4ff; border-color: #3367d6; } "
    "QPushButton:pressed { background: #d8e8ff; } "
    "QPushButton:disabled { color: #777; background: #e5e5e5; }"
)
T_BTN_STYLE = (
    "QPushButton { border: 1px solid #d1d5db; border-radius: 5px; "
    "background: #ffffff; color: #9ca3af; font-weight: 700; } "
    "QPushButton:hover { background: #ffffff; border-color: #9ca3af; } "
    "QPushButton:pressed { background: #f9fafb; }"
)
PLATE_SENSOR_BTN_STYLE = (
    "QPushButton { border: 2px solid #6a6a6a; border-radius: 10px; "
    "background: #fffdf7; color: #1f2937; font-weight: 700; padding: 6px; } "
    "QPushButton:hover { background: #fff4d6; border-color: #b45309; } "
    "QPushButton:pressed { background: #fde68a; } "
    "QPushButton:disabled { color: #777; background: #e5e5e5; }"
)
FLUORESCENCE_BTN_STYLE = (
    "QPushButton { border: 2px solid #15803d; border-radius: 10px; "
    "background: #dcfce7; color: #14532d; font-weight: 700; padding: 6px; } "
    "QPushButton:hover { background: #bbf7d0; border-color: #166534; } "
    "QPushButton:pressed { background: #86efac; } "
    "QPushButton:disabled { color: #777; background: #e5e5e5; }"
)
START_MARKER_STYLE = (
    "QLabel { background: #111827; color: #ffffff; border: 2px solid #ffffff; "
    "border-radius: 9px; font-weight: 800; font-size: 10px; }"
)


def make_gauge_icon(size: int = 72) -> QIcon:
    """Draw the dial shown on the power meter button."""
    pixmap = QPixmap(size, size)
    pixmap.fill(Qt.transparent)

    painter = QPainter(pixmap)
    painter.setRenderHint(QPainter.Antialiasing)

    pad = max(4, size // 14)
    rect = QRectF(pad, pad, size - 2 * pad, size - 2 * pad)

    # Dial arc
    arc_pen = QPen(QColor(35, 35, 35), max(2, size // 18))
    painter.setPen(arc_pen)
    painter.drawArc(rect, 245 * 16, 230 * 16)

    # Tick marks
    cx = size / 2.0
    cy = size / 2.0
    radius_outer = rect.width() * 0.42
    radius_inner = radius_outer - max(4, size * 0.08)
    for angle_deg in (-135, -90, -45, 0, 45, 90, 135):
        rad = np.deg2rad(float(angle_deg))
        x1 = cx + radius_inner * np.cos(rad)
        y1 = cy + radius_inner * np.sin(rad)
        x2 = cx + radius_outer * np.cos(rad)
        y2 = cy + radius_outer * np.sin(rad)
        painter.drawLine(int(x1), int(y1), int(x2), int(y2))

    # Needle
    needle_pen = QPen(QColor(220, 38, 38), max(2, size // 20))
    painter.setPen(needle_pen)
    needle_angle = np.deg2rad(-35.0)
    needle_len = rect.width() * 0.28
    nx = cx + needle_len * np.cos(needle_angle)
    ny = cy + needle_len * np.sin(needle_angle)
    painter.drawLine(int(cx), int(cy), int(nx), int(ny))

    # Hub
    painter.setPen(QPen(QColor(35, 35, 35), 1))
    painter.setBrush(QColor(35, 35, 35))
    hub_r = max(2, size // 14)
    painter.drawEllipse(int(cx - hub_r), int(cy - hub_r), hub_r * 2, hub_r * 2)

    painter.end()
    return QIcon(pixmap)


class CharacterizationPlateUI:
    """characterization_box: added to the control stack of Cam 2 only."""

    def _build_characterization_camera_select(self: CameraAppHost) -> None:
        """Build the hidden camera select box. It is not in any layout: the plate sensor button's menu drives it."""
        self.characterization_camera_select = QComboBox()
        self.characterization_camera_select.addItem("Daheng / current Cam 2", "daheng")
        self.characterization_camera_select.addItem("DMK 27BUP031", "dmk:0")
        char_index = self.characterization_camera_select.findData(self.characterization_camera_source)
        self.characterization_camera_select.setCurrentIndex(max(0, char_index))
        self.characterization_camera_select.currentIndexChanged.connect(self.on_characterization_camera_changed)

    def _build_characterization_plate(self: CameraAppHost) -> QGroupBox:
        """Build the characterization plate box. Needs characterization_camera_select."""
        characterization_box = QGroupBox("Charactrization plate")
        characterization_box.setStyleSheet(PLATE_BOX_STYLE)
        characterization_panel = QHBoxLayout(characterization_box)
        characterization_panel.setContentsMargins(12, 14, 12, 12)

        self.slide_selections = {"Slide 1": None, "Slide 2": None}
        self.resolution_slide_selection = None

        self.plate_sensor_btn = self._plate_button("Plate Image\nSensor", (124, 110), PLATE_SENSOR_BTN_STYLE, "Plate image sensor")
        self._add_plate_sensor_menu(self.plate_sensor_btn)
        self.fluorescence_slide_btn = self._plate_button("Fluorescence\nSlide", (124, 55), FLUORESCENCE_BTN_STYLE, "Fluorescence Slide")
        self.resolution_slide_btn = self._plate_button("Resolution\nTest Target", (124, 55), PLATE_SENSOR_BTN_STYLE, "Resolution Test Target")
        self._add_resolution_slide_menu(self.resolution_slide_btn)

        self.slide1_btn = self._plate_button("Slide 1", (92, 220), SLIDE_BTN_STYLE, "Slide 1")
        self.slide2_btn = self._plate_button("Slide 2", (92, 220), SLIDE_BTN_STYLE, "Slide 2")
        self._add_slide_menu(self.slide1_btn, "Slide 1")
        self._add_slide_menu(self.slide2_btn, "Slide 2")

        self.spectrometer_btn = self._plate_button("Spectrometer", (104, 104), RAINBOW_BTN_STYLE)
        self.spectrometer_btn.clicked.connect(lambda: self.open_spectrometer_plot())

        self.power_meter_btn = self._plate_button("", (104, 104), CIRCULAR_BTN_STYLE, "Power Meter")
        self.power_meter_btn.setIcon(make_gauge_icon(72))
        self.power_meter_btn.setIconSize(self.power_meter_btn.size() * 0.65)
        self.power_meter_btn.clicked.connect(lambda: self.open_power_meter_plot())

        self.t_btn = self._plate_button("T", (34, 34), T_BTN_STYLE, "T")

        button_stack = QVBoxLayout()
        button_stack.addWidget(self.spectrometer_btn)
        button_stack.addSpacing(12)
        button_stack.addWidget(self.power_meter_btn)

        t_button_stack = QVBoxLayout()
        t_button_stack.addStretch(1)
        t_button_stack.addWidget(self.t_btn)
        t_button_stack.addSpacing(8)

        plate_sensor_stack = QVBoxLayout()
        plate_sensor_stack.addWidget(self.plate_sensor_btn)
        plate_sensor_stack.addWidget(self.fluorescence_slide_btn)
        plate_sensor_stack.addWidget(self.resolution_slide_btn)

        # placed by hand between the T button and the power meter, not by the layout
        self._add_start_marker(characterization_box)

        characterization_panel.addStretch(1)
        characterization_panel.addLayout(plate_sensor_stack)
        characterization_panel.addSpacing(8)
        characterization_panel.addWidget(self.slide1_btn)
        characterization_panel.addSpacing(8)
        characterization_panel.addWidget(self.slide2_btn)
        characterization_panel.addSpacing(8)
        characterization_panel.addLayout(t_button_stack)
        characterization_panel.addSpacing(8)
        characterization_panel.addLayout(button_stack)
        return characterization_box

    def _plate_button(self: CameraAppHost, text: str, size: tuple[int, int], style: str, tooltip: str = "") -> QPushButton:
        """Create one fixed-size button of the plate."""
        button = QPushButton(text)
        button.setFixedSize(*size)
        button.setStyleSheet(style)
        button.setToolTip(tooltip)
        return button

    def _add_start_marker(self: CameraAppHost, characterization_box: QGroupBox) -> None:
        """Add the "S" marker and keep it in place when the box is resized."""
        start_marker = QLabel("S", characterization_box)
        start_marker.setFixedSize(18, 18)
        start_marker.setAlignment(Qt.AlignCenter)
        start_marker.setToolTip("Starting point")
        start_marker.setStyleSheet(START_MARKER_STYLE)
        start_marker.raise_()
        self.start_marker = start_marker

        def place_start_marker():
            t_pos = self.t_btn.mapTo(characterization_box, QPoint(0, 0))
            power_pos = self.power_meter_btn.mapTo(characterization_box, QPoint(0, 0))
            x = int((t_pos.x() + self.t_btn.width() + power_pos.x()) / 2 - start_marker.width() / 2 + 6)
            y = int(t_pos.y() + self.t_btn.height() / 2 - start_marker.height() / 2 + 6)
            start_marker.move(x, y)
            start_marker.raise_()

        original_resize_event = characterization_box.resizeEvent

        def characterization_resize_event(event):
            """
            update the start_marker position when characterization_box is resized
            """
            original_resize_event(event)
            QTimer.singleShot(0, place_start_marker)

        characterization_box.resizeEvent = characterization_resize_event
        QTimer.singleShot(0, place_start_marker)

    # ---------------------------------------------------------------------------------------------------------------------------------
    # Button Menus
    # ---------------------------------------------------------------------------------------------------------------------------------

    def _add_slide_menu(self: CameraAppHost, button: QPushButton, slide_name: str) -> None:
        """Let a slide button choose what is on that slide."""
        menu = QMenu(button)

        def set_slide_selection(selection):
            self.slide_selections[slide_name] = selection
            button.setText(f"{slide_name}\n{selection}")
            button.setToolTip(f"{slide_name}: {selection}")

        for option in SLIDE_OPTIONS:
            # create a menu item with option as label text and menu as parent
            action = QAction(option, menu)
            # ignore the first argument (checked)
            action.triggered.connect(lambda checked=False, value=option: set_slide_selection(value))
            menu.addAction(action)

        # clicking the button opens the menu
        button.setMenu(menu)

    def _add_plate_sensor_menu(self: CameraAppHost, button: QPushButton) -> None:
        """Let the plate sensor button choose the Cam 2 source, through characterization_camera_select."""
        menu = QMenu(button)
        camera_select = self.characterization_camera_select

        def plate_sensor_label():
            """
            output the plate sensor selection text
            """
            source_id = camera_select.currentData()
            if source_id == "dmk:0":
                return "DMK 27BUP031"
            if source_id == "daheng":
                return "Daheng Cam 2"
            return camera_select.currentText()

        def update_plate_sensor_text():
            """
            update the plate_sensor_button text when characterization_camera_select index is changed
            also change the tooltip
            """
            selection = plate_sensor_label()
            button.setText(f"Plate Image\nSensor\n{selection}" if selection else "Plate Image\nSensor")
            button.setToolTip(f"Plate image sensor: {selection}" if selection else "Plate image sensor")

        def set_plate_sensor(source_id):
            """
            update the characterization_camera_select index when a menu item is picked
            """
            index = camera_select.findData(source_id)
            if index < 0:
                return
            camera_select.setCurrentIndex(index)
            update_plate_sensor_text()

        # copy all options from characterization_camera_select to the menu
        for index in range(camera_select.count()):
            action = QAction(camera_select.itemText(index), menu)
            action.triggered.connect(lambda checked=False, value=camera_select.itemData(index): set_plate_sensor(value))
            menu.addAction(action)
        camera_select.currentIndexChanged.connect(lambda _=None: update_plate_sensor_text())

        button.setMenu(menu)
        update_plate_sensor_text()

    def _add_resolution_slide_menu(self: CameraAppHost, button: QPushButton) -> None:
        """Let the resolution target button choose the target."""
        menu = QMenu(button)

        def set_resolution_slide_selection(selection):
            self.resolution_slide_selection = selection
            button.setText(f"Resolution Test\nTarget: {selection}")
            button.setToolTip(f"Resolution Test Target: {selection}")

        for option in RESOLUTION_SLIDE_OPTIONS:
            action = QAction(option, menu)
            action.triggered.connect(lambda checked=False, value=option: set_resolution_slide_selection(value))
            menu.addAction(action)

        button.setMenu(menu)
