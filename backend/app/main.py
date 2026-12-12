"""FastAPI application factory for Project Sachet (local Uvicorn & Vercel ASGI)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.routes_audit import router as audit_router
from backend.app.api.routes_cards import router as cards_router
from backend.app.api.routes_pipeline import router as pipeline_router
from backend.app.api.routes_vehicles import router as vehicles_router
from backend.app.config import get_settings
from backend.app.db.database import init_db


_initialized = False


def ensure_initialized() -> None:
    """Guarantee tables and 30-day rolling seed exist even in cold serverless workers."""
    global _initialized
    if not _initialized:
        init_db()
        _initialized = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_initialized()
    yield


def create_app() -> FastAPI:
    """Create configured FastAPI app mounted under /api/py."""
    app = FastAPI(
        title="Project Sachet Safety Co-Pilot API",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def _ensure_db_middleware(request, call_next):
        ensure_initialized()
        return await call_next(request)

    @app.get("/api/py/health")
    def health_check() -> dict[str, Any]:
        settings = get_settings()
        return {
            "status": "ok",
            "service": "project-sachet",
            "llm_backend": settings.active_llm_backend,
            "sandbox_backend": settings.active_sandbox_backend,
            "database_mode": (
                "ephemeral_vercel_sqlite"
                if settings.is_ephemeral_vercel_sqlite
                else ("postgresql" if "postgresql" in settings.resolved_database_url else "sqlite_local")
            ),
            "ephemeral_db_warning": settings.is_ephemeral_vercel_sqlite,
            "nominal_margin_pct": round(settings.nominal_safety_margin_pct * 100, 1),
            "degraded_margin_pct": round(settings.degraded_safety_margin_pct * 100, 1),
        }

    app.include_router(pipeline_router, prefix="/api/py")
    app.include_router(cards_router, prefix="/api/py")
    app.include_router(vehicles_router, prefix="/api/py")
    app.include_router(audit_router, prefix="/api/py")

    return app


app = create_app()
