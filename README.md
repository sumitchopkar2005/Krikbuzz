# Krikbuzz Live

Krikbuzz Live is a production-style live cricket scoring, prediction, chat and AI assistant platform. It combines a Next.js frontend, two Express API replicas, PostgreSQL, Redis, BullMQ AI workers, a continuous simulator, Web Push, PWA offline support and voice Ask the Match.

## Live application

The old tunnel is offline. See [deployment and verification](docs/RELEASE.md).

- API base: same origin, under `/api`
- Permanent demo match: `demo` (always available)

## Features

- Live match centre with score, balls, commentary, scorecard, stats, info and chat.
- Real-time fan-out across two API instances with ordered reconnect replay.
- Predictions with locking, scoring and leaderboard.
- Real-time chat with distributed rate limiting and AI moderation.
- AI commentary, grounded Ask the Match and three-highlight innings summaries.
- Admin dashboard, monitoring, players, teams, matches, simulator and audit logs.
- Web Push for natural wickets, installable PWA with offline scorecard and voice Ask the Match.

## Architecture

```text
Browser
  -> Nginx (same origin :80/:443)
       -> Next.js web
       -> API replica 1 / API replica 2 (least_conn)
            -> PostgreSQL
            -> Redis (pub/sub, queues, counters)
            -> BullMQ AI worker
Simulator -> PostgreSQL transaction + outbox -> Redis pub/sub -> WebSocket clients
```

Key design points:

- Same-origin production topology: Nginx serves the frontend and proxies `/api` and `/ws`.
- WebSocket connections are balanced across `api-1` and `api-2`.
- Live balls are published after the database transaction commits.
- Reconnect uses `since=<lastSeq>` and ordered replay from PostgreSQL.
- Commentary and summary work runs in BullMQ workers after delivery commit.

## Technology stack

- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS, Zustand, TanStack Query
- API: Express, TypeScript, Prisma, Zod, BullMQ
- Database: PostgreSQL
- Cache/queues/realtime: Redis
- AI: configurable provider/model, set your provider and authorised model explicitly
- Infrastructure: Docker Compose, Nginx, Caddy for HTTPS
- Tests: Vitest, Playwright, custom WebSocket load scripts

## Local setup

```bash
cp .env.example .env  # or edit the existing .env
pnpm install
docker compose up -d postgres redis
pnpm build:packages
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Local services:

- Web: http://localhost:3000
- API through Nginx: http://localhost:4000
- Direct API replicas: http://localhost:4001 and http://localhost:4002 (if exposed)

## Docker

Use WEB_ORIGIN=http://localhost:4000, NEXT_PUBLIC_API_URL= and NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=false for gateway builds. Set unique credentials before first seed.

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:4000/api/health
curl http://localhost:4000/api/ready
```

The `demo` match is seeded and preserved across restarts.

## Environment variables

Important variables:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_SECRET` | JWT signing secret |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Seeded administrator |
| `SEED_FAN_EMAIL` / `SEED_FAN_PASSWORD` | Seeded fan account |
| `WEB_ORIGIN` | Trusted web origin for cookie auth |
| `NEXT_PUBLIC_API_URL` | Empty for same-origin production |
| `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS` | Show demo credentials on login |
| `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL`, `AI_API_KEY` | AI provider configuration |
| `AI_DAILY_*_BUDGET` | Feature-specific daily AI budgets |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push keys |

## API and WebSocket

- Health: `GET /api/health`
- Readiness: `GET /api/ready`
- AI status: `GET /api/ai/status`
- Match centre: `/api/matches/:publicId`
- WebSocket: `/ws?matchId=demo&since=<seq>`

WebSocket messages include `synced`, `ball`, `commentary.created`, `innings.summary`, `chat` and `leaderboard.updated`.

## AI grounding

AI summaries use only verified innings facts:

- team, score, overs, run rate
- top scorer and runs
- best bowler and figures

The semantic validator rejects:

- team-only statistics such as fours, sixes, boundaries or extras
- numbers not present in the facts
- score fractions that do not match the supplied score or bowler figures
- batting figures attributed to the bowler, or bowling figures attributed to the batter
- run rates that differ from the fact

Ask accepts supported questions and selects complete verified sentences. Summary lines must match the supplied team, batter and bowler choices.

## Prediction scoring

- The first delivery locks the over, including a wide or no-ball. A fan gets one pick per cycle, innings and over.
- Exact, adjacent and opposite buckets earn 10, 3 and 0 points respectively. Incomplete overs are cancelled.

## Verification

Run pnpm test with TEST_DATABASE_URL pointing at a disposable database. Its tables are cleared.
Run pnpm typecheck, pnpm lint, pnpm build and pnpm audit --prod.
Set E2E_BASE_URL and E2E_ADMIN_PASSWORD / E2E_FAN_PASSWORD for pnpm test:e2e.
Use BASE_URL=https://your-host node tests/load/ws-distributed.cjs 50 60000 from a clock-synchronised client.

See the [current evidence and limitations](docs/reports/final-assessment-report.md), [deployment guide](docs/RELEASE.md), [database design](docs/database-design.md) and [architecture](docs/architecture/system-architecture.md).

## Screenshots

![Match centre](docs/reports/screenshots/04-match-live-dark.png)
![Mobile predictions](docs/reports/screenshots/26-mobile-predictions-dark.png)
