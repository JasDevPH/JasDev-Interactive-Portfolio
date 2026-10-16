"""Structured logs: valid JSON per line, shared field names, one access line per request."""

import json
import logging

import httpx
import pytest

from catalog.logs import JsonFormatter

pytestmark = pytest.mark.anyio


def test_formatter_emits_valid_json_even_with_quotes_and_extra_fields() -> None:
    record = logging.LogRecord("catalog", logging.WARNING, __file__, 1, 'bad "q" %s', ("x",), None)
    record.fields = {"requestId": "abc", "status": 429}
    out = json.loads(JsonFormatter().format(record))
    assert out["msg"] == 'bad "q" x'
    assert out["level"] == "warning"
    assert out["service"] == "catalog"
    assert out["requestId"] == "abc"
    assert out["status"] == 429
    assert out["time"].endswith("+00:00")


async def test_one_access_line_per_request_with_request_id(
    client: httpx.AsyncClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="catalog.access")
    res = await client.get("/stacks", headers={"X-Request-Id": "req-logs-1"})
    await client.get("/health")  # probes are not logged
    lines = [r for r in caplog.records if r.name == "catalog.access"]
    assert len(lines) == 1
    fields = lines[0].fields  # type: ignore[attr-defined]
    assert fields["requestId"] == "req-logs-1" == res.headers["x-request-id"]
    assert fields["method"] == "GET"
    assert fields["path"] == "/stacks"
    assert fields["status"] == 200
    assert fields["durationMs"] >= 0
