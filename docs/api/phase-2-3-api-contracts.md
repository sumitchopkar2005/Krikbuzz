# Phase 2 and Phase 3 API contracts

## WebSocket
- `WS /ws?matchId=<id>&since=<seq>`
- Replay: server sends persisted balls with seq > since, then `{ type: 'synced', lastSeq }`.
- Live events: `{ type: 'ball', ... }`, `{ type: 'chat', ... }`, `{ type: 'commentary.created', ... }`, `{ type: 'leaderboard.updated', ... }`.
- Heartbeat ping/pong every 30s; idle clients terminated.

## Predictions
- `POST /api/matches/:id/predictions` body `{ innings, over, bucket }` bucket in `0-5|6-10|11+`. Returns 201.
- `GET /api/matches/:id/leaderboard` returns entries.
- `GET /api/matches/:id/predictions/me` returns user stats.
- Scoring: exact bucket 10, adjacent 3, else 0.

## Chat
- `POST /api/matches/:id/chat` body `{ text }`. Rate limit 5/10s per user. Moderation rejects abusive/prompt-injection.
- `GET /api/matches/:id/chat?limit=`.
- `POST /api/matches/:id/chat/:messageId/report`.
- `DELETE /api/matches/:id/chat/:messageId` (admin).

## Ask the Match
- `POST /api/matches/:id/ask` body `{ question }`. Returns `{ answer }` grounded in match facts.

## Push
- `POST /api/push/subscribe`, `POST /api/push/unsubscribe`.
- `GET /api/notifications/preferences`, `PATCH /api/notifications/preferences`.

## Admin
- `GET /api/admin/ws/metrics`, `GET /api/admin/analytics`, `GET /api/admin/chat/reports`.
