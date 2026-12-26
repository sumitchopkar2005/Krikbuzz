# Krikbuzz Live — Phase 1

A real-time cricket match centre built around a deterministic, ball-by-ball simulation engine. Phase 1 delivers a production-ready monorepo: a Next.js web app, an Express API, a simulator service, a PostgreSQL/Prisma data layer, Redis-backed coordination, a cricket engine, and an admin console.

## Quick start

```bash
pnpm install
cp .env.example .env
docker compose up -d --build
```

Services:

- Web: http://localhost:3000
- API: http://localhost:4000 (health: GET /api/health)
- Seeded accounts: admin@krikbuzz.test / Admin@12345, fan@krikbuzz.test / Fan@12345

## Local development (without Docker)

```bash
pnpm install
# start postgres on 55432 and redis on 6379, then:
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Useful commands

- `pnpm test` — unit + integration tests (81)
- `pnpm test:e2e` — Playwright end-to-end tests (24)
- `pnpm lint` / `pnpm typecheck` / `pnpm format:check`
- `pnpm build` — build all packages and apps
- `node tests/load/smoke.mjs` — load smoke test

## Documentation

- `docs/architecture/system-architecture.md`
- `docs/database-design.md`
- `docs/cricket-engine.md`
- `docs/api/phase-1-api-contracts.md`
- `docs/testing/phase-1-test-report.md`
- `docs/reports/phase-1-implementation-report.md`
- `docs/reports/phase-1-requirements-matrix.md`

## License

Proprietary — Phase 1 deliverable.
