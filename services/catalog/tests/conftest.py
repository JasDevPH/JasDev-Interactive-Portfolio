"""Tests run against the real compose MongoDB/Redis, isolated in the `<db>_test` database
and a random Redis key prefix, so they never touch seeded data."""

import uuid
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

import httpx
import pytest
from redis.asyncio import Redis

from catalog.config import Settings
from catalog.db import create_mongo_client, ensure_indexes, projects
from catalog.main import build_state, create_app
from catalog.state import AppState

ROOT = Path(__file__).resolve().parents[3]
ENV_FILE = ROOT / ".env"
PRIMES_FIXTURE = ROOT / "packages" / "contracts" / "fixtures" / "primes.json"


def make_settings(**overrides: Any) -> Settings:
    base = Settings(_env_file=ENV_FILE)
    defaults: dict[str, Any] = {
        "mongo_db": f"{base.mongo_db}_test",
        "cache_prefix": f"catalog-test-{uuid.uuid4().hex[:8]}",
        "catalog_env": "test",
    }
    return Settings(_env_file=ENV_FILE, **{**defaults, **overrides})


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
async def state(settings: Settings) -> AsyncIterator[AppState]:
    st = build_state(settings)
    await ensure_indexes(st.db)
    await projects(st.db).delete_many({})
    yield st
    await projects(st.db).delete_many({})
    keys = [k async for k in st.redis.scan_iter(match=f"{settings.cache_prefix}:*")]
    if keys:
        await st.redis.delete(*keys)
    await st.mongo.close()
    await st.redis.aclose()


@pytest.fixture
async def client(state: AppState) -> AsyncIterator[httpx.AsyncClient]:
    app = create_app(state=state)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://catalog.test") as c:
        yield c


@pytest.fixture
def admin_headers(settings: Settings) -> dict[str, str]:
    return {"X-Service-Key": settings.catalog_service_api_key.get_secret_value()}


def project(base_slug: str, **overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "title": f"Project {base_slug}",
        "slug": base_slug,
        "summary": f"Summary for {base_slug}",
        "role": "Full-stack developer",
        "stack": ["TypeScript"],
        "category": "web",
        "year": 2025,
    }
    return {**body, **overrides}


async def create(client: httpx.AsyncClient, headers: dict[str, str], **kw: Any) -> dict[str, Any]:
    slug = kw.pop("slug")
    res = await client.post("/projects", json=project(slug, **kw), headers=headers)
    assert res.status_code == 201, res.text
    data: dict[str, Any] = res.json()
    return data


def unreachable_redis() -> Redis:
    return Redis.from_url("redis://127.0.0.1:1", socket_timeout=0.3, socket_connect_timeout=0.3)


def unreachable_mongo_state(settings: Settings) -> AppState:
    st = build_state(settings)
    st.mongo = create_mongo_client("mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300")
    st.db = st.mongo[settings.mongo_db]
    return st
