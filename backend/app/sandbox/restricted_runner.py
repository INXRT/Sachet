"""AST-validated restricted namespace physics sandbox for keyless serverless fallback."""

from __future__ import annotations

import ast
import json
import math
import time
from pathlib import Path
from typing import Any

from backend.app.sandbox.base import PhysicsSandbox, SandboxExecutionResult


FORMULAS_PATH = Path(__file__).with_name("physics_formulas.py")

ALLOWED_IMPORTS = {"math", "json", "typing", "__future__"}
SAFE_BUILTINS = {
    "abs": abs,
    "all": all,
    "any": any,
    "bool": bool,
    "dict": dict,
    "enumerate": enumerate,
    "float": float,
    "int": int,
    "len": len,
    "list": list,
    "max": max,
    "min": min,
    "range": range,
    "round": round,
    "str": str,
    "sum": sum,
    "tuple": tuple,
    "zip": zip,
}


def _safe_import(name: str, globals=None, locals=None, fromlist=(), level=0):
    if name not in ALLOWED_IMPORTS:
        raise ImportError(f"Blocked disallowed sandbox import: {name}")
    if name == "math":
        return math
    if name == "json":
        return json
    if name == "typing":
        import typing

        return typing
    if name == "__future__":
        import __future__

        return __future__
    raise ImportError(name)


class RestrictedSandbox(PhysicsSandbox):
    """Runs the verified physics script under an AST import allowlist and restricted builtins."""

    backend_name = "restricted_python_sandbox"

    def run_physics(self, payload: dict[str, Any]) -> SandboxExecutionResult:
        started = time.perf_counter()
        raw_source = FORMULAS_PATH.read_text(encoding="utf-8")
        # Strip the CLI subprocess entrypoint so `import sys` is never parsed inside the AST sandbox.
        source = raw_source.split('if __name__ == "__main__":')[0]
        tree = ast.parse(source, filename="physics_formulas.py", mode="exec")

        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name not in ALLOWED_IMPORTS:
                        raise SecurityError(f"Disallowed import: {alias.name}")
            elif isinstance(node, ast.ImportFrom):
                if node.module not in ALLOWED_IMPORTS:
                    raise SecurityError(f"Disallowed import-from: {node.module}")

        safe_builtins = dict(SAFE_BUILTINS)
        safe_builtins["__import__"] = _safe_import
        namespace: dict[str, Any] = {"__builtins__": safe_builtins, "__name__": "__sandbox__"}
        exec(compile(tree, filename="physics_formulas.py", mode="exec"), namespace)  # noqa: S102

        result = namespace["run_physics_suite"](payload)
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        return SandboxExecutionResult(
            backend=self.backend_name,
            passed=bool(result["passed"]),
            safety_margin_pct=float(result["safety_margin_pct"]),
            checks=list(result["checks"]),
            breached_checks=list(result["breached_checks"]),
            stdout_trace=json.dumps(result),
            execution_ms=elapsed_ms,
        )


class SecurityError(RuntimeError):
    """Raised when sandbox AST inspection rejects unsafe code."""
