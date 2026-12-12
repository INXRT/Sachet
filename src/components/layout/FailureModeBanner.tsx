"use client";

import * as React from "react";
import { AlertTriangle, Radio, ShieldAlert, WifiOff } from "lucide-react";

import type { AlertBanner, SystemHealth } from "@/lib/types";

interface FailureModeBannerProps {
  health: SystemHealth | null;
  banners: AlertBanner[];
  apiError: string | null;
}

export function FailureModeBanner({
  health,
  banners,
  apiError,
}: FailureModeBannerProps) {
  if (!apiError && !health?.ephemeral_db_warning && banners.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {apiError && (
        <div
          role="alert"
          className="flex flex-1 items-center gap-2.5 rounded-2xl bg-[var(--sb-down-soft)] px-4 py-2.5 text-xs font-medium text-[var(--sb-down)] shadow-[inset_0_0_0_1px_rgba(177,65,42,0.2)]"
        >
          <WifiOff size={15} className="flex-none" />
          <span className="font-semibold">API Unreachable:</span>
          <span className="truncate">{apiError}</span>
        </div>
      )}

      {health?.ephemeral_db_warning && (
        <div className="flex items-center gap-2 rounded-2xl bg-[var(--sb-warn-soft)] px-4 py-2.5 text-xs font-medium text-[var(--sb-warn)] shadow-[inset_0_0_0_1px_rgba(133,88,10,0.2)]">
          <AlertTriangle size={14} className="flex-none" />
          <span>Ephemeral SQLite mode — set DATABASE_URL for persistent Vercel storage.</span>
        </div>
      )}

      {banners.map((banner, idx) => {
        const isCritical = banner.severity === "critical";
        const Icon =
          banner.code === "SENSOR_DEGRADED"
            ? Radio
            : isCritical
              ? ShieldAlert
              : AlertTriangle;

        return (
          <div
            key={`${banner.code}-${idx}`}
            className={`flex flex-1 min-w-[260px] items-start gap-2.5 rounded-2xl px-4 py-2.5 text-xs shadow-[inset_0_0_0_1px_var(--sb-line)] ${
              isCritical
                ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                : "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)]"
            }`}
          >
            <Icon size={15} className="mt-0.5 flex-none" />
            <div className="min-w-0">
              <span className="font-semibold">{banner.title}: </span>
              <span className="opacity-90">{banner.detail}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
