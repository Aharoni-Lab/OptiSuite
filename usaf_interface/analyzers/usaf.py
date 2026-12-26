from __future__ import annotations

import sys
from pathlib import Path
from dataclasses import dataclass

from usaf_interface.analyzers.base import ResolutionAnalyzer
from usaf_interface.core.results import AnalyzerConfig, AnalyzerResult, ContrastSample, OverlayItem, ThresholdReading

# the modules in USAF_registration_method import each other by bare name, so the folder must be on the path
sys.path.append(str(Path(__file__).resolve().parents[1] / "USAF_registration_method"))
import usaf_wrappers


@dataclass(slots=True)
class USAFAnalyzerConfig(AnalyzerConfig):
    chart_type: str = "usaf"
    show_preview: bool = False
    debug_mode: bool = False
    use_detection_fallback: bool = True
    allow_model_assist: bool = False
    flip_mode: str = "auto"
    flipped_target: bool = True
    auto_adjust: bool = False
    model_path: str = str()
    imgsz: int = 2048
    usaf_config_path: Path = None



class USAFAnalyzer(ResolutionAnalyzer):
    chart_type = "usaf"
    display_name = "USAF 1951"

    def __init__(self, config: USAFAnalyzerConfig | None = None):
        super().__init__(config or USAFAnalyzerConfig())
        self.config: USAFAnalyzerConfig

    def probe(self, context) -> float:
        """
        temp placeholder for the probe function
        """
        return 0.1

    def analyze(self, context) -> AnalyzerResult:
        warnings: list[str] = []
        threshold = self.config.contrast_threshold
        error = "No USAF element met the contrast threshold."
        resolved = None

        try:
            # the wrappers reuse the same registration for the same image and threshold
            reader_result, _, _ = usaf_wrappers._register(context.image_path, contrast=threshold)
            warnings.extend(reader_result["notes"])
            resolved = usaf_wrappers.read_group_element(context.image_path, contrast=threshold)
            scanlines = usaf_wrappers.read_scanlines(context.image_path, contrast=threshold)
        except Exception as exc:
            resolved = None
            error = str(exc)

        if resolved is None or resolved["name"] is None:
            reading = ThresholdReading(
                label="USAF threshold",
                value="unresolved",
                numeric_value=None,
                unit="group-element",
                threshold=threshold,
                passed=False,
            )
            return AnalyzerResult(
                analyzer_id="usaf",
                chart_type="usaf",
                image_path=context.image_path,
                success=False,
                reading=reading,
                summary="USAF analysis failed.",
                warnings=warnings,
                overlay_items=[],
                error=error,
                confidence=0.0,
            )

        best_focus_group = (resolved["group"], resolved["element"])
        rows = {(row["group"], row["element"]): row for row in reader_result["elements"]}
        overlay_items: list[OverlayItem] = []
        scanline_map: dict[str, dict] = {}

        # Add all scanlines to overlay_items for display and to scanline_map for the cross section plot
        #--------------------------------------------------------------------------------------------
        for line in scanlines:
            group, element = line["group"], line["element"]
            row = rows[(group, element)]
            pt_a, pt_b = (tuple(point) for point in line["points"])

            # BGR: green = resolved element, blue = passes the threshold, red = fails
            if (group, element) == best_focus_group:
                color = (0, 255, 0)
            elif row["passes"]:
                color = (255, 0, 0)
            else:
                color = (0, 0, 255)

            overlay_items.append(OverlayItem(
                kind="line",
                points=[pt_a, pt_b],
                color=color,
                thickness=2,
                text=f"G{group}E{element}{line['lines']}"
            ))

            entry = scanline_map.setdefault(f"{group}:{element}", {
                "group": group,
                "element": element,
                "score": min(row["contrast_H"], row["contrast_V"]),
                "lp_per_mm": row["lp_per_mm"],
                "resolution_mm": row["line_width_um"] / 1000.0,
            })
            orientation = "vertical" if line["lines"] == "V" else "horizontal"
            entry[orientation] = {"pt_a": pt_a, "pt_b": pt_b, "score": row[f"contrast_{line['lines']}"]}

        # the cross section plot needs both directions; an element cut by the frame has only one
        scanline_map = {key: entry for key, entry in scanline_map.items() if "vertical" in entry and "horizontal" in entry}
        #--------------------------------------------------------------------------------------------

        curve: list[ContrastSample] = []
        resolved_label = f"G{best_focus_group[0]} E{best_focus_group[1]}"
        resolved_frequency = rows[best_focus_group]["lp_per_mm"]
        resolved_resolution_mm = rows[best_focus_group]["line_width_um"] / 1000.0

        # store the contrast and frequency of every element measured in both directions in a list "curve"
        for index, entry in enumerate(scanline_map.values()):
            group, element = entry["group"], entry["element"]
            curve.append(
                ContrastSample(
                    index=index,
                    label=f"G{group} E{element}",
                    frequency=entry["lp_per_mm"],
                    contrast=entry["score"],
                    threshold_passed=rows[(group, element)]["passes"],
                    metadata={"group": group, "element": element},
                )
            )

        # detail for the best resolved element
        reading = ThresholdReading(
            label="Highest resolvable USAF element",
            value=resolved_label,
            numeric_value=resolved_frequency,
            unit="lp/mm",
            threshold=threshold,
            passed=True,
            details={
                "group": best_focus_group[0],
                "element": best_focus_group[1],
                "resolution_lp_mm": resolved_frequency,
                "resolution_mm": resolved_resolution_mm,
            },
        )

        return AnalyzerResult(
            analyzer_id="usaf",
            chart_type="usaf",
            image_path=context.image_path,
            success=True,
            reading=reading,
            summary=f"Resolved {resolved_label} above {threshold:.0%} contrast.",
            confidence=0.95,  # fixed value: the reader gives no confidence
            warnings=warnings,
            metrics={
                "group": best_focus_group[0],
                "element": best_focus_group[1],
                "resolved_frequency_lp_mm": resolved_frequency,
                "resolved_resolution_mm": resolved_resolution_mm,
            },
            contrast_curve=curve,
            overlay_items=overlay_items,
            metadata={
                "legacy_scores": [sample.contrast for sample in curve],
                "scanlines": scanline_map,
                "formula_source": "USAF 1951 / Thorlabs line-pairs formula",
            },
        )

