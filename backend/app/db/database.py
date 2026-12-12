"""SQLAlchemy engine and session management (PostgreSQL + SQLite fallback)."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from backend.app.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all Sachet ORM models."""


def _build_engine():
    settings = get_settings()
    url = settings.resolved_database_url
    kwargs: dict[str, Any] = {"future": True}

    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        engine = create_engine(url, **kwargs)

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine

    kwargs["pool_pre_ping"] = True
    # Disable psycopg3 automatic prepared statements so PgBouncer / Supabase Transaction Pooler works safely.
    kwargs["connect_args"] = {"prepare_threshold": None, "connect_timeout": 8}
    if settings.is_vercel:
        # Serverless workers open short-lived connections; NullPool prevents pool exhaustion.
        kwargs["poolclass"] = NullPool
    else:
        kwargs["pool_size"] = 5
        kwargs["max_overflow"] = 5

    return create_engine(url, **kwargs)


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables if missing and seed initial 30-day rolling memory idempotently."""
    from backend.app.db import models  # noqa: F401
    from backend.app.db.seed import ensure_seeded

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_seeded(db)
