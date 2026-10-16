"""Settings, validated once at startup (fail fast on missing or invalid env)."""

from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore", frozen=True)

    catalog_env: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    mongo_url: str
    mongo_db: str = Field(default="catalog", pattern=r"^[A-Za-z0-9_-]{1,64}$")
    redis_url: str

    # Service-to-service key: only the gateway holds it (admin writes).
    catalog_service_api_key: SecretStr = Field(min_length=16)

    cache_ttl_seconds: int = Field(default=60, ge=1, le=3600)
    # Namespace for Redis keys; tests use a random prefix to stay isolated.
    cache_prefix: str = Field(default="catalog", pattern=r"^[A-Za-z0-9:_-]{1,64}$")
    # Browser origins allowed to call read endpoints directly (the Lab). Comma-separated.
    cors_origins: str = ""

    # Per-IP limit on every endpoint except probes (same defaults as the gateway).
    rate_limit_max: int = Field(default=120, ge=1, le=100_000)
    rate_limit_window_seconds: int = Field(default=60, ge=1, le=86_400)
    # Proxy hops in front of the service whose X-Forwarded-For entries are trusted
    # (1 on Railway). 0 = use the socket address.
    trust_proxy: int = Field(default=0, ge=0, le=10)

    # Error tracking: empty = off. Railway provides the deployed commit for the release tag.
    sentry_dsn: str = ""
    railway_git_commit_sha: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @field_validator("log_level", mode="before")
    @classmethod
    def _upper_log_level(cls, v: object) -> object:
        # The shared .env uses lower-case levels (pino style); accept either case.
        return v.upper() if isinstance(v, str) else v

    @field_validator("mongo_url")
    @classmethod
    def _mongo_scheme(cls, v: str) -> str:
        if not v.startswith(("mongodb://", "mongodb+srv://")):
            raise ValueError("must be a mongodb:// or mongodb+srv:// URL")
        return v

    @field_validator("redis_url")
    @classmethod
    def _redis_scheme(cls, v: str) -> str:
        if not v.startswith(("redis://", "rediss://")):
            raise ValueError("must be a redis:// or rediss:// URL")
        return v

    @model_validator(mode="after")
    def _no_placeholder_key_in_prod(self) -> "Settings":
        key = self.catalog_service_api_key.get_secret_value()
        if self.catalog_env == "production" and key.lower().startswith("change-me"):
            raise ValueError(
                "CATALOG_SERVICE_API_KEY: placeholder key is not allowed in production"
            )
        return self
