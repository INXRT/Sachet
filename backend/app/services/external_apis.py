"""External Weather & Crew Log API clients with 3x exponential backoff and DB cache fallback."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import httpx
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.db.models import ApiCache


@dataclass
class ExternalFetchResult:
    """Result from Weather or Crew Log API lookup, including retry trace & degradation flag."""

    provider: str
    payload: dict[str, Any]
    degraded: bool = False
    attempts: int = 1
    retry_delays_s: list[float] = field(default_factory=list)
    error_detail: str | None = None
    banner: dict[str, Any] | None = None


def _read_cache(db: Session, provider: str, vehicle_code: str) -> dict[str, Any]:
    row = (
        db.query(ApiCache)
        .filter(ApiCache.cache_key == f"{provider}:{vehicle_code}")
        .first()
    )
    if row:
        return dict(row.payload_json)
    return {
        "vehicle_code": vehicle_code,
        "ambient_temp_c": 28.0,
        "adhesion_factor": 1.0,
        "recent_notes": [],
        "source": f"default_{provider}_fallback",
    }


def _write_cache(db: Session, provider: str, vehicle_code: str, payload: dict[str, Any]) -> None:
    key = f"{provider}:{vehicle_code}"
    row = db.query(ApiCache).filter(ApiCache.cache_key == key).first()
    now = datetime.now(timezone.utc)
    if row:
        row.payload_json = payload
        row.fetched_at = now
    else:
        db.add(
            ApiCache(
                cache_key=key,
                provider=provider,
                vehicle_code=vehicle_code,
                payload_json=payload,
                fetched_at=now,
            )
        )
    db.flush()


def fetch_external_context(
    db: Session,
    provider: str,
    vehicle_code: str,
    force_timeout: bool = False,
    retry_base_seconds: float | None = None,
) -> ExternalFetchResult:
    """Fetch external Weather/Crew context; retry 3x with exponential backoff before DB fallback."""
    settings = get_settings()
    base_delay = (
        retry_base_seconds
        if retry_base_seconds is not None
        else settings.api_retry_base_seconds
    )

    if provider == "weather":
        endpoint = settings.weather_api_url
        api_key = settings.weather_api_key
    else:
        endpoint = settings.crew_api_url
        api_key = settings.crew_api_key

    # Nominal local/cached fast path when no live endpoint configured and no timeout simulated
    if not endpoint and not force_timeout:
        cached = _read_cache(db, provider, vehicle_code)
        payload = {**cached, "live_status": "nominal_regional_feed"}
        return ExternalFetchResult(provider=provider, payload=payload, degraded=False, attempts=1)

    retry_delays: list[float] = []
    last_error = "TimeoutError"

    for attempt in range(1, 4):
        try:
            if force_timeout:
                raise httpx.ReadTimeout(f"Simulated {provider} API timeout (attempt {attempt}/3)")

            headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
            with httpx.Client(timeout=3.5) as client:
                resp = client.get(endpoint, params={"vehicle_code": vehicle_code}, headers=headers)
                resp.raise_for_status()
                live_payload = resp.json()
                _write_cache(db, provider, vehicle_code, live_payload)
                return ExternalFetchResult(
                    provider=provider,
                    payload=live_payload,
                    degraded=False,
                    attempts=attempt,
                    retry_delays_s=retry_delays,
                )
        except Exception as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            if attempt < 3:
                delay = round(base_delay * (2 ** (attempt - 1)), 3)
                retry_delays.append(delay)
                if delay > 0:
                    time.sleep(delay)

    # All 3 attempts failed -> fall back to cached DB payload and surface operator alert banner
    fallback_payload = _read_cache(db, provider, vehicle_code)
    banner_code = "WEATHER_API_TIMEOUT" if provider == "weather" else "CREW_API_TIMEOUT"
    banner = {
        "code": banner_code,
        "severity": "warning",
        "title": f"{provider.replace('_', ' ').title()} API Timeout — Using Cached Fallback",
        "detail": (
            f"3 retries with exponential backoff ({retry_delays}s) exhausted ({last_error}). "
            f"Serving cached {provider} profile for {vehicle_code}."
        ),
    }
    return ExternalFetchResult(
        provider=provider,
        payload={**fallback_payload, "fallback_used": True},
        degraded=True,
        attempts=3,
        retry_delays_s=retry_delays,
        error_detail=last_error,
        banner=banner,
    )
