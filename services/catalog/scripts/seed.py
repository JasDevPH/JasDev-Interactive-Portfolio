"""Load seed/projects.json into MongoDB (upsert by slug) and invalidate the cache.

Usage (from services/catalog):  uv run --env-file ../../.env python scripts/seed.py
"""

import asyncio
import json
import sys
from pathlib import Path

from pydantic import TypeAdapter, ValidationError
from pymongo import UpdateOne

from catalog.config import Settings
from catalog.db import ensure_indexes, projects, utcnow
from catalog.main import build_state
from catalog.models import ProjectInput

SEED_FILE = Path(__file__).resolve().parent.parent / "seed" / "projects.json"


async def seed(settings: Settings) -> tuple[int, int]:
    raw = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    items = TypeAdapter(list[ProjectInput]).validate_python(raw)  # strict validation

    state = build_state(settings)
    try:
        await ensure_indexes(state.db)
        now = utcnow()
        ops = [
            UpdateOne(
                {"slug": p.slug},
                {
                    "$set": {**p.model_dump(by_alias=True), "updatedAt": now},
                    "$setOnInsert": {"createdAt": now},
                },
                upsert=True,
            )
            for p in items
        ]
        result = await projects(state.db).bulk_write(ops, ordered=True)
        await state.cache.invalidate()
        return result.upserted_count, result.modified_count
    finally:
        await state.mongo.close()
        await state.redis.aclose()


def main() -> int:
    try:
        settings = Settings()
    except ValidationError as exc:
        print(f"invalid environment configuration:\n{exc}", file=sys.stderr)
        return 1
    try:
        inserted, updated = asyncio.run(seed(settings))
    except ValidationError as exc:
        print(f"seed data is invalid:\n{exc}", file=sys.stderr)
        return 1
    print(f"seeded projects: {inserted} inserted, {updated} updated")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
