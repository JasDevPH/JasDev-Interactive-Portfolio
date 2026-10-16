"""Standard error shape shared by every service: {"error": {code, message, requestId}}."""

import logging
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from catalog.observability import capture_error

log = logging.getLogger("catalog")

ErrorCode = Literal[
    "VALIDATION_ERROR",
    "BAD_REQUEST",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "PAYLOAD_TOO_LARGE",
    "RATE_LIMITED",
    "INTERNAL_ERROR",
    "SERVICE_UNAVAILABLE",
]

# Mirrors ERROR_STATUS in packages/contracts.
ERROR_STATUS: dict[str, int] = {
    "VALIDATION_ERROR": 400,
    "BAD_REQUEST": 400,
    "UNAUTHORIZED": 401,
    "FORBIDDEN": 403,
    "NOT_FOUND": 404,
    "CONFLICT": 409,
    "PAYLOAD_TOO_LARGE": 413,
    "RATE_LIMITED": 429,
    "INTERNAL_ERROR": 500,
    "SERVICE_UNAVAILABLE": 503,
}


class ApiError(Exception):
    def __init__(self, code: ErrorCode, message: str) -> None:
        super().__init__(message)
        self.code: ErrorCode = code
        self.message = message
        self.status = ERROR_STATUS[code]


def request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


def error_response(request: Request, code: ErrorCode, message: str) -> JSONResponse:
    body = {"error": {"code": code, "message": message, "requestId": request_id(request)}}
    return JSONResponse(status_code=ERROR_STATUS[code], content=body)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError) -> JSONResponse:
        return error_response(request, exc.code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        first = errors[0] if errors else {}
        if first.get("type") == "json_invalid":
            return error_response(request, "BAD_REQUEST", "Malformed JSON body")
        loc = ".".join(str(p) for p in first.get("loc", ()) if p not in ("body", "query", "path"))
        msg = str(first.get("msg", "invalid request"))
        # 400 (not FastAPI's default 422) to match the shared contract.
        return error_response(request, "VALIDATION_ERROR", f"{loc or 'body'}: {msg}")

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code in (404, 405):
            # Same as the gateway: unknown route or method is a plain 404.
            msg = f"Route {request.method} {request.url.path} not found"
            return error_response(request, "NOT_FOUND", msg)
        log.warning("unexpected http exception %s", exc.status_code)
        return error_response(request, "INTERNAL_ERROR", "Internal server error")

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        log.exception("unhandled error (requestId=%s)", request_id(request))
        capture_error(exc, request_id(request))
        return error_response(request, "INTERNAL_ERROR", "Internal server error")
