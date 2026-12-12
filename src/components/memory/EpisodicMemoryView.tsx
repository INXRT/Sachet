"use client";

import Link from "next/link";
import { ExternalLink, Wrench } from "lucide-react";

import { MemoryDossierSkeleton } from "@/components/skeletons/ConsoleSkeletons";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTimestampShort } from "@/lib/formatters";
import type { VehicleMemoryDossier, VehicleSummary } from "@/lib/types";

interface EpisodicMemoryViewProps {
  vehicles: VehicleSummary[];
  selectedVehicleCode: string;
  dossier: VehicleMemoryDossier | null;
  isLoading: boolean;
  onSelectVehicle: (code: string) => void;
}

export function EpisodicMemoryView({
  vehicles,
  selectedVehicleCode,
  dossier,
  isLoading,
  onSelectVehicle,
}: EpisodicMemoryViewProps) {
  return (
    <div className="sb-pane flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sb-line)] pb-4">
        <h2 className="text-lg font-bold">30-Day Fleet Memory</h2>

        <div className="flex items-center gap-2">
          <Select value={selectedVehicleCode} onValueChange={onSelectVehicle}>
            <SelectTrigger className="h-9 w-56 rounded-full border-0 bg-[var(--sb-glass-2)] px-3.5 font-mono text-xs font-semibold shadow-[inset_0_0_0_1px_var(--sb-line-2)]">
              <SelectValue placeholder="Select vehicle" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl border-0 sb-float">
              <SelectGroup>
                {vehicles.map((v) => (
                  <SelectItem
                    key={v.vehicle_code}
                    value={v.vehicle_code}
                    className="rounded-xl text-xs"
                  >
                    {v.vehicle_code} ({v.domain})
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Link
            href={`/vehicles/${encodeURIComponent(selectedVehicleCode)}`}
            className="sb-btn sb-btn-sm"
          >
            <span>Full History</span>
            <ExternalLink size={12.5} />
          </Link>
        </div>
      </div>

      {isLoading || !dossier ? (
        <MemoryDossierSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div className="sb-tile sb-sky p-4">
              <p className="text-xs font-semibold sb-muted">Unit & Model</p>
              <p className="mt-1 text-base font-bold">{dossier.vehicle.model_type}</p>
            </div>
            <div className="sb-tile sb-mint p-4">
              <p className="text-xs font-semibold sb-muted">Active Corridor</p>
              <p className="mt-1 text-base font-bold">{dossier.vehicle.route_corridor}</p>
            </div>
            <div className="sb-tile sb-lemon p-4">
              <p className="text-xs font-semibold sb-muted">Sensor Health</p>
              <p className="mt-1 font-mono text-base font-bold">
                {dossier.vehicle.sensor_health}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl bg-[var(--sb-surface-2)] p-4 shadow-[inset_0_0_0_1px_var(--sb-line)]">
            <h3 className="text-sm font-semibold">Calibrated Sensor Baselines</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sensor Metric</TableHead>
                  <TableHead className="text-right">30-Day Baseline</TableHead>
                  <TableHead className="text-right">Drift / Day</TableHead>
                  <TableHead className="text-right">Safety Redline</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dossier.baselines.map((b) => (
                  <TableRow key={b.metric_name}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {b.metric_name}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {b.baseline_mean} {b.unit}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {b.drift_slope_per_day >= 0 ? "+" : ""}
                      {b.drift_slope_per_day} {b.unit}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {b.redline_limit} {b.unit}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Wrench size={15} />
              <span>Maintenance Tickets & Serviced Sensor Quirks</span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {dossier.maintenance_tickets.map((t) => (
                <div
                  key={t.ticket_code}
                  className="flex flex-col gap-1.5 rounded-2xl bg-[var(--sb-surface-2)] p-4 text-xs shadow-[inset_0_0_0_1px_var(--sb-line)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold">{t.ticket_code}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                        t.status === "open"
                          ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                          : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="font-semibold">{t.component}</p>
                  <p className="leading-relaxed sb-muted">{t.crew_note}</p>
                  <p className="text-[11px] sb-faint">
                    Tech: <span className="font-mono">{t.technician_id}</span>
                    {t.signed_off_at && ` · Signed ${formatTimestampShort(t.signed_off_at)}`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
