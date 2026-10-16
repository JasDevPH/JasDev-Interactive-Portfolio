"""Per-IP rate limit: the gateway's sliding-window log, evaluated atomically in Redis.

Same algorithm and headers as the gateway (RateLimit-Limit/Remaining/Reset, Retry-After on 429),
so every public service behaves alike. Fails open: a Redis outage must not take reads down.
"""

import logging
import uuid
from dataclasses import dataclass

from fastapi import Request
from redis.asyncio import Redis
from redis.exceptions import RedisError

log = logging.getLogger("catalog.ratelimit")

# Redis server clock, so every worker agrees on "now". Rejected requests are not recorded,
# so a blocked client recovers as the window slides. Returns {allowed, count, ms to reset}.
SLIDING_WINDOW_LUA = """
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
local allowed = 0
if count < limit then
  redis.call('ZADD', KEYS[1], now, now .. '-' .. ARGV[3])
  count = count + 1
  allowed = 1
end
redis.call('PEXPIRE', KEYS[1], window)
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
local resetMs = window
if oldest[2] then resetMs = tonumber(oldest[2]) + window - now end
return { allowed, count, resetMs }
"""

# Probes are polled constantly by Railway and the status page; preflights carry no work.
EXEMPT_PATHS = frozenset({"/health", "/ready"})


@dataclass(frozen=True)
class Decision:
    allowed: bool
    limit: int
    remaining: int
    reset_seconds: int

    def headers(self) -> dict[str, str]:
        h = {
            "RateLimit-Limit": str(self.limit),
            "RateLimit-Remaining": str(self.remaining),
            "RateLimit-Reset": str(self.reset_seconds),
        }
        if not self.allowed:
            h["Retry-After"] = str(self.reset_seconds)
        return h


def client_ip(request: Request, trust_proxy: int) -> str:
    """Like Express `trust proxy = N`: skip N trusted hops from the right of X-Forwarded-For."""
    direct = request.client.host if request.client else "unknown"
    if trust_proxy <= 0:
        return direct
    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    if not hops:
        return direct
    return hops[max(0, len(hops) - trust_proxy)]


class RateLimiter:
    def __init__(self, redis: Redis, prefix: str, window_seconds: int, limit: int) -> None:
        self._script = redis.register_script(SLIDING_WINDOW_LUA)
        self._prefix = prefix
        self._window_ms = window_seconds * 1000
        self._limit = limit

    async def check(self, key: str) -> Decision | None:
        """None when Redis is unreachable (the caller lets the request through)."""
        try:
            allowed, count, reset_ms = await self._script(
                keys=[f"{self._prefix}:{key}"],
                args=[self._window_ms, self._limit, uuid.uuid4().hex],
            )
        except (RedisError, OSError) as exc:
            log.warning("rate limiter unavailable, allowing: %s", type(exc).__name__)
            return None
        return Decision(
            allowed=allowed == 1,
            limit=self._limit,
            remaining=max(0, self._limit - int(count)),
            reset_seconds=max(1, -(-int(reset_ms) // 1000)),
        )
