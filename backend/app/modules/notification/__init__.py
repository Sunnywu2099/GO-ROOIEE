"""notification module — transactional outbox with local degradation (W6 §3)."""

from app.modules.notification import router, service

__all__ = ["router", "service"]
