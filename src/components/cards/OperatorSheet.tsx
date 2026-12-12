"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plane,
  Radio,
  ShieldAlert,
  ShieldCheck,
  TrainFront,
  X,
} from "lucide-react";

import { Segmented } from "@/components/motion/MotionPrimitives";
import { EXPO } from "@/components/motion/MotionPrimitives";
import {
  formatActionLabel,
  formatGateStatus,
  formatTimestampShort,
} from "@/lib/formatters";
import type { AuditLogEntry, OperatorCard, PipelineRun } from "@/lib/types";

interface OperatorSheetProps {
  card: OperatorCard | null;
  run: PipelineRun | null;
  open: boolean;
  auditLogs: AuditLogEntry[];
  isSubmitting: boolean;
  onClose: () => void;
  onSignoff: (
    cardId: string,
    payload: {
      decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
      user_id: string;
      rationale: string;
    }
  ) => Promise<boolean>;
}

export function OperatorSheet({
  card,
  run,
  open,
  auditLogs,
  isSubmitting,
  onClose,
  onSignoff,
}: OperatorSheetProps) {
  const [decision, setDecision] = React.useState<
    "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION"
  >("APPROVE_HOLD");
  const [userId, setUserId] = React.useState("ENG-D.VERMA");
  const [rationale, setRationale] = React.useState("");
  const [formErr, setFormErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && card) {
      setDecision("APPROVE_HOLD");
      setFormErr(null);
      setRationale(
        `Verified ${card.vehicle_code}: ${formatActionLabel(card.recommended_action)}.`
      );
    }
  }, [open, card]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const cardAudit = card
    ? auditLogs.find((a) => a.card_id === card.id)
    : undefined;
  const quarantinedSamples =
    ((run?.stage_snapshots_json?.NOISE_COMPACTOR?.quarantined_samples as Array<
      Record<string, unknown>
    >) ?? []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card) return;
    const u = userId.trim();
    const r = rationale.trim();
    if (u.length < 2) {
      setFormErr("Enter Duty Safety Engineer ID (min 2 chars).");
      return;
    }
    if (r.length < 8) {
      setFormErr("Enter audit rationale (min 8 chars).");
      return;
    }
    setFormErr(null);
    const ok = await onSignoff(card.id, {
      decision,
      user_id: u,
      rationale: r,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && card && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspection sheet for ${card.vehicle_code}`}
          className="fixed inset-0 z-50 flex justify-end p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0d171f]/40 backdrop-blur-[4px]"
          />

          <motion.div
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 36, opacity: 0 }}
            transition={{ duration: 0.42, ease: EXPO }}
            className="sb-float relative z-10 flex h-full w-full max-w-[500px] flex-col overflow-hidden rounded-[26px]"
          >
            {/* Sheet Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--sb-line)] px-6 py-5">
              <div className="flex items-center gap-3">
                <span
                  className="grid size-11 place-items-center rounded-2xl text-[#14202a]"
                  style={{
                    background:
                      card.domain === "aviation"
                        ? "var(--sb-sky)"
                        : "var(--sb-coral)",
                  }}
                >
                  {card.domain === "aviation" ? (
                    <Plane size={20} />
                  ) : (
                    <TrainFront size={20} />
                  )}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-lg font-bold">
                      {card.vehicle_code}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        card.gate_status === "PENDING_SIGNOFF"
                          ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                          : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                      }`}
                    >
                      {formatGateStatus(card.gate_status)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs sb-muted">
                    {formatActionLabel(card.recommended_action)} ·{" "}
                    {formatTimestampShort(card.created_at)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close inspection sheet"
                className="grid size-9 place-items-center rounded-full bg-[var(--sb-well)] sb-muted transition-colors hover:text-[var(--sb-text)]"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="sb-scroll flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
              {/* Summary */}
              <div className="rounded-2xl bg-[var(--sb-well)] p-4">
                <p className="text-[13px] font-semibold leading-relaxed">
                  {card.risk_summary}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[var(--sb-glass-3)] px-2.5 py-1 font-mono text-[11px] font-bold">
                    Confidence {(card.confidence_score * 100).toFixed(0)}%
                  </span>
                  <span className="rounded-full bg-[var(--sb-glass-3)] px-2.5 py-1 font-mono text-[11px] font-bold">
                    Margin {card.safety_margin_pct}%
                  </span>
                  <span className="rounded-full bg-[var(--sb-glass-3)] px-2.5 py-1 font-mono text-[11px] font-bold">
                    Sensor {card.sensor_health_status}
                  </span>
                </div>
              </div>

              {/* Failure Resilience Blocks */}
              {card.gps_fallback_active && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-[var(--sb-warn-soft)] p-3.5 text-xs text-[var(--sb-warn)]">
                  <Radio size={15} className="mt-0.5 flex-none" />
                  <div>
                    <p className="font-bold">GPS Backup Active · 35% Safety Margin</p>
                    <p className="mt-0.5 opacity-90">
                      {card.gps_backup_json.offline_row_count} primary dropouts. Peak GPS{" "}
                      {card.gps_backup_json.gps_speed_peak_kmh} km/h over{" "}
                      {card.gps_backup_json.gps_samples} frames.
                    </p>
                  </div>
                </div>
              )}

              {quarantinedSamples.length > 0 && (
                <div className="rounded-2xl bg-[var(--sb-down-soft)] p-3.5 text-xs text-[var(--sb-down)]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <ShieldAlert size={14} />
                    {run?.quarantined_rows} Broken CSV Rows Quarantined
                  </p>
                  <ul className="mt-1.5 flex flex-col gap-1 font-mono text-[10.5px] opacity-90">
                    {quarantinedSamples.slice(0, 3).map((row, idx) => (
                      <li key={idx}>
                        Line {String(row.line_number)}: {String(row.reason)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Physics Checks Breakdown */}
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider sb-faint">
                  Physics Sandbox Checks ({card.physics_proof_json.execution_ms} ms)
                </h3>
                {card.physics_proof_json.checks.map((chk) => (
                  <div
                    key={chk.check_id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--sb-surface-2)] px-3.5 py-2.5 text-xs shadow-[inset_0_0_0_1px_var(--sb-line)]"
                  >
                    <span className="font-medium">
                      {chk.check_id.replace(/_/g, " ")}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        chk.breached
                          ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                          : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                      }`}
                    >
                      {chk.breached ? (
                        <AlertCircle size={11} />
                      ) : (
                        <CheckCircle2 size={11} />
                      )}
                      {chk.breached ? "BREACHED" : "PASS"}
                    </span>
                  </div>
                ))}
              </div>

              {/* Human Gate Sign-Off Form or Locked Audit Record */}
              {card.gate_status === "PENDING_SIGNOFF" ? (
                <form
                  id="sheet-signoff-form"
                  onSubmit={handleSubmit}
                  className="flex flex-col gap-3 rounded-2xl bg-[var(--sb-well)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">Human Safety Gate</h3>
                    <Clock size={14} className="sb-faint" />
                  </div>

                  <Segmented<"APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION">
                    label="Gate decision"
                    items={[
                      { id: "APPROVE_HOLD", label: "Approve Hold" },
                      {
                        id: "OVERRIDE_WITH_JUSTIFICATION",
                        label: "Override Release",
                      },
                    ]}
                    value={decision}
                    onChange={(next) => {
                      setDecision(next);
                      setFormErr(null);
                      if (next === "OVERRIDE_WITH_JUSTIFICATION") {
                        setRationale("");
                      } else {
                        setRationale(
                          `Verified ${card.vehicle_code}: ${formatActionLabel(card.recommended_action)}.`
                        );
                      }
                    }}
                  />

                  <label className="grid gap-1 text-xs font-semibold">
                    <span className="sb-muted">Engineer ID</span>
                    <input
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      className="h-9 rounded-xl bg-[var(--sb-glass-3)] px-3 font-mono text-xs shadow-[inset_0_0_0_1px_var(--sb-line-2)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--sb-primary)]"
                    />
                  </label>

                  <label className="grid gap-1 text-xs font-semibold">
                    <span className="sb-muted">Rationale</span>
                    <textarea
                      rows={3}
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      placeholder="Enter sign-off reason..."
                      className="rounded-xl bg-[var(--sb-glass-3)] p-3 text-xs shadow-[inset_0_0_0_1px_var(--sb-line-2)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--sb-primary)]"
                    />
                  </label>

                  {formErr && (
                    <p className="text-xs font-semibold text-[var(--sb-down)]">
                      {formErr}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`sb-btn mt-1 w-full ${
                      decision === "APPROVE_HOLD"
                        ? "sb-btn-ink"
                        : "bg-[var(--sb-down)] text-white"
                    }`}
                  >
                    {decision === "APPROVE_HOLD" ? (
                      <ShieldCheck size={15} />
                    ) : (
                      <ShieldAlert size={15} />
                    )}
                    <span>
                      {isSubmitting
                        ? "Committing Audit..."
                        : decision === "APPROVE_HOLD"
                          ? "Authorize Hold & Log"
                          : "Commit Override & Release"}
                    </span>
                  </button>
                </form>
              ) : (
                cardAudit && (
                  <div className="rounded-2xl bg-[var(--sb-up-soft)] p-4 text-xs text-[var(--sb-up)]">
                    <p className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck size={15} />
                      Signed Off by {cardAudit.user_id}
                    </p>
                    <p className="mt-1 opacity-90">{cardAudit.rationale}</p>
                    {cardAudit.downstream_action_json.erp_work_order_id && (
                      <p className="mt-2 font-mono text-[11px] font-semibold">
                        Work Order: {cardAudit.downstream_action_json.erp_work_order_id}
                      </p>
                    )}
                  </div>
                )
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
