from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import cv2

from usaf_interface.analyzers.base import ResolutionAnalyzer
from usaf_interface.core.contrast import dominant_frequency_1d, percentile_contrast, sample_along_circle
from usaf_interface.core.registration import detect_circle
from usaf_interface.core.results import AnalyzerConfig, AnalyzerResult, ContrastSample, OverlayItem, ThresholdReading

# the modules in Sector_star_reader import each other by bare name, so the folder must be on the path
sys.path.append(str(Path(__file__).resolve().parents[1] / "Sector_star_reader"))
import star_wrappers

# the reader grades its confidence in words, the UI shows a number
CONFIDENCE = {"high": 0.95, "medium": 0.6, "low": 0.3}
# BGR, matching the reader's own overlay: the spokes used, the MTF50 contour, the MTF10 ring
REGION_COLOR = (255, 191, 0)
MTF50_COLOR = (0, 165, 255)
MTF10_COLOR = (60, 20, 220)


@dataclass(slots=True)
class SiemensAnalyzerConfig(AnalyzerConfig):
    chart_type: str = "siemens"


class SiemensAnalyzer(ResolutionAnalyzer):
    chart_type = "siemens"
    display_name = "Siemens Star"

    def __init__(self, config: SiemensAnalyzerConfig | None = None):
        super().__init__(config or SiemensAnalyzerConfig())
        self.config: SiemensAnalyzerConfig

    def probe(self, context) -> float:
        circle = detect_circle(context.gray_image)
        if circle is None:
            return 0.15

        center = (float(circle[0]), float(circle[1]))
        radius = float(circle[2]) * 0.7
        profile = sample_along_circle(context.normalized_gray, center, radius, sample_count=720)
        contrast = percentile_contrast(profile)
        dominant_frequency, _amplitude = dominant_frequency_1d(profile, sample_spacing=1.0)
        gx = cv2.Sobel(context.gray_image, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(context.gray_image, cv2.CV_32F, 0, 1, ksize=3)
        gradient_magnitude = cv2.magnitude(gx, gy)
        edge_profile = sample_along_circle(gradient_magnitude, center, float(circle[2]), sample_count=360)
        edge_support = float(np.percentile(edge_profile, 25))
        if dominant_frequency is None or contrast < 0.15 or edge_support < 100.0:
            return 0.3
        return 0.9

    def analyze(self, context) -> AnalyzerResult:
        threshold = self.config.contrast_threshold

        try:
            star_result, curves, details = star_wrappers.read_star(
                context.image_path, config_path=self.config.config_file_path
            )
        except Exception as exc:
            return AnalyzerResult(
                analyzer_id="siemens",
                chart_type="siemens",
                image_path=context.image_path,
                success=False,
                reading=ThresholdReading(
                    label="MTF50",
                    value="unresolved",
                    unit="cycles/px",
                    threshold=threshold,
                ),
                summary="Star analysis failed.",
                error=str(exc),
            )

        mtf50 = star_result.get("mtf50")
        mtf10 = star_result.get("mtf10")
        mtf50_lp_mm = star_result.get("mtf50_lp_per_mm")
        value = f"{mtf50:.4f}" if isinstance(mtf50, (int, float)) else "unresolved"
        if isinstance(mtf50_lp_mm, (int, float)):
            value += f" ({mtf50_lp_mm:.1f} lp/mm)"

        samples = []
        for index, (frequency, contrast) in enumerate(zip(curves["freq"], curves["mtf_mean"])):
            if not np.isfinite(contrast):
                continue
            samples.append(
                ContrastSample(
                    index=index,
                    label=f"{frequency:.3f} cycles/px",
                    frequency=float(frequency),
                    contrast=float(contrast),
                    threshold_passed=float(contrast) >= threshold,
                )
            )

        return AnalyzerResult(
            analyzer_id="siemens",
            chart_type="siemens",
            image_path=context.image_path,
            success=True,
            reading=ThresholdReading(
                label="MTF50",
                value=value,
                numeric_value=float(mtf50) if isinstance(mtf50, (int, float)) else None,
                unit="cycles/px",
                threshold=threshold,
                passed=isinstance(mtf50, (int, float)),
                details={
                    "mtf10": mtf10,
                    "mtf10_lp_per_mm": star_result.get("mtf10_lp_per_mm"),
                    "cycles": star_result.get("cycles"),
                    "center_xy": star_result.get("center_xy"),
                },
            ),
            summary=(
                f"MTF50 {value}"
                + (f", MTF10 {mtf10:.4f} cycles/px" if isinstance(mtf10, (int, float)) else ", MTF10 unresolved")
                + f", {star_result.get('cycles')} spoke pairs, reader confidence {star_result.get('confidence')}."
            ),
            confidence=CONFIDENCE.get(star_result.get("confidence"), 0.3),
            warnings=list(star_result.get("confidence_reasons", [])) + list(star_result.get("notes", [])),
            metrics=star_result,
            contrast_curve=samples,
            overlay_items=self._overlay_items(details["geometry"], mtf50, mtf10, star_result.get("region", [])),
        )

    def _overlay_items(self, geometry, mtf50, mtf10, region) -> list[OverlayItem]:
        """The spokes that were measured, the MTF50 contour and the MTF10 ring, drawn the way the reader draws them."""
        items = [
            OverlayItem(
                kind="point",
                points=[(round(geometry.cx), round(geometry.cy))],
                color=(0, 255, 255),
                thickness=2,
            )
        ]
        phi = np.linspace(0, 2 * math.pi, 180, endpoint=False)
        # the region radii are in the star's own units; the tilt stretches them on the image
        normalized = geometry.B / math.sqrt(abs(np.linalg.det(geometry.B)))
        region_scale = 1.0 / np.hypot(
            normalized[0, 0] * np.cos(phi) + normalized[0, 1] * np.sin(phi),
            normalized[1, 0] * np.cos(phi) + normalized[1, 1] * np.sin(phi),
        )
        for inner, outer in region:
            items.append(self._ring(geometry, phi, inner * region_scale, REGION_COLOR))
            items.append(self._ring(geometry, phi, outer * region_scale, REGION_COLOR))
        # the radius where the spokes fall to 50 % and to 10 %, from the spoke count and the frequency
        stretch = np.abs(geometry.dtheta(phi))
        if isinstance(mtf50, (int, float)) and mtf50 > 0:
            items.append(self._ring(geometry, phi, geometry.cycles * stretch / (2 * math.pi * mtf50), MTF50_COLOR))
        if isinstance(mtf10, (int, float)) and mtf10 > 0:
            items.append(self._ring(geometry, phi, geometry.cycles * stretch / (2 * math.pi * mtf10), MTF10_COLOR))
        return items

    def _ring(self, geometry, phi, rho, color) -> OverlayItem:
        points = [
            (round(float(geometry.cx + r * math.cos(a))), round(float(geometry.cy + r * math.sin(a))))
            for a, r in zip(phi, rho)
        ]
        return OverlayItem(kind="polygon", points=points, color=color, thickness=2)

