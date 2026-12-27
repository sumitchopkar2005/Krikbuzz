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

## How does reconnect handle concurrent deliveries?

Subscribe first. Take the database sequence watermark. Replay through it while buffering live events, then merge by sequence. Apply only the next expected sequence. A disconnected client supplies its own last applied cursor. A successful socket write alone does not prove browser receipt.

## How does prediction locking work?

Both operations acquire the same transaction-scoped PostgreSQL advisory lock keyed by public match ID. A prediction rechecks the active cycle and recorded deliveries after taking that lock. A uniqueness constraint rejects duplicate picks. The delivery transaction locks the first ball, settles after six legal balls including all extras and cancels unplayed overs when an innings ends.

## What if Redis or a worker fails?

A database commit includes the ball and outbox entry. A publisher retries unpublished rows. Pub/Sub fans out events across APIs and BullMQ keeps independent AI tasks. As Pub/Sub can lose messages, a periodic reconciliation query looks for missing commentary and summaries. Unique job IDs and database constraints limit duplicates. A lost last event can still delay live catch-up until another event or reconnect. Watch queue age and outbox retries. At 100,000 fans start by scaling socket capacity and egress, coalescing shared score snapshots and limiting reconnect query storms.
