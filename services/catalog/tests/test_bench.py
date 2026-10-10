import json
from typing import Any

import httpx
import pytest

from catalog.primes import count_primes
from tests.conftest import PRIMES_FIXTURE

pytestmark = pytest.mark.anyio

CASES: list[dict[str, Any]] = json.loads(PRIMES_FIXTURE.read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=lambda c: f"n={c['n']}")
def test_count_primes_matches_shared_fixture(case: dict[str, int]) -> None:
    assert count_primes(case["n"]) == case["count"]


@pytest.mark.parametrize("case", CASES, ids=lambda c: f"n={c['n']}")
async def test_endpoint_matches_contract(client: httpx.AsyncClient, case: dict[str, int]) -> None:
    res = await client.get(f"/bench/primes?n={case['n']}")
    assert res.status_code == 200
    body = res.json()
    assert set(body) == {"service", "n", "count", "durationMs"}
    assert body["service"] == "catalog"
    assert body["n"] == case["n"]
    assert body["count"] == case["count"]
    assert isinstance(body["durationMs"], float | int)
    assert body["durationMs"] >= 0


# Same invalid inputs the gateway test suite rejects: identical behaviour across services.
@pytest.mark.parametrize(
    "qs",
    [
        "n=200001",
        "n=-5",
        "n=10.5",
        "n=1e3",
        "n=abc",
        "",
        "n=1&n=2",
        "n=10&debug=1",
        "n=",
        "n=%2010",
    ],
)
async def test_invalid_input_returns_400(client: httpx.AsyncClient, qs: str) -> None:
    res = await client.get(f"/bench/primes?{qs}")
    assert res.status_code == 400
    err = res.json()["error"]
    assert err["code"] == "VALIDATION_ERROR"
    assert err["requestId"] == res.headers["x-request-id"]
