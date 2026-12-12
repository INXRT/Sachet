"use client";

import { ClipboardCheck } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTimestampShort } from "@/lib/formatters";
import type { AuditLogEntry } from "@/lib/types";

interface AuditLedgerTableProps {
  logs: AuditLogEntry[];
}

export function AuditLedgerTable({ logs }: AuditLedgerTableProps) {
  return (
    <div className="sb-pane flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sb-line)] pb-4">
        <h2 className="text-lg font-bold">Audit Log</h2>
        <span className="rounded-full bg-[var(--sb-primary-soft)] px-3 py-1 font-mono text-xs font-bold text-[var(--sb-primary-ink)]">
          {logs.length} Entries
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-3xl bg-[var(--sb-well)] py-12 text-center">
          <div className="grid size-11 place-items-center rounded-2xl bg-[var(--sb-glass-2)]">
            <ClipboardCheck size={20} className="sb-muted" />
          </div>
          <p className="text-sm font-semibold">No audit records</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-[var(--sb-surface-2)] p-2 shadow-[inset_0_0_0_1px_var(--sb-line)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Signed At</TableHead>
                <TableHead>Unit ID</TableHead>
                <TableHead>Gate Decision</TableHead>
                <TableHead>Safety Engineer</TableHead>
                <TableHead>Rationale</TableHead>
                <TableHead>ERP Dispatch</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">
                    {formatTimestampShort(entry.created_at)}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-bold">
                    {entry.vehicle_code}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        entry.decision === "APPROVE_HOLD"
                          ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                          : "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)]"
                      }`}
                    >
                      {entry.decision === "APPROVE_HOLD"
                        ? "Safety Hold"
                        : "Override Cleared"}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.user_id}</TableCell>
                  <TableCell className="max-w-sm text-xs leading-relaxed sb-muted">
                    {entry.rationale}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {entry.downstream_action_json?.erp_work_order_id ??
                      entry.downstream_action_json?.action_type ??
                      "Logged"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
