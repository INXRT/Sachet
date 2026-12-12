"use client";

import * as React from "react";
import { motion } from "motion/react";
import { FileUp, Plane, Play, Radio, TrainFront, WifiOff } from "lucide-react";

import type { PresetScenario } from "@/lib/types";
import { EXPO } from "@/components/motion/MotionPrimitives";

interface LaunchpadEmptyStateProps {
  presets: PresetScenario[];
  isRunning: boolean;
  simulateDropout: boolean;
  simulateTimeout: boolean;
  onToggleDropout: (v: boolean) => void;
  onToggleTimeout: (v: boolean) => void;
  onRunPreset: (scenarioId: string) => void;
  onOpenUpload: () => void;
}

const TILE_TONES = ["sb-sky", "sb-mint", "sb-lemon", "sb-coral"] as const;

export function LaunchpadEmptyState({
  presets,
  isRunning,
  simulateDropout,
  simulateTimeout,
  onToggleDropout,
  onToggleTimeout,
  onRunPreset,
  onOpenUpload,
}: LaunchpadEmptyStateProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="sb-pane flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <h2 className="text-lg font-bold">Select Scenario</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={simulateDropout}
            onClick={() => onToggleDropout(!simulateDropout)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
              simulateDropout
                ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)]"
                : "bg-[var(--sb-well)] sb-muted"
            }`}
          >
            <Radio size={13} /> Sensor Dropout 35%
          </button>

          <button
            type="button"
            aria-pressed={simulateTimeout}
            onClick={() => onToggleTimeout(!simulateTimeout)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
              simulateTimeout
                ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)]"
                : "bg-[var(--sb-well)] sb-muted"
            }`}
          >
            <WifiOff size={13} /> API Timeout 3x
          </button>

          <button type="button" onClick={onOpenUpload} className="sb-btn sb-btn-sm">
            <FileUp size={13} /> Upload CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {presets.map((preset, i) => {
          const tone = TILE_TONES[i % TILE_TONES.length];
          const isAv = preset.domain === "aviation";
          return (
            <motion.article
              key={preset.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EXPO, delay: 0.06 * i }}
              className={`sb-tile ${tone} flex flex-col justify-between gap-4 p-5`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-xl bg-white/55">
                    {isAv ? <Plane size={17} /> : <TrainFront size={17} />}
                  </span>
                  <div>
                    <p className="font-mono text-sm font-bold">{preset.vehicle_code}</p>
                    <p className="text-xs font-semibold sb-muted">{preset.title}</p>
                  </div>
                </div>
                <span className="rounded-full bg-white/55 px-2.5 py-0.5 text-[10.5px] font-bold uppercase">
                  {preset.domain}
                </span>
              </div>

              <p className="text-xs leading-relaxed sb-muted">{preset.description}</p>

              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRunPreset(preset.id)}
                className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-full bg-[#14202a] px-4 text-xs font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-50"
              >
                <Play size={13} />
                <span>{isRunning ? "Running..." : "Inspect Vehicle"}</span>
              </button>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
