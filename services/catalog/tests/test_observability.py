"""Sentry: unexpected 500s are reported once, with the request id and no credentials."""

import json
from collections.abc import Iterator
from typing import Any

import httpx
import pytest
import sentry_sdk
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport

from catalog.errors import ApiError
from catalog.main import create_app
from catalog.observability import init_sentry
from catalog.state import AppState

pytestmark = pytest.mark.anyio


class MemoryTransport(Transport):
    def __init__(self, options: Any = None) -> None:
        super().__init__(options)
        self.events: list[dict[str, Any]] = []

    def capture_envelope(self, envelope: Envelope) -> None:
        event = envelope.get_event()
        if event is not None:
            self.events.append(dict(event))


@pytest.fixture
def transport() -> Iterator[MemoryTransport]:
    t = MemoryTransport()
    assert init_sentry("https://public@o0.ingest.sentry.io/0", "test", "abc123", transport=t)
    yield t
    sentry_sdk.get_client().close()
    sentry_sdk.init()  # back to a disabled client


def test_off_without_a_dsn() -> None:
    assert init_sentry("", "test", None) is False


async def test_reports_a_500_once_with_request_id_and_no_secrets(
    state: AppState, transport: MemoryTransport
) -> None:
    app = create_app(state=state)

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("kaboom")

    @app.get("/expected")
    async def expected() -> None:
        raise ApiError("NOT_FOUND", "nope")

    asgi = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=asgi, base_url="http://catalog.test") as c:
        res = await c.get(
            "/boom", headers={"X-Request-Id": "req-sentry-1", "X-Service-Key": "s" * 32}
        )
        assert res.status_code == 500
        assert (await c.get("/expected")).status_code == 404
    sentry_sdk.flush()

    assert len(transport.events) == 1
    event = transport.events[0]
    assert event["exception"]["values"][0]["value"] == "kaboom"
    assert event["tags"]["requestId"] == "req-sentry-1"
    assert event["tags"]["service"] == "catalog"
    assert event["release"] == "abc123"
    assert "s" * 32 not in json.dumps(event, default=str)
