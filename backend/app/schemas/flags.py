"""feature flag request schemas (W6 §4)."""

from pydantic import BaseModel


class FeatureFlagPatchRequest(BaseModel):
    enabled: bool
