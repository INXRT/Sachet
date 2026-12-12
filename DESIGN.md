# Design System — Project Sachet

## Direction & Mode
- **Surface Mode:** `Operate` (flight turnaround & railway dispatch safety desk).
- **Aesthetic Direction:** Industrial Precision Dispatch Console — restrained cool-slate paper canvas, deep slate-navy operational header rail (`--header`), tabular monospace measurements (`Geist Mono`), and unambiguous IEC/aviation safety state semantics.

## Typography
- **UI & Headings:** `Geist` (`--font-sans`, `--font-heading`) loaded via `next/font/google`.
- **Telemetry, IDs, Proofs & Timers:** `Geist Mono` (`--font-mono`) paired with `.tabular-nums` (`font-variant-numeric: tabular-nums`).

## Semantic Color Tokens (`src/app/globals.css`)
- **Canvas & Surfaces:** `--background` (`oklch(0.98 0.004 248)`), `--card` (`oklch(1 0 0)`), `--surface` (`oklch(0.958 0.008 248)`), `--header` (`oklch(0.205 0.028 252)`).
- **Primary Signal Accent:** `--primary` (`oklch(0.49 0.19 256)` Precision Cobalt) for active pipeline stages and primary inspection controls.
- **Safety State Semantics (paired with icons + text labels):**
  - `--destructive`: `CRITICAL` / `HIGH` physics breaches, offline sensor alerts, **Approve Hold** action.
  - `--warning`: Degraded sensor state (`15% → 35%` expanded margin), quarantined CSV rows, cached API fallback banners.
  - `--success`: Verified physics pass, `NOMINAL` sensor health.

## Component Conventions (`shadcn/ui` · `radix-nova`)
- Elevation via `1px` `--border` / `--ring` (no layered drop shadows).
- Radius token `--radius: 0.5rem` (`8px`).
- Forms structured exclusively with `FieldSet` / `FieldGroup` / `Field` / `FieldLabel` and `data-invalid` + `aria-invalid` validation.
- All option selectors use `ToggleGroup` or `SelectGroup`; zero raw Tailwind palette overrides inside components.
