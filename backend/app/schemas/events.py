"""analytics event request schemas (W6 §2)."""

from typing import Any

from pydantic import BaseModel


class EventReportRequest(BaseModel):
    event_name: str
    session_id: str | None = None
    user_id: int | None = None
    properties: dict[str, Any] | None = None
    consent_given: bool
