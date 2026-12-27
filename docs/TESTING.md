# Verification ledger

## Reproducible baseline

[GitHub Actions run 52112104643](https://github.com/sumitchopkar2005/Krikbuzz/actions/runs/52112104643) checked out `86dffb3` on Ubuntu with Node 22, PostgreSQL 16 and Redis 7. Both jobs succeeded on 27 December 2026. This is the application baseline before documentation consolidation. [Latest workflow](https://github.com/sumitchopkar2005/Krikbuzz/actions/workflows/ci.yml)

| Check | Expected | Observed |
|---|---|---|
| Package build, TypeScript and production build | Clean dependency order and successful exits | Passed for packages, API, simulator, worker and Next |
| Lint | No errors | 0 errors, 88 warnings |
| Vitest | Unit, contract and integration suites complete | 108 passed across 10 files |
| Chromium | One browser worker, all account, match, offline, admin and responsive flows | 33 passed in 1.4 minutes |
| [Rate regression](../tests/e2e/check-limits.mjs) | Limit guest traffic, preserve login, reject wrong origin and rotate a valid session | Passed after Playwright |
| Dependency audit, separate Windows check | No known production advisories | **Failed** with one high severity [finding](SECURITY.md) |

A separate Windows checkout based on `dd98808` with the CI changes applied used pnpm 10, native Node 22 processes and isolated Docker storage. The final runs passed 108 Vitest checks and 33 browser tests in 3.4 minutes for the browser suite. These duplicate runs are not additional tests.

[Earlier failed run](https://github.com/sumitchopkar2005/Krikbuzz/actions/runs/52101706504) at `a9b7e89` stopped typechecking because shared declarations were missing. Four Chromium traces showed HTTP 429 on guest refresh and login. CI now builds shared packages first. Password, guest and credentialed refresh budgets are independent. A split-port API test now addresses the actual API. The browser helper verifies HTTP 200 and cookie attributes before checking the account menu.

## Run the suites

Install dependencies from the root as described in [deployment](DEPLOYMENT.md). Provision a separate empty database named `krikbuzz_test`. Set `TEST_DATABASE_URL` explicitly. [Global setup](../tests/setup/global-setup.ts) migrates and resets fixtures. It can delete data. Never run against a public or shared database.

```sh
pnpm install --frozen-lockfile
pnpm build:packages
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm audit --prod
```

| Focused command | Coverage |
|---|---|
| `pnpm test:unit` | [Engine, extras, strike, wickets, transitions, summary grounding, push and service worker](../tests/unit) |
| `pnpm test:integration` | [Authentication, roles, rollback, idempotency, concurrent prediction boundaries, chat, refusal and replay](../tests/integration) |
| `pnpm test:contract` | [Response shape, status codes and route compatibility](../tests/contract) |
| `pnpm test:e2e` | [Playwright UI and operations](../tests/e2e) |

For browser tests use a disposable seeded application, not the Vitest reset database. Follow the [workflow](../.github/workflows/ci.yml) for exact environment and startup ordering. For a local gateway set `E2E_BASE_URL=http://localhost:4000` and align the API origin. Export `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_FAN_EMAIL` and `E2E_FAN_PASSWORD` matching the seed. A root .env alone does not populate every test runner. Start database, Redis, API, worker, simulator and web. Check readiness and a new delivery.

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

This suite creates records and refreshes screenshots. Run it in a clean test copy. Review `playwright-report/` and failure traces in `test-results/` locally. They may contain credentials. The standalone limiter probe assumes default disposable CI credentials and intentionally fills one bucket. Keep it isolated.

## Public smoke test

On 27 December 2026 after pushing `86dffb3`, one Chromium session and HTTP probes checked the following public surfaces. Host build IDs were not independently established. No public load or admin mutation was attempted.

| Target | Observation |
|---|---|
| [Home](https://krikbuzz-live-delta-bice.vercel.app/), [live demo](https://krikbuzz-live-delta-bice.vercel.app/matches/demo), [admin](https://krikbuzz-live-delta-bice.vercel.app/admin) | Home and match returned 200. Guest admin navigation led to login with the return path. |
| [API root](https://krikbuzz-api-2dsv.onrender.com), [health](https://krikbuzz-api-2dsv.onrender.com/api/health), [ready](https://krikbuzz-api-2dsv.onrender.com/api/ready) | Root 404 by design. Both probes 200, database and Redis available. |
| [Matches](https://krikbuzz-api-2dsv.onrender.com/api/matches), [detail](https://krikbuzz-api-2dsv.onrender.com/api/matches/demo), [balls](https://krikbuzz-api-2dsv.onrender.com/api/matches/demo/balls?since=0), [rank](https://krikbuzz-api-2dsv.onrender.com/api/matches/demo/leaderboard) | HTTP 200 with matches, detail, balls and entries respectively. |
| WSS from the actual frontend origin | Cursor zero replay began at sequence 1. New ball and commentary events reached 1251. The visible score moved from 37/0 to 42/0. No loss or latency inference from this spot check. |
| Fan authentication | One authorized QA registration returned 201, login returned 200, profile reload rotated the session with 200. Sign-out returned protected navigation to login. Guest refresh gave the expected 401. The test fan remains registered. |

## Operational evidence

The following isolated runs were recorded in `dd98808`. Exact build hashes were not captured for each experiment. They are independent of the public checks.

- [Two replicas and restart](testing/distributed-load-test-report.md) tested 50 through 500 clients. After API restart one client recovered 536–539 from cursor 535. A Redis pause initially stretched delivery spacing to 5,713 ms. After bounded publishing, sequences 477–484 continued at 2,493–2,507 ms and the outbox drained. See [all latency rows](SCALABILITY.md).
- In the [archived QA report](testing/ARCHIVE.md), two API processes accepted five of eight concurrent chat sends and rejected three with 429. A later message succeeded and abuse returned 422.
- [Provider probe](testing/ai-verification-report.md) separates recorded-data refusals, moderation, summary validation and fallback commentary. [Device evidence](testing/bonus-verification-report.md) covers offline reload and reconnect, push registration timeout and simulated microphone denial.
- Responsive tests cover 320, 375, 768, 1024 and 1440 pixels. Role and label selectors, keyboard-accessible controls and overflow checks provide partial evidence. Full keyboard, screen-reader and contrast audits remain open.

[Historical report inventory](testing/ARCHIVE.md) preserves earlier measurements and failed checks without adding them to the current totals.
