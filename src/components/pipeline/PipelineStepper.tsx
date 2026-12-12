"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Check, Clock, Cpu, Database, Filter, ShieldAlert } from "lucide-react";

import type { LiveStageTrace } from "@/hooks/use-sachet-console";
import { formatDurationMs } from "@/lib/formatters";
import type { PipelineRun } from "@/lib/types";
import { EXPO } from "@/components/motion/MotionPrimitives";

interface PipelineStepperProps {
  run: PipelineRun | null;
  liveTrace: LiveStageTrace;
}

const STAGES = [
  { key: "NOISE_COMPACTOR", label: "Noise Compactor", short: "Compact CSV", icon: Filter },
  { key: "EPISODIC_MEMORY", label: "30-Day Memory", short: "Drift Store", icon: Database },
  { key: "PHYSICS_CHECKER", label: "Physics Sandbox", short: "Python Verify", icon: Cpu },
  { key: "HUMAN_GATE", label: "Human Safety Gate", short: "Sign-Off", icon: ShieldAlert },
];

export function PipelineStepper({ run, liveTrace }: PipelineStepperProps) {
  const running = liveTrace.running;
  const completedStages = running
    ? liveTrace.completedStages
    : run
      ? ["NOISE_COMPACTOR", "EPISODIC_MEMORY", "PHYSICS_CHECKER", "CARD_BUILDER"]
      : [];

  const stageTimings = run?.stage_timings_json ?? {};
  const elapsedMs = running ? liveTrace.elapsedMs : run?.duration_ms ?? 0;

  let doneCount = completedStages.length;
  if (!running && run) doneCount = 3;
  const pct = Math.min(100, Math.max(8, Math.round((doneCount / 4) * 100)));

  return (
    <div className="sb-pane flex flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              running
                ? "animate-pulse bg-[#e5a229]"
                : run
                  ? "bg-[var(--sb-up)]"
                  : "bg-[var(--sb-faint)]"
            }`}
          />
          <span className="text-[14px] font-semibold">4-Stage Pipeline Trace</span>
          {run && (
            <span className="rounded-full bg-[var(--sb-well)] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
              {run.vehicle_code}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {run && run.quarantined_rows > 0 && (
            <span className="sb-delta is-warn">
              {run.quarantined_rows} bad rows isolated
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sb-well)] px-2.5 py-1 font-mono text-[11px] font-semibold">
            <Clock size={12} />
            {formatDurationMs(elapsedMs)} / 120s
          </span>
        </div>
      </div>

      {/* Smooth animated progress line */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sb-well)]">
        <motion.div
          className="h-full rounded-full"
          style={{
            background:
              "linear-gradient(90deg, var(--sb-c2), var(--sb-primary), var(--sb-c3))",
          }}
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.65, ease: EXPO }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isGate = stage.key === "HUMAN_GATE";
          const isCompleted =
            !isGate &&
            (completedStages.includes(stage.key) || (!running && Boolean(run)));
          const isActive =
            (running && liveTrace.activeStage === stage.key) ||
            (!running && isGate && Boolean(run));
          const timing = stageTimings[stage.key];

          return (
            <div
              key={stage.key}
              className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 transition-colors ${
                isActive
                  ? "bg-[var(--sb-primary-soft)] shadow-[inset_0_0_0_1px_var(--sb-primary)]"
                  : isCompleted
                    ? "bg-[var(--sb-surface-2)] shadow-[inset_0_0_0_1px_var(--sb-line)]"
                    : "bg-[var(--sb-well)] opacity-65"
              }`}
            >
              <span
                className={`grid size-7 flex-none place-items-center rounded-full text-xs font-bold ${
                  isActive
                    ? "bg-[var(--sb-primary)] text-[var(--sb-on-pill)]"
                    : isCompleted
                      ? "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                      : "bg-[var(--sb-well)] sb-muted"
                }`}
              >
                {isCompleted ? <Check size={13} /> : <Icon size={13} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold">
                  {idx + 1}. {stage.short}
                </p>
                <p className="font-mono text-[10.5px] sb-faint">
                  {typeof timing === "number"
                    ? `${timing} ms`
                    : isGate && run
                      ? "Gate Pause"
                      : isActive
                        ? "Running..."
                        : "Queued"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
