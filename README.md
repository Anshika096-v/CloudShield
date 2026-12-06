# CloudShield — Cloud Security Simulation and Threat Detection System

**Academic project · B.Tech Computer Science & Engineering**

> **Simulation only.** CloudShield is not connected to AWS, Azure, GCP or any other cloud
> account. It stores no real credentials, calls no external API and monitors no real
> infrastructure. Every event it displays is synthetic and is stored with `is_simulated = 1`.

---

## 1. Introduction

CloudShield is a self-contained teaching and demonstration platform for cloud security
monitoring. It emulates the audit telemetry a cloud provider would emit — console sign-ins,
storage operations, IAM changes, resource calls and data exports — and runs a transparent,
rule-based detection engine over that telemetry.

The delivered application is a three-tier system: a React dashboard, an Express REST API and a
local SQLite database. A built-in simulation centre injects synthetic attack scenarios which
travel through the **same** ingestion and detection pipeline as the seeded demo data, so a
simulation immediately changes the dashboard counters, the event log and the alert queue.

## 2. Objectives

1. Model the cloud audit events that matter for threat detection (login, storage, resource,
   IAM, export) with realistic fields: timestamp, identity, source IP, location, action,
   resource and outcome.
2. Implement five documented detection rules covering the most common cloud attack patterns.
3. Convert a rule match into a triaged alert with a severity, a human-readable description and
   a recommended response playbook.
4. Present the security posture through a professional dashboard: totals, threat distribution,
   seven-day activity, severity breakdown and the latest incidents.
5. Provide an analyst workflow: search, filter, paginate, inspect and resolve alerts.
6. Reproduce five end-to-end attack simulations on demand and verify that detection behaves as
   documented.
7. Run fully offline — no paid cloud service, subscription or API key.

## 3. Problem statement

Small teams and student projects usually deploy workloads to the cloud without any monitoring
layer. Provider-native tools (CloudTrail, GuardDuty, Security Command Center) are excellent but
require a paid account, real infrastructure and a configured logging pipeline, which makes them
unsuitable for a laboratory or a viva demonstration.

The project therefore addresses the question:

> *Can a cloud security monitoring and threat detection workflow be reproduced faithfully —
> ingest audit events, apply detection rules, prioritise alerts and support analyst triage —
> using only local, free and inspectable components?*

CloudShield answers it by separating the **detection methodology** (which must be realistic and
explainable) from the **data source** (which is simulated).

## 4. Technology stack

| Layer | Technology | Version | Why |
| --- | --- | --- | --- |
| UI | React | 18.3 | Component model for the dashboard and pages |
| Routing | React Router | 6.30 | Client-side navigation between the seven pages |
| Charts | Recharts | 2.15 | Threat distribution donut and seven-day area chart |
| Build tool | Vite | 5.4 | Fast dev server and production bundle |
| API | Express | 4.21 | Small REST surface, easy to explain and grade |
| Runtime | Node.js | 24 (22.5+ minimum) | Built-in `node:sqlite`, ESM, no native build step |
| Database | SQLite (`node:sqlite`) | built-in | Zero-install, single file, real SQL |
| Styling | Hand-written CSS | — | Dark security-console design system, no UI framework |
| Dev tooling | concurrently | 9.1 | Runs API and Vite together under `npm run dev` |

Deliberate omissions: no TypeScript, no ORM, no Docker, no cloud SDK. Each omission keeps the
submission reviewable and removes setup friction during a demonstration.

## 5. System architecture

```
┌──────────────────────────────────────────────────────────────────┐
│ Presentation — React SPA (Vite)                                  │
│ Dashboard · Security Events · Detection Engine · Alert Management│
│ Simulation Centre · Security Reports · Project Info              │
└───────────────────────────┬──────────────────────────────────────┘
                            │ fetch('/api/…')  (Vite proxy in dev)
┌───────────────────────────▼──────────────────────────────────────┐
│ Application — Express REST API (port 4000)                       │
│ routes → queries / analytics / simulations                       │
│                 └── pipeline.ingestEvent()                       │
│                        1. validate + normalise                   │
│                        2. INSERT event                            │
│                        3. build context (failed-login window,    │
│                           active alert, location baseline)       │
│                        4. detection.detect()  ← pure, no I/O      │
│                        5. INSERT one alert per (event, rule)      │
└───────────────────────────┬──────────────────────────────────────┘
                            │ node:sqlite (synchronous, WAL)
┌───────────────────────────▼──────────────────────────────────────┐
│ Data — SQLite file: data/cloudshield.db                           │
│ users · user_locations · events · alerts · counters               │
└──────────────────────────────────────────────────────────────────┘
```

Data flow of one action:

```
simulation or seed
   → POST /api/simulations/run (or seed on boot)
   → ingestEvent(input)
   → event row stored (EVT-nnnn)
   → context collected from recent history
   → detect(event, context) returns 0..n findings
   → alert rows stored (ALT-nnnn)
   → dashboard / events / alerts / reports re-query the API
```

The frontend fetches on mount and whenever a global data version increments, so running a
simulation or resolving an alert refreshes every page without a reload.

## 6. Module descriptions

### Frontend pages

| Page | Route | Responsibility |
| --- | --- | --- |
| Dashboard | `/` | Four KPI cards, threat distribution donut by rule, seven-day area chart, severity breakdown with open/resolved bars, latest alerts, recent events |
| Security Events | `/events` | Full audit log: search, event-type / status / severity / flagged filters, pagination, expandable row with event details and detection results |
| Detection Engine | `/detection` | The five rules with condition, severity, recommended response, trigger counts and recent matches; severity policy and how context is used |
| Alert Management | `/alerts` | Severity and status summary, search and filters, full alert cards with playbook, resolve/reopen action |
| Simulation Centre | `/simulation` | Five scenarios with expected outcome, run button, and a result panel listing generated events and raised alerts |
| Security Reports | `/reports` | Narrative summary, rule distribution, severity/status table, event types, top risky IPs, CSV export, print, dataset reset, 60-event history |
| Project Info | `/about` | Architecture, data flow, detection methodology table, technology stack, data model, scope/limitations, run commands |

### Backend modules

| File | Responsibility |
| --- | --- |
| `server/db.js` | Opens SQLite, applies schema and indexes, provides `nextCounter()` and `eventCount()` |
| `server/detection.js` | Rule catalogue, thresholds and the pure `detect(event, context)` function — no DB or HTTP code |
| `server/pipeline.js` | `ingestEvent()` (store → context → detect → alert), alert decoration, status updates, `resetData()` |
| `server/queries.js` | `listEvents()` (search/filter/pagination), `listAlerts()` (filter + queue summary), `ruleStats()`, `recentAlertsForRule()` |
| `server/analytics.js` | `buildStats()` (dashboard payload), `buildReport()` (report payload), severity summary, seven-day timeline |
| `server/seed.js` | Five identities with location baselines and a 44-event week of activity, replayed through the real pipeline |
| `server/simulations.js` | The five scenarios and `runScenario()` |
| `server/index.js` | Express app, REST routes, error handling, static serving of `dist/` in production |

## 7. Database structure

SQLite file `data/cloudshield.db`, created automatically on first start.

**users**

| Column | Type | Notes |
| --- | --- | --- |
| `username` | TEXT PK | e.g. `alice.sharma` |
| `display_name` | TEXT | Human-readable name |
| `role` | TEXT | Job role shown in documentation |
| `home_location` | TEXT | Primary office |
| `is_privileged` | INTEGER | 1 for `root` and the service account |

**user_locations**

| Column | Type | Notes |
| --- | --- | --- |
| `username` | TEXT | Part of composite PK |
| `location` | TEXT | Approved sign-in location used by CS-R3 |

**events**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INTEGER PK | Internal key |
| `event_id` | TEXT UNIQUE | `EVT-0001` display identifier |
| `timestamp` | TEXT | ISO-8601 UTC |
| `username` | TEXT | Identity that performed the action |
| `ip` | TEXT | Source address |
| `location` | TEXT | City, country |
| `event_type` | TEXT | `LOGIN`, `STORAGE`, `RESOURCE`, `IAM`, `EXPORT` |
| `action` | TEXT | e.g. `Console sign-in`, `PutBucketAcl (public-read)` |
| `resource` | TEXT | Target resource URI |
| `status` | TEXT | `SUCCESS`, `FAILED`, `DENIED` |
| `public_resource` | INTEGER | 1 when the storage resource is internet-readable |
| `details` | TEXT | Free-text context |
| `is_simulated` | INTEGER | Always 1 — the data-origin guarantee |

**alerts**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INTEGER PK | Internal key |
| `alert_id` | TEXT UNIQUE | `ALT-0001` display identifier |
| `event_id` | INTEGER FK → `events.id` | Event that triggered the rule |
| `rule_id` | TEXT | `CS-R1` … `CS-R5` |
| `rule_name` | TEXT | Denormalised for readable history |
| `severity` | TEXT | `HIGH`, `MEDIUM`, `LOW` |
| `title` | TEXT | One-line summary |
| `description` | TEXT | Evidence-based explanation of the match |
| `recommendation` | TEXT | JSON array of response steps |
| `status` | TEXT | `OPEN` or `RESOLVED` |
| `created_at` | TEXT | ISO-8601 UTC |
| `resolved_at` | TEXT NULL | Set when the analyst closes the alert |

**counters** — `name`/`value` pairs that generate monotonic `EVT-`/`ALT-` numbers.

Indexes and constraints: unique `events.event_id`, unique `alerts.alert_id`, unique
`(alerts.event_id, alerts.rule_id)` (guarantees one alert per rule per event), plus indexes on
`events(timestamp)`, `events(event_type)` and `alerts(status)`. `PRAGMA foreign_keys = ON`.

## 8. Threat detection methodology

Detection is **rule-based (signature) analysis with a small stateful context window**. The engine
is deterministic: identical input always produces identical findings, which makes it easy to
demonstrate and grade. The pure function lives in `server/detection.js`; the caller supplies
history-derived context, so the methodology can be read without reading SQL.

| Rule | Threat | Severity | Trigger condition |
| --- | --- | --- | --- |
| **CS-R1** | Brute force / credential guessing | HIGH | ≥ **5** failed logins for the same username **or** source IP within a **10-minute** sliding window |
| **CS-R2** | Public cloud storage exposure | HIGH | A `STORAGE` event with `public_resource = 1` that did not fail (public ACL applied / anonymous read succeeds) |
| **CS-R3** | Unusual geographical login | LOW | A **successful** login from a location outside the identity's `user_locations` baseline |
| **CS-R4** | Root administrator access | HIGH | The `root` identity signs in successfully |
| **CS-R5** | Unauthorised resource access | MEDIUM | Any event whose authorisation outcome is `DENIED` |

**Context supplied by the caller**

- `failedLoginsInWindow` — count of failed `LOGIN` events for the same username or IP in the
  previous `FAILED_LOGIN_WINDOW_MINUTES` (10) minutes, including the event under evaluation.
  Both values come from the exported constants `FAILED_LOGIN_THRESHOLD` and
  `FAILED_LOGIN_WINDOW_MINUTES`, so the rule card, the API response and the code cannot drift.
- `activeBruteForceAlert` — true when an **OPEN** CS-R1 alert already covers this source inside
  the window. This collapses a sustained attack into a single incident instead of one alert per
  attempt; the sixth failed login in the demo is folded into the first alert.
- `knownLocations` — the identity's approved locations, used only by CS-R3.

**Severity policy**

| Severity | Meaning | Target response |
| --- | --- | --- |
| HIGH | Credential attack, public data exposure or root use — assume compromise | Within 15 minutes |
| MEDIUM | A blocked attempt signalling probing or a broken permission boundary | Same business day |
| LOW | Behavioural anomaly needing verification | Within 24 hours |

**Alert lifecycle.** Each finding becomes an `ALT-` record containing the rule, severity, evidence
description and a three-step playbook. Duplicate `(event, rule)` pairs are rejected by a unique
index, so re-processing an event cannot duplicate alerts. Alerts move `OPEN → RESOLVED` (with a
`resolved_at` timestamp) and can be reopened.

**Statistics definitions used by the dashboard**

- *Total security events* — every row in `events`.
- *Normal activities* — events that produced **no** alert.
- *Suspicious activities* — events that produced at least one alert (counted once).
- *Critical alerts (HIGH)* — HIGH-severity alerts currently `OPEN`; equals the open count in the
  HIGH row of the severity breakdown.
- *Threat distribution* — alert count grouped by detection rule; its slices sum to *total alerts*.

## 9. API reference

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness plus stored event count |
| GET | `/api/meta` | Event-type list for filters |
| GET | `/api/stats` | Dashboard payload |
| GET | `/api/events` | `search`, `type`, `status`, `severity`, `signal`, `page`, `pageSize` |
| GET | `/api/alerts` | `severity`, `status`, `search` + queue summary |
| PATCH | `/api/alerts/:alertId` | Body `{ "status": "OPEN" \| "RESOLVED" }` |
| GET | `/api/rules` | Rules with metadata, thresholds and trigger stats |
| GET | `/api/simulations` | Scenario catalogue |
| POST | `/api/simulations/run` | Body `{ "scenario": "BRUTE_FORCE" }` |
| GET | `/api/reports` | Report payload (totals, severity, rules, top IPs, history) |
| POST | `/api/reset` | Regenerate the demo dataset |

Unknown routes return `404` JSON; invalid input returns `400`; unknown alert returns `404`.

## 10. Installation and execution

### Requirements

- Node.js **24 or newer** (Node 22.5–23 exposes `node:sqlite` only behind
  `--experimental-sqlite`; the project is verified on Node 24).
- npm 10+.

### Steps

```bash
npm install          # install dependencies from package-lock.json
npm run dev          # API on http://localhost:4000, dashboard on http://localhost:3000
```

Open <http://localhost:3000>. The database is created and seeded automatically on first start
(44 events, 5 identities, 7 alerts).

Production mode (single Express process serving the built SPA):

```bash
npm run build
npm start            # http://localhost:4000
```

Environment variables (all optional):

| Variable | Default | Effect |
| --- | --- | --- |
| `API_PORT` | `4000` | API port |
| `PORT` | `3000` | Vite dev-server port |
| `CLOUDSHIELD_DB` | `data/cloudshield.db` | Alternate database file |
| `VITE_ALLOWED_HOSTS` | — | Comma-separated extra dev hostnames (used for cloud previews) |

To restore the original dataset use **Reports → Reset demo dataset** or `POST /api/reset`.

### Project structure

```
.
├── index.html              # Vite entry
├── vite.config.js          # dev server, /api proxy
├── package.json
├── server/                 # Express API + detection engine + SQLite
├── src/
│   ├── api.js              # fetch wrapper for every endpoint
│   ├── store.jsx           # global refresh version + useApi hook
│   ├── utils.js            # formatting, severity helpers
│   ├── components/         # Layout, shared UI primitives, inline icons
│   └── pages/              # the seven application pages
├── docs/TESTING.md         # test-case document (scenarios + functional checks)
├── data/                   # SQLite file (generated, git-ignored)
└── dist/                   # production build (generated, git-ignored)
```

## 11. Demo dataset

Five identities with location baselines:

| Identity | Role | Baseline locations |
| --- | --- | --- |
| `alice.sharma` | Cloud DevOps Engineer | Mumbai, Pune |
| `rahul.verma` | Backend Developer | Bengaluru |
| `priya.nair` | Data Analyst | Kochi, Chennai |
| `root` | Root Account | Mumbai |
| `svc-backup` | Backup Service Account | Mumbai |

The 44 seeded events span the last seven days and are replayed through `ingestEvent()`, so the
seven alerts are genuine rule matches, not hand-written rows. Two of them are marked `RESOLVED`
to show a queue that an analyst has already worked. Baseline state:

```
events 44 · normal 37 · suspicious 7 · alerts 7 · open 5 · resolved 2 · critical (HIGH) open 3
HIGH 3 (3 open) · MEDIUM 2 (1 open) · LOW 2 (1 open)
CS-R1 1 · CS-R2 1 · CS-R3 2 · CS-R4 1 · CS-R5 2
```

## 12. Testing results

All checks below were executed against the running application (API and production build).

| Area | Result |
| --- | --- |
| Statistics | 44 events = 37 normal + 7 suspicious; 7 alerts = 5 open + 2 resolved; HIGH open (3) equals "Critical alerts (HIGH)" |
| Charts | Threat distribution slices sum to 7 alerts; seven-day chart sums to 44 events and 7 flagged days |
| Detection rules | All five rules fire exactly as documented (see table in §8 and `docs/TESTING.md`) |
| Simulations | Normal login → 0 alerts; brute force → 1 HIGH CS-R1 from 6 events; public bucket → 1 HIGH CS-R2; suspicious login → 1 LOW CS-R3; unauthorised access → 1 MEDIUM CS-R5 |
| Navigation & pages | All seven routes render, sidebar and SPA deep links work |
| Search / filters / pagination | IP search, type, status, severity and flagged filters return expected counts; pagination clamps page size to 50 and reports the correct page count |
| Alert resolution | Resolve and reopen round-trip persists; unknown alert → 404; invalid status → 400 |
| Persistence & reset | Data survives an API restart; `POST /api/reset` restores the 44-event seed |
| Production build | `npm run build` succeeds and Express serves `dist/` (including SPA fallback) |
| Console | Browser console clean — no errors while exercising the pages |
| Credentials | No passwords, keys or tokens in source; no `.env`; only simulated strings such as "Invalid password" |

Detailed test cases, with expected and actual results, are in [`docs/TESTING.md`](docs/TESTING.md).

## 13. Limitations

- **Simulated data only.** No cloud provider integration, SDK or credential exists; events are
  generated by the seeder and the simulation centre.
- **Rule-based, not adaptive.** There is no machine-learning model and no behavioural baselining
  beyond the static per-user location list, so novel attack patterns are not learned.
- **Deterministic dataset.** Because the events are synthetic there is no real-world noise, so
  the project cannot report false-positive rates from production traffic.
- **Single-node SQLite.** Synchronous writes and a single file suit a demo; they are not a
  streaming multi-tenant ingest path.
- **No authentication or RBAC.** Every visitor sees the full console; there is no analyst login,
  audit trail of analyst actions or tenant separation.
- **No hardening.** No TLS, encryption at rest, rate limiting or SIEM forwarding.
- **Brute-force counting is per username or IP**, which can merge unrelated actors that share a
  NAT address.

## 14. Future scope

1. Ingest real audit logs (CloudTrail / GCP audit logs) through a pluggable adapter behind the
   existing `ingestEvent()` boundary.
2. Add correlation rules (multiple low-severity signals escalating to one incident) and a risk
   score per identity.
3. Introduce analyst authentication, role-based views and an immutable audit trail of triage
   actions.
4. Replace static baselines with statistical anomaly detection (time-of-day, device, ASN).
5. Stream ingestion via a queue and move to PostgreSQL for concurrent writers.
6. Add alert notification channels (email/webhook) and suppression windows.
7. Add automated tests around `detect()` and the query layer, and expose metrics for
   mean-time-to-detect.

## 15. Academic integrity note

This project demonstrates a detection methodology; it does not claim to be a production SIEM and
does not connect to any cloud account. Its value lies in making the full monitoring workflow —
ingestion, deterministic detection, severity triage, analyst response and reporting — visible and
verifiable, using only free, local components.
