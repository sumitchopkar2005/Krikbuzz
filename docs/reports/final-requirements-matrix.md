# Assessment traceability ? 27 December 2026

Verified means the stated scope was exercised locally. Historical runs are excluded. The assessment date and revision are identified by the Git commit containing this report.

| Requirement | Classification | Evidence and boundary |
|---|---|---|
| M1 Authentication and roles | Completed and verified | Login, signup, bearer access, password validation, refresh replay and role enforcement passed locally. Admin operations rejected a fan. |
| M2 Feed and cricket model | Completed and verified locally | PostgreSQL sequence and rollback tests, history across cycles, short-match score reconciliation, extras, simulation restart and outbox tests. The corrected simulator maintained cadence through a short QA Redis pause. A stressed run previously exceeded three seconds. |
| M3 Realtime | Partially implemented | Two local replicas delivered complete test windows with independent checks. Some runs exceeded the latency threshold. Public verification is blocked. Socket write failure and slow-reader fault injection are incomplete. |
| M4 Predictions | Completed and verified locally with coverage limits | Shared transaction lock, concurrent duplicate rejection, first wide/no-ball, exact/adjacent/opposite scoring, stale cycle rejection, repeat settlement, incomplete final over cancellation and personal history. Precise interleaving of a prediction with an in-flight simulator transaction needs further stress testing. |
| M5 Fan chat | Partially implemented | Redis test across processes, abuse rejection, report, removal and restrictions. Real Gemini allowed a benign message. No-key mode uses heuristics. A model-only abusive example still needs a provider test. |
| M6 AI | Partially implemented | Repeatable-read snapshot, approved answers, refusal, model-assisted summary, queue reconciliation. Every-ball AI coverage blocked by capacity. Ask supports a finite set of question forms. |
| M7 Engineering and UX | Partially implemented | Desktop and mobile Chromium, admin and fan workflows, keyboard-labelled controls, offline and error states, 29 screenshots. No exhaustive screen-reader audit. Some secondary management workflows and schemas remain incomplete. |
| G1 Distributed fan-out | Completed and verified locally | Local Nginx and two API upstreams with Redis. QA recovery tests and latency caveats in load report. |
| G2 Three verified highlights | Partially implemented | Genuine provider selection among verified wording, direct validation passed. End-to-end provider-backed innings closure through BullMQ remains unverified. |
| B1 Web Push | Implemented but not verified end to end | Permission granted. Browser subscription timed out. Wicket receipt and OS tap not demonstrated. |
| B2 Installable offline scorecard | Implemented but not fully verified | Installability check, real offline reload, warning and online advancement passed. Manual install unverified. |
| B3 Voice | Implemented but not fully verified | Denial simulated, text answer passed. Real transcript and audible playback require hardware. |
| Public deployment | Blocked by an external dependency | Compose configuration validated. No authorised durable host or DNS mapping supplied. |
| Public 50-client gate | Blocked by an external dependency | The temporary tunnel failed DNS resolution. |

## Product inventory

| Scope | Classification | Coverage |
|---|---|---|
| Home, live/upcoming/completed fixtures, filters and search, team profile, live centre and scorecard | Completed and verified locally | Chromium navigation and score reconciliation |
| Player profile, individual statistics, partnerships, fall of wickets, run rates and charts | Implemented but not fully verified | Routes and aggregate data present. Manhattan, worm and probability displays exercised. Estimate calibration not verified. |
| Prediction history, points, streaks, accuracy and rank | Implemented but not fully verified | Server calculation and history view, settlement tests. No dedicated browser assertions on every personal statistic. |
| Chat reporting, report review, message removal, user search, match mute, global suspension and release | Implemented but not fully verified | API workflow exercised for reports, removal, search and restrictions. Browser controls rendered. |
| Profile, settings, themes, notification preferences | Implemented but not fully verified | Signup, theme and settings tested. Device subscription unresolved. |
| Admin dashboard, teams, players, simulator, health, audit logs | Implemented but not fully verified | RBAC, screenshots and administration navigation. Full destructive operations deliberately confined to disposable fixtures. |
| Fixture creation, scheduling, editing, cancellation, simulation | Partially implemented | Creation, rescheduling and cancellation tested. Manual delivery supported. No automatic start scheduler for non-demo matches or full lifecycle controls. |
| General account management | Partially implemented | Search, role display and chat controls. Account disabling and role administration not implemented. |
| Prediction settlement monitoring and leaderboard | Partially implemented | Status counts and public board available. Dedicated admin leaderboard drill-down not implemented. |
| AI, queue, worker, WebSocket, push, outbox monitoring | Partially implemented | Replica samples, outbox age, retry attempts, job identifiers and state-checked retry, push counts. No detailed failure cause UI, retention charts, full retry fault suite or verified push delivery. |
| OpenAPI and release documentation | Partially implemented | Route inventory, protected operations, request and event descriptions. Some supplemental response schemas remain generic objects. |
