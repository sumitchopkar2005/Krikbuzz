# Krikbuzz Live

<img src="apps/web/public/icon-192.png" width="72" align="right" alt="Krikbuzz Live">

Follow simulated T20 cricket ball by ball. Predict the next over, chat with other fans and ask an AI-assisted match centre about recorded play.

[![CI](https://github.com/sumitchopkar2005/Krikbuzz/actions/workflows/ci.yml/badge.svg)](https://github.com/sumitchopkar2005/Krikbuzz/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

**[Open app](https://krikbuzz-live-delta-bice.vercel.app/) · [Watch demo](https://krikbuzz-live-delta-bice.vercel.app/matches/demo) · [Admin panel](https://krikbuzz-live-delta-bice.vercel.app/admin) · [Repository](https://github.com/sumitchopkar2005/Krikbuzz)**

[API explorer](https://krikbuzz-api-2dsv.onrender.com/api/docs/) · [Health](https://krikbuzz-api-2dsv.onrender.com/api/health) · [Readiness](https://krikbuzz-api-2dsv.onrender.com/api/ready) · [Backend origin](https://krikbuzz-api-2dsv.onrender.com) (root returns 404)

## Follow one over

A missed wide changes the total and can change a prediction's outcome without advancing the legal ball count. Krikbuzz stores a sequence number for every delivery. A reconnecting browser recovers the gap from the same records used for scoring, predictions and answers. The always-running demo cycles through synthetic matches without an external sports feed.

| Live match | Predictions and leaderboard |
|---|---|
| [![Live scoreboard](docs/screenshots/desktop/04-match-live-dark.png)](docs/screenshots/desktop/04-match-live-dark.png) | [![Over prediction panel](docs/screenshots/features/22-predictions-desktop-dark.png)](docs/screenshots/features/22-predictions-desktop-dark.png) |
| **Admin overview** | **Mobile chat** |
| ![Dashboard](docs/screenshots/admin/12-admin-dashboard-dark.png) | <img src="docs/screenshots/mobile/27-mobile-chat-dark.png" width="160" alt="Fan chat"> |

[Explore all 29 screenshots](docs/USER_GUIDE.md)

| Panel | Capabilities |
|---|---|
| Guest | Browse matches, teams and players. Follow innings transitions, scorecards, commentary, partnerships and win estimates. |
| Fan | Register, predict before an over starts, track rank, history, accuracy and streaks, chat, report abuse and ask about play. |
| Admin | Schedule and abandon fixtures, manage teams and players, advance play, search users, moderate reports and inspect audit logs, AI, queues, analytics and socket health. |

Asynchronous AI commentary, three-highlight summaries and moderated chat have deterministic fallback paths. Voice input, spoken answers, wicket push and offline scorecards depend on browser support.

## Architecture

```mermaid
flowchart LR
  Fan[Browser] --> Web[Next.js on Vercel]
  Web -->|Auth rewrite| API[Express on Render]
  Fan -->|REST and WSS| API
  API --> DB[(PostgreSQL)]
  Sim[Simulator] --> DB
  Sim --> R[(Redis Pub/Sub)]
  R --> API
  API --> Q[BullMQ on Redis]
  Q --> Worker[AI worker]
  Worker --> DB
  Worker --> Gemini
  API --> Gemini
  API --> Push[Web Push service]
  Push --> Fan
```

One Render service shares resources across one API, simulator and worker. Local Docker Compose runs two API replicas behind Nginx. Redis distributes live updates. PostgreSQL retains deliveries and a transactional outbox for recovery.

| Technology | Responsibility |
|---|---|
| Next.js, React, TypeScript, Tailwind CSS | Responsive fan and admin pages |
| Node.js, Express, WebSockets | HTTP contracts, role checks and ordered streams |
| PostgreSQL, Prisma ORM | Constraints and transactional scoring |
| Redis, BullMQ, Gemini | Pub/Sub, shared limits, queued generation and model calls |
| Docker, Docker Compose, Nginx | Container orchestration and least-connections routing |
| GitHub Actions, Vitest, Playwright | Builds, domain, integration, contract and browser checks |
| Vercel, Render | Frontend and backend hosting |

## Run locally

Install Git and start Docker Desktop with Linux containers and Compose v2.

```sh
git clone https://github.com/sumitchopkar2005/Krikbuzz.git
cd Krikbuzz
cp .env.example .env
```

PowerShell users can use `Copy-Item .env.example .env`. Edit the private copy before starting. See the [full configuration guide](docs/DEPLOYMENT.md).

| Variable | Need | Safe example and purpose |
|---|---|---|
| `WEB_ORIGIN` | Required | `http://localhost:4000` for trusted requests |
| `NEXT_PUBLIC_API_URL` | Build setting | Leave empty for gateway routing |
| `JWT_SECRET` | Required | `<random-32-or-more-characters>` for signing |
| `POSTGRES_PASSWORD` | Required | `<unique-local-value>` for storage |
| `SEED_ADMIN_PASSWORD`, `SEED_FAN_PASSWORD` | Initial seed | `<distinct-private-values>` |
| `AI_API_KEY`, `VAPID_PRIVATE_KEY` | Optional | Server-only model and push secrets |

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps -a
docker compose logs migrate
curl http://localhost:4000/api/ready
```

The migration container runs Prisma migrations and seeding. Wait for its successful exit. Open [the gateway](http://localhost:4000/matches/demo) for UI and API. Next also listens on port 3000. Use the gateway for same-origin builds. Inspect `docker compose logs --tail=80 api-1 simulator worker` for startup issues. Restart with `docker compose restart api-1` or stop with `docker compose down` and resume with `docker compose up -d`.

## Repository

| Directory | Contents |
|---|---|
| [apps/web](apps/web) | UI, socket client and service worker |
| [apps/api](apps/api) | Express, sessions and event delivery |
| [apps/simulator](apps/simulator) | Leader election and match progression |
| [apps/worker](apps/worker) | Background AI processing |
| [packages](packages) | Contracts, database, cricket engine, shared utilities and config |
| [infrastructure](infrastructure) | Images and gateway |
| [tests](tests) | Test suites and operational probes |
| [docs](docs) | Guides and evidence |

## Core contracts

| HTTP | Access |
|---|---|
| `GET /api/health`, `GET /api/matches` | Public |
| `POST /api/auth/signup`, `POST /api/auth/login` | Public session entry |
| `GET /api/matches/:id/balls?since=0`, `GET /api/matches/:id/leaderboard` | Public |
| `POST /api/matches/:id/predictions`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask` | Bearer token |
| `POST /api/matches/:id/simulate` | Admin bearer token |

Connect to `wss://krikbuzz-api-2dsv.onrender.com/ws?matchId=demo&since=0`. Track consecutive `ball` events and reconnect from the last applied sequence. Chat and commentary events never advance it.

## Evidence and guides

[CI on 86dffb3](https://github.com/sumitchopkar2005/Krikbuzz/actions/runs/52112104643) passed lint with 88 warnings, typecheck, production builds, 108 Vitest checks and 33 Chromium tests. Earlier local testing delivered 1,500 of 1,500 messages to 50 clients with 246 ms p95 and replayed 30 balls. Concurrent workloads also produced latency failures. Public verification covered a single browser. Physical voice, notification clicks and sustained model coverage remain open.

| Guide | Scope |
|---|---|
| [USER GUIDE](docs/USER_GUIDE.md) | Fan and admin workflows |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Delivery and recovery diagrams |
| [API REFERENCE](docs/API_REFERENCE.md) | HTTP and WebSockets |
| [DATABASE DESIGN](docs/DATABASE_DESIGN.md) | Entities and constraints |
| [AI SYSTEM](docs/AI_SYSTEM.md) | Grounding and quotas |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Docker, Vercel and Render |
| [SECURITY](docs/SECURITY.md) | Sessions and trust boundaries |
| [TESTING](docs/TESTING.md) | Reproduction and evidence |
| [SCALABILITY](docs/SCALABILITY.md) | Load results and bottlenecks |
| [REQUIREMENTS](docs/REQUIREMENTS.md) | Assessment traceability |
| [LIMITATIONS](docs/LIMITATIONS.md) | Risks and mitigations |
