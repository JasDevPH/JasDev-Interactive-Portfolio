"""MongoDB access via PyMongo's native async API (Motor's official successor)."""

from datetime import UTC, datetime
from typing import Any

from pymongo import ASCENDING, DESCENDING, TEXT, AsyncMongoClient
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.database import AsyncDatabase

Doc = dict[str, Any]
PROJECTS = "projects"


def create_mongo_client(url: str) -> AsyncMongoClient[Doc]:
    return AsyncMongoClient(
        url,
        tz_aware=True,
        tzinfo=UTC,
        serverSelectionTimeoutMS=3_000,
        connectTimeoutMS=3_000,
        appname="catalog",
    )


def utcnow() -> datetime:
    """Current UTC time truncated to milliseconds, the precision MongoDB stores, so what a
    write returns is exactly what later reads return."""
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


def projects(db: AsyncDatabase[Doc]) -> AsyncCollection[Doc]:
    return db[PROJECTS]


async def ensure_indexes(db: AsyncDatabase[Doc]) -> None:
    """Idempotent: safe to run on every startup."""
    col = projects(db)
    await col.create_index([("slug", ASCENDING)], unique=True, name="slug_unique")
    await col.create_index([("stack", ASCENDING)], name="stack")
    await col.create_index([("year", DESCENDING), ("_id", DESCENDING)], name="year_id_sort")
    await col.create_index(
        [("title", TEXT), ("summary", TEXT), ("highlights", TEXT), ("stack", TEXT)],
        weights={"title": 10, "stack": 5, "summary": 3, "highlights": 1},
        default_language="english",
        name="text_search",
    )
