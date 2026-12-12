"use client";

import * as React from "react";
import { FileUp, Play, Radio, WifiOff } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PresetScenario } from "@/lib/types";

interface QuickLaunchBarProps {
  presets: PresetScenario[];
  isRunning: boolean;
  simulateDropout: boolean;
  simulateTimeout: boolean;
  onToggleDropout: (v: boolean) => void;
  onToggleTimeout: (v: boolean) => void;
  onRunPreset: (scenarioId: string) => void;
  onOpenUpload: () => void;
}

export function QuickLaunchBar({
  presets,
  isRunning,
  simulateDropout,
  simulateTimeout,
  onToggleDropout,
  onToggleTimeout,
  onRunPreset,
  onOpenUpload,
}: QuickLaunchBarProps) {
  const [selectedId, setSelectedId] = React.useState<string>("");

  React.useEffect(() => {
    if (!selectedId && presets.length > 0) {
      setSelectedId(presets[0].id);
    }
  }, [presets, selectedId]);

  return (
    <div className="sb-pane flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-wider sb-faint">
          Test Fleet
        </span>
        <Select
          value={selectedId}
          onValueChange={setSelectedId}
          disabled={isRunning || presets.length === 0}
        >
          <SelectTrigger className="h-9 min-w-[240px] rounded-full border-0 bg-[var(--sb-glass-2)] px-3.5 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--sb-line-2)] sm:w-[300px]">
            <SelectValue placeholder="Choose scenario..." />
          </SelectTrigger>
          <SelectContent className="rounded-2xl border-0 sb-float">
            {presets.map((preset) => (
              <SelectItem
                key={preset.id}
                value={preset.id}
                className="rounded-xl text-xs"
              >
                <span className="font-mono font-bold">{preset.vehicle_code}</span>
                <span className="mx-1.5 opacity-45">·</span>
                <span>{preset.title}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <button
          type="button"
          disabled={isRunning || !selectedId}
          onClick={() => selectedId && onRunPreset(selectedId)}
          className="sb-btn sb-btn-ink sb-btn-sm disabled:opacity-55"
        >
          <Play size={13} />
          <span>{isRunning ? "Inspecting..." : "Run Inspection"}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={simulateDropout}
          onClick={() => onToggleDropout(!simulateDropout)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all ${
            simulateDropout
              ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)] shadow-[inset_0_0_0_1px_var(--sb-warn)]"
              : "bg-[var(--sb-well)] sb-muted hover:text-[var(--sb-text)]"
          }`}
        >
          <Radio size={13} />
          <span>Sensor Dropout 35%</span>
        </button>

        <button
          type="button"
          aria-pressed={simulateTimeout}
          onClick={() => onToggleTimeout(!simulateTimeout)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all ${
            simulateTimeout
              ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)] shadow-[inset_0_0_0_1px_var(--sb-warn)]"
              : "bg-[var(--sb-well)] sb-muted hover:text-[var(--sb-text)]"
          }`}
        >
          <WifiOff size={13} />
          <span>API Timeout 3x</span>
        </button>

        <button
          type="button"
          onClick={onOpenUpload}
          className="sb-btn sb-btn-sm"
        >
          <FileUp size={13} />
          <span>Upload CSV</span>
        </button>
      </div>
    </div>
  );
}
