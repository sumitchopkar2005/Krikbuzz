# Distributed load, reconnect and recovery test report

Date: 2026-12-27. Verified code commit: see final message (base `5981548`).

## Environment

Docker Compose services: `postgres`, `redis`, `migrate`, `api-1`, `api-2`, `nginx`, `simulator`, `worker`, `web`.
`/api/ready` reported `{"status":"ready","checks":{"database":true,"redis":true}}`.
Nginx healthcheck was fixed to use `wget http://127.0.0.1/api/health` inside the container (the previous check ran `node`, which does not exist in the nginx image, so nginx stayed `unhealthy`). After the fix nginx reports `healthy`.

## WebSocket load through Nginx

Script: `tests/load/ws-distributed.cjs <clients> <durationMs>` against `ws://127.0.0.1:4000/ws?matchId=demo&since=<lastSeq>`.

| Clients | Connected / synced | Deliveries observed | Missing | Duplicates | Out-of-order | Coverage | Latency avg / p50 / p95 / p99 / max |
|---:|---|---:|---:|---:|---:|---|---|
| 50 | 50 / 50 | 5 (seq 15415–15419) | 0 | 0 | 0 | 50 / 50 | 3 / 3 / 5 / 5 / 6 ms |
| 100 | 100 / 100 | 5 (seq 15421–15425) | 0 | 0 | 0 | 100 / 100 | 6 / 6 / 9 / 9 / 10 ms |
| 250 | 250 / 250 | 6 (seq 15429–15434) | 0 | 0 | 0 | 250 / 250 | 12 / 13 / 21 / 25 / 26 ms |
| 500 | 500 / 500 | 6 (seq 15435–15440) | 0 | 0 | 0 | 500 / 500 | 16 / 16 / 32 / 45 / 50 ms |

All four runs passed with zero missing, duplicate or out-of-order deliveries. Minimum latency was 0 ms in each run.

Cross-instance fan-out (earlier 20-client check): api-1 had 11 connections, api-2 had 9 connections, confirming Nginx distributes connections and Redis Pub/Sub fans out to both replicas.

## Reconnect replay and API instance restart

Test: two WebSocket clients through Nginx; `docker restart krikbuzz-api-1` while both were connected.

Result:

- Client 0 (on api-1): socket closed 1 time, reconnected with `since=<lastSeq>`, received `synced` again, received 7 / 7 expected deliveries, 0 missing, strictly ordered.
- Client 1 (on api-2): stayed connected, 7 / 7 deliveries, 0 missing, ordered.
- After restart `/api/ready` returned database and Redis ready again.

This confirms failover through Nginx plus ordered replay of deliveries missed during the disconnect.

## Redis interruption

Test: `docker stop krikbuzz-redis`, wait, then `docker start krikbuzz-redis`.

- Before: `/api/ready` → database true, redis true.
- During outage: `/api/ready` → `status: not_ready`, database true, redis false; `GET /api/matches/demo` still returned HTTP 200.
- After restart: `/api/ready` → ready (database + redis true).
- Simulator resumed writing deliveries: match `lastSeq` advanced from 15487 to 15489 within 5 s while status stayed `live`.
- Outbox recovery publisher (`outbox-publisher.ts`) republishes events that failed to publish during the outage.

## Worker and AI metrics at final snapshot

- Worker online with heartbeat.
- Queues: `ai-commentary` completed 500, failed 0; `ai-summary` completed 113, failed 0.
- Commentary records in DB: 489 `ai`, 14,630 `fallback` (total 15,119).
- Summaries: 3 `ai`, 123 `fallback` (total 126), each with 3 highlights.

## Not measured

- CPU and memory sampling during the load runs.
- Long-duration soak test (hours).
- Load through TLS/HTTPS termination (local stack uses HTTP on localhost).
