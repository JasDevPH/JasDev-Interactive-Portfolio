"""Shared resources attached to the app (one set per worker process)."""

import hmac
from dataclasses import dataclass

from fastapi import Request
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from redis.asyncio import Redis

from catalog.cache import Cache
from catalog.config import Settings
from catalog.db import Doc
from catalog.errors import ApiError
from catalog.ratelimit import RateLimiter


@dataclass
class AppState:
    settings: Settings
    mongo: AsyncMongoClient[Doc]
    db: AsyncDatabase[Doc]
    redis: Redis
    cache: Cache
    limiter: RateLimiter


def get_state(request: Request) -> AppState:
    state: AppState = request.app.state.catalog
    return state


async def require_service_key(request: Request) -> None:
    """Admin writes: only callers holding the service key (the gateway) may pass."""
    expected = get_state(request).settings.catalog_service_api_key.get_secret_value()
    if not has_service_key(request, expected):
        raise ApiError("UNAUTHORIZED", "Missing or invalid service key")


def has_service_key(request: Request, expected: str) -> bool:
    provided = request.headers.get("x-service-key", "")
    # Constant-time comparison: response timing reveals nothing about the key.
    return bool(provided) and hmac.compare_digest(provided.encode(), expected.encode())
