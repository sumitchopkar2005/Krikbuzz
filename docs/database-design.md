# Database design — Phase 1

PostgreSQL 16 via Prisma 6. Schema: `packages/database/prisma/schema.prisma`.

## Core tables

- **User** — identity, role (fan/admin), password hash.
- **RefreshSession** — hashed refresh tokens with rotation and reuse detection.
- **UserPreference** — theme, notifications, live refresh, favourite team.
- **AuditLog** — every administrative action (actor, action, entity, metadata, ip, requestId).

## Cricket domain

- **Team** — franchise metadata, colours, venue.
- **Player** — squad member with role and styles.
- **Match** — fixture, status, `lastSeq` (monotonic across cycles), current cycle/innings.
- **MatchCycle** — one simulated innings cycle; `firstSeq`/`lastSeq` bound the deliveries.
- **MatchPlayer** — playing XI per match.
- **Innings** — runs, wickets, overs, run rate per innings.
- **Ball** — one delivery: seq, over.ball, batter, bowler, runs, extras, wicket, commentary.
- **BattingStatistics**, **BowlingStatistics** — per-player aggregates per innings/cycle.
- **Partnership** — batting pairs and their runs/balls.
- **MatchEvent** — discrete events (wickets, milestones).
- **MatchSnapshot** — periodic state snapshots for fast replay.

## Operations

- **OutboxEvent** — durable event log for downstream consumers.
- **SimulatorControl** — desired running/paused state.
- **SimulatorHeartbeat** — leader lease and health.

## Indexing

- `Ball` indexed by `(matchId, seq)` for cursor polling.
- `MatchCycle` indexed by `(matchId, cycleNumber)`.
- `OutboxEvent` indexed by processed/createdAt for relay.

## Concurrency

- Advisory transaction lock per match: `pg_advisory_xact_lock(hashtext(matchId))`.
- `Match.lastSeq` incremented atomically inside the transaction.
- Idempotency key stored per simulation request to deduplicate retries.
