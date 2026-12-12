# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js App Router (TypeScript) + Tailwind CSS v4 + shadcn/ui + Recharts deployed on Vercel alongside FastAPI (`api/index.py`), backed by PostgreSQL (local SQLite fallback) and Daytona / isolated Python physics sandboxes.

## Users

Certified aviation flight controllers, railway dispatch engineers, and duty maintenance safety engineers reviewing multi-day mechanical wear and sensor anomalies under a `< 2 min` turnaround and dispatch time window.

## Product Purpose

**Project Sachet** ingests 10,000+ row aviation and railway telemetry CSVs, filters ~99% steady-state noise, evaluates anomalies against a rolling 30-day vehicle-indexed Episodic Memory, executes 100% deterministic physics verification in an isolated Python sandbox (zero LLM math), and compiles a **2-Minute Operator Card** that strictly pauses before any grounding (AOG), speed limit, bay inspection, or ERP dispatch until human sign-off.

## Positioning

Unlike naive threshold scripts (high false-alarm rates, crash on malformed CSVs) or standard AI chatbots (hallucinated arithmetic, no persistent tail/loco memory), Sachet pairs 30-day rolling vehicle memory with isolated Python physics proofs and a non-bypassable Human Safety Gate.

## Operating Context

- Turnaround and live dispatch control desks requiring rapid scanability across aircraft tail numbers (`VT-AX9`, `VT-K42`) and railway locomotive units (`LOCO-WAP7-30412`, `LOCO-WAG9-41088`).
- Event-driven intake via CSV upload or preset scenarios, plus scheduled shift-end batch scans via Vercel Cron (`/api/py/cron/shift-batch`).
- Failure-resilient under real operational chaos: sensor dropout → GPS backup + `15% → 35%` safety margin expansion; broken CSV rows → isolated quarantine + lowered confidence; external Weather/Crew API timeouts → 3x exponential backoff + cached fallback + alert banner.

## Capabilities and Constraints

- 4-stage pipeline: `Noise Compactor (Router)` → `Episodic Memory (Evaluator-Optimizer)` → `Physics Checker (Tool Call)` → `Card Builder (Human-in-the-Loop Gate)`.
- Mandatory permanent audit logging (`user_id`, `timestamp`, `decision`, `rationale`) for every **Approve Hold** or **Override with Justification**.
- Deployed as a unified Vercel monorepo (`<= 4.5 MB` serverless upload guard, stateless Postgres-backed checkpoints).

## Brand Commitments

- Name: **Project Sachet** (`7-STARS` · Code Relay 5.0 · TrueForge / TrueFoundry).
- Tone: Clinical, unambiguous, verification-first control desk interface.

## Evidence on Hand

- 4 generated 10,000+ row datasets under `datasets/`: `aviation_tail_vt_ax9_drift.csv`, `aviation_tail_vt_k42_dropout_broken.csv`, `railway_loco_wap7_30412_braking.csv`, `railway_loco_wag9_41088_serviced_quirk.csv`.
- Verified Python backend (`api/index.py` + `backend/app/`) with 9 passing pytest integration/unit tests.

## Product Principles

1. **Zero LLM Math:** Every thermal, hydraulic, vibration, and braking proof originates deterministically from the Python sandbox.
2. **Pause Before Action:** Irreversible holds, AOG groundings, and ERP work orders remain locked behind `PENDING_SIGNOFF` until an operator submits audited sign-off.
3. **Resilience Visible:** Degraded sensors (`15% → 35%` margin), quarantined CSV lines, and cached API fallbacks surface explicitly without hiding uncertainty.
4. **2-Minute Clarity:** Present risk summary, 30-day drift trajectory, physics proof, and sign-off controls with minimal cognitive friction.

## Accessibility & Inclusion

- WCAG 2.1 AA contrast and full keyboard navigation across all upload, inspection, and sign-off controls.
- Never convey operational safety states (`CRITICAL`, `DEGRADED`, `CLEAR`) via color alone; always pair with explicit text labels, icons, and tabular metrics.
