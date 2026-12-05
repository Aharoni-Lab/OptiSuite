"""Typed host shared by UsafRegistration and its mixins.

Mixin methods annotate self as UsafRegistrationProtocol. The protocol
inherits the mixins and declares instance state, and it does not redeclare
mixin methods, so static lookup of self.method lands on the mixin.
"""

from __future__ import annotations

from .constants import UsafConfig
from .classic_warp import ClassicWarpMixin
from .elastix_warp import ElastixWarpMixin
from .helper import HelperMixin
from .pattern_crop import PatternCropMixin
from .pt_adjust import PtAdjustMixin
from .scoring import ScoringMixin
from .sift_warp import SiftWarpMixin
from .transforms import TransformsMixin
from .usaf_algo import UsafAlgoMixin
from .yolo_model import YoloModelMixin

class UsafRegistrationProtocol(
    ClassicWarpMixin,
    ElastixWarpMixin,
    HelperMixin,
    PatternCropMixin,
    PtAdjustMixin,
    ScoringMixin,
    SiftWarpMixin,
    TransformsMixin,
    UsafAlgoMixin,
    YoloModelMixin,
):
    """Intermediate base that restores static linking across the mixins."""

    C: UsafConfig
