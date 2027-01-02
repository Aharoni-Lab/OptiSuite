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
        return 0.1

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
