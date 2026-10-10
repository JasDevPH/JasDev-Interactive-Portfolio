"""App factory. Run with: uvicorn catalog.main:create_app --factory"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from redis.asyncio import Redis

from catalog.cache import Cache
from catalog.config import Settings
from catalog.db import create_mongo_client, ensure_indexes
from catalog.errors import install_error_handlers
from catalog.middleware import install_middleware
from catalog.routes import bench, health, projects
from catalog.state import AppState


def build_state(settings: Settings) -> AppState:
    mongo = create_mongo_client(settings.mongo_url)
    redis = Redis.from_url(settings.redis_url, socket_timeout=2, socket_connect_timeout=2)
    return AppState(
        settings=settings,
        mongo=mongo,
        db=mongo[settings.mongo_db],
        redis=redis,
        cache=Cache(redis, settings.cache_prefix, settings.cache_ttl_seconds),
    )


def create_app(settings: Settings | None = None, state: AppState | None = None) -> FastAPI:
    settings = settings or (state.settings if state else Settings())
    logging.basicConfig(
        level=settings.log_level,
        format='{"time":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","msg":"%(message)s"}',
    )
    owns_state = state is None

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app_state = app.state.catalog
        await ensure_indexes(app_state.db)
        yield
        if owns_state:
            await app_state.mongo.close()
            await app_state.redis.aclose()

    is_prod = settings.catalog_env == "production"
    app = FastAPI(
        title="JasDev Catalog API",
        version="0.1.0",
        lifespan=lifespan,
        # Interactive docs only outside production; the service is internal.
        docs_url=None if is_prod else "/docs",
        redoc_url=None,
        openapi_url=None if is_prod else "/openapi.json",
    )
    app.state.catalog = state or build_state(settings)
    install_middleware(app)
    install_error_handlers(app)
    app.include_router(health.router)
    app.include_router(bench.router)
    app.include_router(projects.router)
    return app
