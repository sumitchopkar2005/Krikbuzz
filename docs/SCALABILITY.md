# Capacity and failure modes

## Local evidence

[Original results and methodology](testing/distributed-load-test-report.md) were recorded in `dd98808`. A single host shared Docker resources across Nginx, two API processes, PostgreSQL, Redis, simulator, worker and the load driver. These are selected local windows. A separate old public attempt failed DNS resolution before any connection.

| Window | Clients | Received / expected | Missing / duplicate / out of order | Replay | Mean / p95 / p99 / max ms | Result |
|---|---:|---:|---|---:|---|---|
| Rebuilt pair, 75 s | 50 | 1500 / 1500 | 0 / 0 / 0 | 30 | 114.6 / 246 / 296 / 311 | Pass |
| Initial | 100 | 600 / 600 | 0 / 0 / 0 | 6 | 102.5 / 117 / 119 / 119 | Pass |
| Initial | 250 | 1500 / 1500 | 0 / 0 / 0 | 6 | 184.3 / 265 / 274 / 276 | Pass |
| Initial | 500 | 3000 / 3000 | 0 / 0 / 0 | 6 | 433.3 / 1620 / 1665 / 1675 | Fail |
| Concurrent work | 50 | 1200 / 1200 | 0 / 0 / 0 | 24 | 435.5 / 911 / 1129 / 1130 | Fail |
| Concurrent work | 500 | 2500 / 2500 | 0 / 0 / 0 | 5 | 1698 / 3873 / 3940 / 3961 | Fail |
| Rebuilt pair | 500 | 3000 / 3000 | 0 / 0 / 0 | 6 | 153.9 / 233 / 289 / 360 | Pass |

The [driver](../tests/load/ws-distributed.cjs) compares each socket with persisted sequences between two watermarks and reconnects one client. It expects complete ordered coverage, maximum latency under one second and intervals no longer than three seconds. Timing starts at stored delivery creation before commit. These short runs cannot establish public capacity or a sustained service objective.

With dependencies installed and an isolated gateway running, use `BASE_URL=http://localhost:4000 node tests/load/ws-distributed.cjs 50 75000` in a POSIX shell. Record revision, load, synchronized clocks, memory, CPU, queues and concurrent work. Repeat at higher counts only on authorized infrastructure.

## What limits growth

| Resource | Current behavior | Next experiment or change |
|---|---|---|
| Connections | Nginx least connections distributes upgrades. `WS_MAX_CONNECTIONS` defaults to 500 per process. `API_MAX_CONCURRENT` defaults to 150 in-flight HTTP requests with probe exemptions. | Check file descriptors, TLS and per-connection memory under a slow ramp. |
| Fan-out | Each API subscribes through Redis and sends to local clients. The server bounds replay buffers and rejects writes beyond 1 MiB queued. | Measure event-loop delay, slow-reader disconnects and Redis bandwidth per hot match. Partition channels and isolate socket gateways. |
| Replay | Socket pages contain up to 500 balls. REST since zero can return the entire match across cycles. | Prefer snapshot plus cursor. Bound REST pages, coalesce reads and add jitter to reconnect waves. |
| Storage | Composite match and sequence index supports ordered reads. Each process adds Prisma pool demand. Deliveries, audit history and outbox rows grow over time. | Cap pools with room for migrations and leadership. Archive old cycles only with a defined replay boundary. Back up before pruning. |
| Background work | Jobs compete for CPU and memory. Provider quotas limit throughput independently of worker count. | Track oldest pending outbox row, queue age, retries, AI source mix, failures and memory. Separate workers and scale only within provider budgets. |

**100,000 fans is untested.** Admission would fail first on the single public process. At the default connection cap, 200 fully occupied processes would be a mathematical minimum before redundancy, memory, network and imbalance. A reconnect storm could then saturate database pools. Validate regional gateways, cached snapshots, bounded replay, redundant Redis, independent workers and failure drills before making any capacity claim.
