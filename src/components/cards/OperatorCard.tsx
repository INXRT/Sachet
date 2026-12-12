"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Plane,
  Radio,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  TrainFront,
} from "lucide-react";

import { DriftChart } from "@/components/cards/DriftChart";
import { HumanGateDialog } from "@/components/cards/HumanGateDialog";
import { PhysicsProofSection } from "@/components/cards/PhysicsProofSection";
import {
  formatActionLabel,
  formatGateStatus,
  formatTimestampShort,
} from "@/lib/formatters";
import type { AuditLogEntry, OperatorCard as OperatorCardType } from "@/lib/types";

interface OperatorCardProps {
  card: OperatorCardType | null;
  auditLogs: AuditLogEntry[];
  isSubmittingSignoff: boolean;
  onSignoff: (
    cardId: string,
    payload: {
      decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
      user_id: string;
      rationale: string;
    }
  ) => Promise<boolean>;
  onOpenSheet?: () => void;
}

export function OperatorCard({
  card,
  auditLogs,
  isSubmittingSignoff,
  onSignoff,
  onOpenSheet,
}: OperatorCardProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [initialDecision, setInitialDecision] = React.useState<
    "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION"
  >("APPROVE_HOLD");

  if (!card) {
    return (
      <div className="sb-pane grid min-h-[240px] place-items-center p-6 text-center text-sm sb-faint">
        No unit selected
      </div>
    );
  }

  const evidence = card.drift_evidence_json;
  const openTickets = evidence.open_tickets ?? [];
  const quirkMatches = evidence.serviced_quirk_matches ?? [];
  const matchingAudit = auditLogs.find((a) => a.card_id === card.id);
  const isAv = card.domain === "aviation";
  const isPending = card.gate_status === "PENDING_SIGNOFF";

  const openGateModal = (
    choice: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION"
  ) => {
    setInitialDecision(choice);
    setDialogOpen(true);
  };

  return (
    <div className="sb-pane flex flex-col gap-5 p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sb-line)] pb-4">
        <div className="flex items-start gap-3.5">
          <span
            className="grid size-11 flex-none place-items-center rounded-2xl text-[#14202a] shadow-sm"
            style={{
              background: isAv ? "var(--sb-sky)" : "var(--sb-coral)",
            }}
          >
            {isAv ? <Plane size={20} /> : <TrainFront size={20} />}
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-xl font-bold tracking-tight">
                {card.vehicle_code}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  card.risk_level === "CRITICAL" || card.risk_level === "HIGH"
                    ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                    : card.risk_level === "MEDIUM"
                      ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)]"
                      : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                }`}
              >
                {card.risk_level}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isPending
                    ? "bg-[var(--sb-primary-soft)] text-[var(--sb-primary-ink)]"
                    : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                }`}
              >
                {formatGateStatus(card.gate_status)}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sb-muted">
              <span className="font-semibold text-[var(--sb-text)]">
                {formatActionLabel(card.recommended_action)}
              </span>
              <span>·</span>
              <span>{formatTimestampShort(card.created_at)}</span>
              <span>·</span>
              <Link
                href={`/vehicles/${encodeURIComponent(card.vehicle_code)}`}
                className="inline-flex items-center gap-1 font-semibold underline decoration-[var(--sb-line-2)] underline-offset-2 hover:text-[var(--sb-text)]"
              >
                Full Memory <ExternalLink size={11} />
              </Link>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSheet && (
            <button type="button" onClick={onOpenSheet} className="sb-btn sb-btn-sm">
              <SlidersHorizontal size={13} />
              <span>Inspect Sheet</span>
            </button>
          )}
          {isPending && (
            <>
              <button
                type="button"
                disabled={isSubmittingSignoff}
                onClick={() => openGateModal("OVERRIDE_WITH_JUSTIFICATION")}
                className="sb-btn sb-btn-sm text-[var(--sb-down)]"
              >
                <ShieldAlert size={13} />
                <span>Override</span>
              </button>
              <button
                type="button"
                disabled={isSubmittingSignoff}
                onClick={() => openGateModal("APPROVE_HOLD")}
                className="sb-btn sb-btn-ink sb-btn-sm"
              >
                <ShieldCheck size={13} />
                <span>Approve Hold</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Verdict Summary */}
      <p className="rounded-2xl bg-[var(--sb-well)] px-4 py-3 text-[13px] font-medium leading-relaxed">
        {card.risk_summary}
      </p>

      {/* Audit Completion Banner if already signed */}
      {!isPending && matchingAudit && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--sb-up-soft)] px-4 py-3 text-xs text-[var(--sb-up)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="flex-none" />
            <span>
              <strong>{matchingAudit.decision.replace(/_/g, " ")}</strong> by{" "}
              <span className="font-mono font-bold">{matchingAudit.user_id}</span>
            </span>
          </div>
          {matchingAudit.downstream_action_json.erp_work_order_id && (
            <span className="rounded-full bg-white/60 px-2.5 py-0.5 font-mono text-[11px] font-bold">
              {matchingAudit.downstream_action_json.erp_work_order_id}
            </span>
          )}
        </div>
      )}

      {/* GPS / Quarantine Failure Mode Indicators */}
      {(card.gps_fallback_active || card.requires_mandatory_inspection) && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {card.gps_fallback_active && (
            <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--sb-warn-soft)] p-3.5 text-xs text-[var(--sb-warn)]">
              <Radio size={15} className="flex-none" />
              <div className="min-w-0">
                <span className="font-bold">GPS Backup · 35% Margin</span>
                <span className="ml-2 opacity-85">
                  {card.gps_backup_json.offline_row_count} dropouts ·{" "}
                  {card.gps_backup_json.gps_speed_peak_kmh} km/h
                </span>
              </div>
            </div>
          )}
          {card.requires_mandatory_inspection && (
            <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--sb-down-soft)] p-3.5 text-xs text-[var(--sb-down)]">
              <ShieldAlert size={15} className="flex-none" />
              <span className="font-bold">Broken CSV Isolated · Manual Inspection</span>
            </div>
          )}
        </div>
      )}

      {/* Dual Proof Workspace: 30-Day Drift Chart + Python Physics Sandbox */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-2xl bg-[var(--sb-surface-2)] p-4 shadow-[inset_0_0_0_1px_var(--sb-line)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold">30-Day Telemetry Baseline</h3>
            {evidence.matched_serviced_quirk && (
              <span className="rounded-full bg-[var(--sb-up-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--sb-up)]">
                Serviced Quirk Matched
              </span>
            )}
          </div>
          <DriftChart
            domain={card.domain}
            timeline={evidence.history_timeline ?? []}
            baselines={evidence.baselines ?? {}}
          />
        </div>

        <div className="rounded-2xl bg-[var(--sb-surface-2)] p-4 shadow-[inset_0_0_0_1px_var(--sb-line)]">
          <PhysicsProofSection physics={card.physics_proof_json} />
        </div>
      </div>

      {/* Concise Episodic Context Strip */}
      {(openTickets.length > 0 || quirkMatches.length > 0) && (
        <div className="flex flex-wrap gap-2 border-t border-[var(--sb-line)] pt-4">
          {openTickets.map((t) => (
            <div
              key={t.ticket_code}
              className="flex items-center gap-2 rounded-xl bg-[var(--sb-well)] px-3 py-2 text-xs"
            >
              <Ticket size={13} className="text-[var(--sb-primary)]" />
              <span className="font-mono font-bold">{t.ticket_code}</span>
              <span className="sb-muted">{t.component}:</span>
              <span className="max-w-[260px] truncate">{t.crew_note}</span>
            </div>
          ))}
          {quirkMatches.map((q) => (
            <div
              key={q.ticket_code}
              className="flex items-center gap-2 rounded-xl bg-[var(--sb-up-soft)] px-3 py-2 text-xs text-[var(--sb-up)]"
            >
              <CheckCircle2 size={13} />
              <span className="font-mono font-bold">{q.ticket_code}</span>
              <span className="max-w-[260px] truncate">{q.crew_note}</span>
            </div>
          ))}
        </div>
      )}

      <HumanGateDialog
        card={card}
        open={dialogOpen}
        initialDecision={initialDecision}
        isSubmitting={isSubmittingSignoff}
        onOpenChange={setDialogOpen}
        onSubmit={(payload) => onSignoff(card.id, payload)}
      />
    </div>
  );
}
