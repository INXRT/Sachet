"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Count, EXPO, IN_OUT, BACK } from "./MotionPrimitives";

const fillY = (v: number, max: number) =>
  (1 - Math.min(1, Math.max(0.08, v / Math.max(1, max)))) * 100;

export function MiniBars({
  values,
  delay = 0.25,
}: {
  values: number[];
  delay?: number;
}) {
  const safe = values.length > 0 ? values : [35, 62, 48, 88];
  const max = Math.max(...safe, 1);
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]" aria-hidden="true">
      {safe.slice(-4).map((v, i, arr) => (
        <span
          key={i}
          className="sb-well relative w-[12px] overflow-hidden rounded-[5px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{
              background:
                i === arr.length - 1 ? "var(--sb-primary)" : "var(--sb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.07 }}
          />
        </span>
      ))}
    </span>
  );
}

export function SparkLine({
  values,
  delay = 0.25,
}: {
  values: number[];
  delay?: number;
}) {
  const id = React.useId().replace(/:/g, "");
  const pts =
    values.length >= 2
      ? values.slice(-8)
      : [97.4, 98.1, 98.5, 98.9, 99.1, 99.3, 99.2, 99.5];
  const lo = Math.min(...pts) * 0.985;
  const hi = Math.max(...pts, lo + 0.5);
  const xy = pts.map(
    (v, i) =>
      [4 + i * (76 / Math.max(1, pts.length - 1)), 34 - ((v - lo) / (hi - lo)) * 28] as const
  );
  const line = xy
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const end = xy[xy.length - 1] ?? [80, 14];

  return (
    <svg
      viewBox="0 0 84 40"
      className="h-10 w-[84px] overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--sb-c1)", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "var(--sb-c1)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: delay + 0.45 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--sb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--sb-surface)"
        stroke="var(--sb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.45, ease: BACK, delay: delay + 0.95 }}
      />
    </svg>
  );
}

export function MiniRing({
  share,
  labelText,
  delay = 0.25,
}: {
  share: number;
  labelText?: string;
  delay?: number;
}) {
  const clamped = Math.max(0.05, Math.min(1, share));
  return (
    <span className="relative h-[46px] w-[46px] flex-none" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--sb-well)"
        />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--sb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped }}
          transition={{ duration: 1.1, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[10.5px] font-bold">
        {labelText ?? (
          <Count
            value={clamped * 100}
            format={(n) => `${Math.round(n)}%`}
            duration={1.0}
            delay={delay}
          />
        )}
      </b>
    </span>
  );
}

export function EqualiserBars({
  values,
  delay = 0.25,
}: {
  values: number[];
  delay?: number;
}) {
  const safe = values.length > 0 ? values : [0.55, 0.72, 0.64, 0.85, 0.79, 0.92, 0.88, 0.94];
  return (
    <span className="flex h-[42px] items-stretch gap-[3.5px]" aria-hidden="true">
      {safe.slice(-9).map((v, i, arr) => (
        <span
          key={i}
          className="sb-well relative w-[5.5px] overflow-hidden rounded-[3px]"
        >
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{
              background:
                i === arr.length - 1 ? "var(--sb-primary)" : "var(--sb-c2)",
            }}
            initial={{ y: "100%" }}
            animate={{ y: `${fillY(v, 1)}%` }}
            transition={{ duration: 0.8, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  colorVar: string;
}

const GAP = 1.6;

export function TelemetrySplitDonut({
  title,
  total,
  subtitle,
  parts,
}: {
  title: string;
  total: number;
  subtitle: string;
  parts: DonutSegment[];
}) {
  const [focus, setFocus] = React.useState(-1);
  const safeTotal = Math.max(
    1,
    parts.reduce((acc, p) => acc + p.value, 0)
  );
  let acc = 0;
  const segs = parts.map((p) => {
    const start = acc;
    const len = (p.value / safeTotal) * 100;
    acc += len;
    return { start, len };
  });
  const bigIdx = parts.reduce(
    (best, p, idx) => (p.value > (parts[best]?.value ?? -1) ? idx : best),
    0
  );
  const activeIdx = focus < 0 ? bigIdx : focus;
  const activePart = parts[activeIdx];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14.5px] font-semibold">{title}</h3>
        <span className="sb-faint text-xs">{subtitle}</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_148px] items-center gap-4 max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[24px] font-semibold leading-[1.1] tracking-[-0.025em]">
            <Count
              value={total}
              format={(n) => Math.round(n).toLocaleString("en-US")}
              duration={1.0}
            />
          </p>
          <ul className="m-0 mt-3 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--sb-well)] ${
                    focus >= 0 && focus !== i ? "opacity-40" : ""
                  }`}
                >
                  <i
                    className="h-2.5 w-2.5 flex-none rounded-[3px]"
                    style={{ background: part.colorVar }}
                  />
                  <span className="sb-muted flex-1 truncate text-left text-[12px] font-medium">
                    {part.label}
                  </span>
                  <b className="text-[12px] font-semibold">
                    {part.value.toLocaleString("en-US")}
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[148px] max-sm:w-36 max-sm:justify-self-center">
          <svg
            viewBox="0 0 160 160"
            className="block h-full w-full overflow-visible"
            role="img"
            aria-label={title}
          >
            <circle
              cx="80"
              cy="80"
              r="60"
              fill="none"
              stroke="var(--sb-well)"
              strokeWidth={18}
            />
            {segs.map((s, i) => (
              <motion.circle
                key={parts[i]?.label ?? i}
                cx="80"
                cy="80"
                r="60"
                fill="none"
                strokeWidth={18}
                stroke={parts[i]?.colorVar ?? "var(--sb-c1)"}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0.01, s.len - GAP) / 100,
                  rotate: -90 + (s.start + GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.3,
                  scale: focus === i ? 1.05 : 1,
                }}
                transition={{
                  pathLength: { duration: 0.9, ease: IN_OUT, delay: 0.1 + i * 0.1 },
                  rotate: { duration: 0.9, ease: IN_OUT, delay: 0.1 + i * 0.1 },
                  default: { duration: 0.35, ease: BACK },
                }}
                style={{ originX: "50%", originY: "50%" }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[22px] font-semibold leading-[1.1] tracking-[-0.03em]">
              <Count
                value={activePart ? (activePart.value / safeTotal) * 100 : 0}
                format={(n) => `${Math.round(n)}%`}
                duration={0.5}
              />
            </b>
            <small className="sb-faint max-w-[82px] truncate text-[11px]">
              {activePart?.label ?? ""}
            </small>
          </div>
        </div>
      </div>
    </div>
  );
}
