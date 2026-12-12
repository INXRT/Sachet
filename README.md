<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/sachet-logo.png">
  <source media="(prefers-color-scheme: light)" srcset="public/sachet-logo-dark.png">
  <img alt="Project Sachet" src="public/sachet-logo-dark.png" width="72" />
</picture>

# Project Sachet

**Aviation & Railway Safety Co-Pilot — 4-Stage Telemetry Compaction, 30-Day Episodic Memory, Deterministic Physics Sandbox, and Audited Human Safety Gate**

[![Next.js](https://img.shields.io/badge/Next.js-15.5-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL%20%2F%20SQLite-SQLAlchemy%202-336791?style=flat-square&logo=postgresql&logoColor=white)](https://www.sqlalchemy.org/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)](https://vercel.com/)

</div>

---

**Project Sachet** ingests high-frequency aviation flight telemetry and railway locomotive sensor logs (`10,000+` rows per trip), strips ~99% of steady-state noise, evaluates multi-day degradation against a rolling 30-day vehicle memory, verifies thermal/hydraulic/vibration/braking margins using **deterministic Python equations inside an isolated sandbox** (never letting an LLM guess math), and enforces a strict **Human-in-the-Loop Safety Gate** before any dispatch hold, AOG grounding, speed cap, or ERP work order executes.

## Architecture

```mermaid
flowchart LR
  Input["CSV Upload / Preset / Cron<br/>(10,000+ Sensor Rows)"] --> S1["1. Noise Compactor<br/>Drop broken rows safely<br/>Cut ~99% steady noise"]
  S1 --> S2["2. Episodic Memory<br/>30-Day Tail/Loco Store<br/>Weather/Crew 3x Backoff"]
  S2 --> S3["3. Physics Checker<br/>Daytona / python -I / Restricted<br/>15% Nominal -> 35% GPS Margin"]
  S3 --> S4["4. Card Builder & Human Gate<br/>PENDING_SIGNOFF Pause"]
  S4 -->|Approve Hold| ERP["ERP Hold / AOG / Speed Cap"]
  S4 -->|Override + Rationale| Audit["Immutable AuditLog"]
  ERP --> Audit
```

### 4-Stage Multi-Agent Pipeline

| Stage | Module | Role & Guarantee |
| :--- | :--- | :--- |
| **1. Noise Compactor** | [`noise_compactor.py`](backend/app/agents/noise_compactor.py) | Streams CSV uploads via [`csv_parser.py`](backend/app/services/csv_parser.py), quarantines malformed headers/rows without crashing, compacts ~99% steady cruise/run noise, and extracts anomaly windows + crew notes. |
| **2. Episodic Memory** | [`episodic_memory.py`](backend/app/agents/episodic_memory.py) | Queries rolling 30-day baselines (`SensorBaseline`, `TelemetryWindow`, `MaintenanceTicket`) keyed by tail number or locomotive ID to detect gradual drift and suppress serviced transducer false alarms. |
| **3. Physics Checker** | [`physics_checker.py`](backend/app/agents/physics_checker.py) | Runs pure Python equations from [`physics_formulas.py`](backend/app/sandbox/physics_formulas.py) inside Daytona (`DAYTONA_API_KEY`), local `python -I` subprocess, or AST-restricted sandbox. Zero LLM arithmetic. |
| **4. Card Builder + Gate** | [`card_builder.py`](backend/app/agents/card_builder.py) | Produces the **2-Minute Operator Card** and pauses strictly in `PENDING_SIGNOFF` until an engineer submits `APPROVE_HOLD` or `OVERRIDE_WITH_JUSTIFICATION` with `user_id` and `rationale`. |

## Failure-Mode Resilience

| Failure Mode | Automated Mitigation | Operator Signal |
| :--- | :--- | :--- |
| **Primary Sensor Dropout** | Switches to backup GPS speed/altitude traces and expands physics safety buffer from **15% → 35%**. | `SENSOR_DEGRADED` alert banner + `gps_fallback_active` telemetry badge |
| **Broken / Malformed CSV Rows** | Isolates unparseable rows (`quarantined_rows`), lowers model confidence score, and preserves clean telemetry. | `CSV_QUARANTINE` alert + `requires_mandatory_inspection = true` + quarantined line samples |
| **External Weather / Crew API Timeout** | Retries **3x with exponential backoff** (`httpx`), falls back to cached DB `api_cache` payloads. | `WEATHER_API_TIMEOUT` / `CREW_API_TIMEOUT` alert banner + retry trace snapshot |

## Pre-Generated Fleet Scenarios (`datasets/`)

Run directly from the UI or via `POST /api/py/pipeline/run-preset/{scenario_id}`:

| Scenario ID | Vehicle ID | Domain | Condition Simulated | Dataset File |
| :--- | :--- | :--- | :--- | :--- |
| `vt-ax9` | `VT-AX9` | Aviation | 10,500 rows masking `+1.85°C/day` EGT thermal creep & hydraulic sag | [`aviation_tail_vt_ax9_drift.csv`](datasets/aviation_tail_vt_ax9_drift.csv) |
| `vt-k42` | `VT-K42` | Aviation | Broken CSV preamble + EGT/speed sensor dropout forcing GPS backup & `35%` margin | [`aviation_tail_vt_k42_dropout_broken.csv`](datasets/aviation_tail_vt_k42_dropout_broken.csv) |
| `wap7-30412` | `LOCO-WAP7-30412` | Railway | 10,400 rows descending `-2.1%` wet ghat with bearing RMS fatigue & brake fade | [`railway_loco_wap7_30412_braking.csv`](datasets/railway_loco_wap7_30412_braking.csv) |
| `wag9-41088` | `LOCO-WAG9-41088` | Railway | 10,100 rows matching prior signed-off transducer quirk `TKT-WAG9-519` | [`railway_loco_wag9_41088_serviced_quirk.csv`](datasets/railway_loco_wag9_41088_serviced_quirk.csv) |

## Repository Structure

```text
Sachet/
├── api/
│   └── index.py                  # Vercel Python ASGI entrypoint -> backend.app.main:app
├── backend/app/
│   ├── agents/                   # 4 pipeline agents, orchestrator (SSE + sync), TrueFoundry LLM router
│   ├── api/                      # FastAPI routers: pipeline, cards, vehicles, audit, schemas
│   ├── db/                       # SQLAlchemy 2 ORM models, engine (PostgreSQL + SQLite WAL), seed data
│   ├── sandbox/                  # Daytona, local python -I, AST-restricted runner & physics formulas
│   ├── services/                 # CSV parser, weather/crew 3x backoff client, ERP dispatcher, presets
│   └── tests/                    # Pytest integration & physics unit tests
├── datasets/
│   ├── generate_datasets.py      # Deterministic 10,000+ row CSV dataset generator
│   └── *.csv                     # Pre-generated aviation & railway telemetry scenarios
├── src/
│   ├── app/                      # Next.js App Router pages (/ and /vehicles/[code]), fonts, CSS themes
│   ├── components/
│   │   ├── console/              # SachetDashboard shell
│   │   ├── layout/               # ControlDock (palettes/alerts/theme), ControlHeader, FailureModeBanner
│   │   ├── motion/               # StartupIntro, SafetyGauge, KpiSparkWidgets, PillTabs, Segmented, Count
│   │   ├── cards/                # OperatorQueueList, OperatorCard, OperatorSheet, DriftChart, PhysicsProofSection
│   │   ├── intake/               # QuickLaunchBar, CsvUploadStudio
│   │   ├── memory/               # EpisodicMemoryView
│   │   └── audit/                # AuditLedgerTable
│   ├── hooks/                    # useSachetConsole (SSE trace + API state)
│   └── lib/                      # Typed API client, domain types, formatters
├── vercel.json                   # /api/py/* rewrite, Python bundle rules, 23:00 UTC shift Cron
├── pyproject.toml                # uv / Python dependencies & pytest config
├── requirements.txt              # Vercel serverless Python dependencies
└── .env.example                  # Environment variables template
```

## API Reference (`/api/py/*`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/py/health` | Service status, active LLM router, sandbox backend, DB mode, margin rules |
| `GET` | `/api/py/presets` | List pre-generated 10,000+ row demonstration scenarios |
| `POST` | `/api/py/pipeline/run-preset/{scenario_id}` | Execute 4-stage pipeline on a preset (`stream: true` for SSE events) |
| `POST` | `/api/py/pipeline/upload` | Multipart CSV upload (`<= 4.5 MB` Vercel limit) with SSE or JSON response |
| `POST` | `/api/py/pipeline/shift-batch` | Trigger end-of-shift fleet inspection manually |
| `GET` | `/api/py/cron/shift-batch` | Authenticated Vercel Cron endpoint (`Authorization: Bearer <CRON_SECRET>`) |
| `GET` | `/api/py/cards` & `/api/py/cards/{card_id}` | Fetch generated 2-Minute Operator Cards & parent run traces |
| `POST` | `/api/py/cards/{card_id}/signoff` | Submit Human Gate decision (`APPROVE_HOLD` / `OVERRIDE_WITH_JUSTIFICATION`) |
| `GET` | `/api/py/vehicles` & `/api/py/vehicles/{code}/memory` | Read 30-day rolling baselines, telemetry windows, tickets, and API cache |
| `GET` | `/api/py/audit` | Query immutable human sign-off and ERP dispatch records |

## Local Development

### Prerequisites
- **Node.js** `20+` and `npm`
- **Python** `3.12+` and [`uv`](https://docs.astral.sh/uv/)

### 1. Backend (`FastAPI`)
```powershell
uv sync
uv run python datasets/generate_datasets.py
uv run pytest -v
uv run uvicorn api.index:app --reload --port 8000
```

### 2. Frontend (`Next.js`)
```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Next.js automatically rewrites `/api/py/*` to `http://127.0.0.1:8000/api/py/*` during local development (`next.config.ts`).

### Verification Commands
```powershell
uv run pytest -v        # 10/10 backend unit + pipeline + SSE + cron tests
npx tsc --noEmit        # TypeScript strict check
npm run build           # Production build + ESLint check
```

## Deploying to Vercel

Next.js `/` and the Python FastAPI ASGI service (`/api/py/*` via [`api/index.py`](api/index.py)) deploy together from [`vercel.json`](vercel.json).

### 1. Provision Serverless PostgreSQL
Create a PostgreSQL database (Neon, Supabase, or Vercel Postgres) and copy its connection string. Sachet automatically normalizes `postgres://` and `postgresql://` URLs to `postgresql+psycopg://` with `NullPool` on Vercel (`backend/app/db/database.py`).

> Without `DATABASE_URL`, Vercel falls back to ephemeral `/tmp/sachet.db` SQLite per worker instance and surfaces an alert banner in the UI.

### 2. Set Vercel Environment Variables
Add these in **Vercel Project Settings → Environment Variables** (see [`.env.example`](.env.example)):

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `DATABASE_URL` | Recommended | PostgreSQL connection URL for persistent 30-day memory & audit log |
| `CRON_SECRET` | Recommended | Secures the daily `0 23 * * *` (`23:00 UTC`) Cron at `/api/py/cron/shift-batch` |
| `TFY_BASE_URL` / `TFY_API_KEY` | Optional | Enables TrueFoundry AI Gateway (`GPT-4o` & `Claude 3.5 Sonnet`); omits cleanly to deterministic offline mode |
| `DAYTONA_API_KEY` / `DAYTONA_API_URL` | Optional | Runs physics scripts in remote Daytona sandboxes; falls back to AST-restricted Python sandbox when unset |
| `WEATHER_API_URL` / `CREW_API_URL` | Optional | Live external context APIs (uses 3x exponential backoff + DB cache fallback) |

### 3. Deploy
1. Push your latest commits to GitHub (`git push origin main`).
2. Import **`INXRT/Sachet`** in the [Vercel Dashboard](https://vercel.com/new) (Framework Preset: **Next.js**, Root Directory: `.`), paste the environment variables above, and click **Deploy**.
3. Verify `https://<your-app>.vercel.app/api/py/health` returns `{"status": "ok", "database_mode": "postgresql", ...}` and inspect a preset scenario directly from the Dispatch Desk.
