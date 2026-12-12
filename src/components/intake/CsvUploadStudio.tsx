"use client";

import * as React from "react";
import { FileSpreadsheet, Plane, Play, Radio, TrainFront, Upload, WifiOff } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { DomainType, PresetScenario } from "@/lib/types";

interface CsvUploadStudioProps {
  presets: PresetScenario[];
  isRunning: boolean;
  simulateDropout: boolean;
  simulateTimeout: boolean;
  onToggleDropout: (val: boolean) => void;
  onToggleTimeout: (val: boolean) => void;
  onRunPreset: (scenarioId: string) => void;
  onUploadCsv: (
    file: File,
    opts: {
      vehicleCode: string;
      domain: DomainType;
      simulateSensorDropout: boolean;
      simulateApiTimeout: boolean;
    }
  ) => void;
}

export function CsvUploadStudio({
  presets,
  isRunning,
  simulateDropout,
  simulateTimeout,
  onToggleDropout,
  onToggleTimeout,
  onRunPreset,
  onUploadCsv,
}: CsvUploadStudioProps) {
  const [uploadFile, setUploadFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [vehicleCode, setVehicleCode] = React.useState("VT-CUSTOM-01");
  const [domain, setDomain] = React.useState<DomainType>("aviation");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setUploadFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    onUploadCsv(uploadFile, {
      vehicleCode: vehicleCode.trim() || "UNKNOWN-UNIT",
      domain,
      simulateSensorDropout: simulateDropout,
      simulateApiTimeout: simulateTimeout,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="sb-pane flex flex-col gap-5 p-6 lg:col-span-7">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">CSV Telemetry Intake</h2>
          <span className="font-mono text-xs sb-faint">Max 4.5 MB · .csv</span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-all ${
              isDragging
                ? "border-[var(--sb-primary)] bg-[var(--sb-primary-soft)]"
                : "border-[var(--sb-line-2)] bg-[var(--sb-well)] hover:border-[var(--sb-primary)]"
            }`}
          >
            <div
              className="grid size-12 place-items-center rounded-2xl text-[#14202a] shadow-sm"
              style={{ background: "var(--sb-sky)" }}
            >
              <FileSpreadsheet size={22} />
            </div>
            <p className="text-sm font-semibold">
              {uploadFile ? uploadFile.name : "Drop CSV or browse"}
            </p>
            <p className="text-xs sb-faint">
              {uploadFile
                ? `${(uploadFile.size / 1024).toFixed(1)} KB`
                : ".csv sensor log"}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-semibold">
              <span className="sb-muted">Tail / Locomotive ID</span>
              <input
                value={vehicleCode}
                onChange={(e) => setVehicleCode(e.target.value)}
                placeholder="VT-CUSTOM-01"
                className="h-10 rounded-2xl bg-[var(--sb-glass-2)] px-3.5 font-mono text-xs shadow-[inset_0_0_0_1px_var(--sb-line-2)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--sb-primary)]"
              />
            </label>

            <label className="grid gap-1.5 text-xs font-semibold">
              <span className="sb-muted">Fleet Domain</span>
              <Select
                value={domain}
                onValueChange={(v) => setDomain(v as DomainType)}
              >
                <SelectTrigger className="h-10 rounded-2xl border-0 bg-[var(--sb-glass-2)] px-3.5 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--sb-line-2)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-0 sb-float">
                  <SelectGroup>
                    <SelectItem value="aviation" className="rounded-xl text-xs">
                      Aviation (EGT & Hydraulics)
                    </SelectItem>
                    <SelectItem value="railway" className="rounded-xl text-xs">
                      Railway (Bearings & Braking)
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              aria-pressed={simulateDropout}
              onClick={() => onToggleDropout(!simulateDropout)}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold transition-all ${
                simulateDropout
                  ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)] shadow-[inset_0_0_0_1px_var(--sb-warn)]"
                  : "bg-[var(--sb-well)] sb-muted"
              }`}
            >
              <Radio size={14} />
              <span>Sensor Dropout (35% Margin)</span>
            </button>

            <button
              type="button"
              aria-pressed={simulateTimeout}
              onClick={() => onToggleTimeout(!simulateTimeout)}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold transition-all ${
                simulateTimeout
                  ? "bg-[var(--sb-warn-soft)] text-[var(--sb-warn)] shadow-[inset_0_0_0_1px_var(--sb-warn)]"
                  : "bg-[var(--sb-well)] sb-muted"
              }`}
            >
              <WifiOff size={14} />
              <span>API Timeout (3x Backoff)</span>
            </button>
          </div>

          <div>
            <button
              type="submit"
              disabled={isRunning || !uploadFile}
              className="sb-btn sb-btn-ink disabled:opacity-50"
            >
              {isRunning ? <Spinner className="size-4" /> : <Upload size={15} />}
              <span>
                {isRunning ? "Running 4-Stage Pipeline..." : "Ingest & Inspect CSV"}
              </span>
            </button>
          </div>
        </form>
      </div>

      <div className="sb-pane flex flex-col gap-4 p-6 lg:col-span-5">
        <h2 className="text-lg font-bold">Sample Datasets</h2>

        <div className="flex flex-col gap-3">
          {presets.map((p) => {
            const isAv = p.domain === "aviation";
            return (
              <div
                key={p.id}
                className="flex flex-col gap-2.5 rounded-2xl bg-[var(--sb-surface-2)] p-4 shadow-[inset_0_0_0_1px_var(--sb-line)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="grid size-7 place-items-center rounded-lg text-[#14202a]"
                      style={{
                        background: isAv ? "var(--sb-sky)" : "var(--sb-coral)",
                      }}
                    >
                      {isAv ? <Plane size={13} /> : <TrainFront size={13} />}
                    </span>
                    <span className="font-mono text-xs font-bold">
                      {p.vehicle_code}
                    </span>
                  </div>
                  <span className="rounded-full bg-[var(--sb-well)] px-2.5 py-0.5 text-[10.5px] font-semibold capitalize">
                    {p.domain}
                  </span>
                </div>

                <div>
                  <p className="text-sm font-semibold">{p.title}</p>
                  <p className="mt-0.5 text-xs sb-muted">{p.description}</p>
                </div>

                <div>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onRunPreset(p.id)}
                    className="sb-btn sb-btn-sm"
                  >
                    <Play size={12.5} />
                    <span>Run Scenario</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
