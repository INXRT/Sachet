"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { MotionConfig } from "motion/react";

import { DriftChart } from "@/components/cards/DriftChart";
import { ControlDock, type SachetPalette } from "@/components/layout/ControlDock";
import { ControlHeader, type ConsoleTab } from "@/components/layout/ControlHeader";
import { EpisodicMemoryView } from "@/components/memory/EpisodicMemoryView";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTheme } from "next-themes";
import { sachetApi } from "@/lib/api";
import { formatTimestampShort } from "@/lib/formatters";
import type { SystemHealth, VehicleMemoryDossier, VehicleSummary } from "@/lib/types";

export default function VehicleDossierPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const vehicleCode = decodeURIComponent(params.code);
  const { resolvedTheme } = useTheme();
  const [palette, setPalette] = React.useState<SachetPalette>("pastel");

  const [health, setHealth] = React.useState<SystemHealth | null>(null);
  const [vehicles, setVehicles] = React.useState<VehicleSummary[]>([]);
  const [dossier, setDossier] = React.useState<VehicleMemoryDossier | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadData = React.useCallback(async (code: string) => {
    setLoading(true);
    try {
      const [h, v, d] = await Promise.all([
        sachetApi.getHealth(),
        sachetApi.listVehicles(),
        sachetApi.getVehicleMemory(code),
      ]);
      setHealth(h);
      setVehicles(v);
      setDossier(d);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData(vehicleCode);
  }, [loadData, vehicleCode]);

  const baselinesMap = Object.fromEntries(
    (dossier?.baselines ?? []).map((b) => [
      b.metric_name,
      {
        unit: b.unit,
        redline_limit: b.redline_limit,
        baseline_mean: b.baseline_mean,
      },
    ])
  );

  const timeline = (dossier?.telemetry_windows ?? []).map((w) => ({
    recorded_at: new Date(w.recorded_at).toLocaleDateString(undefined, {
      month: "short",
      day: "2-digit",
    }),
    ...w.summary_json,
  }));

  const handleHeaderTab = (tab: ConsoleTab) => {
    if (tab !== "memory") {
      router.push("/");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="sb relative flex min-h-screen flex-col overflow-x-clip pb-20 lg:pb-10"
        data-palette={palette}
        data-theme={resolvedTheme === "dark" ? "dark" : "light"}
      >
        <div
          aria-hidden="true"
          className="sb-mesh pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <i />
          <i />
          <i />
        </div>

        <ControlDock
          activeTab="memory"
          onTabChange={handleHeaderTab}
          palette={palette}
          onPaletteChange={setPalette}
          cards={[]}
          banners={[]}
          onSelectCard={() => router.push("/")}
        />

        <div className="relative z-10 flex flex-1 flex-col">
          <ControlHeader
            health={health}
            activeTab="memory"
            onTabChange={handleHeaderTab}
            pendingCount={0}
            auditCount={0}
            isRunning={loading}
            onTriggerBatch={() => router.push("/")}
            onRefresh={() => loadData(vehicleCode)}
          />

          <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:pl-[82px]">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href="/">Dispatch Desk</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <span>30-Day Memory</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="font-mono font-bold">
                    {vehicleCode}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            <EpisodicMemoryView
              vehicles={vehicles}
              selectedVehicleCode={vehicleCode}
              dossier={dossier}
              isLoading={loading}
              onSelectVehicle={(code) => loadData(code)}
            />

            {dossier && (
              <div className="sb-pane flex flex-col gap-5 p-6">
                <h2 className="text-lg font-bold">Telemetry Checkpoints</h2>

                <DriftChart
                  domain={dossier.vehicle.domain}
                  timeline={timeline}
                  baselines={baselinesMap}
                />

                <div className="overflow-x-auto rounded-2xl bg-[var(--sb-surface-2)] p-2 shadow-[inset_0_0_0_1px_var(--sb-line)]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Recorded At</TableHead>
                        <TableHead>Source CSV</TableHead>
                        <TableHead className="text-right">Anomalies</TableHead>
                        <TableHead className="text-right">Noise Cut</TableHead>
                        <TableHead className="text-right">Confidence</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dossier.telemetry_windows.map((w) => (
                        <TableRow key={w.id}>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatTimestampShort(w.recorded_at)}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {w.source_file}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {w.anomaly_count}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {w.noise_reduction_pct.toFixed(1)}%
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {(w.confidence_score * 100).toFixed(0)}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
