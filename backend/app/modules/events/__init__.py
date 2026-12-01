"""events module — analytics ingest, north-star metric, server-side hooks."""

from app.modules.events import router, service

__all__ = ["router", "service"]
