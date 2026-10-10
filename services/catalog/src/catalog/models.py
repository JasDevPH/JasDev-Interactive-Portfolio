"""API models. Mirror the zod schemas in packages/contracts (camelCase JSON, strict input)."""

from datetime import datetime
from typing import Annotated, Any, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    StringConstraints,
    model_serializer,
    model_validator,
)
from pydantic.alias_generators import to_camel

Category = Literal["web", "saas", "mobile", "ai", "enterprise", "tooling", "client"]
SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"

Slug = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=SLUG_PATTERN)]
WebUrl = Annotated[str, StringConstraints(max_length=2048, pattern=r"^https?://\S+$")]


class ApiModel(BaseModel):
    """camelCase on the wire, snake_case in Python."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class StrictInput(ApiModel):
    """Client input: unknown fields rejected, no type coercion (e.g. "2025" is not a year)."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="forbid", strict=True
    )


class ProjectMetric(StrictInput):
    label: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    value: Annotated[str, StringConstraints(min_length=1, max_length=60)]


class ProjectLinks(StrictInput):
    live: WebUrl | None = None
    repo: WebUrl | None = None
    case_study: WebUrl | None = None

    @model_serializer(mode="wrap")
    def _omit_unset(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        # Links are optional but never null in the contract: omit missing ones.
        data: dict[str, Any] = handler(self)
        return {k: v for k, v in data.items() if v is not None}


class ProjectImage(StrictInput):
    src: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    alt: Annotated[str, StringConstraints(min_length=1, max_length=200)]


Title = Annotated[str, StringConstraints(min_length=1, max_length=120)]
Summary = Annotated[str, StringConstraints(min_length=1, max_length=500)]
Role = Annotated[str, StringConstraints(min_length=1, max_length=120)]
StackItem = Annotated[str, StringConstraints(min_length=1, max_length=40)]
Highlight = Annotated[str, StringConstraints(min_length=1, max_length=300)]
Year = Annotated[int, Field(ge=2000, le=2100)]
CaseText = Annotated[str, StringConstraints(min_length=1, max_length=1000)]


class ArchitectureLayer(StrictInput):
    """One layer of a case-study architecture diagram."""

    layer: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    tech: Annotated[list[StackItem], Field(min_length=1, max_length=10)]


Architecture = Annotated[list[ArchitectureLayer], Field(min_length=1, max_length=6)]
OPTIONAL_PROJECT_KEYS = ("problem", "solution", "architecture")


class ProjectInput(StrictInput):
    title: Title
    slug: Slug
    summary: Summary
    role: Role
    stack: Annotated[list[StackItem], Field(min_length=1, max_length=30)]
    category: Category
    highlights: Annotated[list[Highlight], Field(max_length=20)] = []
    metrics: Annotated[list[ProjectMetric], Field(max_length=12)] = []
    links: ProjectLinks = ProjectLinks()
    images: Annotated[list[ProjectImage], Field(max_length=20)] = []
    featured: bool = False
    year: Year
    problem: CaseText | None = None
    solution: CaseText | None = None
    architecture: Architecture | None = None


class ProjectPatch(StrictInput):
    """Partial update. Slug is immutable (rejected as an unknown field); nulls are rejected."""

    title: Title | None = None
    summary: Summary | None = None
    role: Role | None = None
    stack: Annotated[list[StackItem], Field(min_length=1, max_length=30)] | None = None
    category: Category | None = None
    highlights: Annotated[list[Highlight], Field(max_length=20)] | None = None
    metrics: Annotated[list[ProjectMetric], Field(max_length=12)] | None = None
    links: ProjectLinks | None = None
    images: Annotated[list[ProjectImage], Field(max_length=20)] | None = None
    featured: bool | None = None
    year: Year | None = None
    problem: CaseText | None = None
    solution: CaseText | None = None
    architecture: Architecture | None = None

    @model_validator(mode="after")
    def _non_empty_no_nulls(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("patch must change at least one field")
        nulls = [f for f in self.model_fields_set if getattr(self, f) is None]
        if nulls:
            raise ValueError(f"{', '.join(sorted(nulls))} cannot be null")
        return self

    def changes(self) -> dict[str, Any]:
        return self.model_dump(by_alias=True, exclude_unset=True)


class Project(ApiModel):
    id: str
    title: str
    slug: str
    summary: str
    role: str
    stack: list[str]
    category: Category
    highlights: list[str]
    metrics: list[ProjectMetric]
    links: ProjectLinks
    images: list[ProjectImage]
    featured: bool
    year: int
    created_at: datetime
    updated_at: datetime
    problem: str | None = None
    solution: str | None = None
    architecture: list[ArchitectureLayer] | None = None

    @model_serializer(mode="wrap")
    def _omit_missing_case_study(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        # Case-study fields are optional in the contract: omitted (never null) when absent.
        data: dict[str, Any] = handler(self)
        for key in OPTIONAL_PROJECT_KEYS:
            if data.get(key) is None:
                data.pop(key, None)
        return data

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> "Project":
        data = {k: v for k, v in doc.items() if k != "_id"}
        return cls.model_validate({**data, "id": str(doc["_id"])})


class ProjectList(ApiModel):
    items: list[Project]
    next_cursor: str | None


class StackCount(ApiModel):
    stack: str
    count: int


class BenchResult(ApiModel):
    service: Literal["catalog"] = "catalog"
    n: int
    count: int
    duration_ms: float


class HealthStatus(ApiModel):
    status: Literal["ok"] = "ok"
    service: Literal["catalog"] = "catalog"


class ReadyStatus(ApiModel):
    status: Literal["ok", "unavailable"]
    service: Literal["catalog"] = "catalog"
    checks: dict[str, Literal["ok", "fail"]]


__all__ = [
    "BenchResult",
    "Category",
    "HealthStatus",
    "Project",
    "ProjectInput",
    "ProjectList",
    "ProjectPatch",
    "ReadyStatus",
    "StackCount",
]
