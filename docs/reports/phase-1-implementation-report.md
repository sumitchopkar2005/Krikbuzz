> Historical record. For current status see the [latest assessment](final-assessment-report.md).

# Phase 1 implementation report

## Implemented features

- Monorepo: Next.js web, Express API, simulator, Prisma/PostgreSQL, Redis, cricket engine, admin console.
- Authentication with JWT + httpOnly refresh cookie, rotation, reuse detection.
- Live match centre: score, commentary, scorecard, stats, info.
- Deterministic ball-by-ball simulation with cycle preservation.
- Admin console: teams, players, matches, simulator controls, audit logs, system health.
- Outbox events, snapshots, partnerships, events.
- Docker Compose deployment with migrate+seed job.
- CI workflow (lint, typecheck, build, test, e2e).
- Load smoke test and 20 screenshots.

## Measured results

- 81 automated tests passed (unit, integration, contract).
- 24 Playwright E2E tests passed.
- Delivery cadence ~2.5s, p95 2515 ms.
- API read latency p95 under 30 ms for single requests.
- 120 concurrent reads: p95 487 ms (post-hardening 911 ms), 0 failures.
- Stress (post-hardening): 50/100 levels complete with 0 server 500s; 250/480 levels return controlled 503s; health and simulator survive.

## Security verification

- Helmet security headers enabled.
- CORS restricted to configured web origin.
- Rate limiting on auth endpoints (verified: 429 observed under load).
- RBAC on admin routes (server-side enforced).
- Idempotency on simulate endpoint.
- `.env` gitignored; `.env.example` committed.
- Dependency audit: no known vulnerabilities (postcss 8.5.35, zod 4.6.7, effect 3.22.6).

## Hardening pass (post-Phase-1)

### Dependency vulnerabilities resolved
- Zod 3.24.1 -> 4.6.7 (GHSA-mrhx-c7xc-m3w5); `@hookform/resolvers` 3.10.0 -> 5.9.2.
- PostCSS forced to 8.5.35 via pnpm-workspace overrides (GHSA-qx2v-qp2m-jg93).
- effect 3.21.0 -> 3.22.6 (GHSA-7589-6fvf-x4pw) via override.

### API resource exhaustion
- Added concurrency guard (`apps/api/src/middleware/concurrency.ts`): caps in-flight requests (default 150), returns 503 + Retry-After when exceeded; health/readiness bypass the guard.
- Server timeouts: 30s request, 10s headers, 5s keep-alive.
- Prisma connection pool tuned (connection_limit 20, pool_timeout 30s) in `packages/database/src/client.ts`.
- Prisma P2024 (pool timeout) mapped to 503 in error handler instead of 500.

### UI audit
- Reviewed `01-home-dark.png` and `04-match-live-dark.png`: professional dark theme, no obvious defects.
- Theme toggle uses Radix `onSelect`; stored theme applied only on first restore.

### Verification
- Lint: 0 errors. Typecheck: 0 errors (all packages/apps).
- Unit/integration/contract: 81 passed.
- Playwright E2E: 24 passed.
- Load smoke: passed (cadence 2500 ms p95 2503 ms, 0 duplicates/gaps, 120 concurrent reads 0 failures).
- Audit: no known vulnerabilities.

## Remaining limitations

- Web uses `next start` (no standalone output) in Docker.
- Full-history `balls?since=0` fetch is large (~5.6 MB); controlled 503s protect the API but extreme concurrency still stresses serialization.
- No Phase 2 features (websockets, push, multi-match, etc.).
- Docker web image rebuild blocked by network (DNS) during this pass; local build passes.
