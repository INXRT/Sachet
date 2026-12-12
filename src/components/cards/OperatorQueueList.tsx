"use client";

import * as React from "react";
import {
  ArrowUpRight,
  Plane,
  Radio,
  Search,
  ShieldAlert,
  TrainFront,
} from "lucide-react";

import { Segmented } from "@/components/motion/MotionPrimitives";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatGateStatus, formatTimestampShort } from "@/lib/formatters";
import type { OperatorCard } from "@/lib/types";

interface OperatorQueueListProps {
  cards: OperatorCard[];
  selectedCardId: string | null;
  onSelectCard: (card: OperatorCard) => void;
  onOpenSheet: (card: OperatorCard) => void;
}

type QueueFilter = "all" | "pending" | "signed";

const RISK_DOT: Record<string, string> = {
  CRITICAL: "var(--sb-down)",
  HIGH: "var(--sb-down)",
  MEDIUM: "var(--sb-warn)",
  LOW: "var(--sb-up)",
};

export function OperatorQueueList({
  cards,
  selectedCardId,
  onSelectCard,
  onOpenSheet,
}: OperatorQueueListProps) {
  const [filter, setFilter] = React.useState<QueueFilter>("all");
  const [query, setQuery] = React.useState("");

  const counts = React.useMemo(
    () => ({
      all: cards.length,
      pending: cards.filter((c) => c.gate_status === "PENDING_SIGNOFF").length,
      signed: cards.filter((c) => c.gate_status !== "PENDING_SIGNOFF").length,
    }),
    [cards]
  );

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === "pending" && c.gate_status !== "PENDING_SIGNOFF") return false;
      if (filter === "signed" && c.gate_status === "PENDING_SIGNOFF") return false;
      if (!q) return true;
      return (
        c.vehicle_code.toLowerCase().includes(q) ||
        c.risk_level.toLowerCase().includes(q) ||
        c.recommended_action.toLowerCase().includes(q) ||
        c.risk_summary.toLowerCase().includes(q)
      );
    });
  }, [cards, filter, query]);

  return (
    <div className="sb-pane flex h-full flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold">Dispatch Queue</h2>
          <span className="rounded-full bg-[var(--sb-primary-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--sb-primary-ink)]">
            {cards.length}
          </span>
        </div>

        <Segmented<QueueFilter>
          small
          label="Queue status filter"
          items={[
            { id: "all", label: "All" },
            { id: "pending", label: "Pending" },
            { id: "signed", label: "Signed" },
          ]}
          counts={counts}
          value={filter}
          onChange={setFilter}
        />
      </div>

      <div className="relative">
        <Search
          size={14}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 sb-faint"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter tail, loco ID, or directive..."
          className="h-9 w-full rounded-full bg-[var(--sb-glass-2)] pl-9 pr-3.5 text-xs shadow-[inset_0_0_0_1px_var(--sb-line-2)] placeholder:text-[var(--sb-faint)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--sb-primary)]"
        />
      </div>

      <ScrollArea className="h-[460px] pr-2">
        <div className="flex flex-col gap-2">
          {visible.map((card) => {
            const active = card.id === selectedCardId;
            const isAv = card.domain === "aviation";
            const isPending = card.gate_status === "PENDING_SIGNOFF";

            return (
              <div
                key={card.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectCard(card)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectCard(card);
                  }
                }}
                className={`group flex flex-col gap-2 rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                  active
                    ? "bg-[var(--sb-glass-3)] shadow-[inset_0_0_0_1.5px_var(--sb-primary),var(--sb-shadow-lift)]"
                    : "bg-[var(--sb-surface-2)] shadow-[inset_0_0_0_1px_var(--sb-line)] hover:bg-[var(--sb-glass-3)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="grid size-8 flex-none place-items-center rounded-xl text-xs font-bold"
                      style={{
                        background: isAv
                          ? "var(--sb-sky)"
                          : "var(--sb-coral)",
                        color: "#14202a",
                      }}
                    >
                      {isAv ? <Plane size={15} /> : <TrainFront size={15} />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[13px] font-bold tracking-tight">
                          {card.vehicle_code}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            background:
                              RISK_DOT[card.risk_level] ?? "var(--sb-faint)",
                          }}
                          title={card.risk_level}
                        />
                      </div>
                      <p className="text-[11px] sb-faint">
                        {formatTimestampShort(card.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isPending
                          ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                          : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                      }`}
                    >
                      {formatGateStatus(card.gate_status)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSheet(card);
                      }}
                      title="Open sign-off drawer"
                      aria-label={`Open ${card.vehicle_code} drawer`}
                      className="grid size-7 place-items-center rounded-full bg-[var(--sb-well)] sb-muted transition-colors hover:bg-[var(--sb-pill)] hover:text-[var(--sb-on-pill)]"
                    >
                      <ArrowUpRight size={13.5} />
                    </button>
                  </div>
                </div>

                <p className="line-clamp-1 text-xs sb-muted">{card.risk_summary}</p>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="rounded-md bg-[var(--sb-well)] px-2 py-0.5 font-mono text-[10.5px] font-semibold">
                    {card.recommended_action.replace(/_/g, " ")}
                  </span>
                  <span className="rounded-md bg-[var(--sb-well)] px-2 py-0.5 font-mono text-[10.5px] font-semibold">
                    {(card.confidence_score * 100).toFixed(0)}% conf
                  </span>
                  <span className="rounded-md bg-[var(--sb-well)] px-2 py-0.5 font-mono text-[10.5px] font-semibold">
                    {card.safety_margin_pct}% margin
                  </span>
                  {card.gps_fallback_active && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sb-warn-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--sb-warn)]">
                      <Radio size={10} /> GPS
                    </span>
                  )}
                  {card.requires_mandatory_inspection && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sb-down-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--sb-down)]">
                      <ShieldAlert size={10} /> CSV Check
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {visible.length === 0 && (
            <div className="rounded-2xl bg-[var(--sb-well)] py-10 text-center text-xs sb-faint">
              No matching cards
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
