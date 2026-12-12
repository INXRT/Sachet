"""TrueForge / TrueFoundry AI Gateway router (GPT-4o & Claude 3.5 Sonnet + offline fallback)."""

from __future__ import annotations

import json
from typing import Any

from backend.app.config import get_settings


class LLMRouter:
    """Routes reasoning tasks across TrueFoundry AI Gateway models with keyless offline fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _call_gateway(
        self, model: str, system_prompt: str, user_payload: dict[str, Any]
    ) -> str | None:
        if self.settings.active_llm_backend != "truefoundry":
            return None

        try:
            from openai import OpenAI

            client = OpenAI(
                base_url=self.settings.tfy_base_url,
                api_key=self.settings.tfy_api_key,
                timeout=12.0,
            )
            resp = client.chat.completions.create(
                model=model,
                temperature=0.1,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": json.dumps(user_payload)},
                ],
            )
            return resp.choices[0].message.content
        except Exception:
            return None

    def summarize_operator_card(self, context: dict[str, Any]) -> tuple[str, str]:
        """Synthesize concise 2-Minute Operator Card narrative via GPT-4o or deterministic template."""
        prompt = (
            "You are Sachet Card Builder. Write a crisp 2-sentence operational safety summary for a duty engineer. "
            "Cite ONLY the verified numbers provided in context. Never recalculate physics."
        )
        gateway_text = self._call_gateway(self.settings.tfy_model_fast, prompt, context)
        if gateway_text:
            return gateway_text.strip(), f"truefoundry:{self.settings.tfy_model_fast}"

        vehicle_code = context["vehicle_code"]
        risk_level = context["risk_level"]
        breached = context.get("breached_checks", [])
        margin = context.get("safety_margin_pct", 15.0)
        gps_fallback = context.get("gps_fallback_active", False)
        quarantined = context.get("quarantined_rows", 0)
        serviced_quirk = context.get("matched_serviced_quirk", False)

        parts: list[str] = []
        if breached:
            parts.append(
                f"{vehicle_code} triggered {risk_level} safety gate ({', '.join(breached)}) "
                f"under a {margin:.0f}% deterministic physics buffer."
            )
        elif serviced_quirk:
            parts.append(
                f"{vehicle_code} logged transient variance matching a recently serviced sensor quirk; "
                f"all deterministic physics checks passed within {margin:.0f}% margin."
            )
        else:
            parts.append(
                f"{vehicle_code} telemetry evaluated within deterministic physics bounds "
                f"at {margin:.0f}% safety margin."
            )

        notes: list[str] = []
        if gps_fallback:
            notes.append("Primary sensor dropout detected; GPS backup active and margin widened to 35%.")
        if quarantined > 0:
            notes.append(f"{quarantined} malformed CSV rows quarantined for mandatory human review.")
        if context.get("open_tickets"):
            notes.append(f"Correlated with {len(context['open_tickets'])} open maintenance ticket(s).")

        if notes:
            parts.append(" ".join(notes))

        return " ".join(parts), "offline_deterministic_router"

    def evaluate_drift_context(self, context: dict[str, Any]) -> tuple[str, str]:
        """Use Claude 3.5 Sonnet (via TrueFoundry) or deterministic evaluator for multi-day drift narrative."""
        prompt = (
            "You are Sachet Episodic Memory Evaluator. Summarize the 30-day mechanical drift, open maintenance "
            "tickets, and whether recent serviced quirks explain the anomaly in 2 concise sentences."
        )
        gateway_text = self._call_gateway(self.settings.tfy_model_reasoning, prompt, context)
        if gateway_text:
            return gateway_text.strip(), f"truefoundry:{self.settings.tfy_model_reasoning}"

        drift_metrics = context.get("drift_alerts", [])
        open_tickets = context.get("open_tickets", [])
        quirk_notes = context.get("serviced_quirk_matches", [])

        if quirk_notes and not drift_metrics:
            return (
                f"Anomaly aligns with serviced sensor quirk ({quirk_notes[0]['ticket_code']}); "
                "30-day baselines show zero progressive mechanical wear.",
                "offline_deterministic_evaluator",
            )
        if drift_metrics:
            joined = "; ".join(
                f"{d['metric']} ({d['slope_per_day']:+.2f}/day)" for d in drift_metrics
            )
            ticket_str = (
                f" Correlated with open ticket {open_tickets[0]['ticket_code']}."
                if open_tickets
                else ""
            )
            return (
                f"30-day rolling memory confirms sustained drift in {joined}; alert sensitivity tightened.{ticket_str}",
                "offline_deterministic_evaluator",
            )
        return (
            "30-day vehicle memory shows stable baselines with no escalating multi-day drift.",
            "offline_deterministic_evaluator",
        )
