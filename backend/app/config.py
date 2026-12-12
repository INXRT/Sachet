"""Centralized configuration for Project Sachet."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
DATASETS_DIR = ROOT_DIR / "datasets"
INTAKE_DIR = ROOT_DIR / "intake"

_NON_LIBPQ_QUERY_PARAMS = {
    "pgbouncer",
    "supa",
    "connection_limit",
    "pool_timeout",
    "schema",
}

_POSTGRES_ENV_PRIORITY = (
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_PRISMA_URL",
    "POSTGRES_URL_NON_POOLING",
    "SUPABASE_DB_URL",
    "SUPABASE_POSTGRES_URL",
    "NEON_DATABASE_URL",
)


def resolve_raw_database_url(explicit_url: str | None = None) -> str:
    """Resolve Postgres connection URL across standard and Vercel Supabase/Neon env vars."""
    if explicit_url and explicit_url.strip():
        return explicit_url.strip()

    for key in _POSTGRES_ENV_PRIORITY:
        val = os.environ.get(key, "").strip()
        if val:
            return val

    # Support custom Vercel Marketplace integration prefixes (e.g. SACHET_POSTGRES_URL)
    for suffix in (
        "_POSTGRES_URL",
        "_POSTGRES_PRISMA_URL",
        "_POSTGRES_URL_NON_POOLING",
        "_DATABASE_URL",
    ):
        for key in sorted(os.environ):
            if key.endswith(suffix):
                val = os.environ.get(key, "").strip()
                if val.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
                    return val

    return ""


def normalize_database_url(raw_url: str | None, is_vercel: bool) -> tuple[str, bool]:
    """Normalize DB connection URLs for SQLAlchemy 2.x + psycopg3 or local SQLite.

    Strips Supabase/Prisma/PgBouncer non-libpq query parameters (e.g. `supa`,
    `pgbouncer`) that cause psycopg3 connection errors, while preserving
    `sslmode` (defaulting to `require` on hosted Supabase/Neon endpoints).

    Returns (normalized_url, is_ephemeral_sqlite).
    """
    url = (raw_url or "").strip()
    if not url:
        if is_vercel:
            return "sqlite:////tmp/sachet.db", True
        db_path = (ROOT_DIR / "sachet.db").as_posix()
        return f"sqlite:///{db_path}", False

    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    if url.startswith("postgresql+psycopg://"):
        parts = urlsplit(url)
        filtered_params = [
            (k, v)
            for k, v in parse_qsl(parts.query, keep_blank_values=True)
            if k.lower() not in _NON_LIBPQ_QUERY_PARAMS
        ]
        param_keys = {k.lower() for k, _ in filtered_params}
        host = (parts.hostname or "").lower()
        if "sslmode" not in param_keys and (
            "supabase." in host or "neon.tech" in host or is_vercel
        ):
            filtered_params.append(("sslmode", "require"))

        clean_query = urlencode(filtered_params)
        url = urlunsplit((parts.scheme, parts.netloc, parts.path, clean_query, parts.fragment))

    return url, False


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(default="", validation_alias="DATABASE_URL")
    cron_secret: str = Field(default="dev-cron-secret", validation_alias="CRON_SECRET")

    sachet_llm_mode: str = Field(default="auto", validation_alias="SACHET_LLM_MODE")
    tfy_base_url: str = Field(default="", validation_alias="TFY_BASE_URL")
    tfy_api_key: str = Field(default="", validation_alias="TFY_API_KEY")
    tfy_model_fast: str = Field(
        default="openai-main/gpt-4o", validation_alias="TFY_MODEL_FAST"
    )
    tfy_model_reasoning: str = Field(
        default="anthropic-main/claude-3-5-sonnet",
        validation_alias="TFY_MODEL_REASONING",
    )

    sachet_sandbox_mode: str = Field(
        default="auto", validation_alias="SACHET_SANDBOX_MODE"
    )
    daytona_api_key: str = Field(default="", validation_alias="DAYTONA_API_KEY")
    daytona_api_url: str = Field(default="", validation_alias="DAYTONA_API_URL")

    weather_api_url: str = Field(default="", validation_alias="WEATHER_API_URL")
    weather_api_key: str = Field(default="", validation_alias="WEATHER_API_KEY")
    crew_api_url: str = Field(default="", validation_alias="CREW_API_URL")
    crew_api_key: str = Field(default="", validation_alias="CREW_API_KEY")
    api_retry_base_seconds: float = Field(
        default=0.35, validation_alias="SACHET_API_RETRY_BASE_SECONDS"
    )

    nominal_safety_margin_pct: float = 0.15
    degraded_safety_margin_pct: float = 0.35
    rolling_memory_days: int = 30
    max_upload_bytes: int = 4_500_000  # Vercel serverless payload ceiling guard

    @property
    def is_vercel(self) -> bool:
        return bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))

    @property
    def database_url_source(self) -> str:
        if self.database_url.strip():
            return "DATABASE_URL"
        for key in _POSTGRES_ENV_PRIORITY:
            if os.environ.get(key, "").strip():
                return key
        for suffix in (
            "_POSTGRES_URL",
            "_POSTGRES_PRISMA_URL",
            "_POSTGRES_URL_NON_POOLING",
            "_DATABASE_URL",
        ):
            for key in sorted(os.environ):
                if key.endswith(suffix):
                    val = os.environ.get(key, "").strip()
                    if val.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
                        return key
        return "fallback_sqlite"

    @property
    def raw_database_url(self) -> str:
        return resolve_raw_database_url(self.database_url)

    @property
    def resolved_database_url(self) -> str:
        url, _ = normalize_database_url(self.raw_database_url, self.is_vercel)
        return url

    @property
    def is_ephemeral_vercel_sqlite(self) -> bool:
        _, ephemeral = normalize_database_url(self.raw_database_url, self.is_vercel)
        return ephemeral

    @property
    def active_llm_backend(self) -> str:
        mode = self.sachet_llm_mode.lower()
        if mode == "offline":
            return "offline"
        if mode == "truefoundry" or (
            mode == "auto" and bool(self.tfy_api_key and self.tfy_base_url)
        ):
            return "truefoundry"
        return "offline"

    @property
    def active_sandbox_backend(self) -> str:
        mode = self.sachet_sandbox_mode.lower()
        if mode in {"daytona", "local", "restricted"}:
            if mode == "daytona" and not self.daytona_api_key:
                return "restricted" if self.is_vercel else "local"
            return mode
        if self.daytona_api_key:
            return "daytona"
        return "restricted" if self.is_vercel else "local"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached singleton settings."""
    return Settings()
