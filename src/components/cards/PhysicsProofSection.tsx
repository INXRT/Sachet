"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Terminal,
} from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { PhysicsCheckResult, PhysicsProof } from "@/lib/types";
import { EXPO } from "@/components/motion/MotionPrimitives";

interface PhysicsProofSectionProps {
  physics: PhysicsProof;
}

const CHECK_TITLES: Record<string, string> = {
  aviation_egt_thermal_margin: "Exhaust Gas Temp Margin",
  aviation_hydraulic_reserve: "Hydraulic Pressure Reserve",
  bearing_vibration_fatigue: "Bearing Vibration & Fatigue",
  railway_braking_distance: "Downhill Braking & Signal",
};

function summarizeCheck(chk: PhysicsCheckResult): {
  summary: string;
  utilizationPct: number;
} {
  const ins = chk.inputs;
  const outs = chk.outputs;

  if (chk.check_id === "aviation_egt_thermal_margin") {
    const proj = Number(outs.projected_egt_c ?? 0);
    const redline = Number(ins.egt_redline_c ?? 950);
    const headroom = Number(outs.headroom_c ?? 0);
    const req = Number(outs.required_margin_c ?? 0);
    const util = Math.min(100, Math.max(8, (proj / Math.max(1, redline)) * 100));
    return {
      summary: `Projected ${proj}°C vs ${redline}°C limit (headroom ${headroom}°C, req ≥ ${req}°C)`,
      utilizationPct: util,
    };
  }

  if (chk.check_id === "aviation_hydraulic_reserve") {
    const proj = Number(outs.projected_30m_psi ?? ins.nominal_psi ?? 3000);
    const minAct = Number(ins.min_actuation_psi ?? 1850);
    const ratio = Number(outs.reserve_margin_pct ?? 100);
    const util = Math.min(100, Math.max(8, 100 - ratio));
    return {
      summary: `30m proj ${proj} PSI (floor ${minAct} PSI, reserve ${ratio}%)`,
      utilizationPct: util,
    };
  }

  if (chk.check_id === "bearing_vibration_fatigue") {
    const rms = Number(outs.a_rms_g ?? 0);
    const eff = Number(outs.effective_limit_rms_g ?? ins.iso_alarm_rms_g ?? 4.5);
    const crest = Number(outs.crest_factor ?? 0);
    const util = Math.min(100, Math.max(8, (rms / Math.max(0.1, eff)) * 100));
    return {
      summary: `RMS ${rms} g vs ${eff} g buffered limit · Crest ${crest}`,
      utilizationPct: util,
    };
  }

  const buf = Number(outs.buffered_stopping_distance_m ?? 0);
  const block = Number(ins.signal_block_dist_m ?? 1100);
  const margin = Number(outs.block_headroom_m ?? 0);
  const util = Math.min(100, Math.max(8, (buf / Math.max(1, block)) * 100));
  return {
    summary: `Stop ${buf} m vs ${block} m signal block (headroom ${margin} m)`,
    utilizationPct: util,
  };
}

export function PhysicsProofSection({ physics }: PhysicsProofSectionProps) {
  const [showDetails, setShowDetails] = React.useState(false);

  return (
    <Collapsible
      open={showDetails}
      onOpenChange={setShowDetails}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[14px] font-semibold">Deterministic Physics Proof</span>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-[var(--sb-well)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold">
            {physics.sandbox_backend.replace(/_/g, " ")} · {physics.execution_ms} ms
          </span>
          <span className="rounded-full bg-[var(--sb-primary-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[var(--sb-primary-ink)]">
            Margin {physics.safety_margin_pct}%
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {physics.checks.map((chk) => {
          const info = summarizeCheck(chk);
          return (
            <div
              key={chk.check_id}
              className={`rounded-2xl p-3.5 transition-colors ${
                chk.breached
                  ? "bg-[var(--sb-down-soft)] shadow-[inset_0_0_0_1px_rgba(177,65,42,0.2)]"
                  : "bg-[var(--sb-surface-2)] shadow-[inset_0_0_0_1px_var(--sb-line)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {CHECK_TITLES[chk.check_id] ?? chk.check_id}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    chk.breached
                      ? "bg-[var(--sb-down)] text-white"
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

              <p className="mt-1 text-[11.5px] sb-muted">{info.summary}</p>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sb-well)]">
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background: chk.breached ? "var(--sb-down)" : "var(--sb-up)",
                  }}
                  initial={{ width: "0%" }}
                  animate={{ width: `${info.utilizationPct}%` }}
                  transition={{ duration: 0.75, ease: EXPO }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-xs font-semibold sb-muted transition-colors hover:bg-[var(--sb-well)] hover:text-[var(--sb-text)]"
        >
          <Terminal size={13} />
          <span>{showDetails ? "Hide raw Python stdout" : "Inspect raw Python stdout"}</span>
          {showDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="flex flex-col gap-2">
        <ScrollArea className="max-h-44 rounded-2xl bg-[#10181f] p-3 text-[#d8e6ef]">
          <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
            {physics.stdout_trace}
          </pre>
        </ScrollArea>
      </CollapsibleContent>
    </Collapsible>
  );
}
