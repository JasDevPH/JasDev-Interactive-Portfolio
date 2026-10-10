"""Request id, timing and service headers, plus a request body size limit."""

import re
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from catalog.errors import error_response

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
            response = await call_next(request)

        response.headers["X-Request-Id"] = request.state.request_id
        response.headers["X-Service"] = "catalog"
        response.headers["X-Response-Time"] = f"{(time.perf_counter() - start) * 1000:.2f}ms"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
