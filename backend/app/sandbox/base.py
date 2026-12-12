"""Sandbox interface and structured PhysicsProof result schemas."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any
from pydantic import BaseModel, Field


class SandboxExecutionResult(BaseModel):
    """Deterministic proof returned by an isolated Python physics sandbox."""

    backend: str
    passed: bool
    safety_margin_pct: float
    checks: list[dict[str, Any]] = Field(default_factory=list)
    breached_checks: list[str] = Field(default_factory=list)
    stdout_trace: str = ""
    execution_ms: int = 0


class PhysicsSandbox(ABC):
    """Abstract interface for executing deterministic physics verification scripts."""

    backend_name: str = "base"

    @abstractmethod
    def run_physics(self, payload: dict[str, Any]) -> SandboxExecutionResult:
        """Execute deterministic physics formulas on payload inside an isolated environment."""
