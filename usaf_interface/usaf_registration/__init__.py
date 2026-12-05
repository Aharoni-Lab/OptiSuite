from .constants import UsafConfig
from .usaf_registration_protocol import UsafRegistrationProtocol


class UsafRegistration(UsafRegistrationProtocol):
    """USAF registration entry point; owns a per-instance UsafConfig."""

    def __init__(self, config: UsafConfig | None = None):
        self.C = config if config is not None else UsafConfig()


__all__ = ["UsafRegistration"]
