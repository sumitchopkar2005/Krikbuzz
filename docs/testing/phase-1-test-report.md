# Phase 1 test report

## Automated tests

- Unit: `tests/unit/cricket-engine.test.ts` — 29 passed
- Unit: `tests/unit/shared.test.ts` — 8 passed
- Integration: `tests/integration/auth.test.ts` — 19 passed
- Integration: `tests/integration/simulation.test.ts` — 11 passed
- Contract: `tests/contract/phase1-contract.test.ts` — 14 passed
- Total: 81 passed

## End-to-end (Playwright, Chromium)

- 24 tests passed, 0 failed.
- Covers auth, matches, live updates, admin, responsive layouts, screenshots.

## Load smoke test (`tests/load/smoke.mjs`)

- Delivery cadence: 13 deliveries in 30s, mean interval 2500 ms, p50 2500 ms, p95 2503 ms, max 2503 ms. 0 duplicates, 0 gaps, 0 poll errors.
- API reads: /api/matches mean 13.96 ms (p95 31.46), /api/matches/demo mean 20.05 ms (p95 41.34), scorecard mean 15.3 ms, commentary mean 19.8 ms, teams mean 6.11 ms.
- 120 concurrent reads across 4 endpoints: wall 938 ms, p95 910.77 ms, 0 failures.
- Stress burst 480 concurrent reads: wall 3110 ms, p95 2927.55 ms, 0 failures, ~154 req/s.

## Stress test (post-hardening, /api/matches/demo/balls?since=0)

- Level 50: 50 ok, 0 503, 0 server 500s. Health 200.
- Level 100: 52 ok, 0 503, 0 server 500s. Health 200.
- Level 250: 50 ok, 100 503 (controlled). Health 200.
- Level 480: 34 ok, 330 503 (controlled). Health 200.
- No server-side 500 status codes observed; health and simulator survived all levels.

## Lint / typecheck / format

- `pnpm lint`: 0 errors, 0 warnings.
- `pnpm typecheck`: passed (all packages and apps).
- `pnpm format:check`: passed.

## Screenshots

20 screenshots saved in `docs/reports/screenshots/` (01–20).

## Dependency audit

- `pnpm audit --prod`: no known vulnerabilities found.
