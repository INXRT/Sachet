"use client";

import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";

import type { OperatorCard } from "@/lib/types";
import { formatActionLabel } from "@/lib/formatters";
import { IN_OUT } from "./MotionPrimitives";

const TICKS = 31;
const GAUGE_ARC = "M30 125 A90 90 0 0 1 210 125";
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104;
  const r2 = i % 5 === 0 ? 113 : 109;
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  };
});

export function computeIntegrityScore(card: OperatorCard | null): {
  score: number;
  headline: string;
  detail: string;
  badgeText: string;
  badgeDown: boolean;
} {
  if (!card) {
    return {
      score: 94,
      headline: "Standby",
      detail: "No active run",
      badgeText: "Ready",
      badgeDown: false,
    };
  }

  let base = Math.round(card.confidence_score * 100);
  if (!card.physics_proof_json.passed) {
    base = Math.min(base, 48);
  }
  if (card.gps_fallback_active) {
    base = Math.max(18, base - 10);
  }
  if (card.requires_mandatory_inspection) {
    base = Math.max(15, base - 12);
  }
  const score = Math.max(12, Math.min(99, base));

  if (card.gate_status === "PENDING_SIGNOFF") {
    return {
      score,
      headline: `${card.vehicle_code} · Gate Paused`,
      detail: `${formatActionLabel(card.recommended_action)}`,
      badgeText: `${card.safety_margin_pct}% margin`,
      badgeDown: !card.physics_proof_json.passed || card.risk_level === "CRITICAL" || card.risk_level === "HIGH",
    };
  }

  return {
    score,
    headline: `${card.vehicle_code} · Audited`,
    detail:
      card.gate_status === "HOLD_APPROVED"
        ? "Hold dispatched"
        : "Override logged",
    badgeText: card.gate_status === "HOLD_APPROVED" ? "Hold Active" : "Overridden",
    badgeDown: false,
  };
}

export function SafetyGauge({
  card,
  onInspectGate,
}: {
  card: OperatorCard | null;
  onInspectGate: () => void;
}) {
  const id = React.useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const { score, headline, detail, badgeText, badgeDown } =
    computeIntegrityScore(card);

  const mv = useMotionValue(0);
  const first = React.useRef(true);

  React.useEffect(() => {
    if (reduce) {
      mv.set(score);
      return;
    }
    const ctrl = animate(mv, score, {
      duration: 1.35,
      delay: first.current ? 0.25 : 0,
      ease: IN_OUT,
    });
    first.current = false;
    return () => ctrl.stop();
  }, [score, reduce, mv]);

  const len = useTransform(mv, (x) => Math.max(0.02, x / 100));
  const kx = useTransform(
    mv,
    (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI)
  );
  const ky = useTransform(
    mv,
    (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI)
  );
  const txt = useTransform(mv, (x) => String(Math.round(x)));
  const [lit, setLit] = React.useState(-1);

  useMotionValueEvent(mv, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((prev) => (prev === n ? prev : n));
  });

  return (
    <div className="sb-ocean flex h-full flex-col justify-between p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-semibold">Integrity Score</h2>
        {card && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
            {card.physics_proof_json.passed ? (
              <ShieldCheck size={12} />
            ) : (
              <ShieldAlert size={12} />
            )}
            {card.physics_proof_json.passed ? "Physics Pass" : "Limit Breach"}
          </span>
        )}
      </div>

      <div className="relative mx-auto my-2 w-full max-w-[270px]">
        <svg
          viewBox="0 0 240 136"
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label={`Safety integrity score ${score} of 100`}
        >
          <defs>
            <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: "var(--sb-c4)" }} />
              <stop offset="0.52" style={{ stopColor: "var(--sb-c1)" }} />
              <stop offset="1" style={{ stopColor: "var(--sb-oc-2)" }} />
            </linearGradient>
          </defs>
          <g>
            {TICK_LINES.map((t, i) => (
              <line
                key={i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke="var(--sb-primary)"
                strokeWidth={2}
                strokeLinecap="round"
                style={{
                  opacity: i <= lit ? 0.85 : 0.16,
                  transition: "opacity 0.25s",
                }}
              />
            ))}
          </g>
          <path
            d={GAUGE_ARC}
            fill="none"
            stroke="var(--sb-well)"
            strokeWidth={16}
            strokeLinecap="round"
          />
          <motion.path
            d={GAUGE_ARC}
            fill="none"
            stroke={`url(#${id}g)`}
            strokeWidth={16}
            strokeLinecap="round"
            style={{ pathLength: len }}
          />
          <motion.circle
            r={9.5}
            cx={kx}
            cy={ky}
            fill="var(--sb-surface)"
            stroke="var(--sb-primary)"
            strokeWidth={3}
          />
          <motion.circle r={3.8} cx={kx} cy={ky} fill="var(--sb-primary)" />
        </svg>

        <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
          <div className="flex items-center gap-1.5">
            <motion.b className="text-[32px] font-semibold leading-none tracking-[-0.03em]">
              {txt}
            </motion.b>
            <span className={`sb-delta ${badgeDown ? "is-down" : ""}`}>
              {badgeText}
            </span>
          </div>
          <small className="sb-faint text-[11.5px]">of 100 readiness</small>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-2">
        <div>
          <p className="text-[13.5px] font-semibold leading-snug">{headline}</p>
          <p className="sb-muted mt-0.5 line-clamp-2 text-[12px] leading-snug">
            {detail}
          </p>
        </div>
        {card && (
          <button
            type="button"
            onClick={onInspectGate}
            className="inline-flex items-center gap-1.5 self-start pt-1 text-[12.5px] font-semibold underline decoration-[var(--sb-line-2)] underline-offset-[3px] hover:decoration-current"
          >
            {card.gate_status === "PENDING_SIGNOFF"
              ? "Open Sign-Off Sheet"
              : "Inspect Audit Proof"}
            <ArrowRight size={13.5} />
          </button>
        )}
      </div>
    </div>
  );
}
