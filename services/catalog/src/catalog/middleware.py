"""Request id, timing and service headers, a request body size limit and the per-IP rate limit."""

import logging
import re
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from catalog.errors import error_response
from catalog.ratelimit import EXEMPT_PATHS, Decision, client_ip
from catalog.state import get_state, has_service_key

access_log = logging.getLogger("catalog.access")

SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9_-]{1,128}$")
MAX_BODY_BYTES = 100 * 1024


def install_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def request_context(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        start = time.perf_counter()
        incoming = request.headers.get("x-request-id", "")
        request.state.request_id = (
            incoming if SAFE_REQUEST_ID.fullmatch(incoming) else str(uuid.uuid4())
        )

        length = request.headers.get("content-length")
        if length is not None and (not length.isdigit() or int(length) > MAX_BODY_BYTES):
            response: Response = error_response(
                request, "PAYLOAD_TOO_LARGE", "Request body too large"
            )
        else:
            decision = await _rate_limit(request)
            if decision is not None and not decision.allowed:
                response = error_response(
                    request,
                    "RATE_LIMITED",
                    f"Too many requests, retry in {decision.reset_seconds}s",
                )
            else:
                try:
                    response = await call_next(request)
                except Exception:
                    # The 500 handler answers outside this middleware: log the line here.
                    _log_access(request, 500, start)
                    raise
            if decision is not None:
                response.headers.update(decision.headers())

        response.headers["X-Request-Id"] = request.state.request_id
        response.headers["X-Service"] = "catalog"
        response.headers["X-Response-Time"] = f"{(time.perf_counter() - start) * 1000:.2f}ms"
        _log_access(request, response.status_code, start)
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response


def _log_access(request: Request, status: int, start: float) -> None:
    """One structured line per request (probes skipped)."""
    if request.url.path == "/health":
        return
    access_log.info(
        "request",
        extra={
            "fields": {
                "requestId": request.state.request_id,
                "method": request.method,
                "path": request.url.path,
                "status": status,
                "durationMs": round((time.perf_counter() - start) * 1000, 1),
            }
        },
    )


async def _rate_limit(request: Request) -> Decision | None:
    """None = not limited: probes, preflights, the gateway (service key), or Redis down."""
    if request.url.path in EXEMPT_PATHS or request.method == "OPTIONS":
        return None
    state = get_state(request)
    if has_service_key(request, state.settings.catalog_service_api_key.get_secret_value()):
        return None
    return await state.limiter.check(client_ip(request, state.settings.trust_proxy))
