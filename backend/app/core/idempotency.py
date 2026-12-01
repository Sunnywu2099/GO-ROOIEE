"""Idempotency-Key middleware (01 §5.1) — SKELETON: in-memory dict.

Production TODO: swap `_STORE` for Redis with `SETNX`, 60s processing TTL /
24h done TTL, and per-user key prefix from the verified JWT `sub`. Business
tables also carry permanent unique constraints as the final backstop.
"""

import hashlib
import json
import time
import uuid
from dataclasses import dataclass

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import fail_response, request_id_ctx

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
TTL_DONE = 24 * 60 * 60
TTL_PROCESSING = 60


@dataclass
class _Record:
    fingerprint: str
    state: str  # "processing" | "done"
    status_code: int = 500
    headers: list[tuple[bytes, bytes]] | None = None
    body: bytes = b""
    ts: float = 0.0


_STORE: dict[str, _Record] = {}


def clear_idempotency_store() -> None:
    """Test helper — keeps fixtures isolated."""
    _STORE.clear()


def _fingerprint(method: str, path: str, body: bytes) -> str:
    try:
        normalized = json.dumps(
            json.loads(body or b"{}"), sort_keys=True, separators=(",", ":"), ensure_ascii=False
        )
    except (ValueError, TypeError):
        normalized = (body or b"").decode("utf-8", "replace")
    raw = f"{method}\n{path}\n{normalized}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _tenant(headers: dict[bytes, bytes]) -> str:
    token = headers.get(b"authorization", b"")
    # TODO: use decoded JWT sub (user_id) rather than the raw token hash.
    return hashlib.sha256(token).hexdigest()[:16] if token else "anon"


def _with_request_id(message: Message, rid: str) -> Message:
    if message["type"] == "http.response.start":
        headers = list(message.get("headers", []))
        if not any(k.lower() == b"x-request-id" for k, _ in headers):
            headers.append((b"x-request-id", rid.encode("latin-1")))
        return {**message, "headers": headers}
    return message


class IdempotencyMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        rid = headers.get(b"x-request-id", b"").decode("latin-1") or uuid.uuid4().hex
        ctx_token = request_id_ctx.set(rid)

        async def send_rid(message: Message) -> None:
            await send(_with_request_id(message, rid))

        try:
            method, path = scope["method"], scope["path"]
            if method not in WRITE_METHODS or not path.startswith("/api/v1"):
                await self.app(scope, receive, send_rid)
                return

            raw_key = headers.get(b"idempotency-key")
            if not raw_key:
                await fail_response(10004)(scope, receive, send_rid)
                return
            key = raw_key.decode("latin-1").strip()
            try:
                uuid.UUID(key)
            except ValueError:
                await fail_response(10004, message="Idempotency-Key must be a UUIDv4")(
                    scope, receive, send_rid
                )
                return

            chunks: list[bytes] = []
            while True:
                msg = await receive()
                chunks.append(msg.get("body", b""))
                if not msg.get("more_body", False):
                    break
            body = b"".join(chunks)

            fingerprint = _fingerprint(method, path, body)
            store_key = f"{_tenant(headers)}:{key}"
            now = time.time()
            record = _STORE.get(store_key)
            if record and now - record.ts > (TTL_DONE if record.state == "done" else TTL_PROCESSING):
                _STORE.pop(store_key, None)
                record = None

            if record is not None:
                if record.state == "processing":
                    await fail_response(10005)(scope, receive, send_rid)
                    return
                if record.fingerprint != fingerprint:
                    await fail_response(10003)(scope, receive, send_rid)
                    return
                replay_start: Message = {
                    "type": "http.response.start",
                    "status": record.status_code,
                    "headers": list(record.headers or []),
                }
                await send_rid(replay_start)
                await send_rid({"type": "http.response.body", "body": record.body})
                return

            _STORE[store_key] = _Record(fingerprint=fingerprint, state="processing", ts=now)

            async def replay_receive() -> Message:
                return {"type": "http.request", "body": body, "more_body": False}

            captured = {"status": 500, "headers": []}
            body_buf = bytearray()

            async def capture_send(message: Message) -> None:
                outgoing = _with_request_id(message, rid)
                if outgoing["type"] == "http.response.start":
                    captured["status"] = outgoing["status"]
                    captured["headers"] = list(outgoing.get("headers", []))
                elif outgoing["type"] == "http.response.body":
                    body_buf.extend(outgoing.get("body", b""))
                await send(outgoing)

            try:
                await self.app(scope, replay_receive, capture_send)
            finally:
                pending = _STORE.get(store_key)
                if pending is not None and pending.state == "processing":
                    if captured["status"] < 500:
                        pending.state = "done"
                        pending.status_code = captured["status"]
                        pending.headers = list(captured["headers"])
                        pending.body = bytes(body_buf)
                        pending.ts = time.time()
                    else:
                        # Retryable failure: release the placeholder.
                        _STORE.pop(store_key, None)
        finally:
            request_id_ctx.reset(ctx_token)
