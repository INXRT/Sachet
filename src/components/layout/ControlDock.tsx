"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Bell,
  Check,
  ClipboardCheck,
  Database,
  FileUp,
  LayoutGrid,
  Moon,
  Palette,
  ShieldAlert,
  Sun,
} from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ConsoleTab } from "@/components/layout/ControlHeader";
import type { AlertBanner, OperatorCard } from "@/lib/types";

export type SachetPalette = "pastel" | "ocean" | "sage" | "mono";

export const PALETTES: Array<{
  id: SachetPalette;
  label: string;
  dots: [string, string, string];
}> = [
  { id: "pastel", label: "Pastel", dots: ["#a9d2f1", "#a7e1ca", "#f6b4a3"] },
  { id: "ocean", label: "Ocean", dots: ["#9fcbef", "#9fdce0", "#173f5f"] },
  { id: "sage", label: "Sage", dots: ["#bfe0c4", "#ece2a8", "#234a3a"] },
  { id: "mono", label: "Mono", dots: ["#121212", "#8e8e89", "#efefed"] },
];

interface ControlDockProps {
  activeTab: ConsoleTab;
  onTabChange: (tab: ConsoleTab) => void;
  palette: SachetPalette;
  onPaletteChange: (p: SachetPalette) => void;
  cards: OperatorCard[];
  banners: AlertBanner[];
  onSelectCard: (card: OperatorCard) => void;
}

export function ControlDock({
  activeTab,
  onTabChange,
  palette,
  onPaletteChange,
  cards,
  banners,
  onSelectCard,
}: ControlDockProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";
  const pendingCards = cards.filter((c) => c.gate_status === "PENDING_SIGNOFF");
  const alertCount = pendingCards.length + banners.length;

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next = isDark ? "light" : "dark";
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!doc.startViewTransition || reduce) {
      setTheme(next);
      return;
    }

    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const endR = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const vt = doc.startViewTransition(() => setTheme(next));
    vt.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 560,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        // Fallback already applied inside startViewTransition callback
      });
  };

  const navItems: Array<{
    id: ConsoleTab;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
  }> = [
    { id: "dispatch", label: "Dispatch Desk", icon: LayoutGrid },
    { id: "upload", label: "CSV Intake", icon: FileUp },
    { id: "memory", label: "30-Day Memory", icon: Database },
    { id: "audit", label: "Audit Log", icon: ClipboardCheck },
  ];

  return (
    <aside
      aria-label="Console Dock"
      className="fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[var(--sb-dock)] p-1.5 text-[var(--sb-on-dock)] shadow-[var(--sb-shadow-pop)] backdrop-blur-md lg:bottom-auto lg:left-4 lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2 lg:flex-col"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? "page" : undefined}
            aria-label={item.label}
            onClick={() => onTabChange(item.id)}
            className="sb-dock-btn"
          >
            <Icon size={18} />
            <span className="sb-tipr">{item.label}</span>
          </button>
        );
      })}

      <span
        aria-hidden="true"
        className="mx-1 h-5 w-px bg-white/15 lg:mx-0 lg:my-1 lg:h-px lg:w-5"
      />

      {/* Alerts / Gate Queue Bell */}
      <Popover open={notifOpen} onOpenChange={setNotifOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Safety alerts"
            aria-expanded={notifOpen}
            className="sb-dock-btn relative"
          >
            <Bell size={18} />
            {alertCount > 0 && (
              <span className="sb-ping absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#e56a54] text-[#e56a54]" />
            )}
            <span className="sb-tipr">Alerts ({alertCount})</span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="right"
          sideOffset={14}
          className="w-80 rounded-2xl border-0 p-2 sb-float"
        >
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider sb-faint">
              Active Alerts
            </p>
            <span className="rounded-full bg-[var(--sb-primary-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--sb-primary-ink)]">
              {alertCount}
            </span>
          </div>
          <div className="mt-1 flex max-h-64 flex-col gap-1 overflow-y-auto sb-scroll">
            {banners.map((b, idx) => (
              <div
                key={`${b.code}-${idx}`}
                className="flex items-start gap-2.5 rounded-xl bg-[var(--sb-warn-soft)] p-2.5 text-xs"
              >
                <ShieldAlert
                  size={15}
                  className="mt-0.5 flex-none text-[var(--sb-warn)]"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--sb-text)]">{b.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] sb-muted">
                    {b.detail}
                  </p>
                </div>
              </div>
            ))}
            {pendingCards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onTabChange("dispatch");
                  onSelectCard(c);
                  setNotifOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--sb-well)]"
              >
                <div className="min-w-0">
                  <p className="font-mono font-semibold">{c.vehicle_code}</p>
                  <p className="truncate text-[11px] sb-muted">
                    {c.risk_level} · {c.recommended_action.replace(/_/g, " ")}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--sb-down-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--sb-down)]">
                  Sign Off
                </span>
              </button>
            ))}
            {alertCount === 0 && (
              <p className="px-2.5 py-4 text-center text-xs sb-faint">
                No pending gates or degraded sensors.
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Palette Switcher */}
      <Popover open={paletteOpen} onOpenChange={setPaletteOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Color palette"
            aria-expanded={paletteOpen}
            className="sb-dock-btn"
          >
            <Palette size={18} />
            <span className="sb-tipr">Palette</span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="right"
          sideOffset={14}
          className="w-48 rounded-2xl border-0 p-1.5 sb-float"
        >
          <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider sb-faint">
            Theme Palette
          </p>
          <div className="mt-0.5 flex flex-col gap-0.5">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onPaletteChange(p.id);
                  setPaletteOpen(false);
                }}
                className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--sb-well)] ${
                  palette === p.id ? "bg-[var(--sb-well)]" : ""
                }`}
              >
                <span className="flex -space-x-1">
                  {p.dots.map((hex) => (
                    <span
                      key={hex}
                      className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15"
                      style={{ background: hex }}
                    />
                  ))}
                </span>
                <span className="flex-1 text-left">{p.label}</span>
                {palette === p.id && <Check size={14} />}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Light / Dark Mode Wipe */}
      <button
        type="button"
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        onClick={toggleTheme}
        className="sb-dock-btn"
      >
        {isDark ? <Sun size={18} /> : <Moon size={18} />}
        <span className="sb-tipr">{isDark ? "Light mode" : "Dark mode"}</span>
      </button>
    </aside>
  );
}
