import httpx
import pytest

from catalog.main import create_app
from catalog.state import AppState
from tests.conftest import create, make_settings

pytestmark = pytest.mark.anyio


async def test_meta_counts_projects(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    assert (await client.get("/meta")).json() == {"projects": 0}
    await create(client, admin_headers, slug="m1")
    await create(client, admin_headers, slug="m2")
    assert (await client.get("/meta")).json() == {"projects": 2}


async def test_cache_invalidate_requires_key_and_clears_cache(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="cached")
    await client.get("/projects/cached")
    assert (await client.get("/projects/cached")).headers["x-cache"] == "HIT"

    denied = await client.post("/cache/invalidate")
    assert denied.status_code == 401
    assert (await client.get("/projects/cached")).headers["x-cache"] == "HIT"

    ok = await client.post("/cache/invalidate", headers=admin_headers)
    assert ok.status_code == 200
    assert ok.json() == {"invalidated": True}
    assert (await client.get("/projects/cached")).headers["x-cache"] == "MISS"


async def test_cors_allows_listed_origin_for_reads(state: AppState) -> None:
    state.settings = make_settings(cors_origins="http://localhost:3000, https://lab.example.dev/")
    app = create_app(state=state)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        res = await c.get("/meta", headers={"Origin": "http://localhost:3000"})
        assert res.headers["access-control-allow-origin"] == "http://localhost:3000"
        exposed = res.headers["access-control-expose-headers"]
        assert "X-Cache" in exposed
        assert "X-Response-Time" in exposed

        trailing = await c.get("/meta", headers={"Origin": "https://lab.example.dev"})
        assert trailing.headers["access-control-allow-origin"] == "https://lab.example.dev"

        pre = await c.options(
            "/projects",
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
        )
        assert pre.status_code == 200

        evil = await c.get("/meta", headers={"Origin": "https://evil.example"})
        assert "access-control-allow-origin" not in evil.headers

        write = await c.options(
            "/projects",
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"},
        )
        assert write.status_code == 400  # writes are never allowed cross-origin


async def test_no_cors_headers_when_not_configured(state: AppState) -> None:
    state.settings = make_settings(cors_origins="")
    app = create_app(state=state)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        res = await c.get("/meta", headers={"Origin": "http://localhost:3000"})
    assert "access-control-allow-origin" not in res.headers
