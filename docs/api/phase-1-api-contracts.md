# Phase 1 API contracts

Base URL: `http://localhost:4000`. All responses are JSON.

## Health

- `GET /api/health` → `{ "status": "ok" }`

## Auth

- `POST /api/auth/signup` body `{ email, password, name }` → `{ token, user: { id, email, name, role } }`
- `POST /api/auth/login` body `{ email, password }` → `{ token, user }`
- `POST /api/auth/refresh` → rotates refresh cookie, returns `{ token, user }`
- `POST /api/auth/logout` → revokes session

## Matches

- `GET /api/matches` → list of matches
- `GET /api/matches/:id` → match detail with current cycle
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [] }`, seq > since, ascending, no truncation
- `GET /api/matches/:id/cycles` → cycles, newest first
- `GET /api/matches/:id/scorecard?cycleId=`
- `GET /api/matches/:id/commentary?limit=`
- `GET /api/matches/:id/stats?cycleId=`
- `GET /api/matches/:id/info`

## Simulation (admin only)

- `POST /api/matches/:id/simulate` with optional `Idempotency-Key` header/body → `{ seq, cycleNumber, cycleStarted, idempotent, matchId }`
- Concurrency-safe: same engine as the simulator.

## Admin

- `GET /api/admin/overview`, `/simulator`, `/system`, `/audit-logs`
- CRUD: `/api/admin/teams`, `/api/admin/players`, `/api/admin/matches`
- `POST /api/admin/simulator/pause|resume`

## Errors

Standard error envelope: `{ error: { code, message, details } }`. HTTP status codes: 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict (e.g. `MATCH_NOT_SIMULATABLE`), 429 rate limited.
