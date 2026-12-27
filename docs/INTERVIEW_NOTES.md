# Interview Notes

## Reconnect replay

Each ball has a persistent sequence number. The client connects with `since=<lastSeenSeq>`. The server replays missing balls in sequence order from PostgreSQL, then switches to live pub/sub. This prevents gaps after disconnects.

## AI grounding

AI summaries receive only verified facts: team, score, overs, run rate, top scorer and best bowler. A semantic validator checks numbers, score fractions and entity attribution. Team-only statistics such as fours and sixes are never included, so they cannot be attributed to a player.

## 100,000 simultaneous fans

The bottleneck becomes fan-out and connection state, not scoring. Redis pub/sub across instances, WebSocket connection limits, bandwidth and database write throughput would need sharding, regional edges and backpressure. The outbox and queues prevent score updates from being lost.

## Prediction locking

Predictions are locked by a server-side boundary. The API uses a transaction and ownership check before updating a prediction, so only the owner can change it before lock and nobody can change it after lock.

## Redis, PostgreSQL and outbox

PostgreSQL is the source of truth. Redis provides pub/sub, counters, cooldowns and BullMQ queues. The transactional outbox ensures domain events are published only after the database transaction commits, preserving ordering and preventing lost updates.
