from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from usaf_interface.analyzers.base import ResolutionAnalyzer
from usaf_interface.core.registration import detect_long_lines, grid_frequency_signature
from usaf_interface.core.results import AnalyzerConfig, AnalyzerResult, OverlayItem, ThresholdReading

# the modules in Grid_distortion_reader import each other by bare name, so the folder must be on the path
sys.path.append(str(Path(__file__).resolve().parents[1] / "Grid_distortion_reader"))
import grid_wrappers

# the reader grades its confidence in words, the UI shows a number
CONFIDENCE = {"high": 0.95, "medium": 0.6, "low": 0.3}


@dataclass(slots=True)
class GridAnalyzerConfig(AnalyzerConfig):
    chart_type: str = "grid"


class GridAnalyzer(ResolutionAnalyzer):
    chart_type = "grid"
    display_name = "Grid / Grating"

    def __init__(self, config: GridAnalyzerConfig | None = None):
        super().__init__(config or GridAnalyzerConfig())
        self.config: GridAnalyzerConfig

    def probe(self, context) -> float:
        lines = detect_long_lines(context.gray_image)
        horizontal = 0
        vertical = 0
        oblique = 0
        for x1, y1, x2, y2 in lines:
            angle = abs(float(np.degrees(np.arctan2(y2 - y1, x2 - x1)))) % 180.0
            if angle < 15.0 or angle > 165.0:
                horizontal += 1
            elif 75.0 < angle < 105.0:
                vertical += 1
            else:
                oblique += 1

        if horizontal >= 2 and vertical >= 2 and oblique <= horizontal + vertical:
            return 0.95

        row_score, col_score = grid_frequency_signature(context.gray_image)
        max_score = max(row_score, col_score, 1.0)
        min_score = min(row_score, col_score)
        if min_score <= 0:
            return 0.15
        return min(0.95, 0.35 + 0.6 * min_score / max_score)

    def analyze(self, context) -> AnalyzerResult:
        threshold = self.config.contrast_threshold

        try:
            grid_result, nodes, _ = grid_wrappers.read_distortion(
                context.image_path, config_path=self.config.config_file_path
            )
        except Exception as exc:
            return AnalyzerResult(
                analyzer_id="grid",
                chart_type="grid",
                image_path=context.image_path,
                success=False,
                reading=ThresholdReading(
                    label="Largest grid distortion",
                    value="unresolved",
                    unit="%",
                    threshold=threshold,
                ),
                summary="Grid analysis failed.",
                error=str(exc),
            )

        distortion = grid_result["distortion"]
        max_percent = distortion["max_percent"]

        # one filled dot per node, sized to the grid. BGR: green = used in the fit, red = left out of it
        thickness = max(1, round(grid_result["pitch_px"] / 20))
        overlay_items = [
            OverlayItem(
                kind="point",
                points=[(round(x), round(y))],
                color=(0, 255, 0) if used else (0, 0, 255),
                thickness=thickness,
            )
            for x, y, used in zip(nodes["x_px"].tolist(), nodes["y_px"].tolist(), nodes["used"].tolist())
        ]

        return AnalyzerResult(
            analyzer_id="grid",
            chart_type="grid",
            image_path=context.image_path,
            success=True,
            reading=ThresholdReading(
                label="Largest grid distortion",
                value=f"{max_percent:+.3f}",
                numeric_value=max_percent,
                unit="%",
                threshold=threshold,
                passed=True,
            ),
            summary=(
                f"Distortion {max_percent:+.3f} % +/- {distortion['max_uncertainty_percent']:.3f} ({distortion['type']}), "
                f"{grid_result['pattern']} grid, {grid_result['nodes_used']} of {len(overlay_items)} nodes used, "
                f"reader confidence {grid_result['confidence']}."
            ),
            confidence=CONFIDENCE[grid_result["confidence"]],
            warnings=grid_result["reasons"] + grid_result["notes"],
            metrics=grid_result,
            overlay_items=overlay_items,
            metadata={"nodes": {name: values.tolist() for name, values in nodes.items()}},  # lists, for the JSON export
        )
