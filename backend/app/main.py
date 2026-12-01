"""FastAPI app factory — route registration, unified errors, CORS, health."""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.core.errors import (
    ApiError,
    api_error_handler,
    http_exception_handler,
    ok,
    unhandled_error_handler,
    validation_error_handler,
)
from app.core.idempotency import IdempotencyMiddleware
from app.modules.admin.router import router as admin_router
from app.modules.blindbox.router import router as blindbox_router
from app.modules.events.router import router as events_router
from app.modules.flags.router import health_router, router as flags_router
from app.modules.identity.router import router as identity_router
from app.modules.ledger.router import router as ledger_router
from app.modules.notification.router import router as notification_router
from app.modules.submission.router import router as submission_router
from app.modules.task.router import router as task_router
from app.modules.tracking.router import router as tracking_router
from app.modules.verification.router import router as verification_router


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.project_name,
        version="1.0.0",
        description="ROOIEE API — Sprint1 skeleton (identity + task)",
    )

    # CORS is added last so it wraps the idempotency middleware and still
    # decorates error responses.
    app.add_middleware(IdempotencyMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)

    app.include_router(identity_router, prefix=settings.api_v1_prefix)
    app.include_router(task_router, prefix=settings.api_v1_prefix)
    app.include_router(submission_router, prefix=settings.api_v1_prefix)
    app.include_router(verification_router, prefix=settings.api_v1_prefix)
    app.include_router(ledger_router, prefix=settings.api_v1_prefix)
    app.include_router(blindbox_router, prefix=settings.api_v1_prefix)
    app.include_router(admin_router, prefix=settings.api_v1_prefix)
    # W6: tracking / events / outbox / flags.
    app.include_router(tracking_router, prefix=settings.api_v1_prefix)
    app.include_router(events_router, prefix=settings.api_v1_prefix)
    app.include_router(notification_router, prefix=settings.api_v1_prefix)
    app.include_router(flags_router, prefix=settings.api_v1_prefix)
    # /health is registered at the root in V1.0; expose dependencies at both
    # the root and the /api/v1 prefix so either client convention works.
    app.include_router(health_router)
    app.include_router(health_router, prefix=settings.api_v1_prefix)

    @app.get("/health", tags=["ops"])
    def health() -> dict:
        return ok({"status": "ok", "version": "1.0.0"})

    return app


app = create_app()
