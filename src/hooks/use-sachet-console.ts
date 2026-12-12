"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { sachetApi } from "@/lib/api";
import type {
  AuditLogEntry,
  DomainType,
  OperatorCard,
  PipelineRun,
  PresetScenario,
  SystemHealth,
  VehicleMemoryDossier,
  VehicleSummary,
} from "@/lib/types";

export interface LiveStageTrace {
  activeStage: string | null;
  completedStages: string[];
  elapsedMs: number;
  running: boolean;
}

export function useSachetConsole() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [presets, setPresets] = useState<PresetScenario[]>([]);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [cards, setCards] = useState<OperatorCard[]>([]);
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [selectedVehicleCode, setSelectedVehicleCode] = useState<string>("VT-AX9");
  const [vehicleMemory, setVehicleMemory] = useState<VehicleMemoryDossier | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isMemoryLoading, setIsMemoryLoading] = useState(false);
  const [isSubmittingSignoff, setIsSubmittingSignoff] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [liveTrace, setLiveTrace] = useState<LiveStageTrace>({
    activeStage: null,
    completedStages: [],
    elapsedMs: 0,
    running: false,
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const loadVehicleMemory = useCallback(async (vehicleCode: string) => {
    setSelectedVehicleCode(vehicleCode);
    setIsMemoryLoading(true);
    try {
      const dossier = await sachetApi.getVehicleMemory(vehicleCode);
      setVehicleMemory(dossier);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load vehicle memory.");
    } finally {
      setIsMemoryLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async (focusCardId?: string | null) => {
    try {
      setErrorMsg(null);
      const [h, p, r, c, v, a] = await Promise.all([
        sachetApi.getHealth(),
        sachetApi.getPresets(),
        sachetApi.listRuns(),
        sachetApi.listCards(),
        sachetApi.listVehicles(),
        sachetApi.listAuditLogs(),
      ]);
      setHealth(h);
      setPresets(p);
      setRuns(r);
      setCards(c);
      setVehicles(v);
      setAuditLogs(a);

      if (focusCardId) {
        setSelectedCardId(focusCardId);
      } else if (c.length > 0) {
        setSelectedCardId((prev) =>
          prev && c.some((item) => item.id === prev) ? prev : c[0].id
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to reach Sachet API service."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    loadVehicleMemory("VT-AX9");
    return () => stopTimer();
  }, [refreshAll, loadVehicleMemory, stopTimer]);

  const startLiveTimer = useCallback(() => {
    stopTimer();
    const startedAt = Date.now();
    setLiveTrace({
      activeStage: "NOISE_COMPACTOR",
      completedStages: [],
      elapsedMs: 0,
      running: true,
    });
    timerRef.current = setInterval(() => {
      setLiveTrace((prev) => ({ ...prev, elapsedMs: Date.now() - startedAt }));
    }, 60);
  }, [stopTimer]);

  const handlePipelineEvent = useCallback(
    (eventName: string, data: Record<string, unknown>) => {
      if (eventName === "run_started") {
        setLiveTrace((prev) => ({ ...prev, activeStage: "NOISE_COMPACTOR" }));
      } else if (eventName === "stage_complete") {
        const stage = String(data.stage ?? "");
        const nextMap: Record<string, string> = {
          NOISE_COMPACTOR: "EPISODIC_MEMORY",
          EPISODIC_MEMORY: "PHYSICS_CHECKER",
          PHYSICS_CHECKER: "CARD_BUILDER",
        };
        setLiveTrace((prev) => ({
          ...prev,
          completedStages: prev.completedStages.includes(stage)
            ? prev.completedStages
            : [...prev.completedStages, stage],
          activeStage: nextMap[stage] ?? "CARD_BUILDER",
        }));
      } else if (eventName === "awaiting_human_gate") {
        setLiveTrace((prev) => ({
          ...prev,
          completedStages: [
            "NOISE_COMPACTOR",
            "EPISODIC_MEMORY",
            "PHYSICS_CHECKER",
            "CARD_BUILDER",
          ],
          activeStage: "HUMAN_GATE",
          elapsedMs:
            typeof data.duration_ms === "number" ? data.duration_ms : prev.elapsedMs,
          running: false,
        }));
      } else if (eventName === "run_failed") {
        setLiveTrace((prev) => ({ ...prev, running: false }));
      }
    },
    []
  );

  const runPreset = useCallback(
    async (
      scenarioId: string,
      options: { simulateSensorDropout: boolean; simulateApiTimeout: boolean }
    ) => {
      startLiveTimer();
      try {
        const runId = await sachetApi.streamPresetRun(
          scenarioId,
          options,
          handlePipelineEvent
        );
        stopTimer();
        let newCardId: string | null = null;
        let vehicleCode: string | null = null;
        if (runId) {
          const detail = await sachetApi.getRun(runId);
          newCardId = detail.card?.id ?? null;
          vehicleCode = detail.run.vehicle_code;
        }
        await refreshAll(newCardId);
        if (vehicleCode) {
          await loadVehicleMemory(vehicleCode);
        }
        toast.success("Pipeline paused at Human Safety Gate — Operator Card ready.");
      } catch (err) {
        stopTimer();
        setLiveTrace((prev) => ({ ...prev, running: false }));
        toast.error(err instanceof Error ? err.message : "Pipeline execution failed.");
      }
    },
    [startLiveTimer, handlePipelineEvent, stopTimer, refreshAll, loadVehicleMemory]
  );

  const uploadCsv = useCallback(
    async (
      file: File,
      options: {
        vehicleCode: string;
        domain: DomainType;
        simulateSensorDropout: boolean;
        simulateApiTimeout: boolean;
      }
    ) => {
      startLiveTimer();
      try {
        const runId = await sachetApi.streamCsvUpload(file, options, handlePipelineEvent);
        stopTimer();
        let newCardId: string | null = null;
        let vehicleCode: string | null = null;
        if (runId) {
          const detail = await sachetApi.getRun(runId);
          newCardId = detail.card?.id ?? null;
          vehicleCode = detail.run.vehicle_code;
        }
        await refreshAll(newCardId);
        if (vehicleCode) {
          await loadVehicleMemory(vehicleCode);
        }
        toast.success("CSV ingested and paused at Human Safety Gate.");
      } catch (err) {
        stopTimer();
        setLiveTrace((prev) => ({ ...prev, running: false }));
        toast.error(err instanceof Error ? err.message : "CSV upload failed.");
      }
    },
    [startLiveTimer, handlePipelineEvent, stopTimer, refreshAll, loadVehicleMemory]
  );

  const triggerShiftBatch = useCallback(
    async (simulateApiTimeout: boolean) => {
      startLiveTimer();
      try {
        const res = await sachetApi.triggerShiftBatch(simulateApiTimeout);
        stopTimer();
        setLiveTrace((prev) => ({
          ...prev,
          completedStages: [
            "NOISE_COMPACTOR",
            "EPISODIC_MEMORY",
            "PHYSICS_CHECKER",
            "CARD_BUILDER",
          ],
          activeStage: "HUMAN_GATE",
          running: false,
        }));
        const firstCardId =
          res.runs.length > 0 && typeof res.runs[0].card_id === "string"
            ? res.runs[0].card_id
            : null;
        await refreshAll(firstCardId);
        toast.success(`Shift-end batch queued ${res.processed} Operator Card(s) for review.`);
      } catch (err) {
        stopTimer();
        setLiveTrace((prev) => ({ ...prev, running: false }));
        toast.error(err instanceof Error ? err.message : "Shift-end batch failed.");
      }
    },
    [startLiveTimer, stopTimer, refreshAll]
  );

  const submitSignoff = useCallback(
    async (
      cardId: string,
      payload: {
        decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
        user_id: string;
        rationale: string;
      }
    ) => {
      setIsSubmittingSignoff(true);
      try {
        const res = await sachetApi.submitSignoff(cardId, payload);
        await refreshAll(res.card.id);
        toast.success(
          payload.decision === "APPROVE_HOLD"
            ? `Hold approved and dispatched for ${res.card.vehicle_code}.`
            : `Override audited and clearance released for ${res.card.vehicle_code}.`
        );
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to record sign-off.");
        return false;
      } finally {
        setIsSubmittingSignoff(false);
      }
    },
    [refreshAll]
  );

  const selectedCard =
    cards.find((c) => c.id === selectedCardId) ?? (cards.length > 0 ? cards[0] : null);
  const selectedRun =
    (selectedCard ? runs.find((r) => r.id === selectedCard.run_id) : runs[0]) ?? null;

  return {
    health,
    presets,
    runs,
    cards,
    vehicles,
    auditLogs,
    selectedCard,
    selectedRun,
    selectedCardId,
    setSelectedCardId,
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
  };
}
