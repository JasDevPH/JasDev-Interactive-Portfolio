import httpx
import pytest

from tests.conftest import create, project

pytestmark = pytest.mark.anyio


@pytest.mark.parametrize(
    "headers",
    [{}, {"X-Service-Key": "wrong-key-wrong-key"}, {"X-Service-Key": ""}],
    ids=["missing", "wrong", "empty"],
)
async def test_admin_endpoints_require_the_service_key(
    client: httpx.AsyncClient, admin_headers: dict[str, str], headers: dict[str, str]
) -> None:
    res = await client.post("/projects", json=project("nokey"), headers=headers)
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED"

    await create(client, admin_headers, slug="exists")
    patch = await client.patch("/projects/exists", json={"featured": True}, headers=headers)
    assert patch.status_code == 401
    assert (await client.get("/projects/exists")).json()["featured"] is False


async def test_auth_is_checked_before_the_body(client: httpx.AsyncClient) -> None:
    res = await client.post("/projects", json={"anything": 1})
    assert res.status_code == 401


async def test_create_applies_defaults_and_timestamps(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    body = await create(client, admin_headers, slug="new-one")
    assert body["highlights"] == []
    assert body["metrics"] == []
    assert body["images"] == []
    assert body["featured"] is False
    assert body["links"] == {}
    assert body["createdAt"] == body["updatedAt"]
    assert body["createdAt"].endswith("Z")


async def test_duplicate_slug_conflicts(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="dupe")
    res = await client.post("/projects", json=project("dupe"), headers=admin_headers)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "CONFLICT"


@pytest.mark.parametrize(
    ("override", "label"),
    [
        ({"slug": "Bad Slug"}, "slug"),
        ({"year": "2025"}, "year as string (strict)"),
        ({"year": 1999}, "year range"),
        ({"stack": []}, "empty stack"),
        ({"category": "game"}, "category"),
        ({"links": {"live": "javascript:alert(1)"}}, "unsafe link"),
        ({"featured": "yes"}, "featured as string"),
        ({"owner": "someone"}, "unknown field"),
    ],
)
async def test_create_validation(
    client: httpx.AsyncClient,
    admin_headers: dict[str, str],
    override: dict[str, object],
    label: str,
) -> None:
    res = await client.post("/projects", json=project("val", **override), headers=admin_headers)
    assert res.status_code == 400, label
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_patch_updates_fields_and_timestamp(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    before = await create(client, admin_headers, slug="edit")
    res = await client.patch(
        "/projects/edit",
        json={"featured": True, "links": {"repo": "https://github.com/jasdev/edit"}},
        headers=admin_headers,
    )
    assert res.status_code == 200
    after = res.json()
    assert after["featured"] is True
    assert after["links"] == {"repo": "https://github.com/jasdev/edit"}
    assert after["title"] == before["title"]
    assert after["updatedAt"] > before["updatedAt"]


@pytest.mark.parametrize(
    ("body", "label"),
    [({}, "empty"), ({"slug": "renamed"}, "slug is immutable"), ({"title": None}, "null")],
)
async def test_patch_validation(
    client: httpx.AsyncClient, admin_headers: dict[str, str], body: dict[str, object], label: str
) -> None:
    await create(client, admin_headers, slug="guarded")
    res = await client.patch("/projects/guarded", json=body, headers=admin_headers)
    assert res.status_code == 400, label


async def test_patch_unknown_project_404(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    res = await client.patch("/projects/ghost", json={"featured": True}, headers=admin_headers)
    assert res.status_code == 404


CASE_STUDY = {
    "problem": "Site teams lost hours to paper reports.",
    "solution": "Offline-first mobile reports synced to an ERP.",
    "architecture": [
        {"layer": "Frontend", "tech": ["Next.js"]},
        {"layer": "API", "tech": ["FastAPI", "Redis"]},
        {"layer": "Data", "tech": ["PostgreSQL"]},
    ],
}


async def test_case_study_fields_round_trip(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    created = await create(client, admin_headers, slug="with-case", **CASE_STUDY)
    for key, value in CASE_STUDY.items():
        assert created[key] == value
    detail = (await client.get("/projects/with-case")).json()
    assert detail["architecture"] == CASE_STUDY["architecture"]


async def test_case_study_fields_are_omitted_not_null(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    created = await create(client, admin_headers, slug="no-case")
    assert not {"problem", "solution", "architecture"} & set(created)
    listed = (await client.get("/projects")).json()["items"][0]
    assert "architecture" not in listed


async def test_patch_adds_architecture(
    client: httpx.AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create(client, admin_headers, slug="later-case")
    res = await client.patch(
        "/projects/later-case",
        json={"architecture": CASE_STUDY["architecture"]},
        headers=admin_headers,
    )
    assert res.status_code == 200
    assert res.json()["architecture"][1]["tech"] == ["FastAPI", "Redis"]


@pytest.mark.parametrize(
    ("override", "label"),
    [
        ({"architecture": []}, "empty architecture"),
        ({"architecture": [{"layer": "L", "tech": ["x"]}] * 7}, "too many layers"),
        ({"architecture": [{"layer": "L", "tech": []}]}, "layer without tech"),
        ({"architecture": [{"layer": "L", "tech": ["x"], "extra": 1}]}, "unknown layer field"),
        ({"problem": ""}, "empty problem"),
        ({"solution": "x" * 1001}, "solution too long"),
    ],
)
async def test_case_study_validation(
    client: httpx.AsyncClient,
    admin_headers: dict[str, str],
    override: dict[str, object],
    label: str,
) -> None:
    res = await client.post(
        "/projects", json=project("bad-case", **override), headers=admin_headers
    )
    assert res.status_code == 400, label


async def test_delete_project(client: httpx.AsyncClient, admin_headers: dict[str, str]) -> None:
    await create(client, admin_headers, slug="doomed")
    await client.get("/projects")  # warm the list cache

    assert (await client.delete("/projects/doomed")).status_code == 401
    res = await client.delete("/projects/doomed", headers=admin_headers)
    assert res.status_code == 204
    assert (await client.get("/projects/doomed")).status_code == 404
    listed = await client.get("/projects")
    assert listed.headers["x-cache"] == "MISS"
    assert "doomed" not in {p["slug"] for p in listed.json()["items"]}
    again = await client.delete("/projects/doomed", headers=admin_headers)
    assert again.status_code == 404
