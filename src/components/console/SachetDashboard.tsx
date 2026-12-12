"use client";

import * as React from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useTheme } from "next-themes";
import {
  Activity,
  Download,
  FileUp,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { AuditLedgerTable } from "@/components/audit/AuditLedgerTable";
import { LaunchpadEmptyState } from "@/components/cards/LaunchpadEmptyState";
import { OperatorCard } from "@/components/cards/OperatorCard";
import { OperatorQueueList } from "@/components/cards/OperatorQueueList";
import { OperatorSheet } from "@/components/cards/OperatorSheet";
import { CsvUploadStudio } from "@/components/intake/CsvUploadStudio";
import { QuickLaunchBar } from "@/components/intake/QuickLaunchBar";
import {
  ControlDock,
  type SachetPalette,
} from "@/components/layout/ControlDock";
import {
  ControlHeader,
  type ConsoleTab,
} from "@/components/layout/ControlHeader";
import { FailureModeBanner } from "@/components/layout/FailureModeBanner";
import { EpisodicMemoryView } from "@/components/memory/EpisodicMemoryView";
import {
  EqualiserBars,
  MiniBars,
  MiniRing,
  SparkLine,
  TelemetrySplitDonut,
} from "@/components/motion/KpiSparkWidgets";
import {
  Count,
  EXPO,
  Land,
  RiseTitle,
  Segmented,
} from "@/components/motion/MotionPrimitives";
import { SafetyGauge } from "@/components/motion/SafetyGauge";
import { StartupIntro } from "@/components/motion/StartupIntro";
import { PipelineStepper } from "@/components/pipeline/PipelineStepper";
import { DispatchDeskSkeleton } from "@/components/skeletons/ConsoleSkeletons";
import { useSachetConsole } from "@/hooks/use-sachet-console";
import { toast } from "sonner";

type DomainScope = "all" | "aviation" | "railway";

const VIEW_TITLES: Record<ConsoleTab, string> = {
  dispatch: "Dispatch Desk",
  upload: "CSV Intake",
  memory: "30-Day Memory",
  audit: "Audit Log",
};

export function SachetDashboard() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [palette, setPalette] = React.useState<SachetPalette>("pastel");
  const [activeTab, setActiveTab] = React.useState<ConsoleTab>("dispatch");
  const [domainScope, setDomainScope] = React.useState<DomainScope>("all");
  const [simulateDropout, setSimulateDropout] = React.useState(false);
  const [simulateTimeout, setSimulateTimeout] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const {
    health,
    presets,
    runs,
    cards,
    vehicles,
    auditLogs,
    selectedCard,
    selectedRun,
    selectedVehicleCode,
    vehicleMemory,
    isLoading,
    isMemoryLoading,
    isSubmittingSignoff,
    errorMsg,
    liveTrace,
    refreshAll,
    loadVehicleMemory,
    runPreset,
    uploadCsv,
    triggerShiftBatch,
    submitSignoff,
  } = useSachetConsole();

  const filteredCards = React.useMemo(() => {
    if (domainScope === "all") return cards;
    return cards.filter((c) => c.domain === domainScope);
  }, [cards, domainScope]);

  const activeCard = React.useMemo(() => {
    if (selectedCard && (domainScope === "all" || selectedCard.domain === domainScope)) {
      return selectedCard;
    }
    return filteredCards[0] ?? selectedCard;
  }, [selectedCard, filteredCards, domainScope]);

  const activeRun = React.useMemo(() => {
    if (!activeCard) return selectedRun;
    return runs.find((r) => r.id === activeCard.run_id) ?? selectedRun;
  }, [activeCard, runs, selectedRun]);

  const pendingCount = cards.filter(
    (c) => c.gate_status === "PENDING_SIGNOFF"
  ).length;

  const handleRunPreset = async (scenarioId: string) => {
    setActiveTab("dispatch");
    await runPreset(scenarioId, {
      simulateSensorDropout: simulateDropout,
      simulateApiTimeout: simulateTimeout,
    });
  };

  const handleUploadCsv = async (
    file: File,
    opts: Parameters<typeof uploadCsv>[1]
  ) => {
    setActiveTab("dispatch");
    await uploadCsv(file, opts);
  };

  const handleTriggerBatch = async () => {
    setActiveTab("dispatch");
    await triggerShiftBatch(simulateTimeout);
  };

  const handleExportSummary = () => {
    const rows = [
      ["Vehicle", "Domain", "Risk", "Action", "Margin%", "Confidence%", "Gate"],
      ...filteredCards.map((c) => [
        c.vehicle_code,
        c.domain,
        c.risk_level,
        c.recommended_action,
        String(c.safety_margin_pct),
        (c.confidence_score * 100).toFixed(0),
        c.gate_status,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `sachet-dispatch-${domainScope}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Safe fallback in restricted sandboxes
    }
    toast.success(`Exported ${filteredCards.length} dispatch records.`);
  };

  // Derived KPI metrics from live run + card
  const totalRows = activeRun?.total_rows ?? 10000;
  const cleanRows = activeRun?.clean_rows ?? 9980;
  const quarantinedRows = activeRun?.quarantined_rows ?? 0;
  const noisePct = activeRun?.noise_filtered_pct ?? 99.1;
  const anomalyCount = activeCard?.anomalies_json?.length ?? 0;
  const steadyFiltered = Math.max(0, cleanRows - anomalyCount);
  const safetyMargin = activeCard?.safety_margin_pct ?? 15;
  const confidencePct = activeCard
    ? Math.round(activeCard.confidence_score * 100)
    : 94;

  const recentRunBarValues = React.useMemo(() => {
    if (runs.length === 0) return [6400, 8200, 9100, 10040];
    return runs
      .slice(0, 4)
      .reverse()
      .map((r) => r.total_rows || 2000);
  }, [runs]);

  const recentNoiseValues = React.useMemo(() => {
    if (runs.length < 2) return [97.8, 98.4, 98.9, 99.1, 99.3, noisePct];
    return runs
      .slice(0, 8)
      .reverse()
      .map((r) => r.noise_filtered_pct || 98.5);
  }, [runs, noisePct]);

  const eqHeights = React.useMemo(() => {
    const base = Math.max(0.3, confidencePct / 100);
    return [0.48, 0.62, 0.54, 0.76, 0.68, 0.84, 0.72, base, Math.min(1, base + 0.05)];
  }, [confidencePct]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="sb relative flex min-h-screen flex-col overflow-x-clip pb-20 lg:pb-10"
        data-palette={palette}
        data-theme={mounted && resolvedTheme === "dark" ? "dark" : "light"}
      >
        {/* Startup Logo Loader Intro */}
        <StartupIntro />

        {/* Ambient drifting 3-blob backdrop */}
        <div
          aria-hidden="true"
          className="sb-mesh pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <i />
          <i />
          <i />
        </div>

        {/* Floating Navigation + Palette + Bell + Theme Dock */}
        <ControlDock
          activeTab={activeTab}
          onTabChange={setActiveTab}
          palette={palette}
          onPaletteChange={setPalette}
          cards={cards}
          banners={activeCard?.alert_banners_json ?? []}
          onSelectCard={(card) => {
            refreshAll(card.id);
            loadVehicleMemory(card.vehicle_code);
            setSheetOpen(true);
          }}
        />

        <div className="relative z-10 flex flex-1 flex-col">
          <ControlHeader
            health={health}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            pendingCount={pendingCount}
            auditCount={auditLogs.length}
            isRunning={liveTrace.running}
            onTriggerBatch={handleTriggerBatch}
            onRefresh={() => refreshAll()}
          />

          <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:pl-[82px]">
            {/* Title Bar + Domain Filter & Export */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <RiseTitle text={VIEW_TITLES[activeTab]} />

              {activeTab === "dispatch" && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Segmented<DomainScope>
                    label="Fleet domain scope"
                    items={[
                      { id: "all", label: "All Fleet" },
                      { id: "aviation", label: "Aviation" },
                      { id: "railway", label: "Railway" },
                    ]}
                    counts={{
                      all: cards.length,
                      aviation: cards.filter((c) => c.domain === "aviation").length,
                      railway: cards.filter((c) => c.domain === "railway").length,
                    }}
                    value={domainScope}
                    onChange={setDomainScope}
                  />

                  <button
                    type="button"
                    onClick={handleExportSummary}
                    className="sb-btn sb-btn-sm"
                  >
                    <Download size={13.5} />
                    <span>Export CSV</span>
                  </button>
                </div>
              )}
            </div>

            <FailureModeBanner
              health={health}
              banners={activeCard?.alert_banners_json ?? []}
              apiError={errorMsg}
            />

            <AnimatePresence mode="wait">
              {activeTab === "dispatch" && (
                <motion.div
                  key="view-dispatch"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35, ease: EXPO }}
                  className="flex flex-col gap-5"
                >
                  {isLoading && cards.length === 0 ? (
                    <DispatchDeskSkeleton />
                  ) : cards.length === 0 && !liveTrace.running ? (
                    <LaunchpadEmptyState
                      presets={presets}
                      isRunning={liveTrace.running}
                      simulateDropout={simulateDropout}
                      simulateTimeout={simulateTimeout}
                      onToggleDropout={setSimulateDropout}
                      onToggleTimeout={setSimulateTimeout}
                      onRunPreset={handleRunPreset}
                      onOpenUpload={() => setActiveTab("upload")}
                    />
                  ) : (
                    <>
                      <QuickLaunchBar
                        presets={presets}
                        isRunning={liveTrace.running}
                        simulateDropout={simulateDropout}
                        simulateTimeout={simulateTimeout}
                        onToggleDropout={setSimulateDropout}
                        onToggleTimeout={setSimulateTimeout}
                        onRunPreset={handleRunPreset}
                        onOpenUpload={() => setActiveTab("upload")}
                      />

                      {/* 4 Color-Blocked Top Feature KPI Tiles */}
                      <section
                        aria-label="Safety telemetry metrics"
                        className="grid grid-cols-2 gap-4 xl:grid-cols-4"
                      >
                        <motion.article
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.55, ease: EXPO, delay: 0.05 }}
                          whileHover={{ y: -3 }}
                          className="sb-tile sb-sky grid gap-3 px-5 py-4"
                        >
                          <div className="flex items-center justify-between">
                            <h2 className="text-[12.5px] font-semibold sb-muted">
                              Telemetry Compacted
                            </h2>
                            <Activity size={15} className="sb-muted" />
                          </div>
                          <div className="flex items-end justify-between gap-2">
                            <div className="grid gap-1.5">
                              <p className="text-[26px] font-bold leading-none tracking-tight">
                                <Count
                                  value={totalRows}
                                  format={(n) => Math.round(n).toLocaleString("en-US")}
                                />
                              </p>
                              <span
                                className={`sb-delta ${
                                  quarantinedRows > 0 ? "is-down" : ""
                                }`}
                              >
                                {quarantinedRows > 0
                                  ? `${quarantinedRows} isolated`
                                  : `${cleanRows.toLocaleString("en-US")} clean`}
                              </span>
                            </div>
                            <div className="hidden sm:block">
                              <MiniBars values={recentRunBarValues} />
                            </div>
                          </div>
                        </motion.article>

                        <motion.article
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.55, ease: EXPO, delay: 0.11 }}
                          whileHover={{ y: -3 }}
                          className="sb-tile sb-mint grid gap-3 px-5 py-4"
                        >
                          <div className="flex items-center justify-between">
                            <h2 className="text-[12.5px] font-semibold sb-muted">
                              Noise Filtered
                            </h2>
                            <ShieldCheck size={15} className="sb-muted" />
                          </div>
                          <div className="flex items-end justify-between gap-2">
                            <div className="grid gap-1.5">
                              <p className="text-[26px] font-bold leading-none tracking-tight">
                                <Count
                                  value={noisePct}
                                  format={(n) => `${n.toFixed(1)}%`}
                                />
                              </p>
                              <span className="sb-delta">
                                {anomalyCount} anomaly frames
                              </span>
                            </div>
                            <div className="hidden sm:block">
                              <SparkLine values={recentNoiseValues} />
                            </div>
                          </div>
                        </motion.article>

                        <motion.article
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.55, ease: EXPO, delay: 0.17 }}
                          whileHover={{ y: -3 }}
                          className="sb-tile sb-lemon grid gap-3 px-5 py-4"
                        >
                          <div className="flex items-center justify-between">
                            <h2 className="text-[12.5px] font-semibold sb-muted">
                              Safety Margin
                            </h2>
                            <Radio size={15} className="sb-muted" />
                          </div>
                          <div className="flex items-end justify-between gap-2">
                            <div className="grid gap-1.5">
                              <p className="text-[26px] font-bold leading-none tracking-tight">
                                <Count
                                  value={safetyMargin}
                                  format={(n) => `${Math.round(n)}%`}
                                />
                              </p>
                              <span
                                className={`sb-delta ${
                                  safetyMargin >= 35 ? "is-warn" : ""
                                }`}
                              >
                                {safetyMargin >= 35
                                  ? "GPS Degraded Buffer"
                                  : "Nominal Envelope"}
                              </span>
                            </div>
                            <div className="hidden sm:block">
                              <MiniRing
                                share={safetyMargin / 50}
                                labelText={`${safetyMargin}%`}
                              />
                            </div>
                          </div>
                        </motion.article>

                        <motion.article
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.55, ease: EXPO, delay: 0.23 }}
                          whileHover={{ y: -3 }}
                          className="sb-tile sb-coral grid gap-3 px-5 py-4"
                        >
                          <div className="flex items-center justify-between">
                            <h2 className="text-[12.5px] font-semibold sb-muted">
                              Confidence & Sensor
                            </h2>
                            <ShieldAlert size={15} className="sb-muted" />
                          </div>
                          <div className="flex items-end justify-between gap-2">
                            <div className="grid gap-1.5">
                              <p className="text-[26px] font-bold leading-none tracking-tight">
                                <Count
                                  value={confidencePct}
                                  format={(n) => `${Math.round(n)}%`}
                                />
                              </p>
                              <span
                                className={`sb-delta ${
                                  activeCard?.sensor_health_status === "DEGRADED"
                                    ? "is-down"
                                    : ""
                                }`}
                              >
                                {activeCard?.sensor_health_status ?? "NOMINAL"}
                              </span>
                            </div>
                            <div className="hidden sm:block">
                              <EqualiserBars values={eqHeights} />
                            </div>
                          </div>
                        </motion.article>
                      </section>

                      {/* 12-Col Bento: Deep Ocean Integrity Gauge (4 cols) + Pipeline & Compaction Split (8 cols) */}
                      <div className="grid grid-cols-12 gap-4">
                        <Land
                          i={1}
                          label="Safety integrity gauge"
                          className="col-span-12 xl:col-span-4"
                        >
                          <SafetyGauge
                            card={activeCard}
                            onInspectGate={() => setSheetOpen(true)}
                          />
                        </Land>

                        <Land
                          i={2}
                          label="Pipeline trace and telemetry split"
                          className="col-span-12 flex flex-col gap-4 xl:col-span-8"
                        >
                          <PipelineStepper run={activeRun} liveTrace={liveTrace} />

                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="sb-pane p-5">
                              <TelemetrySplitDonut
                                title="Compaction Split"
                                subtitle={`${activeRun?.vehicle_code ?? "Fleet"} stream`}
                                total={totalRows}
                                parts={[
                                  {
                                    label: "Steady-State Cut",
                                    value: Math.max(1, steadyFiltered),
                                    colorVar: "var(--sb-c1)",
                                  },
                                  {
                                    label: "Anomalies Kept",
                                    value: Math.max(1, anomalyCount),
                                    colorVar: "var(--sb-c3)",
                                  },
                                  {
                                    label: "Broken Quarantined",
                                    value: quarantinedRows,
                                    colorVar: "var(--sb-c4)",
                                  },
                                ]}
                              />
                            </div>

                            <div className="sb-pane flex flex-col justify-between gap-4 p-5">
                              <div className="flex items-center justify-between">
                                <h3 className="text-[14.5px] font-semibold">
                                  Human Safety Gate
                                </h3>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                                    pendingCount > 0
                                      ? "bg-[var(--sb-down-soft)] text-[var(--sb-down)]"
                                      : "bg-[var(--sb-up-soft)] text-[var(--sb-up)]"
                                  }`}
                                >
                                  {pendingCount} Pending
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5 text-xs">
                                <div className="rounded-2xl bg-[var(--sb-well)] p-3">
                                  <span className="text-[11px] font-semibold sb-faint">
                                    Active Unit
                                  </span>
                                  <p className="mt-0.5 font-mono text-sm font-bold">
                                    {activeCard?.vehicle_code ?? "—"}
                                  </p>
                                </div>
                                <div className="rounded-2xl bg-[var(--sb-well)] p-3">
                                  <span className="text-[11px] font-semibold sb-faint">
                                    Directive
                                  </span>
                                  <p className="mt-0.5 truncate text-xs font-bold">
                                    {activeCard
                                      ? activeCard.recommended_action.replace(/_/g, " ")
                                      : "Standby"}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {activeCard && (
                                  <button
                                    type="button"
                                    onClick={() => setSheetOpen(true)}
                                    className="sb-btn sb-btn-ink sb-btn-sm"
                                  >
                                    <ShieldCheck size={13.5} />
                                    <span>
                                      {activeCard.gate_status === "PENDING_SIGNOFF"
                                        ? `Sign Off ${activeCard.vehicle_code}`
                                        : `Audit ${activeCard.vehicle_code}`}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("upload")}
                                  className="sb-btn sb-btn-sm"
                                >
                                  <FileUp size={13.5} />
                                  <span>Upload CSV</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </Land>
                      </div>

                      {/* Balanced 12-Col Inspection Workspace (5 cols Queue : 7 cols Operator Card) */}
                      <div className="grid grid-cols-12 items-start gap-4">
                        <div className="col-span-12 lg:col-span-5">
                          <OperatorQueueList
                            cards={filteredCards}
                            selectedCardId={activeCard?.id ?? null}
                            onSelectCard={(card) => {
                              refreshAll(card.id);
                              loadVehicleMemory(card.vehicle_code);
                            }}
                            onOpenSheet={(card) => {
                              refreshAll(card.id);
                              loadVehicleMemory(card.vehicle_code);
                              setSheetOpen(true);
                            }}
                          />
                        </div>

                        <div className="col-span-12 lg:col-span-7">
                          <OperatorCard
                            card={activeCard}
                            auditLogs={auditLogs}
                            isSubmittingSignoff={isSubmittingSignoff}
                            onSignoff={submitSignoff}
                            onOpenSheet={() => setSheetOpen(true)}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </motion.div>
              )}

              {activeTab === "upload" && (
                <motion.div
                  key="view-upload"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.32, ease: EXPO }}
                >
                  <CsvUploadStudio
                    presets={presets}
                    isRunning={liveTrace.running}
                    simulateDropout={simulateDropout}
                    simulateTimeout={simulateTimeout}
                    onToggleDropout={setSimulateDropout}
                    onToggleTimeout={setSimulateTimeout}
                    onRunPreset={handleRunPreset}
                    onUploadCsv={handleUploadCsv}
                  />
                </motion.div>
              )}

              {activeTab === "memory" && (
                <motion.div
                  key="view-memory"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.32, ease: EXPO }}
                >
                  <EpisodicMemoryView
                    vehicles={vehicles}
                    selectedVehicleCode={selectedVehicleCode}
                    dossier={vehicleMemory}
                    isLoading={isMemoryLoading}
                    onSelectVehicle={loadVehicleMemory}
                  />
                </motion.div>
              )}

              {activeTab === "audit" && (
                <motion.div
                  key="view-audit"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.32, ease: EXPO }}
                >
                  <AuditLedgerTable logs={auditLogs} />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>

        {/* Slide-Over Inspection & Sign-Off Sheet */}
        <OperatorSheet
          card={activeCard}
          run={activeRun}
          open={sheetOpen}
          auditLogs={auditLogs}
          isSubmitting={isSubmittingSignoff}
          onClose={() => setSheetOpen(false)}
          onSignoff={submitSignoff}
        />
      </div>
    </MotionConfig>
  );
}
