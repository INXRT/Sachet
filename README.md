# Project Sachet — AI Safety Co-Pilot (Aviation & Railway)

> **Team 7-STARS (VIT AP)** · Code Relay 5.0 (IIT Bhubaneswar) · Web2 Track: AI & Automation (TrueForge / TrueFoundry)

Project Sachet checks aviation flight readings and railway locomotive sensor logs to detect multi-day mechanical wear and component failure risks in **under 2 minutes**—while keeping **100% deterministic Python physics verification** and a **strict Human-in-the-Loop Safety Gate** before any irreversible hold, AOG grounding, speed restriction, or ERP work order.

## Architecture

1. **Stage 1 — Noise Compactor (`Router`):** Streams `10,000+` CSV rows (`backend/app/services/csv_parser.py`), safely isolates broken headers/rows without crashing, compacts ~99% steady-state telemetry noise, and extracts anomaly windows + crew notes.
2. **Stage 2 — Episodic Memory (`Evaluator-Optimizer`):** Queries a rolling 30-day vehicle-indexed store (keyed by aircraft tail number or locomotive ID) tracking drift baselines, open tickets, and recently serviced sensor quirks. Fetches route Weather & Crew Log context with **3x exponential backoff** and DB `api_cache` fallback.
3. **Stage 3 — Physics Checker (`Tool Call`):** Never lets the LLM guess math. Runs deterministic aviation EGT thermal margin, hydraulic pressure decay, bearing vibration RMS/crest factor, and railway downhill/wet braking distance equations inside an isolated Python sandbox (`Daytona` primary on cloud, `python -I` subprocess locally, AST-restricted fallback when keyless). Automatically expands safety margins from **15% → 35%** and switches to GPS backup on primary sensor dropout.
4. **Stage 4 — Card Builder + Human Gate (`Human-in-the-Loop`):** Generates the **2-Minute Operator Card** and strictly pauses (`AWAITING_HUMAN_GATE`) before any downstream dispatch until a certified duty engineer submits **Approve Hold** or **Override with Justification** (logged permanently with `user_id`, `timestamp`, and `rationale`).

## Local Development

### 1. Backend (`FastAPI` via `uv`)
```powershell
uv sync
uv run python datasets/generate_datasets.py
uv run pytest -v
uv run uvicorn api.index:app --reload --port 8000
```

### 2. Frontend (`Next.js` App Router)
```powershell
npm.cmd install
npm.cmd run dev
```
Open [http://localhost:3000](http://localhost:3000). Next.js proxies `/api/py/*` directly to `http://127.0.0.1:8000/api/py/*` in development.

## Deploying to Vercel

1. **Provision a Serverless PostgreSQL Database** (Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL` in Vercel Environment Variables.
2. **Configure Optional Production Keys:**
   - `CRON_SECRET`: authenticates the daily `23:00 UTC` shift-end Cron Job (`/api/py/cron/shift-batch` in `vercel.json`).
   - `TFY_BASE_URL` & `TFY_API_KEY`: enables TrueFoundry AI Gateway routing (`GPT-4o` & `Claude 3.5 Sonnet`); omits cleanly to `offline` deterministic mode when unset.
   - `DAYTONA_API_KEY`: enables remote Daytona Python sandboxes (`sandbox.process.code_run`); falls back cleanly to AST-restricted deterministic sandbox when unset.
3. **Deploy:** Connect the repository to Vercel (`vercel --prod`). Both Next.js `/` and FastAPI `/api/py/*` (`api/index.py`) deploy atomically from `vercel.json`.
