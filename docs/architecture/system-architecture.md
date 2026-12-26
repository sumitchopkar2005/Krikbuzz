# System architecture — Phase 1

## Overview

Krikbuzz Live is a monorepo with four runtime units:

- **Web** (`apps/web`): Next.js 15 App Router, React 19, Tailwind. Server-side rendering with client-side session restore.
- **API** (`apps/api`): Express 5, Zod validation, JWT access tokens, httpOnly refresh cookie, helmet, CORS, rate limiting.
- **Simulator** (`apps/simulator`): leader-elected worker that drives the demo match every ~2.5s.
- **Database** (`packages/database`): Prisma 6 on PostgreSQL 16; Redis 7 for coordination.

## Data flow

1. Simulator acquires a Redis leader lock and calls the shared simulation service.
2. The service uses a PostgreSQL advisory transaction lock per match and atomically increments `Match.lastSeq`.
3. Each delivery is persisted as a `Ball` row plus innings, batting and bowling statistics, partnerships, events, snapshots and an outbox event.
4. The API serves reads from PostgreSQL with cursor-based ball polling (`since=<seq>`).
5. The web polls the API every 2.5s while a match is live and renders score, commentary and stats.

## Key design decisions

- **Concurrency safety**: PostgreSQL advisory transaction lock (`pg_advisory_xact_lock`) plus atomic `lastSeq` increment. Same engine is used by the simulator and the admin "simulate one delivery" action.
- **Determinism**: seeded RNG per match/cycle; engine output is reproducible.
- **Cycle preservation**: `MatchCycle.firstSeq` is fixed to `match.lastSeq + 1`. `lastSeq` never resets across cycles or restarts.
- **Outbox**: every delivery writes an `OutboxEvent` for downstream consumers (Phase 2).
- **Idempotency**: `POST /api/matches/:id/simulate` accepts an `Idempotency-Key` header or body field.

## Authentication

- Short-lived JWT access token (in memory) + httpOnly, SameSite=Lax refresh cookie scoped to `/api/auth`.
- Refresh token rotation on every refresh; reuse detection revokes the session family.
- Rate limiting on auth endpoints (configurable via `AUTH_RATE_LIMIT_MAX`).

## Deployment

Docker Compose (`docker-compose.yml`) runs postgres, redis, a one-shot migrate+seed job, the API, the simulator and the web. See `infrastructure/docker/`.
