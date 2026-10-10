import httpx
import pytest

from tests.conftest import create

pytestmark = pytest.mark.anyio


async def seed(client: httpx.AsyncClient, headers: dict[str, str]) -> None:
    await create(
        client,
        headers,
        slug="erp",
        stack=["Next.js", "PostgreSQL"],
        category="enterprise",
        year=2026,
        title="Construction ERP",
        summary="Site reports and crews",
    )
    await create(
        client,
        headers,
        slug="journal",
        stack=["React", "FastAPI"],
        category="saas",
        year=2026,
        title="Trading journal",
        summary="AI review of trades",
    )
    await create(
        client,
        headers,
        slug="hris",
        stack=["Laravel"],
        category="enterprise",
        year=2024,
        title="HRIS",
        summary="Multi-tenant HR",
    )
    await create(
        client,
        headers,
        slug="pagenova",
        stack=["Next.js", "Stripe"],
        category="saas",
        year=2023,
        title="PageNova",
        summary="Landing page builder",
    )
    await create(
        client,
        headers,
        slug="toolkit",
        stack=["Pine Script"],
        category="tooling",
        year=2023,
        title="NQ toolkit",
        summary="Trading indicators",
    )


def slugs(res: httpx.Response) -> list[str]:
    return [p["slug"] for p in res.json()["items"]]


async def test_list_returns_contract_shape_newest_first(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await seed(client, admin_headers)
    res = await client.get("/projects")
    assert res.status_code == 200
    body = res.json()
    assert set(body) == {"items", "nextCursor"}
    assert body["nextCursor"] is None
    years = [p["year"] for p in body["items"]]
    assert years == sorted(years, reverse=True)
    item = body["items"][0]
    assert set(item) == {
        "id",
        "title",
        "slug",
        "summary",
        "role",
        "stack",
        "category",
        "highlights",
        "metrics",
        "links",
        "images",
        "featured",
        "year",
        "createdAt",
        "updatedAt",
    }
    assert item["links"] == {}  # optional links are omitted, never null


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("stack=Next.js", {"erp", "pagenova"}),
        ("stack=Laravel", {"hris"}),
        ("category=saas", {"journal", "pagenova"}),
        ("category=enterprise&stack=Next.js", {"erp"}),
        ("q=trading", {"journal", "toolkit"}),
        ("q=trading&category=tooling", {"toolkit"}),
        ("stack=COBOL", set()),
    ],
)
async def test_filters_and_search(
    client: httpx.AsyncClient, admin_headers: dict[str, str], query: str, expected: set[str]
) -> None:
    await seed(client, admin_headers)
    res = await client.get(f"/projects?{query}")
    assert res.status_code == 200
    assert set(slugs(res)) == expected


async def test_cursor_pagination_walks_every_item_once(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await seed(client, admin_headers)
    seen: list[str] = []
    url = "/projects?limit=2"
    pages = 0
    while url:
        res = await client.get(url)
        assert res.status_code == 200
        body = res.json()
        assert len(body["items"]) <= 2
        seen += [p["slug"] for p in body["items"]]
        pages += 1
        url = f"/projects?limit=2&cursor={body['nextCursor']}" if body["nextCursor"] else ""
    assert pages == 3
    assert len(seen) == len(set(seen)) == 5
    full = slugs(await client.get("/projects?limit=50"))
    assert seen == full  # same order as a single page


async def test_pagination_with_filter(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await seed(client, admin_headers)
    first = (await client.get("/projects?category=saas&limit=1")).json()
    second = (
        await client.get(f"/projects?category=saas&limit=1&cursor={first['nextCursor']}")
    ).json()
    assert [first["items"][0]["slug"], second["items"][0]["slug"]] == ["journal", "pagenova"]
    assert second["nextCursor"] is None


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=51",
        "limit=ten",
        "cursor=not-a-cursor",
        "cursor=eyJ5IjoiMjAyNSIsImlkIjoieCJ9",  # {"y":"2025","id":"x"}
        "category=game",
        "q=%20%20",
        "sort=desc",
        "stack=a&stack=b",
    ],
)
async def test_invalid_queries_return_400(client: httpx.AsyncClient, query: str) -> None:
    res = await client.get(f"/projects?{query}")
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_detail_and_404(client: httpx.AsyncClient, admin_headers: dict[str, str]) -> None:
    created = await create(client, admin_headers, slug="detail-me")
    res = await client.get("/projects/detail-me")
    assert res.status_code == 200
    assert res.json() == created

    missing = await client.get("/projects/nope")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"
    bad = await client.get("/projects/Not_A_Slug")
    assert bad.status_code == 400


async def test_stack_counts(client: httpx.AsyncClient, admin_headers: dict[str, str]) -> None:
    await seed(client, admin_headers)
    res = await client.get("/stacks")
    assert res.status_code == 200
    body = res.json()
    assert body[0] == {"stack": "Next.js", "count": 2}
    counts = {r["stack"]: r["count"] for r in body}
    assert counts["Laravel"] == 1
    assert sum(counts.values()) == 8
    # Highest count first, then alphabetical.
    assert body == sorted(body, key=lambda r: (-r["count"], r["stack"]))
