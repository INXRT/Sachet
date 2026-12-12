import type {
  AuditLogEntry,
  DomainType,
  OperatorCard,
  PipelineRun,
  PresetScenario,
  SystemHealth,
  VehicleMemoryDossier,
  VehicleSummary,
} from "./types";

const API_BASE = "/api/py";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === "string") {
        detail = errBody.detail;
      }
    } catch {
      // ignore non-json body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const sachetApi = {
  getHealth: () => fetchJson<SystemHealth>("/health"),
  getPresets: () => fetchJson<PresetScenario[]>("/presets"),
  listRuns: () => fetchJson<PipelineRun[]>("/pipeline/runs?limit=20"),
  getRun: (runId: string) =>
    fetchJson<{ run: PipelineRun; card: OperatorCard | null }>(`/pipeline/runs/${runId}`),
  listCards: () => fetchJson<OperatorCard[]>("/cards?limit=25"),
  getCard: (cardId: string) =>
    fetchJson<{ card: OperatorCard; run: PipelineRun | null; audit_logs: AuditLogEntry[] }>(
      `/cards/${cardId}`
    ),
  listVehicles: () => fetchJson<VehicleSummary[]>("/vehicles"),
  getVehicleMemory: (vehicleCode: string) =>
    fetchJson<VehicleMemoryDossier>(`/vehicles/${encodeURIComponent(vehicleCode)}/memory`),
  listAuditLogs: () => fetchJson<AuditLogEntry[]>("/audit?limit=50"),

  triggerShiftBatch: (simulateApiTimeout: boolean) =>
    fetchJson<{ trigger: string; processed: number; runs: Array<Record<string, unknown>> }>(
      "/pipeline/shift-batch",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simulate_api_timeout: simulateApiTimeout }),
      }
    ),

  submitSignoff: (
    cardId: string,
    payload: {
      decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
      user_id: string;
      rationale: string;
    }
  ) =>
    fetchJson<{ card: OperatorCard; audit_log: AuditLogEntry }>(
      `/cards/${cardId}/signoff`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  streamPresetRun: async (
    scenarioId: string,
    options: { simulateSensorDropout: boolean; simulateApiTimeout: boolean },
    onEvent: (eventName: string, data: Record<string, unknown>) => void
  ): Promise<string | null> => {
    const res = await fetch(`${API_BASE}/pipeline/run-preset/${scenarioId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        simulate_sensor_dropout: options.simulateSensorDropout,
        simulate_api_timeout: options.simulateApiTimeout,
        stream: true,
      }),
    });
    return readSseResponse(res, onEvent);
  },

  streamCsvUpload: async (
    file: File,
    options: {
      vehicleCode: string;
      domain: DomainType;
      simulateSensorDropout: boolean;
      simulateApiTimeout: boolean;
    },
    onEvent: (eventName: string, data: Record<string, unknown>) => void
  ): Promise<string | null> => {
    const form = new FormData();
    form.append("file", file);
    form.append("vehicle_code", options.vehicleCode);
    form.append("domain", options.domain);
    form.append("simulate_sensor_dropout", String(options.simulateSensorDropout));
    form.append("simulate_api_timeout", String(options.simulateApiTimeout));
    form.append("stream", "true");

    const res = await fetch(`${API_BASE}/pipeline/upload`, {
      method: "POST",
      body: form,
    });
    return readSseResponse(res, onEvent);
  },
};

async function readSseResponse(
  res: Response,
  onEvent: (eventName: string, data: Record<string, unknown>) => void
): Promise<string | null> {
  if (!res.ok) {
    let detail = `Pipeline failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  const reader = res.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder();
  let buffer = "";
  let capturedRunId: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      let evtName = "message";
      let dataLine = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          evtName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine) as Record<string, unknown>;
      if (typeof parsed.run_id === "string") {
        capturedRunId = parsed.run_id;
      }
      onEvent(evtName, parsed);
    }
  }

  return capturedRunId;
}
