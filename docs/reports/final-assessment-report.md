# Krikbuzz Live assessment ? 27 December 2026

**Decision: local assessment candidate. Public acceptance remains open.** The base was commit a9b7e89. The initial working directory disappeared during handover. The clean original checkout identified by the running Docker Compose project was cloned back into the requested workspace. Its private environment was excluded. The original demonstration was left running. QA used separate containers and test data. Obtain the delivered revision with git rev-parse --short HEAD or the archive filename.

## Product and implementation

The repository has 25 Next.js page routes, 66 HTTP operations across 60 OpenAPI paths, one WebSocket route and 29 Prisma models. Counts exclude framework internals, static assets and the Swagger UI. Some supplementary OpenAPI response shapes are generic. See the [traceability matrix](final-requirements-matrix.md) for feature-by-feature status.

- Live stream changes include ordered cursor checks, disconnect handling, bounded replay buffering, client gap reconnect, score envelope mapping, distributed replica samples and a test harness with independent replay history.
- The simulator uses a bounded Redis publish wait. Delivery and prediction flows use a common PostgreSQL lock. Settlement and cancellation now commit with delivery data. The prediction form uses the active cycle and upcoming over.
- Ask reads a repeatable snapshot, includes extras in the previous completed over, handles supported statistics without a provider and rejects unsupported wording. Summary sentences are restricted to exact approved facts. Provider attempts reserve quota atomically. Missing AI jobs can be reconciled from storage. Permanent fallback rows remain fallback.
- A real Redis limiter bug allowed the sixth message. The corrected implementation uses server time and explicitly rejects requests beyond the window. Chat restrictions are scoped. New controls cover reports, user search and moderation, fixture scheduling and cancellation, retry of failed queue jobs, replica monitoring and outbox age.
- Public page caching is restricted to scorecards. Push subscription changes check ownership and provider hosts. CORS and WebSocket origins are configured explicitly. Production Compose includes a TLS edge and isolated ports. The mobile match header stacks labels, and commentary shows its source.

## Evidence

| Gate | Observed result |
|---|---|
| Vitest | 108/108 in 10 files, including first-slot extras, 10/3/0, cancellation, duplicate settlement, reconciliation, authentication and evaluator API checks |
| Playwright | 32/32 in one Chromium run including desktop and mobile viewports. One separate disposable-fixture admin workflow passed. Three affected layout/screenshot checks passed again after final UI edits. The browser suite used a higher QA-only authentication ceiling for repeated logins. |
| Static and build | All workspace typechecks passed. ESLint reported 0 errors and 88 warnings. Production package, API, simulator, worker and Next.js builds succeeded. Production dependency audit reported no known vulnerabilities. |
| Distribution | Two test API processes accepted five of eight concurrent chat messages, rejected three with HTTP 429, allowed a later request and returned HTTP 422 for abuse. A disposable API stopped at 535 and replayed 536?539 on restart. |
| Failure recovery | The first Redis pause produced a 5.713 s interval. After bounding publication, the second pause retained sequences 477?484 with a maximum interval of 2.507 s. Readiness switched from not_ready to ready and the outbox reached zero. This checks persistence, not subsecond WebSocket service during an outage. |
| Load | 50 local clients, 75 s, 1,500/1,500 delivered, 30/30 replayed, zero loss, duplicate or ordering errors. Mean 114.6, p95 246, p99 296, max 311 ms from stored timestamp. Earlier concurrent checks failed latency. [All runs](../testing/distributed-load-test-report.md) |
| Public | The 50-client command exited 1 at initial DNS lookup with ENOTFOUND. No public client connected. No production URL is certified. |
| AI | A real Gemini probe accepted benign commentary for moderation and selected three validated highlights. Ask returned a verified top-batter line and refused a future prediction. No fresh proof of generated commentary per ball. In isolated QA the worker produced 416/416 demo fallback rows and zero genuine AI lines at sampling. [AI details](../testing/ai-verification-report.md) |
| Bonus | Offline reload, saved-data warning, online advancement, installability and simulated microphone denial passed. Chrome granted notification permission but failed to confirm a subscription within 90 s. Wicket receipt, click, physical installation and real microphone/speaker use remain open. [Hardware steps](../testing/bonus-verification-report.md) |

The initial 27/30 browser result included three authentication throttles. Those cases subsequently passed. The 32-case suite included two additional bonus checks. The separate operations case is not counted twice. Browser checks used an earlier QA API pair before the last distributed authentication change. The isolated backend tests exercised that change. This is not an all-services release certification.

## Provisional score

This is a conservative engineering estimate, not an evaluator result. Good-to-haves are considered within the published categories. Bonus is scored only as a combined category.

| Area | Estimate | Deduction and reason |
|---|---:|---|
| Authentication | 10/10 | 0, core role and session tests passed |
| Live data | 11/12 | 1, cadence varied under contention |
| Realtime | 14/20 | 6, public gate missing and inconsistent tail latency |
| Predictions | 14/15 | 1, precise simultaneous delivery race stress incomplete |
| Chat | 9/10 | 1, model-only abuse case unverified |
| AI | 10/18 | 8, coverage, finite Ask intents and provider-backed end-to-end summary gaps |
| Engineering and UX | 12/15 | 3, admin depth, lint, schema and operational gaps |
| Bonus combined | 15/30 | 15, real push, installation and speech sign-off pending |
| **Total** | **95/130** | **35** |

## Before submission

Provision an authorised always-on host and DNS name. Configure secrets, shared VAPID keys and sustainable AI quota as described in [release instructions](../RELEASE.md). Run the public test, instrument true commit timing, repeat under sustained load and test the target devices. The remaining engineering gaps are documented in the matrix. The archive is a source candidate and contains no production credentials.

[Mobile predictions](screenshots/26-mobile-predictions-dark.png) ? [Live match](screenshots/04-match-live-dark.png) ? [Monitoring](screenshots/21-admin-monitoring-dark.png) ? [Evaluator guide](../EVALUATOR_ACCESS.md)
