# From delivery to browser

[Repository map](../README.md) · [Data model](DATABASE_DESIGN.md) · [Network contracts](API_REFERENCE.md)

## System boundaries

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

The Next client uses REST for snapshots and mutations, then tracks ordered changes over a public match socket. Express performs origin and request checks, enforces a JSON size limit, validates input and checks identity and role where required. Route services use Prisma. The error middleware converts failures into HTTP responses. See [application setup](../apps/api/src/app.ts) and [middleware](../apps/api/src/middleware).

The workspace separates the [pure engine](../packages/cricket-engine/src), [persistent simulation](../packages/database/src/simulation), [wire contracts](../packages/contracts/src) and [shared types](../packages/shared/src). Build these before consumers. The web app never connects directly to the database or model provider.

## Local distribution

```mermaid
flowchart LR
  Clients --> N[Nginx least connections]
  N --> Web[Next]
  N --> A[API 1]
  N --> B[API 2]
  Sim[Simulator] --> PG[(PostgreSQL)]
  Sim --> R[(Redis)]
  PG -->|Replay| A
  PG -->|Replay| B
  R -->|Pub/Sub| A
  R -->|Pub/Sub| B
  A --> Socket1[Local fan sockets]
  B --> Socket2[Local fan sockets]
```

[Compose](../docker-compose.yml) starts storage and a one-shot migration and seed process. [Nginx](../infrastructure/nginx/default.conf) routes `/api/` and upgraded `/ws` connections to the replicas. A socket stays on one replica until disconnect. Any healthy replica can handle the next connection. Both read the same committed history. A single HTTP readiness response cannot certify both processes.

## One delivery

```mermaid
flowchart TD
  Timer[Leader timer] --> Lock[Transaction and match lock]
  Admin[Admin step] --> Lock
  Lock --> Retry{Known request key?}
  Retry -->|Yes| Previous[Return previous result]
  Retry -->|No| Engine[Advance seeded cycle state]
  Engine --> Write[Ball and sequence, innings, statistics, picks, outbox]
  Write --> Commit{Commit?}
  Commit -->|No| Rollback[Discard partial changes]
  Commit -->|Yes| Publish[Try Redis publication]
  Publish -->|Unavailable| RetryLater[Pending outbox retry]
  Publish -->|Delivered| Subscribers[API subscribers]
```

A [session advisory lock](../apps/simulator/src/leader.ts) elects one automatic simulator. Standbys wait. A separate transaction lock keyed by the public match ID serializes manual actions and picks with the timer. The default interval is 2.5 seconds. The [step function](../packages/cricket-engine/src/step.ts) advances deterministic state. Wides and no-balls add runs without consuming a legal ball. Six legal balls close an over. Strike, extras, wickets, partnerships and the chase target feed innings transitions. The demo begins another cycle after completion. Other fixtures require explicit management.

[Simulation persistence](../packages/database/src/simulation/simulation-service.ts) commits before publication. Bounded publication waits protect cadence during outages. The [outbox publisher](../apps/api/src/realtime/outbox-publisher.ts) retries pending rows. Duplicate publication remains possible. A committed wicket also drives the subscriber's deduplicated Web Push attempt. Device delivery is independent of scoring.

## Recovery on a different replica

```mermaid
sequenceDiagram
  participant C as Browser
  participant B as New API
  participant D as PostgreSQL
  participant R as Redis
  C->>B: Upgrade with matchId and last applied seq
  B->>B: Register and buffer incoming events
  B->>D: Read match high water H
  R-->>B: Live event while replay runs
  loop Pages of up to 500
    B->>D: Read after cursor through H
    D-->>B: Ascending balls
    B-->>C: Contiguous ball frames
  end
  B-->>C: Drain buffered frames and signal synced
  R-->>B: New committed delivery
  B-->>C: Ordered ball
```

[Server](../apps/api/src/realtime/ws-server.ts) and [client](../apps/web/src/lib/ws-client.ts) distinguish contiguous progress from the highest number seen. A duplicate does not advance the cursor. A gap requires recovery from the last safe point. Restarting an API loses socket state but preserves the database. Slow readers and overflow can force reconnects. Fetch chat, summaries and ranks separately after interruption.

## Prediction lifecycle

```mermaid
flowchart LR
  Submit[Signed pick] --> Gate{Active and open?}
  Gate -->|No| Reject[Conflict]
  Gate -->|Yes| Pending[One pick per fan and over]
  Pending --> First[First delivery locks pick]
  First --> Legal{Six legal balls?}
  Legal -->|Yes| Rank[Settle points and aggregate rank]
  Legal -->|No| End{Innings ended?}
  End -->|Yes| Cancel[Cancel incomplete picks]
  End -->|No| Wait[Wait for another delivery]
  Wait --> Legal
```

The first delivery counts for locking even if illegal. Exact bucket earns 10, an adjacent bucket 3, otherwise 0. The leaderboard aggregates stored outcomes. A leaderboard event is a refresh hint. [Prediction service](../apps/api/src/modules/predictions/predictions.service.ts)

## Fan messages and generated text

Chat checks signed identity, match or global restrictions, a user-wide sliding window and content policy. Accepted messages are persisted before publication. Reports and admin removal follow separate writes. [Chat service](../apps/api/src/modules/chat/chat.service.ts)

```mermaid
flowchart LR
  Ball[Committed ball] --> Sub[API subscriber]
  Sub --> Job[BullMQ commentary job]
  Job --> Worker[Read stored ball]
  Worker --> Check{Provider usable?}
  Check -->|Yes| Model[Request grounded line]
  Check -->|No| Local[Template]
  Model -->|Failure| Local
  Model -->|Text| Save[Persist line and source]
  Local --> Save
  Save --> Notify[Publish commentary event]
```

```mermaid
flowchart LR
  Question --> Facts[Repeatable read of committed figures]
  Facts --> Intent{Supported fact?}
  Intent -->|No| Refusal
  Intent -->|Yes| Choices[Approved sentences]
  Choices --> Select[Optional model selection]
  Select --> Match{Exact allowed answer?}
  Match -->|Yes| Return[Return selected sentence]
  Match -->|No| Base[Return deterministic fact]
```

See [AI system](AI_SYSTEM.md) for validation differences and provider failure handling.

## Public deployment

```mermaid
flowchart TB
  Client -->|HTTPS| V[Vercel Next.js]
  subgraph Render_service
    A[One Express API]
    S[Simulator]
    W[Worker]
  end
  Client -->|REST and WSS| A
  V -->|Auth rewrite| A
  A --> P[(Postgres)]
  S --> P
  W --> P
  A <--> R[(Redis)]
  S --> R
  R --> W
```

This is the supplied deployment topology. Public requests verify behavior, not private host process counts. Shared memory pressure and sleep affect all three processes. See [deployment](DEPLOYMENT.md) and [scalability](SCALABILITY.md).
