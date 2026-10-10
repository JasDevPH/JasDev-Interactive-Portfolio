"""Redis cache-aside with generation-based invalidation.

Every key embeds a generation number (`<prefix>:g<gen>:...`). An admin write bumps the
generation, so all list/detail/stack entries become unreachable at once and simply expire
via their TTL. Redis failures never break reads: the cache is skipped (always a MISS).
"""

import hashlib
import json
import logging
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError

log = logging.getLogger("catalog.cache")


class Cache:
    def __init__(self, redis: Redis, prefix: str, ttl_seconds: int) -> None:
        self._redis = redis
        self._prefix = prefix
        self._ttl = ttl_seconds

    @property
    def _gen_key(self) -> str:
        return f"{self._prefix}:gen"

    async def _key(self, kind: str, params: dict[str, Any]) -> str:
        raw = await self._redis.get(self._gen_key)
        gen = raw.decode() if isinstance(raw, bytes) else (raw or "0")
        digest = hashlib.sha256(json.dumps(params, sort_keys=True).encode()).hexdigest()[:32]
        return f"{self._prefix}:g{gen}:{kind}:{digest}"

    async def get(self, kind: str, params: dict[str, Any]) -> Any | None:
        try:
            raw = await self._redis.get(await self._key(kind, params))
        except RedisError as exc:
            log.warning("cache read skipped: %s", exc)
            return None
        return json.loads(raw) if raw is not None else None

    async def set(self, kind: str, params: dict[str, Any], value: Any) -> None:
        try:
            await self._redis.set(await self._key(kind, params), json.dumps(value), ex=self._ttl)
        except RedisError as exc:
            log.warning("cache write skipped: %s", exc)

    async def invalidate(self) -> None:
        try:
            await self._redis.incr(self._gen_key)
        except RedisError as exc:
            # Entries still expire within the TTL; log loudly so this is visible.
            log.error("cache invalidation failed, stale for up to %ss: %s", self._ttl, exc)
