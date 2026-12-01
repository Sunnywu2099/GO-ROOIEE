"""notification outbox request schemas (W6 §3)."""

from typing import Any

from pydantic import BaseModel, Field


class NotificationDispatchRequest(BaseModel):
    channel: str = Field(min_length=1)
    template: str = Field(min_length=1)
    recipient: str = Field(min_length=1)
    payload: dict[str, Any] | None = None
