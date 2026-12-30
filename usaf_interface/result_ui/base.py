"""What every target's part of the "Output Data And Plot" panel has in common."""
from __future__ import annotations

from abc import ABC, abstractmethod

from PIL import Image

from usaf_interface.core.results import AnalyzerResult


class ResultUI(ABC):
    """
    The result ui of one target. ResolutionApp owns one object per target and shows one at a time.
    A new target needs a subclass with the abstract methods below, and an entry in ResolutionApp.result_uis.
    """

    def __init__(self, app):
        self.app = app                                          # the ResolutionApp, for the preview, the results list and the export
        self.frames = ()                                        # the outer frames of this ui, set by build_result_ui
        self.current_plot_image: Image.Image | None = None      # a Pillow Image copy of the plot for export purpose

    def show_result_ui(self) -> None:
        for frame in self.frames:
            frame.grid()

    def hide_result_ui(self) -> None:
        # grid_remove remembers the position, so grid() puts the frame back in the same place
        for frame in self.frames:
            frame.grid_remove()

    @abstractmethod
    def build_result_ui(self, details_frame) -> None:
        """Create the widgets in row 0 to 2 of the details frame and set self.frames."""

    @abstractmethod
    def update_result_ui(self, result: AnalyzerResult) -> None:
        """Fill the output fields and the plot from a result, which may be a failed one."""

    @abstractmethod
    def clear_result_ui(self) -> None:
        """Empty the output fields and the plot."""

    @abstractmethod
    def _show_result_details(self, decision, result: AnalyzerResult) -> str:
        """Return the details text; ResolutionApp puts it in the text box."""
