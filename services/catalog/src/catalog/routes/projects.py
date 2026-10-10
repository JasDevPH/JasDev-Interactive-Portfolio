from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Request
from fastapi.responses import JSONResponse, Response
from pymongo import DESCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from catalog.db import projects, utcnow
from catalog.errors import ApiError
from catalog.models import (
    SLUG_PATTERN,
    Project,
    ProjectInput,
    ProjectList,
    ProjectPatch,
    StackCount,
)
from catalog.query import Cursor, ProjectQuery, parse_project_query
from catalog.state import get_state, require_service_key

router = APIRouter()
SlugParam = Annotated[str, Path(min_length=1, max_length=80, pattern=SLUG_PATTERN)]


def _cached(body: Any, hit: bool, status: int = 200) -> JSONResponse:
    return JSONResponse(
        status_code=status, content=body, headers={"X-Cache": "HIT" if hit else "MISS"}
    )


def _filter(q: ProjectQuery) -> dict[str, Any]:
    clauses: list[dict[str, Any]] = []
    if q.stack:
        clauses.append({"stack": q.stack})
    if q.category:
        clauses.append({"category": q.category})
    if q.q:
        clauses.append({"$text": {"$search": q.q}})
    if q.cursor:
        c = q.cursor
        clauses.append(
            {"$or": [{"year": {"$lt": c.year}}, {"year": c.year, "_id": {"$lt": c.last_id}}]}
        )
    return {"$and": clauses} if clauses else {}


@router.get("/projects")
async def list_projects(request: Request) -> JSONResponse:
    query = parse_project_query(request.query_params)
    state = get_state(request)
    params = query.cache_params()

    cached = await state.cache.get("list", params)
    if cached is not None:
        return _cached(cached, hit=True)

    cursor = (
        projects(state.db)
        .find(_filter(query))
        .sort([("year", DESCENDING), ("_id", DESCENDING)])
        .limit(query.limit + 1)
    )
    docs = await cursor.to_list()
    page, more = docs[: query.limit], len(docs) > query.limit
    next_cursor = Cursor(page[-1]["year"], page[-1]["_id"]).encode() if more and page else None
    body = ProjectList(
        items=[Project.from_doc(d) for d in page], next_cursor=next_cursor
    ).model_dump(mode="json", by_alias=True)

    await state.cache.set("list", params, body)
    return _cached(body, hit=False)


@router.get("/projects/{slug}")
async def get_project(request: Request, slug: SlugParam) -> JSONResponse:
    state = get_state(request)
    cached = await state.cache.get("detail", {"slug": slug})
    if cached is not None:
        return _cached(cached, hit=True)

    doc = await projects(state.db).find_one({"slug": slug})
    if doc is None:
        raise ApiError("NOT_FOUND", f"Project '{slug}' not found")
    body = Project.from_doc(doc).model_dump(mode="json", by_alias=True)
    await state.cache.set("detail", {"slug": slug}, body)
    return _cached(body, hit=False)


@router.get("/stacks")
async def list_stacks(request: Request) -> JSONResponse:
    state = get_state(request)
    cached = await state.cache.get("stacks", {})
    if cached is not None:
        return _cached(cached, hit=True)

    pipeline: list[dict[str, Any]] = [
        {"$unwind": "$stack"},
        {"$group": {"_id": "$stack", "count": {"$sum": 1}}},
        {"$sort": {"count": -1, "_id": 1}},
    ]
    rows = await (await projects(state.db).aggregate(pipeline)).to_list()
    body = [StackCount(stack=r["_id"], count=r["count"]).model_dump(by_alias=True) for r in rows]
    await state.cache.set("stacks", {}, body)
    return _cached(body, hit=False)


@router.post("/projects", status_code=201, dependencies=[Depends(require_service_key)])
async def create_project(request: Request, data: ProjectInput) -> JSONResponse:
    state = get_state(request)
    now = utcnow()
    doc = {**data.model_dump(by_alias=True), "createdAt": now, "updatedAt": now}
    try:
        result = await projects(state.db).insert_one(doc)
    except DuplicateKeyError as exc:
        raise ApiError("CONFLICT", f"A project with slug '{data.slug}' already exists") from exc
    await state.cache.invalidate()
    body = Project.from_doc({**doc, "_id": result.inserted_id}).model_dump(
        mode="json", by_alias=True
    )
    return JSONResponse(status_code=201, content=body)


@router.patch("/projects/{slug}", dependencies=[Depends(require_service_key)])
async def update_project(request: Request, slug: SlugParam, patch: ProjectPatch) -> JSONResponse:
    state = get_state(request)
    changes = {**patch.changes(), "updatedAt": utcnow()}
    doc = await projects(state.db).find_one_and_update(
        {"slug": slug}, {"$set": changes}, return_document=ReturnDocument.AFTER
    )
    if doc is None:
        raise ApiError("NOT_FOUND", f"Project '{slug}' not found")
    await state.cache.invalidate()
    return JSONResponse(content=Project.from_doc(doc).model_dump(mode="json", by_alias=True))


@router.get("/meta")
async def meta(request: Request) -> JSONResponse:
    """Live counts for the Lab's data-stores panel."""
    state = get_state(request)
    count = await projects(state.db).count_documents({})
    return JSONResponse(content={"projects": count})


@router.post("/cache/invalidate", dependencies=[Depends(require_service_key)])
async def invalidate_cache(request: Request) -> JSONResponse:
    """Drop every cached list/detail/stacks entry (generation bump). Service key only."""
    await get_state(request).cache.invalidate()
    return JSONResponse(content={"invalidated": True})


@router.delete("/projects/{slug}", dependencies=[Depends(require_service_key)])
async def delete_project(request: Request, slug: SlugParam) -> Response:
    """Delete a project (service key only) and invalidate every cached read."""
    state = get_state(request)
    result = await projects(state.db).delete_one({"slug": slug})
    if result.deleted_count == 0:
        raise ApiError("NOT_FOUND", f"Project '{slug}' not found")
    await state.cache.invalidate()
    return Response(status_code=204)
