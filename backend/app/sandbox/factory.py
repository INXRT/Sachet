"""Factory selecting Daytona, local isolated subprocess, or restricted sandbox."""

from __future__ import annotations

from typing import Any

from backend.app.config import get_settings
from backend.app.sandbox.base import PhysicsSandbox, SandboxExecutionResult
from backend.app.sandbox.daytona_runner import DaytonaSandbox
from backend.app.sandbox.local_runner import LocalIsolatedSandbox
from backend.app.sandbox.restricted_runner import RestrictedSandbox


def get_physics_sandbox() -> PhysicsSandbox:
    """Instantiate configured PhysicsSandbox implementation."""
    settings = get_settings()
    backend = settings.active_sandbox_backend
    if backend == "daytona" and settings.daytona_api_key:
        return DaytonaSandbox(
            api_key=settings.daytona_api_key,
            api_url=settings.daytona_api_url,
        )
    if backend == "local":
        return LocalIsolatedSandbox()
    return RestrictedSandbox()


def execute_physics_with_fallback(payload: dict[str, Any]) -> tuple[SandboxExecutionResult, str | None]:
    """Execute physics sandbox; falls back safely if remote Daytona fails transiently."""
    settings = get_settings()
    sandbox = get_physics_sandbox()
    try:
        return sandbox.run_physics(payload), None
    except Exception as exc:
        if isinstance(sandbox, DaytonaSandbox):
            fallback = RestrictedSandbox() if settings.is_vercel else LocalIsolatedSandbox()
            res = fallback.run_physics(payload)
            res.backend = f"daytona_fallback_{res.backend}"
            return res, f"DAYTONA_FALLBACK:{type(exc).__name__}"
        raise
