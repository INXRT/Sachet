"""Isolated local Python subprocess sandbox (`python -I`, stripped env, strict timeout)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from backend.app.sandbox.base import PhysicsSandbox, SandboxExecutionResult


FORMULAS_PATH = Path(__file__).with_name("physics_formulas.py")


class LocalIsolatedSandbox(PhysicsSandbox):
    """Executes deterministic physics formulas inside an isolated `python -I` subprocess."""

    backend_name = "local_isolated_subprocess"

    def __init__(self, timeout_seconds: float = 12.0) -> None:
        self.timeout_seconds = timeout_seconds

    def run_physics(self, payload: dict[str, Any]) -> SandboxExecutionResult:
        started = time.perf_counter()
        formula_source = FORMULAS_PATH.read_text(encoding="utf-8")

        with tempfile.TemporaryDirectory(prefix="sachet_sandbox_") as tmp_dir:
            script_path = Path(tmp_dir) / "physics_exec.py"
            script_path.write_text(formula_source, encoding="utf-8")

            # Strip environment down to minimal safe keys; run with -I (isolated mode)
            safe_env = {"PATH": os.environ.get("PATH", ""), "PYTHONIOENCODING": "utf-8"}
            proc = subprocess.run(
                [sys.executable, "-I", str(script_path)],
                input=json.dumps(payload),
                text=True,
                capture_output=True,
                cwd=tmp_dir,
                env=safe_env,
                timeout=self.timeout_seconds,
                check=False,
            )

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        if proc.returncode != 0:
            raise RuntimeError(
                f"Isolated physics sandbox failed (exit={proc.returncode}): {proc.stderr.strip()}"
            )

        stdout = proc.stdout.strip()
        parsed = json.loads(stdout)
        return SandboxExecutionResult(
            backend=self.backend_name,
            passed=bool(parsed["passed"]),
            safety_margin_pct=float(parsed["safety_margin_pct"]),
            checks=list(parsed["checks"]),
            breached_checks=list(parsed["breached_checks"]),
            stdout_trace=stdout,
            execution_ms=elapsed_ms,
        )
