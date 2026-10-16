"""Per-IP rate limit: sliding window in Redis, standard headers, exemptions, fail-open."""

import httpx
import pytest
from starlette.requests import Request

from catalog.config import Settings
from catalog.main import build_state, create_app
from catalog.ratelimit import RateLimiter, client_ip
from tests.conftest import make_settings, unreachable_redis

pytestmark = pytest.mark.anyio

LIMIT = 3


@pytest.fixture
def settings() -> Settings:
    # Overrides the conftest fixture: a tiny limit so the tests trip it quickly.
    return make_settings(rate_limit_max=LIMIT, rate_limit_window_seconds=60)


async def test_allows_up_to_the_limit_then_429_with_headers(client: httpx.AsyncClient) -> None:
    remaining = []
    for _ in range(LIMIT):
        res = await client.get("/stacks")
        assert res.status_code == 200
        assert res.headers["ratelimit-limit"] == str(LIMIT)
        remaining.append(int(res.headers["ratelimit-remaining"]))
    assert remaining == [2, 1, 0]

    blocked = await client.get("/projects")
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
    assert 1 <= int(blocked.headers["retry-after"]) <= 60
    assert blocked.headers["x-request-id"]


async def test_probes_and_preflights_are_exempt(client: httpx.AsyncClient) -> None:
    for _ in range(LIMIT + 2):
        assert (await client.get("/health")).status_code == 200
        assert (await client.get("/ready")).status_code == 200
    res = await client.get("/stacks")
    assert res.status_code == 200
    assert res.headers["ratelimit-remaining"] == str(LIMIT - 1)


async def test_the_gateway_with_the_service_key_is_not_limited(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    for _ in range(LIMIT + 2):
        res = await client.get("/stacks", headers=admin_headers)
        assert res.status_code == 200
        assert "ratelimit-limit" not in res.headers
    # A wrong key is just another visitor.
    for _ in range(LIMIT):
        await client.get("/stacks", headers={"X-Service-Key": "x" * 32})
    assert (await client.get("/stacks", headers={"X-Service-Key": "x" * 32})).status_code == 429


async def test_buckets_are_per_client_ip_behind_a_trusted_proxy(settings: Settings) -> None:
    st = build_state(make_settings(rate_limit_max=1, trust_proxy=1))
    app = create_app(state=st)
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://catalog.test") as c:
            a = {"X-Forwarded-For": "198.51.100.7"}
            b = {"X-Forwarded-For": "203.0.113.9"}
            assert (await c.get("/stacks", headers=a)).status_code == 200
            assert (await c.get("/stacks", headers=a)).status_code == 429
            assert (await c.get("/stacks", headers=b)).status_code == 200
    finally:
        keys = [k async for k in st.redis.scan_iter(match=f"{st.settings.cache_prefix}:*")]
        if keys:
            await st.redis.delete(*keys)
        await st.mongo.close()
        await st.redis.aclose()


async def test_fails_open_when_redis_is_down(settings: Settings) -> None:
    st = build_state(settings)
    st.redis = unreachable_redis()
    st.limiter = RateLimiter(st.redis, "x", 60, 1)
    app = create_app(state=st)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://catalog.test") as c:
        res = await c.get("/meta")
        assert res.status_code != 429
        assert "ratelimit-limit" not in res.headers
    await st.mongo.close()
    await st.redis.aclose()


def _request(xff: str | None, host: str = "10.0.0.2") -> Request:
    headers = [(b"x-forwarded-for", xff.encode())] if xff is not None else []
    return Request({"type": "http", "headers": headers, "client": (host, 1234)})


@pytest.mark.parametrize(
    ("xff", "hops", "expected"),
    [
        (None, 1, "10.0.0.2"),  # no header: the socket address
        ("198.51.100.7", 0, "10.0.0.2"),  # proxy not trusted: header ignored (spoofable)
        ("198.51.100.7", 1, "198.51.100.7"),
        ("6.6.6.6, 198.51.100.7", 1, "198.51.100.7"),  # spoofed left entry is skipped
        ("6.6.6.6, 198.51.100.7, 10.1.1.1", 2, "198.51.100.7"),
        ("198.51.100.7", 3, "198.51.100.7"),  # fewer hops than trusted: leftmost
    ],
)
def test_client_ip(xff: str | None, hops: int, expected: str) -> None:
    assert client_ip(_request(xff), hops) == expected
