# Krikbuzz Live

Krikbuzz Live is a production-style live cricket scoring, prediction, chat and AI assistant platform. It combines a Next.js frontend, two Express API replicas, PostgreSQL, Redis, BullMQ AI workers, a continuous simulator, Web Push, PWA offline support and voice Ask the Match.

## Live application

- Public HTTPS URL: https://students-launches-accordance-matched.trycloudflare.com
- WebSocket endpoint: wss://students-launches-accordance-matched.trycloudflare.com/ws?matchId=demo&since=<seq>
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
Simulator -> API -> Redis pub/sub -> WebSocket clients
```

Key design points:

- Same-origin production topology: Nginx serves the frontend and proxies `/api` and `/ws`.
- WebSocket connections are balanced across `api-1` and `api-2`.
- Live balls are published after the database transaction commits.
- Reconnect uses `since=<lastSeq>` and ordered replay from PostgreSQL.
- AI work runs in BullMQ workers and never blocks live ball delivery.

## Technology stack

- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS, Zustand, TanStack Query
- API: Express, TypeScript, Prisma, Zod, BullMQ
- Database: PostgreSQL
- Cache/queues/realtime: Redis
- AI: configurable provider/model, default Gemini `gemini-3.5-flash-lite`
- Infrastructure: Docker Compose, Nginx, Cloudflare quick tunnel for the public URL
- Tests: Vitest, Playwright, custom WebSocket load scripts

## Local setup

```bash
cp .env.example .env  # or edit the existing .env
pnpm install
pnpm --filter @krikbuzz/database prisma migrate deploy
pnpm dev
```

Local services:

- Web: http://localhost:3000
- API through Nginx: http://localhost:4000
- Direct API replicas: http://localhost:4001 and http://localhost:4002 (if exposed)

## Docker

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

WebSocket messages include `synced`, `ball`, `commentary.created`, `innings.summary`, `chat.message` and `prediction.*`.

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

Stored AI summaries that failed this validation were regenerated as deterministic fallback summaries. Unsupported questions and prompt-injection attempts are refused or answered only from the retrieved facts.

## Prediction scoring

- Predictions lock at the configured ball/over boundary.
- Only the prediction owner can change their own prediction before lock.
- Scoring and leaderboard updates are server-side.
- Race conditions are handled with database transactions and row-level checks.

## Testing commands

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm build
pnpm test:e2e
node tests/load/ws-distributed.cjs 50 8000
```

## Measured performance

Distributed WebSocket test through the public URL:

- 50 clients: connected 50/50, 0 missing, 0 duplicates, 0 out-of-order deliveries, maximum delivery latency 374 ms.
- 100 clients: 100/100 coverage, p95 2133 ms through the public tunnel.
- 250 clients: 200/250 coverage through the public tunnel; local Nginx capacity is higher.

Local Nginx results from the earlier verification:

- 50/100/250/500 clients all had 0 missing, duplicate or out-of-order deliveries.
- Maximum delivery latency: 6 ms (50), 10 ms (100), 26 ms (250), 50 ms (500).

## Deployment

- Public URL: https://students-launches-accordance-matched.trycloudflare.com
- TLS termination: Cloudflare quick tunnel in front of local Docker Nginx
- Nginx proxies `/`, `/api` and `/ws` on the same origin
- PostgreSQL and Redis use named Docker volumes
- API has two replicas with health checks
- Admin password is rotated away from the default and demo credentials are hidden

## Known limitations

- The public URL uses a Cloudflare quick tunnel; it is suitable for evaluation but not a permanent production domain.
- The configured Gemini free tier allows 500 requests/day. Sustainable every-ball AI commentary needs a paid provider tier or self-hosted model.
- Real microphone speech and audible answer playback were verified at the browser API level; physical microphone hardware and speaker playback were not tested in this environment.
- OS-level notification click opening a new tab was verified through the service worker handler; a physical click on an OS notification was not automated.
