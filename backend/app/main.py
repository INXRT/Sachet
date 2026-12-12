"""FastAPI application factory for Project Sachet (local Uvicorn & Vercel ASGI)."""

from __future__ import annotations

import re
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.api.routes_audit import router as audit_router
from backend.app.api.routes_cards import router as cards_router
from backend.app.api.routes_pipeline import router as pipeline_router
from backend.app.api.routes_vehicles import router as vehicles_router
from backend.app.config import get_settings
from backend.app.db.database import init_db


_initialized = False
_init_error: str | None = None


def _sanitize_error(exc: Exception) -> str:
    msg = f"{type(exc).__name__}: {exc}"
    return re.sub(r"://[^@\s]+@", "://***@", msg)[:320]


def ensure_initialized(raise_on_error: bool = False) -> str | None:
    """Guarantee tables and 30-day rolling seed exist even in cold serverless workers."""
    global _initialized, _init_error
    if _initialized:
        return None
    try:
        init_db()
        _initialized = True
        _init_error = None
        return None
    except Exception as exc:
        _init_error = _sanitize_error(exc)
        if raise_on_error:
            raise
        return _init_error


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_initialized(raise_on_error=False)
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
    async def _ensure_db_middleware(request: Request, call_next):
        err = ensure_initialized(raise_on_error=False)
        if err and request.url.path != "/api/py/health":
            return JSONResponse(
                status_code=503,
                content={"detail": f"Database init error ({err})"},
            )
        return await call_next(request)

    @app.get("/api/py/health")
    def health_check() -> dict[str, Any]:
        settings = get_settings()
        return {
            "status": "ok" if _init_error is None else "degraded",
            "service": "project-sachet",
            "llm_backend": settings.active_llm_backend,
            "sandbox_backend": settings.active_sandbox_backend,
            "database_mode": (
                "ephemeral_vercel_sqlite"
                if settings.is_ephemeral_vercel_sqlite
                else ("postgresql" if "postgresql" in settings.resolved_database_url else "sqlite_local")
            ),
            "database_source": settings.database_url_source,
            "database_ok": _init_error is None,
            "database_error": _init_error,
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
