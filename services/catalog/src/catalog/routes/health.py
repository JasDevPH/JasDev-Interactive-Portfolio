import asyncio
from collections.abc import Awaitable
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from catalog.models import HealthStatus, ReadyStatus
from catalog.state import get_state

router = APIRouter()
CHECK_TIMEOUT_S = 1.0


async def _check(aw: Awaitable[Any]) -> Literal["ok", "fail"]:
    try:
        await asyncio.wait_for(aw, CHECK_TIMEOUT_S)
    except Exception:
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
        _check(state.db.command("ping")),
        _check(state.redis.ping()),
    )
    ok = mongo == "ok" and redis == "ok"
    body = ReadyStatus(
        status="ok" if ok else "unavailable", checks={"mongo": mongo, "redis": redis}
    )
    return JSONResponse(status_code=200 if ok else 503, content=body.model_dump(by_alias=True))
