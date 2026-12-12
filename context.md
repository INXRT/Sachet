# Project Sachet — `context.md`

> **Domain:** Transportation Safety & AI (Aviation & Railway)  
> **Team:** 7-STARS (VIT AP) — Shreyansh (Lead), Sameena (Researcher), Deepansh (Backend Developer), Jit (Frontend Developer)  
> **Event / Track:** Code Relay 5.0 (IIT Bhubaneswar) · Web2 Track: AI & Automation (TrueForge / TrueFoundry)

---

## 1. Problem Statement

Flight and rail controllers have only minutes during every flight turnaround and live train dispatch to spot early warning signs hidden inside massive, disconnected sensor logs.
- **Current pain points:**
  - Manual human checking is too slow and misses multi-day mechanical trends.
  - Basic rule scripts cause dozens of false alarms per shift and fail offline.
  - Standard AI chatbots make math errors and cannot be trusted to act autonomously.
  - Separated data silos keep critical safety warnings disconnected (sensor logs vs. crew maintenance notes vs. weather).
- **Stakes:** Missing a slow engine drift or a rail braking overrun risks lives (hundreds of passengers), while a single false hold costs thousands of dollars per minute.

---

## 2. Core Solution: SACHET

**Sachet** is an AI safety co-pilot that continuously checks aircraft flight readings and railway sensor logs to catch hidden, multi-day mechanical wear and component failure risks before dispatch.

### Key Performance Targets
- **Ingestion:** 100% ingestion across 10,000+ sensor logs
- **Noise Reduction:** 99% of normal sensor noise filtered
- **Decision Time:** 1 to 2 minutes per run (`< 2 min`) across 4 automated reasoning steps
- **Human Control:** 100% human-in-the-loop control before any irreversible action

---

## 3. Triggers & Execution Flow

### Triggers
1. **Event-driven:** Automatically starts whenever new aircraft or railway sensor CSV logs, post-trip data dumps, or crew maintenance files are uploaded to the intake folder or operations dashboard.
2. **Scheduled:** Daily batch check at the end of an operational shift, waking up the **Noise Compactor** to scan incoming records before the next scheduled dispatch.

### 4-Step Multi-Agent Pipeline & Design Patterns
| Step | Sub-Agent | Design Pattern | Responsibility | Output |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Noise Compactor** | Router | Filters steady/normal logs (99% noise cut) and isolates anomalies & crew notes | Clean anomaly events |
| **2** | **Episodic Memory** | Evaluator-Optimizer | Queries 7–30 day vehicle-indexed history to detect multi-day drift and cross-check open tickets | Multi-day drift & trend context |
| **3** | **Physics Checker** | Tool Call | Runs exact heat, vibration, and motion equations in an isolated Python sandbox (never LLM math) | Verified physics calculations & proof |
| **4** | **Card Builder** | Human-in-the-Loop | Compiles summary, anomalies, physics proof, and backup GPS data into a **2-Minute Operator Card** and **pauses** | 2-Minute Operator Card awaiting sign-off |

---

## 4. Persistent Memory Architecture (7–30 Day Rolling Window)

Sachet maintains a **persistent, vehicle-indexed memory store** keyed by:
- Individual **aircraft tail numbers**
- Individual **locomotive unit IDs**

**Stored per vehicle across a rolling 30-day operational window:**
- Calibrated sensor drift baselines (e.g., gradual exhaust gas temperature creep, hydraulic pressure drop, bearing vibration patterns)
- Timestamped crew maintenance notes & prior technician inspection sign-offs
- Resolved vs. unresolved fault patterns
- Historical alert confidence scores alongside weather route profiles

**How it behaves:**
- Before any limit check runs, **Episodic Memory** pulls the vehicle's multi-day history.
- Instead of evaluating each trip in isolation against static factory limits, Sachet:
  1. Dynamically tightens alert sensitivity on parts showing steady upward drift.
  2. Matches recurring minor warnings with open maintenance tickets.
  3. Filters out false alarms caused by known, recently serviced sensor quirks.

---

## 5. Tools, Models & Infrastructure

### Models & Routing
- **Models:** GPT-4o & Claude 3.5 Sonnet (chosen for reasoning quality, low cost, speed, and data privacy)
- **Framework & Routing:** TrueForge Agent Framework + TrueFoundry model routing

### Tools & Skills
1. **CSV Log Parser:** Extracts time-series sensor windows and drops broken/malformed headers.
2. **Python Physics Sandbox (Daytona Python Check):** Isolated Python execution environment running exact heat, vibration, and motion equations.
3. **Weather API:** Fetches real-time route wind and temperature context.
4. **Historical Sensor DB:** Queries 30-day baseline fleet trends.
5. **Crew Log Search API:** Retrieves prior technician notes and fault codes.

### Data Sources
- Anonymized real aircraft flight data
- Railway sensor logs
- Open weather data
- Simulated maintenance reports

---

## 6. Human-in-the-Loop Gate & Operator Card

### What the 2-Minute Operator Card Displays
- Concise risk summary
- Detected anomalies & 7–30 day drift context
- Exact physics proof (from Python sandbox)
- Backup GPS/motion data (when primary sensors degrade)
- Confidence score & sensor health indicators
- Action buttons: **Approve Hold** (e.g., AOG / speed limit / unscheduled bay inspection) or **Override with Justification**

### Mandatory Human Approval Gate (Irreversible Actions)
Sachet **strictly pauses execution** immediately after generating the 2-Minute Operator Card—**before** any external webhook, dispatch block, crew reassignment notice, or ERP maintenance work order is sent.

**Gated actions include:**
- Placing mandatory fleet safety holds
- Flagging aircraft tail numbers or railway locomotives for urgent grounding (AOG) and unscheduled bay inspection
- Locking out automated departure clearances
- Pausing active dispatch routes or enforcing speed limits across regional corridors

**Audit Trail Requirement:** A certified duty safety engineer must review the physics proof and drift evidence on the dashboard, select **Approve Hold** or **Override with Justification**, and submit a verified sign-off that permanently logs **user ID, timestamp, and rationale**.

---

## 7. Resilience & Top 3 Failure Modes

| Failure Mode | System Response |
| :--- | :--- |
| **1. Offline or dropping sensor** | Auto-switches to backup GPS/motion readings, widens the safety risk margin buffer from **15% → 35%**, and flags degraded sensor health on the Operator Card. |
| **2. Noisy or broken CSV logs** | Isolates unreadable rows without crashing, lowers confidence scores, and routes flagged windows directly for mandatory human inspection. |
| **3. External API timeout** | Retries **3 times** with increasing delays (backoff) using cached regional weather/crew log backups, then escalates an alert banner to the duty operator. |

---

## 8. Open Implementation Decisions (To Be Scaffolded in Antigravity)

The source documents define the architecture, agent roles, tools, and UX requirements above, while leaving specific stack choices open for implementation:
- **Frontend framework** for the interactive web operations dashboard & 2-Minute Operator Card UI
- **Backend API & task orchestration** layer (connecting intake triggers, TrueForge/TrueFoundry routing, and the Python sandbox)
- **Database / storage engine** for the 30-day vehicle-indexed Historical Sensor DB, audit logs, and cached API fallbacks
- **Exact physics formulas** per aviation/rail failure mode (thermal/exhaust gas temperature creep, hydraulic pressure, bearing vibration, rail braking distance)
- **Deployment target** and environment configuration
