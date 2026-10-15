import asyncio
import logging
from collections.abc import Awaitable
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from catalog.models import HealthStatus, ReadyStatus
from catalog.state import get_state

router = APIRouter()
log = logging.getLogger("catalog.health")

# Longer than the Redis client's 2 s connect timeout: cancelling a check mid-handshake (TLS to a
# managed Redis or Atlas) can leave the client unusable, so the clients' own timeouts decide first.
CHECK_TIMEOUT_S = 2.5


async def _check(name: str, aw: Awaitable[Any]) -> Literal["ok", "fail"]:
    try:
        await asyncio.wait_for(aw, CHECK_TIMEOUT_S)
    except Exception as exc:  # any failure means "not ready"; say which and why
        log.warning("readiness check failed: %s (%s)", name, type(exc).__name__)
        return "fail"
    return "ok"


@router.get("/health")
async def health() -> HealthStatus:
    """Liveness: the process is up. Never touches dependencies."""
    return HealthStatus()


@router.get("/ready")
async def ready(request: Request) -> JSONResponse:
    """Readiness: MongoDB and Redis reachable (checked in parallel)."""
    state = get_state(request)
    mongo, redis = await asyncio.gather(
        _check("mongo", state.db.command("ping")),
        _check("redis", state.redis.ping()),
    )
    ok = mongo == "ok" and redis == "ok"
    body = ReadyStatus(
        status="ok" if ok else "unavailable", checks={"mongo": mongo, "redis": redis}
    )
    return JSONResponse(status_code=200 if ok else 503, content=body.model_dump(by_alias=True))
