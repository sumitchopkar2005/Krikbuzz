# Deployment runbook

[Frontend](https://krikbuzz-live-delta-bice.vercel.app/) · [Backend readiness](https://krikbuzz-api-2dsv.onrender.com/api/ready) · [Operations checks](TESTING.md)

## Local Docker Compose

Use Docker Desktop with Linux containers, or Docker Engine with Compose v2 on Linux. Enable virtualization and start the daemon. The optional production overlay needs Compose 2.24.4 or newer for reset directives. Check `docker version` and `docker compose version`. Host Node is optional for Docker.

1. Clone the repository and copy [.env.example](../.env.example) to a private `.env` at the root. On Windows use `Copy-Item .env.example .env`. Replace the example credentials before initializing storage. Use URL-safe database secrets for Compose interpolation. Match host database URLs to them.
2. For the Nginx gateway set `WEB_ORIGIN=http://localhost:4000`, `NEXT_PUBLIC_API_URL=` and `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=false`. Use a shared VAPID pair for push across replicas. Leave provider keys empty for deterministic development.
3. Run from the repository root.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps -a
docker compose logs migrate
docker compose logs --tail=60 api-1 api-2 nginx web worker simulator
curl http://localhost:4000/api/health
curl http://localhost:4000/api/ready
```

[Compose](../docker-compose.yml) publishes the gateway on 4000, Next on 3000 and loopback database and cache on 5432 and 6379. The migration container runs `pnpm db:migrate && pnpm --filter @krikbuzz/database run seed:prod` and should exit 0. Confirm two healthy APIs and ongoing deliveries. Sign in at [the gateway](http://localhost:4000/login) with your configured seed credentials. Changing the environment later does not rotate an existing account.

Use `docker compose restart simulator` for a single daemon. `docker compose down` preserves named PostgreSQL and Redis volumes. `docker compose up -d` reuses them. Avoid volume deletion. Back up data and signing keys before upgrades, especially when migrating older anonymous volumes. Redis uses AOF. Verify restore on a separate host.

## Native development

Use Node 22 and pnpm with the committed lockfile. CI pins pnpm 12.30.1. The Windows check used 10.34.10. Use separate host URLs for PostgreSQL and Redis. For separate frontend and API ports set `WEB_ORIGIN=http://localhost:3000` and `NEXT_PUBLIC_API_URL=http://localhost:4000`. Stop any gateway using those ports. Install dev dependencies for builds.

```sh
docker compose up -d postgres redis
pnpm install --frozen-lockfile
pnpm build:packages
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Installation generates Prisma Client. The root dev script launches all four apps. Do not point test reset commands at the seeded demo.

## Configuration map

| Variables | When and where | Example or default |
|---|---|---|
| NODE_ENV, LOG_LEVEL | Runtime | production, info |
| HOST, API_PORT, PORT, WEB_PORT | Listener or mapped ports | 127.0.0.1 locally, 4000 and 3000. Render assigns PORT |
| POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, POSTGRES_PORT | Compose storage | unique credentials, application database, 5432 |
| DATABASE_URL, TEST_DATABASE_URL | Required server DSN and separate disposable test DSN | `postgresql://<user>:<secret>@<host>:5432/<db>` |
| REDIS_URL, REDIS_ENABLED, REDIS_PORT | Distributed operation | `redis://127.0.0.1:6379`, true, 6379. Use the private provider URL when hosted |
| WEB_ORIGIN, COOKIE_SECURE | Browser and session policy | exact HTTPS frontend origin, true when hosted |
| JWT_SECRET, JWT_ACCESS_TTL_SECONDS, REFRESH_TOKEN_TTL_DAYS, BCRYPT_ROUNDS | Server identity | random secret ≥32 characters, 900, 30, 12 |
| AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MINUTES | Credential controls | 30, 15 |
| SEED_ADMIN_EMAIL, SEED_FAN_EMAIL, SEED_ADMIN_PASSWORD, SEED_FAN_PASSWORD | Initial database seed only | private addresses and two distinct random passwords |
| SIMULATOR_INTERVAL_MS, SIMULATOR_INSTANCE_ID, ALLOW_SIMULATOR_PAUSE | Simulator | 2500, unique instance name, false |
| WS_MAX_CONNECTIONS | Per API process | 500 |
| NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS | Public frontend build | API origin or empty for Nginx, false |
| PROXY_AUTH | Optional local Next build | true to test Vercel-style auth routing |
| AI_PROVIDER, AI_MODEL, AI_API_KEY, AI_BASE_URL | Optional API and worker | gemini, enabled model ID, server secret, provider-specific override. See [budgets and retries](AI_SYSTEM.md) |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Stable push identity | shared pair, `mailto:ops@example.org` |
| SITE_HOST | Optional Caddy overlay | bare domain name |

The template also includes `INTERNAL_API_URL`. Browser traffic uses the public build setting. [Compose](../docker-compose.yml) supplies explicit container settings, so changing a host-only variable may require a Compose override. Never place secrets in public variables.

## Vercel frontend

Use the Next.js preset, Node 22 and project root `apps/web`. Include workspace files outside the project directory. Use `pnpm -C ../.. install --frozen-lockfile` to install from the root and the supplied build command

```sh
pnpm -C ../.. build:packages && pnpm build
```

Set `NEXT_PUBLIC_API_URL=https://krikbuzz-api-2dsv.onrender.com` without a path and `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=false`. Redeploy after build setting changes. [Next configuration](../apps/web/next.config.ts) detects Vercel, validates the HTTPS origin and proxies `/api/auth/*`. The browser keeps refresh cookies on the frontend host. Other HTTP calls and `wss://krikbuzz-api-2dsv.onrender.com/ws?matchId=demo&since=0` go directly to Render. Use the last applied sequence on reconnect.

The two build steps succeeded in the Windows verification copy with Node 22, pnpm 10.34.10, the Render API origin and `VERCEL=1`. The installed workspace came from a frozen root install.

## Render backend

The supplied free-tier topology puts one API, one simulator and one worker inside a single Web Service to reduce service count. Create PostgreSQL and Redis-compatible Key Value in the same region. Use internal connection strings, persistent storage and a no-eviction policy for BullMQ. Keep the pool budget across all three processes below provider limits. The simulator needs a stable database session for leadership.

Use the repository root with Node 22. Set `NODE_ENV=production`, `WEB_ORIGIN=https://krikbuzz-live-delta-bice.vercel.app`, `REDIS_ENABLED=true`, `COOKIE_SECURE=true`, `ALLOW_SIMULATOR_PAUSE=false` and private database, Redis and signing settings. Configure the seed and optional providers as above. Render sets `RENDER=true` and `PORT`. The API binds to `0.0.0.0` and uses that port. Select `/api/ready` as the service check.

The following reproducible commands use the [workspace scripts](../package.json) and the same compiled entry points as [CI](../.github/workflows/ci.yml). The private dashboard commands were unavailable for comparison.

```sh
pnpm install --frozen-lockfile --prod=false
pnpm build:packages && pnpm build:api && pnpm build:simulator && pnpm build:worker
```

Before the first start, run `pnpm db:migrate` then `pnpm --filter @krikbuzz/database run seed:prod` against the intended new database with unique account credentials. For later releases migrate first, without resetting fixtures. Where a separate release job is unavailable, run migrations from an authorized environment. Keep the CLI and process supervisor installed at runtime.

```sh
pnpm exec concurrently --kill-others "node apps/api/dist/server.js" "node apps/simulator/dist/index.js" "node apps/worker/dist/index.js"
```

Check the API, simulator delivery and worker startup logs independently. One process exhausting memory can interrupt all three. [Render free service limits](https://render.com/docs/free) include sleep after 15 minutes without inbound activity and free Postgres expiry after 30 days. Schedule backups and upgrade before expiry. During sleep the simulator stops. Provider quota exhaustion can switch text to fallback.

## Troubleshooting and alternate TLS gateway

| Symptom | Investigation |
|---|---|
| Local gateway returns 502 | Run `docker compose ps -a`. Nginx and storage can be running while web or API upstreams are stopped. Check migration exit status and application logs. Start the complete stack from the intended checkout, then recheck readiness. |
| 404 at backend root | Use `/api/health` for liveness. Inspect database and Redis checks in `/api/ready` for 503. |
| Missing workspace declarations | Build packages first. Keep dev dependencies available during compilation. |
| Sign-in works until reload | Inspect cookie attributes, exact WEB_ORIGIN and frontend auth rewrite. Guest refresh 401 is normal. Distinguish login 429 from a rejected credential. |
| No score movement | Check leadership, simulator logs, socket origin, cursor and outbox age. Reconnect after readiness returns. |
| Missing summaries | Compare queue state, worker logs and AI status before retry. |
| Browser still uses old host | Rebuild frontend with corrected public settings. Check service worker cache. |

For a separate self-hosted installation use [the TLS overlay](../compose.production.yaml) and [Caddyfile](../infrastructure/Caddyfile). Set SITE_HOST, stable VAPID keys and all required secrets, point DNS to the host, expose 80 and 443, and validate with `docker compose -f docker-compose.yml -f compose.production.yaml config -q`. Apply the same files with `up -d --build`. Only syntax was checked here. This overlay is separate from Vercel and Render.
