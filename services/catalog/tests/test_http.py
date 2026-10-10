"""Cross-cutting HTTP behaviour: error shape, standard headers, probes, config."""

import re

import httpx
import pytest
from pydantic import ValidationError

from catalog.main import create_app
from catalog.state import AppState
from tests.conftest import make_settings, unreachable_mongo_state

pytestmark = pytest.mark.anyio


async def test_health_and_standard_headers(client: httpx.AsyncClient) -> None:
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "catalog"}
    assert res.headers["x-service"] == "catalog"
    assert re.fullmatch(r"[0-9a-f-]{36}", res.headers["x-request-id"])
    assert re.fullmatch(r"\d+\.\d{2}ms", res.headers["x-response-time"])
    assert res.headers["x-content-type-options"] == "nosniff"


async def test_ready_ok(client: httpx.AsyncClient) -> None:
    res = await client.get("/ready")
    assert res.status_code == 200
    assert res.json() == {
        "status": "ok",
        "service": "catalog",
        "checks": {"mongo": "ok", "redis": "ok"},
    }


async def test_ready_503_when_mongo_is_down(state: AppState) -> None:
    down = unreachable_mongo_state(state.settings)
    app = create_app(state=down)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        res = await c.get("/ready")
    await down.mongo.close()
    await down.redis.aclose()
    assert res.status_code == 503
    assert res.json()["checks"] == {"mongo": "fail", "redis": "ok"}


async def test_request_id_echo_and_sanitising(client: httpx.AsyncClient) -> None:
    ok = await client.get("/health", headers={"X-Request-Id": "trace-abc_123"})
    assert ok.headers["x-request-id"] == "trace-abc_123"
    for bad in ["<script>", "a" * 200, "with space"]:
        res = await client.get("/health", headers={"X-Request-Id": bad})
        assert res.headers["x-request-id"] != bad


@pytest.mark.parametrize(
    ("method", "path"), [("GET", "/nope"), ("DELETE", "/projects"), ("PUT", "/health")]
)
async def test_unknown_route_or_method_is_404_standard_shape(
    client: httpx.AsyncClient, method: str, path: str
) -> None:
    res = await client.request(method, path)
    assert res.status_code == 404
    err = res.json()["error"]
    assert set(err) == {"code", "message", "requestId"}
    assert err["code"] == "NOT_FOUND"


async def test_malformed_json_and_oversized_bodies(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    headers = {**admin_headers, "Content-Type": "application/json"}
    bad = await client.post("/projects", content=b'{"title": ', headers=headers)
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "BAD_REQUEST"

    big = await client.post("/projects", content=b"x" * (200 * 1024), headers=headers)
    assert big.status_code == 413
    assert big.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


async def test_no_stack_traces_leak(client: httpx.AsyncClient) -> None:
    res = await client.get("/projects?cursor=%%%")
    assert "Traceback" not in res.text


async def test_docs_disabled_in_production(state: AppState) -> None:
    prod = make_settings(catalog_env="production", catalog_service_api_key="a-real-key-1234567890")
    state.settings = prod
    app = create_app(state=state)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        assert (await c.get("/docs")).status_code == 404
        assert (await c.get("/openapi.json")).status_code == 404


def test_config_fails_fast() -> None:
    with pytest.raises(ValidationError, match="mongodb://"):
        make_settings(mongo_url="postgres://x")
    with pytest.raises(ValidationError, match="at least 16"):
        make_settings(catalog_service_api_key="short")
    with pytest.raises(ValidationError, match="placeholder key is not allowed in production"):
        make_settings(catalog_env="production", catalog_service_api_key="change-me-service-key")
    assert make_settings(log_level="info").log_level == "INFO"
