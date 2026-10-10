"""Strict query-string parsing, matching the zod contracts exactly.

FastAPI silently ignores unknown or repeated query parameters; the shared contracts reject
them. These helpers read the raw query string so all three services behave identically.
"""

import base64
import binascii
import json
import re
from dataclasses import dataclass
from typing import get_args

from bson import ObjectId
from bson.errors import InvalidId
from starlette.datastructures import QueryParams

from catalog.errors import ApiError
from catalog.models import Category

BENCH_MAX_N = 200_000
_DIGITS_6 = re.compile(r"^\d{1,6}$")
_DIGITS_3 = re.compile(r"^\d{1,3}$")
_CATEGORIES = set(get_args(Category))


def _single_values(params: QueryParams, allowed: set[str]) -> dict[str, str]:
    items = params.multi_items()
    keys = [k for k, _ in items]
    unknown = sorted(set(keys) - allowed)
    if unknown:
        raise ApiError("VALIDATION_ERROR", f"query: unknown parameter '{unknown[0]}'")
    repeated = sorted({k for k in keys if keys.count(k) > 1})
    if repeated:
        raise ApiError("VALIDATION_ERROR", f"{repeated[0]}: must be given once")
    return dict(items)


def parse_bench_n(params: QueryParams) -> int:
    values = _single_values(params, {"n"})
    raw = values.get("n")
    if raw is None or not _DIGITS_6.fullmatch(raw) or int(raw) > BENCH_MAX_N:
        raise ApiError("VALIDATION_ERROR", f"n: must be an integer from 0 to {BENCH_MAX_N}")
    return int(raw)


@dataclass(frozen=True)
class Cursor:
    year: int
    last_id: ObjectId

    def encode(self) -> str:
        raw = json.dumps({"y": self.year, "id": str(self.last_id)}).encode()
        return base64.urlsafe_b64encode(raw).decode().rstrip("=")

    @staticmethod
    def decode(token: str) -> "Cursor":
        try:
            padded = token + "=" * (-len(token) % 4)
            data = json.loads(base64.urlsafe_b64decode(padded))
            year, last_id = data["y"], ObjectId(data["id"])
            if not isinstance(year, int):
                raise TypeError("year")
            return Cursor(year, last_id)
        except (ValueError, KeyError, TypeError, InvalidId, binascii.Error) as exc:
            raise ApiError("VALIDATION_ERROR", "cursor: invalid pagination cursor") from exc


@dataclass(frozen=True)
class ProjectQuery:
    stack: str | None
    category: str | None
    q: str | None
    cursor: Cursor | None
    limit: int

    def cache_params(self) -> dict[str, object]:
        return {
            "stack": self.stack,
            "category": self.category,
            "q": self.q,
            "cursor": self.cursor.encode() if self.cursor else None,
            "limit": self.limit,
        }


def parse_project_query(params: QueryParams) -> ProjectQuery:
    v = _single_values(params, {"stack", "category", "q", "cursor", "limit"})

    stack = v.get("stack")
    if stack is not None and not 1 <= len(stack) <= 40:
        raise ApiError("VALIDATION_ERROR", "stack: must be 1-40 characters")

    category = v.get("category")
    if category is not None and category not in _CATEGORIES:
        raise ApiError("VALIDATION_ERROR", f"category: must be one of {sorted(_CATEGORIES)}")

    q = v.get("q")
    if q is not None:
        q = q.strip()
        if not 1 <= len(q) <= 100:
            raise ApiError("VALIDATION_ERROR", "q: must be 1-100 characters")

    raw_cursor = v.get("cursor")
    if raw_cursor is not None and not 1 <= len(raw_cursor) <= 200:
        raise ApiError("VALIDATION_ERROR", "cursor: invalid pagination cursor")
    cursor = Cursor.decode(raw_cursor) if raw_cursor is not None else None

    raw_limit = v.get("limit")
    limit = 12
    if raw_limit is not None:
        if not _DIGITS_3.fullmatch(raw_limit) or not 1 <= int(raw_limit) <= 50:
            raise ApiError("VALIDATION_ERROR", "limit: must be an integer from 1 to 50")
        limit = int(raw_limit)

    return ProjectQuery(stack, category, q, cursor, limit)
