from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import cv2
from ultralytics import YOLO

from usaf_interface.analyzers.contrast_chart import ContrastChartAnalyzer, ContrastChartAnalyzerConfig
from usaf_interface.analyzers.grid import GridAnalyzer, GridAnalyzerConfig
from usaf_interface.analyzers.siemens import SiemensAnalyzer, SiemensAnalyzerConfig
from usaf_interface.analyzers.slanted_edge import SlantedEdgeAnalyzer, SlantedEdgeAnalyzerConfig
from usaf_interface.analyzers.usaf import USAFAnalyzer, USAFAnalyzerConfig
from usaf_interface.core.registration import load_image_context
from usaf_interface.core.results import AnalyzerConfig, AnalyzerResult, ChartType, RouterDecision


SUPPORTED_CHART_TYPES: list[ChartType] = ["auto", "usaf", "siemens", "grid", "slanted_edge", "contrast"]

# the classifier's class names, and the chart type each one means. "null" is not one of those targets, so it is read as a grid
CLASS_TO_CHART: dict[str, ChartType] = {"usaf_1951": "usaf", "siemens_star": "siemens", "null": "grid"}
_classifier_models: dict[str, YOLO] = {}


def _classifier_model_path(config_path: Path | None) -> Path:
    if config_path is None or not Path(config_path).is_file():
        return Path("target_classifier.pt") # default model path
    with open(config_path, "r") as file:
        config = json.load(file)
    model_path = config.get("resolution", {}).get("classifier_model") if isinstance(config, dict) else None
    if not isinstance(model_path, str) or not model_path:
        raise ValueError("resolution.classifier_model must be the path of the classification model.")
    path = Path(model_path)
    if not path.is_file():
        path = Path(config_path).parent / model_path
    if not path.is_file():
        raise FileNotFoundError(f"Classification model not found: {model_path}")
    return path


def classify_target(image_path: str, config_path: Path | None) -> tuple[ChartType, float, dict[str, float]]:
    """Classify one image with the YOLOv8 model named in the config.

    Returns the chart type, its probability, and the probability of every class, keyed by chart type.
    A "null" result is returned as grid, with the probability the model gave "null".
    """
    model_path = str(_classifier_model_path(config_path))
    if model_path not in _classifier_models:
        _classifier_models[model_path] = YOLO(model_path)
    image = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if image is None:
        raise FileNotFoundError(f"Could not read image: {image_path}")
    image = cv2.resize(image, (512, 512))
    result = _classifier_models[model_path].predict(image, imgsz=512, verbose=False)[0]

    scores: dict[str, float] = {}
    for index, name in result.names.items():
        chart_type = CLASS_TO_CHART.get(str(name))
        if chart_type is not None:
            scores[chart_type] = float(result.probs.data[index])
    if not scores:
        raise ValueError(f"The classification model has none of these classes: {', '.join(CLASS_TO_CHART)}")

    best_chart_type = max(scores, key=scores.get)
    return best_chart_type, scores[best_chart_type], scores


class TargetRouter:
    def __init__(self, config: AnalyzerConfig | None = None):
        self.config = config or AnalyzerConfig()

    def _build_analyzers(self) -> dict[str, object]:
        return {
            "usaf": USAFAnalyzer(
                USAFAnalyzerConfig(
                    contrast_threshold=self.config.contrast_threshold,
                    show_preview=self.config.show_preview,
                    debug_mode=self.config.debug_mode,
                    use_detection_fallback=self.config.use_detection_fallback,
                    allow_model_assist=self.config.allow_model_assist,
                    flip_mode=self.config.flip_mode,
                    config_file_path=self.config.config_file_path,
                )
            ),
            "siemens": SiemensAnalyzer(
                SiemensAnalyzerConfig(
                    contrast_threshold=self.config.contrast_threshold,
                    show_preview=self.config.show_preview,
                    debug_mode=self.config.debug_mode,
                    config_file_path=self.config.config_file_path,
                )
            ),
            "grid": GridAnalyzer(
                GridAnalyzerConfig(
                    contrast_threshold=self.config.contrast_threshold,
                    show_preview=self.config.show_preview,
                    debug_mode=self.config.debug_mode,
                    config_file_path=self.config.config_file_path,
                )
            ),
            "slanted_edge": SlantedEdgeAnalyzer(
                SlantedEdgeAnalyzerConfig(
                    contrast_threshold=self.config.contrast_threshold,
                    show_preview=self.config.show_preview,
                    debug_mode=self.config.debug_mode,
                )
            ),
            "contrast": ContrastChartAnalyzer(
                ContrastChartAnalyzerConfig(
                    contrast_threshold=self.config.contrast_threshold,
                    show_preview=self.config.show_preview,
                    debug_mode=self.config.debug_mode,
                )
            ),
        }

    def route(self, image_path: str, override_chart_type: ChartType = "auto") -> tuple[RouterDecision, object]:
        """
        core routing logic for determining the best chart type for the image
        """
        analyzers = self._build_analyzers()

        if override_chart_type != "auto":
            return (
                RouterDecision(
                    chart_type=override_chart_type,
                    confidence=1.0,
                    reason="User override",
                    candidates={override_chart_type: 1.0},
                ),
                analyzers[override_chart_type],
            )

        best_chart_type, best_score, scores = classify_target(image_path, self.config.config_file_path)
        decision = RouterDecision(
            chart_type=best_chart_type,
            confidence=best_score,
            reason="YOLOv8 target classification",
            candidates=scores,
        )
        return decision, analyzers[best_chart_type]

    def analyze_image(self, image_path: str, override_chart_type: ChartType = "auto") -> tuple[RouterDecision, AnalyzerResult]:
        decision, analyzer = self.route(image_path, override_chart_type=override_chart_type)
        context = load_image_context(image_path)
        result = analyzer.analyze(context)
        result.confidence = max(result.confidence, decision.confidence)
        result.metadata["router"] = {
            "reason": decision.reason,
            "candidates": decision.candidates,
        }
        return decision, result

