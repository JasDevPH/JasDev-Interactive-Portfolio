"""App factory. Run with: uvicorn catalog.main:create_app --factory"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from redis.asyncio import Redis

from catalog.cache import Cache
from catalog.config import Settings
from catalog.db import create_mongo_client, ensure_indexes
from catalog.errors import install_error_handlers
from catalog.logs import configure_logging
from catalog.middleware import install_middleware
from catalog.observability import init_sentry
from catalog.ratelimit import RateLimiter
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
        limiter=RateLimiter(
            redis,
            f"{settings.cache_prefix}:rl",
            settings.rate_limit_window_seconds,
            settings.rate_limit_max,
        ),
    )


def create_app(settings: Settings | None = None, state: AppState | None = None) -> FastAPI:
    settings = settings or (state.settings if state else Settings())
    configure_logging(settings.log_level)
    if init_sentry(settings.sentry_dsn, settings.catalog_env, settings.railway_git_commit_sha):
        logging.getLogger("catalog").info("sentry error tracking on")
    owns_state = state is None

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app_state = app.state.catalog
        await ensure_indexes(app_state.db)
        # Open the Redis connection now, so the first readiness probe does not pay for the TLS
        # handshake. Best effort: /ready still reports Redis honestly if it is down.
        try:
            await app_state.redis.ping()
        except Exception as exc:
            logging.getLogger("catalog").warning(
                "redis not reachable at startup: %s", type(exc).__name__
            )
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
    if settings.cors_origin_list:
        # Added last = outermost, so error responses carry CORS headers too.
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origin_list,
            allow_methods=["GET"],
            allow_headers=["Content-Type", "X-Request-Id"],
            expose_headers=["X-Request-Id", "X-Response-Time", "X-Service", "X-Cache"],
            allow_credentials=False,
            max_age=600,
        )
    install_error_handlers(app)
    app.include_router(health.router)
    app.include_router(bench.router)
    app.include_router(projects.router)
    return app
