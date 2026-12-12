import type { GateStatus, RecommendedAction, RiskLevel } from "./types";

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTimestampShort(iso: string | null | undefined): string {
  if (!iso) return "Pending";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatActionLabel(action: RecommendedAction): string {
  switch (action) {
    case "HOLD_AOG":
      return "Hold / AOG Grounding";
    case "SPEED_LIMIT":
      return "Corridor Speed Limit + Bay Hold";
    case "BAY_INSPECTION":
      return "Unscheduled Bay Inspection";
    case "MONITOR":
      return "Advisory Monitor";
    case "CLEAR":
      return "Dispatch Clear";
  }
}

export function formatGateStatus(status: GateStatus): string {
  switch (status) {
    case "PENDING_SIGNOFF":
      return "Awaiting Sign-Off";
    case "HOLD_APPROVED":
      return "Hold Approved";
    case "OVERRIDDEN":
      return "Overridden";
  }
}

export function riskBadgeVariant(
  level: RiskLevel
): "destructive" | "secondary" | "outline" | "default" {
  switch (level) {
    case "CRITICAL":
    case "HIGH":
      return "destructive";
    case "MEDIUM":
      return "secondary";
    case "LOW":
      return "outline";
  }
}
