# Distributed load test report

Environment: Docker Compose with `postgres`, `redis`, `migrate`, `api-1`, `api-2`, `nginx`, `simulator`, `worker`, `web`. All services ran. `/api/ready` reported database and Redis ready.

## 50-client test through Nginx

Script: `tests/load/ws-distributed.cjs 50 8000` against `ws://127.0.0.1:4000/ws?matchId=demo&since=<lastSeq>`.

- Connected clients: 50 / 50
- Synced clients: 50 / 50
- Unique live deliveries observed: 4 (seq 14490-14493)
- Missing deliveries: 0
- Duplicate deliveries: 0
- Out-of-order deliveries: 0
- Coverage per delivery: 50 / 50 (minimum / expected)
- Latency min: 0 ms
- Latency average: 3 ms
- p50: 3 ms
- p95: 6 ms
- p99: 7 ms
- Maximum: 8 ms

All deliveries reached all 50 clients within 1000 ms.

## Cross-instance verification

With 20 concurrent WebSocket clients connected through Nginx, admin metrics from each container showed:

- api-1: 11 connections
- api-2: 9 connections

This confirms connections are distributed across both API replicas and live deliveries fan out from Redis Pub/Sub to clients on both instances.

## Worker verification

- Worker online with heartbeat.
- BullMQ commentary queue: 100 completed, 0 failed.
- BullMQ summary queue: 5 completed, 0 failed.
- Fallback commentary records: 461 total; real LLM records: 0 (no credentials).
- AI innings summaries: 5.

## Not executed

- 100 / 250 / 500 client distributed runs through Nginx (single-instance baseline earlier: 100/250/500 passed).
- API instance restart and Redis interruption recovery tests.
- Memory and CPU sampling.
