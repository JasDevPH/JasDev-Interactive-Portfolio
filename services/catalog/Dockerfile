# syntax=docker/dockerfile:1
# Build context: services/catalog

FROM ghcr.io/astral-sh/uv:0.13.0 AS uv

FROM python:3.12.15-slim AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv
WORKDIR /src
# Dependencies first (cached layer), then the project itself (non-editable install).
COPY pyproject.toml uv.lock .python-version ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project
COPY src ./src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-editable

FROM python:3.12.15-slim AS runtime
RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app
# The virtualenv (with the installed package) is root-owned and read-only for the app user.
COPY --from=build /opt/venv /opt/venv
# Seed job (`python /app/scripts/seed.py`), used by the compose `catalog-seed` service.
COPY scripts /app/scripts
COPY seed /app/seed
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    CATALOG_WORKERS=2
USER app
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=5 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2).status == 200 else 1)"]
# CATALOG_HOST=:: listens on IPv6 too (dual-stack), e.g. for Railway's private network.
CMD ["sh", "-c", "exec uvicorn catalog.main:create_app --factory --host \"${CATALOG_HOST:-0.0.0.0}\" --port \"${CATALOG_PORT:-8000}\" --workers \"$CATALOG_WORKERS\" --no-server-header"]
