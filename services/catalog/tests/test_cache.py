from dataclasses import replace

import httpx
import pytest

from catalog.cache import Cache
from catalog.main import create_app
from catalog.state import AppState
from tests.conftest import create, unreachable_redis

pytestmark = pytest.mark.anyio


@pytest.mark.parametrize("path", ["/projects", "/projects?stack=TypeScript&limit=5", "/stacks"])
async def test_second_identical_request_is_a_cache_hit(
    client: httpx.AsyncClient, admin_headers: dict[str, str], path: str
) -> None:
    await create(client, admin_headers, slug="cached")
    first = await client.get(path)
    second = await client.get(path)
    assert first.headers["x-cache"] == "MISS"
    assert second.headers["x-cache"] == "HIT"
    assert second.json() == first.json()


async def test_detail_is_cached(client: httpx.AsyncClient, admin_headers: dict[str, str]) -> None:
    await create(client, admin_headers, slug="cached-detail")
    assert (await client.get("/projects/cached-detail")).headers["x-cache"] == "MISS"
    assert (await client.get("/projects/cached-detail")).headers["x-cache"] == "HIT"


async def test_different_queries_have_different_entries(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="a1")
    await client.get("/projects?limit=5")
    assert (await client.get("/projects?limit=6")).headers["x-cache"] == "MISS"


async def test_admin_create_invalidates_lists(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="first")
    await client.get("/projects")
    assert (await client.get("/projects")).headers["x-cache"] == "HIT"

    await create(client, admin_headers, slug="second")
    after = await client.get("/projects")
    assert after.headers["x-cache"] == "MISS"
    assert {p["slug"] for p in after.json()["items"]} == {"first", "second"}


async def test_admin_patch_invalidates_detail(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="patch-me", title="Old title")
    await client.get("/projects/patch-me")
    res = await client.patch(
        "/projects/patch-me", json={"title": "New title"}, headers=admin_headers
    )
    assert res.status_code == 200
    after = await client.get("/projects/patch-me")
    assert after.headers["x-cache"] == "MISS"
    assert after.json()["title"] == "New title"


async def test_entries_expire_with_ttl(
    client: httpx.AsyncClient, admin_headers: dict[str, str], state: AppState
) -> None:
    await create(client, admin_headers, slug="ttl")
    await client.get("/projects")
    keys = [k async for k in state.redis.scan_iter(match=f"{state.settings.cache_prefix}:g[0-9]*")]
    assert keys
    ttl = await state.redis.ttl(keys[0])
    assert 0 < ttl <= state.settings.cache_ttl_seconds


async def test_reads_still_work_when_redis_is_down(state: AppState) -> None:
    down = unreachable_redis()
    broken = replace(state, redis=down, cache=Cache(down, state.settings.cache_prefix, 60))
    app = create_app(state=broken)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        res = await c.get("/projects")
        assert res.status_code == 200
        assert res.headers["x-cache"] == "MISS"
        ready = await c.get("/ready")
        assert ready.status_code == 503
        assert ready.json()["checks"] == {"mongo": "ok", "redis": "fail"}
    await down.aclose()
