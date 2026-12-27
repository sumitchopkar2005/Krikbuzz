# PostgreSQL data design

[Prisma schema](../packages/database/prisma/schema.prisma) · [Migration history](../packages/database/prisma/migrations) · [Database client](../packages/database/src/client.ts)

A fixture keeps its public identity while a new cycle gives each replay independent lineups, innings and predictions. A ball has two coordinates. The match sequence orders delivery history across cycles. The over and ball slot describe the cricket state inside an innings and may repeat for extras.

```mermaid
erDiagram
  User ||--o{ RefreshSession : owns
  User ||--o{ Prediction : makes
  User ||--o{ ChatMessage : sends
  User ||--o{ PushSubscription : registers
  Team ||--o{ Player : fields
  Match ||--o{ MatchCycle : repeats
  MatchCycle ||--o{ MatchPlayer : selects
  MatchCycle ||--o{ Innings : contains
  Innings ||--o{ Ball : records
  Innings ||--o{ BattingStatistics : aggregates
  Innings ||--o{ BowlingStatistics : aggregates
  MatchCycle ||--o{ Prediction : scopes
  MatchCycle ||--o{ AICommentary : grounds
  MatchCycle ||--o{ AIInningsSummary : summarises
```

## Schema inventory

The diagram selects the main paths. This table lists every Prisma model, its primary key, declared foreign keys, additional unique constraints and explicit indexes. Commas within one group form a composite key. Dots separate independent indexes. A dash in the relationship column means the model declares no outgoing foreign key. Fields named like IDs in audit, outbox or moderation records may be application references only.

| Model | Purpose | PK | Foreign key → target | Unique | Indexes |
|---|---|---|---|---|---|
| User | Account and role | id | — | email | role |
| RefreshSession | Hashed refresh sessions | id | userId → User.id | tokenHash | userId · familyId · expiresAt |
| UserPreference | Display and live preferences | id | userId → User.id<br>favouriteTeamId → Team.id | userId | — |
| AuditLog | Administrative trail | id | actorId → User.id | — | actorId · createdAt · action |
| Team | Club identity | id | — | slug · name · shortName | — |
| Player | Squad member | id | teamId → Team.id | teamId, jerseyNumber · teamId, fullName | teamId · role |
| Match | Stable fixture and last sequence | id | homeTeamId → Team.id<br>awayTeamId → Team.id<br>tossWinnerTeamId → Team.id<br>currentCycleId → MatchCycle.id<br>battingTeamId → Team.id<br>bowlingTeamId → Team.id<br>winnerTeamId → Team.id | publicId · currentCycleId | status, scheduledStart · homeTeamId · awayTeamId |
| MatchCycle | Simulation state per run | id | matchId → Match.id<br>tossWinnerTeamId → Team.id<br>winnerTeamId → Team.id | matchId, cycleNumber | matchId, status |
| MatchPlayer | Cycle lineup | id | matchId → Match.id<br>cycleId → MatchCycle.id<br>teamId → Team.id<br>playerId → Player.id | cycleId, playerId · cycleId, teamId, battingOrder | matchId · playerId |
| Innings | Legal balls and totals | id | matchId → Match.id<br>cycleId → MatchCycle.id<br>battingTeamId → Team.id<br>bowlingTeamId → Team.id | cycleId, inningsNumber | matchId |
| Ball | Committed delivery | id | matchId → Match.id<br>cycleId → MatchCycle.id<br>inningsId → Innings.id<br>batterId → Player.id<br>nonStrikerId → Player.id<br>bowlerId → Player.id<br>dismissedPlayerId → Player.id | idempotencyKey · matchId, seq | cycleId, inningsNumber, seq · cycleId, seq · inningsId, over · batterId · bowlerId |
| BattingStatistics | Batting aggregates | id | cycleId → MatchCycle.id<br>inningsId → Innings.id<br>playerId → Player.id<br>dismissedByBowlerId → Player.id | inningsId, playerId | cycleId, inningsNumber · playerId · matchId |
| BowlingStatistics | Bowling aggregates | id | cycleId → MatchCycle.id<br>inningsId → Innings.id<br>playerId → Player.id | inningsId, playerId | cycleId, inningsNumber · playerId |
| Partnership | Batting stand | id | cycleId → MatchCycle.id<br>inningsId → Innings.id<br>batter1Id → Player.id<br>batter2Id → Player.id | inningsId, wicketNumber | cycleId |
| MatchEvent | Match milestones | id | matchId → Match.id<br>cycleId → MatchCycle.id | — | matchId, createdAt · cycleId, createdAt · cycleId, seq |
| MatchSnapshot | State checkpoints | id | matchId → Match.id<br>cycleId → MatchCycle.id | cycleId, seq, reason | matchId, seq |
| OutboxEvent | Pending publication | id | — | — | publishedAt, createdAt · aggregateType, aggregateId |
| SimulatorControl | Desired simulator state | matchId | — | — | — |
| SimulatorHeartbeat | Daemon liveness | matchId | — | — | — |
| Prediction | Over pick and settlement | id | matchId → Match.id<br>cycleId → MatchCycle.id<br>userId → User.id | cycleId, userId, innings, over | matchId, cycleId · userId |
| ChatMessage | Fan post | id | matchId → Match.id<br>userId → User.id | — | matchId, createdAt |
| ChatReport | Moderation report | id | — | — | messageId |
| UserMute | Timed chat restriction | id | — | — | userId |
| AICommentary | Delivery line and source | id | matchId → Match.id<br>cycleId → MatchCycle.id | matchId, seq | matchId, seq |
| AIInningsSummary | Innings highlights | id | matchId → Match.id<br>cycleId → MatchCycle.id | cycleId, innings | — |
| AIConversation | Conversation metadata | id | userId → User.id | — | — |
| AIConversationMessage | Conversation turns | id | conversationId → AIConversation.id | — | conversationId |
| PushSubscription | Web Push destination | id | userId → User.id | endpoint | userId |
| NotificationPreference | Notification choices | id | userId → User.id | userId | — |

## Write and recovery invariants

1. A [simulation step](../packages/database/src/simulation/simulation-service.ts) takes a transaction-scoped advisory lock for the public match. The committed state determines the next sequence. The unique pair `(matchId, seq)` rejects collisions. Updating the delivery, aggregates, progression, predictions and outbox together prevents a published partial score.
2. An admin retry can provide an idempotency key. Keep it stable for retries of the same action. A new intentional step needs a new key. Leadership and row constraints serve different purposes.
3. [Pick submission](../apps/api/src/modules/predictions/predictions.service.ts) takes the same match lock. The cycle/user/innings/over key rejects a second pick. Lock at the first stored delivery, settle only unsettled rows after six legal balls, cancel remaining picks at the end. Recomputing rank from results avoids incrementing a separate counter twice.
4. Restart from committed cycle state. Query the match index with `seq > cursor ORDER BY seq ASC` for replay. An outbox retry can repeat an event after a publish/ack failure. Consumers still deduplicate. PostgreSQL durability depends on persistent storage, backups and tested restoration.
5. Commentary uses match plus sequence, summaries use cycle plus innings. Conversation tables describe schema capability. The current Ask endpoint derives facts per request and requires no conversational memory.

See [architecture](ARCHITECTURE.md) for process boundaries and [security](SECURITY.md) for session storage.
