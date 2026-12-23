"""Unified error codes (01 §6) and response envelope (01 §1.2)."""

from contextvars import ContextVar
from uuid import uuid4

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

request_id_ctx: ContextVar[str] = ContextVar("questly_request_id", default="")

# code -> (HTTP status, default message), from 01 §6
ERROR_CATALOG: dict[int, tuple[int, str]] = {
    10001: (400, "validation failed"),
    10002: (429, "rate limited"),
    10003: (409, "idempotency key reused with a different request"),
    10004: (400, "Idempotency-Key header is required"),
    10005: (409, "idempotency key is still processing"),
    20001: (401, "unauthenticated or token expired"),
    20002: (403, "permission denied"),
    20003: (403, "email not verified"),
    20004: (429, "verification email cooldown"),
    20005: (401, "invalid email or password"),
    20006: (409, "email already registered"),
    30001: (404, "task not found"),
    30002: (409, "task already accepted"),
    30003: (422, "task status does not allow this operation"),
    30004: (422, "task expired or unpublished"),
    # Phase 1: per-user task participation
    30005: (422, "task participation required before submitting"),
    30006: (409, "task participation state does not allow this operation"),
    40001: (404, "submission not found"),
    40002: (422, "text content must be at least 10 characters"),
    40003: (422, "GPS distance exceeds 500m"),  # reserved; W4 uses scoring, see scoring.py L2
    40004: (409, "duplicate submission or retry limit exceeded"),
    40006: (422, "old photo detected (EXIF time precedes task acceptance)"),
    50001: (422, "risk score exceeded 70, automatically rejected"),
    50002: (200, "risk score 30-70 or pHash hit, moved to manual queue"),
    50003: (409, "verification task already claimed"),
    50004: (422, "review SLA (48h) exceeded"),
    # W5: ledger / blindbox (F-07, 01 §6)
    60001: (422, "insufficient points"),
    60002: (422, "monthly blindbox limit reached (2)"),
    60003: (409, "duplicate ledger entry"),
    60004: (422, "ledger reconciliation difference is not zero"),
    # W6: tracking / events / notifications / feature flags
    # 70001 is reserved for a semantically invalid utm session on direct
    # service calls; HTTP parameter errors still map to the shared 10001.
    70001: (400, "invalid utm session"),
    70002: (400, "invalid event name"),
    70003: (400, "unsupported notification channel"),
    70004: (404, "feature flag not found"),
    50000: (500, "internal server error"),
}


class ApiError(Exception):
    def __init__(
        self,
        code: int,
        status_code: int | None = None,
        message: str | None = None,
        details: list[dict] | None = None,
    ) -> None:
        default_status, default_message = ERROR_CATALOG.get(code, (500, "error"))
        self.code = code
        self.status_code = status_code if status_code is not None else default_status
        self.message = message if message is not None else default_message
        self.details = details
        super().__init__(self.message)


def current_request_id() -> str:
    return request_id_ctx.get() or str(uuid4())


def ok(data: object = None, message: str = "ok") -> dict:
    return {
        "code": 0,
        "message": message,
        "request_id": current_request_id(),
        "data": data,
    }


def fail_response(
    code: int,
    status_code: int | None = None,
    message: str | None = None,
    details: list[dict] | None = None,
) -> JSONResponse:
    """Build an error Response from outside FastAPI's exception middleware."""
    default_status, default_message = ERROR_CATALOG.get(code, (500, "error"))
    return JSONResponse(
        status_code=status_code if status_code is not None else default_status,
        content=_fail_body(code, message if message is not None else default_message, details),
    )


def _fail_body(code: int, message: str, details: list[dict] | None = None) -> dict:
    body: dict = {
        "code": code,
        "message": message,
        "request_id": current_request_id(),
    }
    if details is not None:
        body["details"] = details
    return body


async def api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=_fail_body(exc.code, exc.message, exc.details),
    )


async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {
            "field": ".".join(str(p) for p in err.get("loc", [])[1:]) or "body",
            "reason": err.get("msg", "invalid value"),
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=400,
        content=_fail_body(10001, "validation failed", details),
    )


async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    mapping = {401: 20001, 403: 20002, 404: 30001, 409: 10003}
    code = mapping.get(exc.status_code, 10001 if exc.status_code < 500 else 50000)
    return JSONResponse(status_code=exc.status_code, content=_fail_body(code, str(exc.detail)))


async def unhandled_error_handler(_request: Request, _exc: Exception) -> JSONResponse:
    # 01 §6: never leak stack traces to the client; request_id is the lookup key.
    return JSONResponse(status_code=500, content=_fail_body(50000, "internal server error"))
