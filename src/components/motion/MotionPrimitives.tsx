"use client";

import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { Info } from "lucide-react";

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
export const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function Count({
  value,
  format,
  duration = 1.0,
  delay = 0,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const firstRef = React.useRef(true);
  const text = useTransform(mv, (v) => format(v));

  React.useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    if (firstRef.current) {
      mv.set(0);
      firstRef.current = false;
    }
    const c = animate(mv, value, {
      duration,
      delay,
      ease: [0.33, 1, 0.68, 1],
    });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);

  return <motion.span className={className}>{text}</motion.span>;
}

export function RiseTitle({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(" ");
  let charIndex = 0;

  return (
    <h1
      aria-label={text}
      className={`whitespace-nowrap text-[26px] font-semibold leading-[1.06] tracking-[-0.025em] lg:text-[clamp(26px,2.2vw,34px)] ${className}`}
    >
      {words.map((word, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[0.08em] align-top -mb-[0.08em]">
            {[...word].map((ch, ci) => {
              const d = charIndex++ * 0.018;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "110%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.72, ease: EXPO, delay: d }}
                >
                  {ch}
                </motion.span>
              );
            })}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}

export interface PillItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export function PillTabs<T extends string>({
  items,
  value,
  onSelect,
  label,
  variant = "glass",
}: {
  items: PillItem<T>[];
  value: T | null;
  onSelect: (v: T) => void;
  label: string;
  variant?: "ink" | "glass";
}) {
  const track = React.useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform(
    [l, r, t, b],
    ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`
  );
  const prev = React.useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();

  const place = React.useCallback(
    (animated: boolean) => {
      const box = track.current;
      if (!box) return;
      const el = value
        ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`)
        : null;
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 });
        prev.current = null;
        return;
      }
      const W = box.scrollWidth;
      const H = box.offsetHeight;
      const L0 = el.offsetLeft;
      const R0 = W - (el.offsetLeft + el.offsetWidth);
      t.set(el.offsetTop);
      b.set(H - (el.offsetTop + el.offsetHeight));
      const p = prev.current;
      prev.current = [L0, R0];

      if (!animated || reduce || !p) {
        l.set(L0);
        r.set(R0);
        animate(op, 1, { duration: p || !animated ? 0 : 0.22 });
        return;
      }
      animate(op, 1, { duration: 0.2 });
      const right = L0 > p[0];
      animate(l, L0, {
        duration: right ? 0.52 : 0.34,
        ease: right ? IN_OUT : BACK,
      });
      animate(r, R0, {
        duration: right ? 0.34 : 0.52,
        ease: right ? BACK : IN_OUT,
      });
    },
    [value, reduce, l, r, t, b, op]
  );

  React.useLayoutEffect(() => {
    place(true);
  }, [place, items]);

  React.useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);

  const ink = variant === "ink";

  const renderRow = (copy: boolean) =>
    items.map((it) => {
      const on = it.id === value;
      const inner = (
        <>
          {it.icon}
          <span>{it.label}</span>
          {typeof it.count === "number" && it.count > 0 && (
            <span
              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4 ${
                copy
                  ? ink
                    ? "bg-white/20 dark:bg-black/20"
                    : "sb-well"
                  : "bg-[var(--sb-primary-soft)] text-[var(--sb-primary-ink)]"
              }`}
            >
              {it.count}
            </span>
          )}
        </>
      );

      const cls = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${
        ink ? "px-4 py-2 text-[13px]" : "px-3.5 py-2 text-[13px]"
      }`;

      return copy ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={on ? "page" : undefined}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] transition-colors ${
            ink
              ? on
                ? ""
                : "hover:bg-[var(--sb-well)]"
              : on
                ? ""
                : "sb-muted hover:text-[var(--sb-text)]"
          }`}
        >
          {inner}
        </button>
      );
    });

  return (
    <nav
      aria-label={label}
      className="sb-noscroll min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--sb-glass)] shadow-[inset_0_0_0_1px_var(--sb-rim),var(--sb-shadow)] backdrop-blur-md"
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {renderRow(false)}
        <motion.span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[2] flex gap-0.5 p-1 ${
            ink
              ? "bg-[var(--sb-pill)] text-[var(--sb-on-pill)]"
              : "bg-[var(--sb-glass-3)] text-[var(--sb-text)]"
          }`}
          style={{ clipPath: clip, opacity: op }}
        >
          {renderRow(true)}
        </motion.span>
      </div>
    </nav>
  );
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  counts,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  counts?: Partial<Record<T, number>>;
}) {
  const idx = Math.max(
    0,
    items.findIndex((x) => x.id === value)
  );

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (idx + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll("button")[n];
    btn?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKey}
      className="sb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-[var(--sb-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,0.1)]"
          initial={false}
          animate={{ x: `${idx * 100}%` }}
          transition={{ duration: 0.45, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${
              small ? "h-7 px-2.5 text-xs" : "h-8 px-3.5 text-[12.5px]"
            } ${on ? "text-[var(--sb-text)]" : "sb-muted hover:text-[var(--sb-text)]"}`}
          >
            {it.label}
            {typeof n === "number" && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] transition-colors ${
                  on
                    ? "bg-[var(--sb-primary-soft)] text-[var(--sb-primary-ink)]"
                    : "sb-well sb-faint"
                }`}
              >
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Land({
  i = 0,
  className = "",
  children,
  label,
}: {
  i?: number;
  className?: string;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 20, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.72, ease: EXPO, delay: 0.04 + i * 0.06 }}
    >
      {children}
    </motion.section>
  );
}

export function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="sb-faint inline-grid place-items-center rounded-full opacity-75 hover:opacity-100"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={13.5} aria-hidden="true" />
    </span>
  );
}
