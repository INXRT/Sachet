"use client";

import * as React from "react";
import {
  ClipboardCheck,
  Database,
  FileUp,
  LayoutGrid,
  Play,
  RefreshCw,
} from "lucide-react";

import { PillTabs, type PillItem } from "@/components/motion/MotionPrimitives";
import type { SystemHealth } from "@/lib/types";

export type ConsoleTab = "dispatch" | "upload" | "memory" | "audit";

interface ControlHeaderProps {
  health: SystemHealth | null;
  activeTab: ConsoleTab;
  onTabChange: (tab: ConsoleTab) => void;
  pendingCount: number;
  auditCount: number;
  isRunning: boolean;
  onTriggerBatch: () => void;
  onRefresh: () => void;
}

export function ControlHeader({
  health,
  activeTab,
  onTabChange,
  pendingCount,
  auditCount,
  isRunning,
  onTriggerBatch,
  onRefresh,
}: ControlHeaderProps) {
  const navItems: PillItem<ConsoleTab>[] = React.useMemo(
    () => [
      {
        id: "dispatch",
        label: "Dispatch",
        count: pendingCount > 0 ? pendingCount : undefined,
        icon: <LayoutGrid size={14} />,
      },
      {
        id: "upload",
        label: "CSV Intake",
        icon: <FileUp size={14} />,
      },
      {
        id: "memory",
        label: "30-Day Memory",
        icon: <Database size={14} />,
      },
      {
        id: "audit",
        label: "Audit Log",
        count: auditCount > 0 ? auditCount : undefined,
        icon: <ClipboardCheck size={14} />,
      },
    ],
    [pendingCount, auditCount]
  );

  const sandboxLabel =
    health?.sandbox_backend === "daytona" ? "Daytona Sandbox" : "Local Sandbox";

  return (
    <header className="sticky top-0 z-30 w-full pt-3">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:pl-[82px]">
        {/* Brand Crest with User Logo */}
        <button
          type="button"
          onClick={() => onTabChange("dispatch")}
          className="flex items-center gap-3 rounded-full bg-[var(--sb-glass)] py-1.5 pl-2 pr-4 shadow-[inset_0_0_0_1px_var(--sb-rim),var(--sb-shadow)] backdrop-blur-md transition-transform hover:scale-[1.01]"
        >
          <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-[var(--sb-pill)] p-1.5 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/sachet-logo.png"
              alt="Project Sachet"
              className="size-full object-contain [.sb[data-theme=dark]_&]:invert"
            />
          </span>
          <div className="flex items-center text-left leading-none">
            <span className="text-[15.5px] font-bold tracking-tight">Sachet</span>
          </div>
        </button>

        {/* Travelling Pill Navigation */}
        <div className="order-3 flex w-full justify-center md:order-2 md:w-auto">
          <PillTabs
            label="Primary console views"
            items={navItems}
            value={activeTab}
            onSelect={onTabChange}
            variant="ink"
          />
        </div>

        {/* Right Controls: Live SLA Status + Shift Batch + Refresh */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          <div className="hidden items-center gap-2 rounded-full bg-[var(--sb-glass)] px-3 py-1.5 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--sb-rim)] backdrop-blur-md xl:flex">
            <span
              className={`h-2 w-2 rounded-full ${
                isRunning
                  ? "animate-pulse bg-[#e5a229]"
                  : "bg-[var(--sb-up)]"
              }`}
            />
            <span className="sb-muted">{sandboxLabel}</span>
            <span className="sb-faint">·</span>
            <span className="font-mono text-[11px] font-bold">&lt; 2m SLA</span>
          </div>

          <button
            type="button"
            onClick={onTriggerBatch}
            disabled={isRunning}
            className="sb-btn sb-btn-ink sb-btn-sm disabled:opacity-55"
          >
            <Play size={13} />
            <span>{isRunning ? "Running..." : "Shift Batch"}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh telemetry and audit ledger"
            title="Refresh console"
            className="grid size-8 place-items-center rounded-full bg-[var(--sb-glass-2)] shadow-[inset_0_0_0_1px_var(--sb-line-2)] transition-colors hover:bg-[var(--sb-glass-3)]"
          >
            <RefreshCw size={14} className={isRunning ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
    </header>
  );
}
