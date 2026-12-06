# CloudShield — Test Case Document

**Scope:** the five simulation scenarios plus the functional checks required for the academic
submission (statistics, charts, pages, API, search/filter/pagination, alert resolution,
persistence/reset, production build).

**Environment:** Node.js 24, SQLite via `node:sqlite`, API on `:4000`, Vite dev server on `:3000`,
production bundle in `dist/`. Baseline dataset: 44 events / 7 alerts, restored with
`POST /api/reset` before the scenario tests.

**How results were measured:** each scenario was executed with
`POST /api/simulations/run {"scenario":"<KEY>"}`. The response reports
`eventsCreated`, `alertsRaised`, `highestSeverity`, `rulesTriggered` and the created alerts; the
event count was compared before and after with `GET /api/stats`. The UI result panel reads the
same response, so the API figures are what the demonstration displays.

---

## 1. Simulation scenario tests

### TC-01 — Normal login (`NORMAL_LOGIN`)

| Item | Detail |
| --- | --- |
| Precondition | Seeded dataset, baseline alert count 7 |
| Input | Alice Sharma (`alice.sharma`, `203.0.113.24`, Mumbai, IN) console sign-in with MFA from a known device |
| Expected events | 1 |
| Expected alerts | 0 — identity, IP and location all inside the baseline |
| Expected severity | none |
| **Actual events** | **1** |
| **Actual alerts** | **0** (`alertsRaised: 0`, `highestSeverity: null`) |
| **Actual rules triggered** | none |
| Status | **PASS** |

### TC-02 — Brute-force login attempt (`BRUTE_FORCE`)

| Item | Detail |
| --- | --- |
| Precondition | Seeded dataset |
| Input | Six failed `LOGIN` events for `admin` from `45.155.205.233` ("Unknown (Tor exit node)") inside five seconds |
| Expected events | 6 |
| Expected alerts | 1 — CS-R1 fires on the 5th failure; the 6th falls inside the same open alert window |
| Expected severity | HIGH |
| **Actual events** | **6** |
| **Actual alerts** | **1** — `ALT-0008`, rule `CS-R1`, severity `HIGH`, status `OPEN` |
| **Actual description** | "5 failed login attempts were recorded for \"admin\" from 45.155.205.233 inside a 10 minute window …" |
| **Actual rules triggered** | `CS-R1 Repeated failed logins (brute force)` |
| Status | **PASS** |

> The alert is raised exactly once because CS-R1 requires `failedLoginsInWindow >= 5` **and** no
> open brute-force alert for the same IP inside the window — the documented de-duplication.

### TC-03 — Public storage bucket exposure (`PUBLIC_BUCKET`)

| Item | Detail |
| --- | --- |
| Precondition | Seeded dataset |
| Input | `alice.sharma` applies `PutBucketAcl (public-read)` to `s3://cloudshield-marketing-assets`, status `SUCCESS`, `public_resource = 1` |
| Expected events | 1 |
| Expected alerts | 1 — CS-R2 |
| Expected severity | HIGH |
| **Actual events** | **1** |
| **Actual alerts** | **1** — `ALT-0009`, rule `CS-R2`, severity `HIGH`, status `OPEN` |
| **Actual rules triggered** | `CS-R2 Public cloud storage exposure` |
| Extra verification | Event detail shows "Public resource: Yes — internet readable" |
| Status | **PASS** |

### TC-04 — Suspicious login (`SUSPICIOUS_LOGIN`)

| Item | Detail |
| --- | --- |
| Precondition | Seeded dataset; `priya.nair` baseline is Kochi and Chennai |
| Input | Successful console sign-in for `priya.nair` from Lagos, NG (`103.94.17.66`) on an unrecognised device |
| Expected events | 1 |
| Expected alerts | 1 — CS-R3, because Lagos is outside the baseline |
| Expected severity | LOW |
| **Actual events** | **1** |
| **Actual alerts** | **1** — `ALT-0010`, rule `CS-R3`, severity `LOW`, status `OPEN` |
| **Actual rules triggered** | `CS-R3 Unusual geographical login` |
| Status | **PASS** |

### TC-05 — Unauthorised access (`UNAUTHORISED_ACCESS`)

| Item | Detail |
| --- | --- |
| Precondition | Seeded dataset |
| Input | `rahul.verma` attempts `DeleteObject` on `s3://cloudshield-finance/q3-payroll.xlsx`; authorisation returns `DENIED` |
| Expected events | 1 |
| Expected alerts | 1 — CS-R5 |
| Expected severity | MEDIUM |
| **Actual events** | **1** |
| **Actual alerts** | **1** — `ALT-0011`, rule `CS-R5`, severity `MEDIUM`, status `OPEN` |
| **Actual rules triggered** | `CS-R5 Unauthorised resource access` |
| Status | **PASS** |

### Scenario summary (measured in one continuous run)

| Scenario | Events created | Alerts raised | Rule | Severity | Alert ID | Result |
| --- | --- | --- | --- | --- | --- | --- |
| `NORMAL_LOGIN` | 1 | 0 | — | — | — | PASS |
| `BRUTE_FORCE` | 6 | 1 | CS-R1 | HIGH | ALT-0008 | PASS |
| `PUBLIC_BUCKET` | 1 | 1 | CS-R2 | HIGH | ALT-0009 | PASS |
| `SUSPICIOUS_LOGIN` | 1 | 1 | CS-R3 | LOW | ALT-0010 | PASS |
| `UNAUTHORISED_ACCESS` | 1 | 1 | CS-R5 | MEDIUM | ALT-0011 | PASS |

Cumulative effect after all five runs: 44 → 54 events, 7 → 11 alerts, open alerts 5 → 9,
HIGH open 3 → 5. `POST /api/reset` then restored 44 events / 7 alerts. This confirms that a
simulation updates the dashboard and alert queue immediately (requirement 3 of the brief).

Note: CS-R4 (root administrator access) is not one of the five clickable simulations; it is
exercised by the seeded root sign-in. See TC-11.

---

## 2. Dashboard tests

### TC-06 — Statistics accuracy

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Total events | 44 | 44 | PASS |
| Normal activities | 44 − 7 = 37 | 37 | PASS |
| Suspicious activities (events with ≥1 alert) | 7 | 7 | PASS |
| Total alerts | 7 | 7 | PASS |
| Open / resolved alerts | 5 / 2 | 5 / 2 | PASS |
| "Critical alerts (HIGH)" | open HIGH alerts = 3 | 3 | PASS |
| Consistency with severity breakdown | HIGH open 3 = critical alerts 3 | equal | PASS |

Direct database cross-check: 44 events (`SUCCESS` 33, `FAILED` 9, `DENIED` 2), all
`is_simulated = 1`; 7 alerts across 7 distinct events, maximum one alert per event; 0 orphan
alerts; two alerts `RESOLVED` (one LOW CS-R3, one MEDIUM CS-R5).

### TC-07 — Charts and distributions

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Threat distribution slices | sum to total alerts (7) | 1 + 1 + 2 + 1 + 2 = 7 | PASS |
| Seven-day area chart | sum to total events (44) | 8+7+4+3+6+12+4 = 44 | PASS |
| Flagged series | sum to suspicious events (7) | 0+0+2+2+2+1+0 = 7 | PASS |
| Event-type bars | sum to total events | 25+7+7+3+2 = 44 | PASS |
| Chart window | every seeded event inside the 7 days | earliest event 2026-11-30, latest 2026-12-06 | PASS |

> The oldest seed block was corrected during this audit: it previously sat ~6.8 days back, so
> eight events fell outside the seven-day window and the chart summed to 36. It now sits at
> ~5.8 days, consistently inside the window at any time of day.

### TC-08 — Severity breakdown

| Severity | Total | Open | Resolved | Result |
| --- | --- | --- | --- | --- |
| HIGH | 3 | 3 | 0 | PASS |
| MEDIUM | 2 | 1 | 1 | PASS |
| LOW | 2 | 1 | 1 | PASS |

---

## 3. Detection-engine tests

### TC-09 — Rule catalogue and thresholds

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Rules exposed by `/api/rules` | 5 (CS-R1…CS-R5) | 5 | PASS |
| Thresholds returned | `{failedLogins: 5, windowMinutes: 10}` | same | PASS |
| Severity mapping | R1 HIGH, R2 HIGH, R3 LOW, R4 HIGH, R5 MEDIUM | same | PASS |
| Each rule documented in UI | condition, severity, response playbook | present on `/detection` and `/about` | PASS |

### TC-10 — One alert per rule per event

Re-running detection over an already-flagged event cannot duplicate alerts: the unique index
`(event_id, rule_id)` rejects a second insert and `createAlert()` returns `null` instead of
throwing. Verified by the maximum-alerts-per-event query (1) across the 44-event seed.

### TC-11 — Root access rule (CS-R4)

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Seeded `root` console sign-in | CS-R4 HIGH alert | `ALT-0003` HIGH, OPEN | PASS |
| Trigger statistics | CS-R4 shows 1 trigger | 1 total / 1 open | PASS |

---

## 4. Functional and integration tests

### TC-12 — Pages and navigation

| Route | Page renders | Result |
| --- | --- | --- |
| `/` | Dashboard with 4 KPI cards, 2 charts, severity list, feeds | PASS |
| `/events` | Event table with filters and pagination | PASS |
| `/detection` | 5 rule cards, severity policy, context notes | PASS |
| `/alerts` | 4 summary tiles and alert cards | PASS |
| `/simulation` | 5 scenario cards and result panel | PASS |
| `/reports` | Narrative, tables, top IPs, reset, 60-event history | PASS |
| `/about` | 7 information cards | PASS |
| Unknown route | "Page not found" card | PASS |

Sidebar highlights the active route; mobile drawer opens and closes; deep links work through the
SPA fallback in production.

### TC-13 — Search, filters and pagination

Measured after the five simulations (54 events) unless stated.

| Case | Query | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| Search by IP | `search=203.0.113.45` | brute-force events | 6 | PASS |
| Filter by type | `type=LOGIN` | login events | 33 | PASS |
| Filter by status | `status=FAILED` | failed attempts | 15 | PASS |
| Flagged only | `signal=suspicious` | events with alerts | 11 | PASS |
| Unflagged only | `signal=clean` | rest of the events | 43 | PASS |
| Severity filter | `severity=HIGH` | events with a HIGH alert | 5 | PASS |
| Pagination | `page=2&pageSize=10` | page 2 of 6, 10 rows | page 2 / 6 pages, 10 rows | PASS |
| Page-size clamp | `pageSize=999` | clamped | 50 | PASS |
| Alert severity filter | `/alerts?severity=HIGH` | 5 HIGH alerts | ALT-0009, 0008, 0007, 0003, 0002 | PASS |
| Alert search | `/alerts?search=brute` | brute-force alerts | ALT-0008, ALT-0007 | PASS |

### TC-14 — Alert resolution workflow

| Step | Expected | Actual | Result |
| --- | --- | --- | --- |
| Resolve an open alert | `200`, status `RESOLVED`, `resolved_at` set | 200 / RESOLVED / timestamp present | PASS |
| Reopen the same alert | `200`, status `OPEN`, `resolved_at` cleared | 200 / OPEN / null | PASS |
| Unknown alert id | `404` | 404 | PASS |
| Invalid status value | `400` | 400 | PASS |
| Dashboard after resolving | open count decreases, resolved increases | reflected after refresh | PASS |

### TC-15 — Persistence and reset

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Data survives API restart | same counts after restart | 44 events / 7 alerts unchanged | PASS |
| `POST /api/reset` | reseed to baseline | `{ok:true, events:44}` | PASS |
| Reset restores alert queue | 5 open / 2 resolved, HIGH open 3 | identical | PASS |
| Reset clears analyst decisions | previously resolved alert reopened | confirmed | PASS |

### TC-16 — API robustness

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| `GET /api/health` | `{status:"ok", mode:"simulation"}` | same, with event count | PASS |
| Unknown API route | `404` JSON | 404 | PASS |
| Unknown simulation key | `400` JSON error | 400 | PASS |
| Invalid alert status | `400` JSON error | 400 | PASS |
| Malformed alert body | no state change | validated before update | PASS |

### TC-17 — Production build

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| `npm run build` | exits 0, emits `dist/` | exits 0, `dist/index.html` + hashed JS/CSS | PASS |
| `npm start` serves the SPA | 200 `text/html` at `/` | 200 `text/html` | PASS |
| SPA deep link in production | `/about` returns the app shell | 200 `text/html` | PASS |
| `node --check` on every server module | no syntax errors | 8/8 OK | PASS |

### TC-18 — Simulation-data labelling and integrity

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| `events.is_simulated` | 1 for every row | 44/44 = 1 | PASS |
| UI labels | "SIMULATED DATA" chip in top bar, disclaimer on data pages, "Synthetic / simulated" in event details | present | PASS |
| Cloud integration claims | none | no SDK, no external API, disclaimer on dashboard, about and reports | PASS |
| Secrets in repository | none | no `.env`, no keys; only simulated strings like "Invalid password" | PASS |

---

## 5. Result summary

| Group | Cases | Passed | Failed |
| --- | --- | --- | --- |
| Simulations | 5 | 5 | 0 |
| Dashboard | 3 | 3 | 0 |
| Detection engine | 3 | 3 | 0 |
| Functional / integration | 7 | 7 | 0 |
| **Total** | **18** | **18** | **0** |

No test required a change to detection logic, the database schema or the UI design. Two genuine
defects were corrected during the audit and are covered above: the seven-day chart window
(TC-07) and the HTTP status for an invalid alert status (TC-14/TC-16).

**Not covered:** automated unit tests (the project ships no test runner), cross-browser testing
beyond Chromium, and load/performance testing. These are listed as limitations in the README.
