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

- Delivery cadence: 12 deliveries in 30s, mean interval 2500.36 ms, p50 2499 ms, p95 2515 ms, max 2515 ms. 0 duplicates, 0 gaps, 0 poll errors.
- API reads: /api/matches mean 9.8 ms (p95 12.38), /api/matches/demo mean 20.74 ms (p95 24.93), scorecard mean 20.68 ms, commentary mean 19.06 ms, teams mean 5.77 ms.
- 120 concurrent reads across 4 endpoints: wall 517 ms, p95 487.26 ms, 0 failures.
- Stress burst of 480 concurrent requests terminated the API process (no error logged; resource exhaustion). Not a Phase 1 acceptance gate.

## Lint / typecheck / format

- `pnpm lint`: 0 errors, 0 warnings.
- `pnpm typecheck`: passed (all packages and apps).
- `pnpm format:check`: passed.

## Screenshots

20 screenshots saved in `docs/reports/screenshots/` (01–20).
