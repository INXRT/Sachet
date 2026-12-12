"""Daytona Cloud Python SDK sandbox runner for Project Sachet."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from backend.app.sandbox.base import PhysicsSandbox, SandboxExecutionResult


FORMULAS_PATH = Path(__file__).with_name("physics_formulas.py")


class DaytonaSandbox(PhysicsSandbox):
    """Executes deterministic physics formulas inside a remote Daytona isolated sandbox."""

    backend_name = "daytona_remote_sandbox"

    def __init__(self, api_key: str, api_url: str = "") -> None:
        self.api_key = api_key
        self.api_url = api_url

    def run_physics(self, payload: dict[str, Any]) -> SandboxExecutionResult:
        from daytona import Daytona, DaytonaConfig

        started = time.perf_counter()
        formula_source = FORMULAS_PATH.read_text(encoding="utf-8")
        # Strip __main__ block and append direct JSON call for stateless code_run
        core_source = formula_source.split('if __name__ == "__main__":')[0]
        exec_script = (
            f"{core_source}\n"
            f"payload = json.loads({json.dumps(json.dumps(payload))})\n"
            "print(json.dumps(run_physics_suite(payload)))\n"
        )

        cfg_kwargs: dict[str, Any] = {"api_key": self.api_key}
        if self.api_url:
            cfg_kwargs["api_url"] = self.api_url

        daytona = Daytona(DaytonaConfig(**cfg_kwargs))
        sandbox = daytona.create()
        try:
            response = sandbox.process.code_run(exec_script)
            exit_code = getattr(response, "exit_code", 0)
            stdout = (getattr(response, "result", "") or "").strip()
            if exit_code not in (0, None):
                raise RuntimeError(f"Daytona sandbox failed (exit={exit_code}): {stdout}")
            parsed = json.loads(stdout.splitlines()[-1])
        finally:
            try:
                daytona.delete(sandbox)
            except Exception:
                pass

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        return SandboxExecutionResult(
            backend=self.backend_name,
            passed=bool(parsed["passed"]),
            safety_margin_pct=float(parsed["safety_margin_pct"]),
            checks=list(parsed["checks"]),
            breached_checks=list(parsed["breached_checks"]),
            stdout_trace=stdout,
            execution_ms=elapsed_ms,
        )
