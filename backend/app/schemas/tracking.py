"""tracking (utm attribution) request schemas (W6 §1)."""

from uuid import UUID

from pydantic import BaseModel, Field


class UtmReportRequest(BaseModel):
    session_id: UUID
    utm_source: str | None = None
    utm_medium: str | None = None
    utm_campaign: str | None = None
    utm_term: str | None = None
    utm_content: str | None = None
    landing_path: str = Field(min_length=1)
    consent_given: bool
    user_id: int | None = None
