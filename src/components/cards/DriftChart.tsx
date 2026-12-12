"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { DomainType } from "@/lib/types";

interface DriftChartProps {
  domain: DomainType;
  timeline: Array<Record<string, number | string>>;
  baselines: Record<
    string,
    { unit: string; redline_limit: number; baseline_mean: number }
  >;
}

export function DriftChart({ domain, timeline, baselines }: DriftChartProps) {
  const gradientId = React.useId().replace(/:/g, "");

  if (!timeline || timeline.length === 0) {
    return (
      <div className="grid h-[210px] place-items-center rounded-2xl bg-[var(--sb-well)] text-xs sb-faint">
        No 30-day telemetry checkpoints stored yet.
      </div>
    );
  }

  const metricKey =
    domain === "aviation"
      ? timeline.some(
          (t) => typeof t.egt_peak_c === "number" || typeof t.egt_c === "number"
        )
        ? "egt_peak_c"
        : "hydraulic_min_psi"
      : timeline.some(
            (t) =>
              typeof t.brake_disc_temp_c === "number" &&
              Number(t.brake_disc_temp_c) > 220
          )
        ? "brake_disc_temp_c"
        : "bearing_rms_g";

  const normalizedData = timeline.map((row) => {
    let val = 0;
    if (metricKey === "egt_peak_c") {
      val = Number(row.egt_peak_c ?? row.egt_c ?? 0);
    } else if (metricKey === "hydraulic_min_psi") {
      val = Number(row.hydraulic_min_psi ?? row.hydraulic_psi ?? 0);
    } else if (metricKey === "brake_disc_temp_c") {
      val = Number(row.brake_disc_temp_c ?? 0);
    } else {
      val = Number(row.bearing_rms_g ?? row.bearing_vib_g ?? 0);
    }
    return {
      date: String(row.recorded_at ?? ""),
      value: Number.isFinite(val) ? Number(val.toFixed(2)) : 0,
    };
  });

  const labelMap: Record<string, string> = {
    egt_peak_c: "Peak EGT (°C)",
    hydraulic_min_psi: "Min Hydraulic (PSI)",
    brake_disc_temp_c: "Brake Disc Temp (°C)",
    bearing_rms_g: "Bearing Vibration (g)",
  };

  const baselineLookupKey =
    metricKey === "egt_peak_c"
      ? "egt_c"
      : metricKey === "hydraulic_min_psi"
        ? "hydraulic_psi"
        : metricKey === "brake_disc_temp_c"
          ? "brake_disc_temp_c"
          : "bearing_vib_g";

  const redline = baselines[baselineLookupKey]?.redline_limit;
  const strokeToken = domain === "aviation" ? "var(--sb-c1)" : "var(--sb-c3)";

  const config: ChartConfig = {
    value: {
      label: labelMap[metricKey] ?? metricKey,
      color: strokeToken,
    },
  };

  const values = normalizedData.map((d) => d.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values, redline ?? -Infinity);
  const pad = Math.max(1, (rawMax - rawMin) * 0.14);
  const domainMin = Number((rawMin - pad).toFixed(1));
  const domainMax = Number((rawMax + pad).toFixed(1));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold">{labelMap[metricKey] ?? metricKey}</span>
        {typeof redline === "number" && (
          <span className="rounded-md bg-[var(--sb-down-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[var(--sb-down)]">
            Redline {redline}
          </span>
        )}
      </div>

      <ChartContainer config={config} className="aspect-auto h-[205px] w-full">
        <AreaChart
          data={normalizedData}
          margin={{ top: 10, right: 12, left: -6, bottom: 2 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeToken} stopOpacity={0.34} />
              <stop offset="95%" stopColor={strokeToken} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="4 4"
            vertical={false}
            stroke="var(--sb-line-2)"
          />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={26}
            tick={{ fontSize: 11, fill: "var(--sb-faint)" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={44}
            domain={[domainMin, domainMax]}
            tick={{ fontSize: 11, fill: "var(--sb-faint)" }}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--sb-primary)", strokeDasharray: "3 3" }}
            content={<ChartTooltipContent indicator="line" />}
          />
          {typeof redline === "number" && (
            <ReferenceLine
              y={redline}
              stroke="var(--sb-down)"
              strokeDasharray="5 4"
              strokeWidth={1.6}
            />
          )}
          <Area
            type="monotone"
            dataKey="value"
            stroke={strokeToken}
            strokeWidth={2.4}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4.5, strokeWidth: 2, stroke: "#ffffff" }}
          />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}
