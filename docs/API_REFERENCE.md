# HTTP and WebSocket reference

Use [Render](https://krikbuzz-api-2dsv.onrender.com/api/docs/) or `http://localhost:4000`. See the [router mounts](../apps/api/src/app.ts), [handlers](../apps/api/src/modules), [Zod contracts](../packages/contracts/src/schemas.ts) and [OpenAPI JSON](https://krikbuzz-api-2dsv.onrender.com/api/openapi.json). Some supplemental OpenAPI responses are generic. Tables name the principal JSON fields. A dash means no input beyond the path. `?` introduces query parameters, otherwise send JSON.

**Access** Public requires no token. User accepts a signed-in fan or administrator through `Authorization: Bearer <access-token>`. Admin adds a server-side role check. Session routes accept a refresh credential. Use `credentials: 'include'` for browser sessions. The Vercel client sends auth through its own origin.

**Common errors** Expect `{"error":{"code":"…","message":"…"}}`. Malformed input can produce 400, missing authentication 401, forbidden role or origin 403, unknown record 404, state conflicts 409, large JSON 413, invalid fields 422, throttling 429 and dependency failures 503. Do not blindly retry writes. A route parameter such as `:id` is a resource identifier. Match reads accept `demo`. Use returned public fixture IDs when editing. Common IDs are trimmed to 1–120 characters.


## Service and discovery

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `GET /api/health` | Public | Process liveness | – | 200 status ok |
| `GET /api/ready` | Public | Dependency readiness | – | 200 status, checks, timestamp or 503 not_ready |
| `GET /api/ai/status` | Public | Provider availability | – | 200 provider, model, configuration and cooldown |
| `GET /api/openapi.json` | Public | Machine contract | – | 200 OpenAPI document |
| `GET /api/docs/` | Public | Interactive explorer | – | 200 Swagger UI HTML |

## Accounts

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `POST /api/auth/signup` | Public | Register fan | name, email, password | 201 Session or 409 duplicate |
| `POST /api/auth/login` | Public | Sign in | email, password (1–200) | 200 Session or 401 invalid credentials |
| `POST /api/auth/refresh` | Session | Rotate refresh token | Refresh | 200 Session or 401 invalid or missing token, 403 untrusted origin |
| `POST /api/auth/logout` | Session | End session and clear cookie | Refresh | 200 success, idempotent |
| `POST /api/auth/change-password` | User | Revoke sessions and issue replacement | currentPassword (1–200), newPassword | 200 success plus Session or 400 wrong or unchanged password |
| `GET /api/auth/me` | User | Current profile | – | 200 user with preferences |
| `PATCH /api/users/me` | User | Edit profile | name or email or both | 200 user or 409 duplicate |
| `PATCH /api/users/me/preferences` | User | Edit preferences | partial Preferences | 200 preferences |

## Discovery and play

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `GET /api/teams` | Public | Browse teams | – | 200 teams[] |
| `GET /api/teams/:id` | Public | Team detail | – | 200 team |
| `GET /api/teams/:id/players` | Public | Squad | – | 200 players[] |
| `GET /api/players/:id` | Public | Player detail | – | 200 player |
| `GET /api/matches` | Public | Discover fixtures | ?status, q up to 80 chars, limit 1–100 (60) | 200 matches[], total |
| `GET /api/matches/:id` | Public | Live view | – | 200 match with teams, score and cycle |
| `GET /api/matches/:id/balls` | Public | Recover deliveries | ?since nonnegative cursor up to 10 digits | 200 balls[] in ascending order |
| `GET /api/matches/:id/cycles` | Public | Browse runs | – | 200 matchId, currentCycleId, cycles[] |
| `GET /api/matches/:id/scorecard` | Public | Batting and bowling | ?cycleId | 200 scorecard with innings[] |
| `GET /api/matches/:id/stats` | Public | Charts | ?cycleId | 200 match and innings statistics |
| `GET /api/matches/:id/partnerships` | Public | Wicket stands | ?cycleId | 200 matchId, cycleId, innings[] |
| `GET /api/matches/:id/commentary` | Public | Read lines | ?cycleId, innings 1 or 2, filter, beforeSeq, limit 1–200 (40) | 200 items[], nextBeforeSeq, hasMore, latestSeq |
| `GET /api/matches/:id/win-probability` | Public | Model estimate | ?cycleId | 200 estimate, model and inputs when available |
| `GET /api/matches/:id/summary` | Public | Innings highlights | ?cycleId | 200 summaries[] with innings, highlights and source |
| `POST /api/matches/:id/simulate` | Admin | Commit one delivery | optional idempotencyKey (8–100) or Idempotency-Key header | 200 seq, cycleId, ball, events, result, idempotent or 409 unavailable match |

## Participation

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `POST /api/matches/:id/predictions` | User | Pick open over | innings 1–2, over 1–50, bucket, optional cycleId | 201 predictionId, matchId, cycleId, innings, over, bucket, status or 409 locked, duplicate or inactive |
| `GET /api/matches/:id/predictions/me` | User | Review picks | – | 200 points, correct, accuracy, currentStreak, rank, history[] |
| `GET /api/matches/:id/leaderboard` | Public | Rank fans | ?cycleId | 200 entries[] with cycle context when available |
| `POST /api/matches/:id/ask` | User | Ask a recorded question | question 1–500 chars | 200 answer including refusals |
| `GET /api/matches/:id/chat` | Public | Recent messages | ?limit 1–100 (50) | 200 messages[] |
| `POST /api/matches/:id/chat` | User | Send | nonblank text 1–500 | 201 chat event or 403 restricted, 422 rejected, 429 limited, 503 unavailable |
| `POST /api/matches/:id/chat/:messageId/report` | User | Report message | optional reason up to 200 | 200 ok |
| `DELETE /api/matches/:id/chat/:messageId` | Admin | Remove message | – | 200 ok |
| `POST /api/matches/:id/chat/users/:userId/mute` | Admin | Restrict this match | Restriction | 201 muteId, userId, mutedUntil, scope |
| `POST /api/matches/:id/chat/users/:userId/suspend` | Admin | Restrict all chat | Restriction | 201 suspensionId, userId, suspendedUntil, scope |
| `POST /api/matches/:id/chat/users/:userId/unmute` | Admin | Lift match restriction | – | 200 ok, removed |
| `POST /api/matches/:id/chat/users/:userId/unsuspend` | Admin | Lift global restriction | – | 200 ok, removed |

## Notifications

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `GET /api/push/vapid-public-key` | Public | Browser application key | – | 200 publicKey |
| `POST /api/push/subscribe` | User | Register device | HTTPS endpoint, p256dh, auth | 201 id or 400 unsupported endpoint, 409 wrong owner |
| `POST /api/push/unsubscribe` | User | Remove own subscription | endpoint string | 200 ok |
| `GET /api/notifications/preferences` | User | Read push options | – | 200 notification settings |
| `PATCH /api/notifications/preferences` | User | Update push options | partial booleans wickets, inningsEnd, matchResult | 200 updated settings |

## Administration

| Contract | Access | Purpose | Input | Response and exceptions |
|---|---|---|---|---|
| `GET /api/admin/dashboard` | Admin | Overview | – | 200 users, teams, players and operational totals |
| `GET /api/admin/analytics` | Admin | Usage | – | 200 users, matches, cycles and prediction aggregates |
| `GET /api/admin/audit-logs` | Admin | Action history | ?page 1–10000, limit 1–100 (25) | 200 paginated audit records |
| `GET /api/admin/system/health` | Admin | Dependencies | – | 200 status, uptime and checks |
| `GET /api/admin/ws/metrics` | Admin | Connection load | – | 200 instance and aggregate metrics |
| `GET /api/admin/ai/metrics` | Admin | Provider health | – | 200 provider, queues and counters |
| `GET /api/admin/chat/reports` | Admin | Review reports | – | 200 reports[] with message when available |
| `GET /api/admin/operations` | Admin | Search and inspect jobs | ?q up to 100 | 200 users, pending, oldest, subscriptions, predictions, failed, queuesAvailable |
| `POST /api/admin/jobs/:queue/:job/retry` | Admin | Retry failed job | ai-commentary or ai-summary, job 1–200 word characters or hyphens | 200 ok or 409 not failed |
| `GET /api/admin/simulator/status` | Admin | Inspect daemon | – | 200 match and simulator state |
| `POST /api/admin/simulator/start` | Admin | Request running state | – | 200 simulator state |
| `POST /api/admin/simulator/pause` | Admin | Pause in enabled development | optional reason up to 200 | 200 state or 409 PAUSE_DISABLED |
| `POST /api/admin/matches` | Admin | Schedule fixture | Fixture | 201 id |
| `PATCH /api/admin/matches/:id` | Admin | Edit upcoming fixture | Fixture or status ABANDONED | 200 ok or 409 protected or started |
| `GET /api/admin/teams` | Admin | List teams | – | 200 teams[] with player counts |
| `POST /api/admin/teams` | Admin | Add team | Team | 201 team or 409 conflict |
| `PATCH /api/admin/teams/:id` | Admin | Edit team | nonempty partial Team | 200 team or 409 conflict |
| `DELETE /api/admin/teams/:id` | Admin | Delete unused team | – | 200 success or 409 in use |
| `GET /api/admin/players` | Admin | List players | ?teamId | 200 players[], total |
| `POST /api/admin/players` | Admin | Add player | Player | 201 player or 409 conflict |
| `PATCH /api/admin/players/:id` | Admin | Edit player | nonempty partial Player | 200 player or 409 conflict |
| `DELETE /api/admin/players/:id` | Admin | Delete unused player | – | 200 success or 409 in use |

## Field rules

- Session includes `token`, `refreshToken`, `expiresIn` and `user`. Refresh accepts `{}` with cookie or a `refreshToken` string of 10–300 characters. Keep both tokens private. Signup and new passwords require 8–72 characters with a letter and digit. Name length is 2–80 and email must be valid, at most 254 characters.
- Preferences accept `theme` (light, dark, system), boolean `notificationsEnabled` and `liveRefreshEnabled`, and nullable `favouriteTeamId`.
- Match status filters are all, live, upcoming, innings_break, completed and abandoned. Omit `cycleId` for current context. Commentary filters are all, wickets, boundaries and extras. Pass the returned cursor as `beforeSeq` for older pages.
- Prediction buckets are `0-5`, `6-10` and `11+`. Only the open over in the active innings is accepted. Restriction takes integer `minutes` from 1 to 43,200 (default 60) and optional `reason` up to 200 characters.
- Push keys use URL-safe base64, 87 characters for `p256dh` and 22 for `auth` before optional padding. Only supported push hosts pass the [endpoint check](../apps/api/src/modules/push/push.service.ts).
- Fixture requires `title` (3–120), `venue` (2–120), date `scheduledStart`, distinct `homeTeamId` and `awayTeamId`. Updates require an unstarted, non-demo fixture.
- Team requires `name` (2–60), `shortName` (2–5 letters), `primaryColor` and `secondaryColor` in six-digit hex with leading #, `description` (10–600). Optional `homeVenue` (2–120) and `logoKey` (hawks, dynamos, nomads, comets, cobras, falcons).
- Player requires `teamId`, `fullName` (2–80), `jerseyNumber` (1–99), `role` (BATTER, BOWLER, ALL_ROUNDER, WICKETKEEPER). Optional `battingStyle` (Right-hand bat or Left-hand bat), `bowlingStyle` (up to 80) and `imageUrl` (URL up to 300).

## Reading responses

See the [response types](../packages/contracts/src/dto.ts) for nested fields.

| Resource | Interpretation |
|---|---|
| Ball | `seq` orders deliveries. `legalBall` determines over progress. `batRuns`, `extraRuns`, `totalRuns`, `eventType`, `isWicket` and `score` distinguish the outcome from the running total. |
| Scorecard | Read `matchId`, `cycleId` and `innings[]`. Each innings includes batting and bowling teams, totalRuns, wickets, legalBalls, overs, target and extras. |
| Probability | The estimate contains battingTeamId, battingTeamProbability and bowlingTeamProbability when available. The response names the model and its inputs. |
| Leaderboard | Entries contain rank, userId, displayName, totalPoints, correct, total and accuracy. Sort by points and correct picks descending, then name ascending. |
| Simulator | Inspect running, heartbeatAt, intervalMs, pauseAllowed, desiredState and current cycle progress. |
| Audit and monitoring | Audit pages return logs, total, page and limit. AI metrics include provider, worker, queues, commentary, summaries and push counts. |

## Try it

```sh
API=https://krikbuzz-api-2dsv.onrender.com
curl "$API/api/health"
curl "$API/api/matches/demo/balls?since=0"
curl "$API/api/matches/demo/leaderboard"
curl -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"question":"Who is the top scorer?"}' "$API/api/matches/demo/ask"
```

Use your own ephemeral token. An illustrative prediction body is `{"innings":1,"over":4,"bucket":"6-10"}`. Select the actual open over first.

## WebSocket subscription

Open `wss://krikbuzz-api-2dsv.onrender.com/ws?matchId=demo&since=0` or `ws://localhost:4000/ws?matchId=demo&since=0`. The URL subscribes immediately. No bearer token or subscribe frame is necessary. Start at the last applied sequence if a snapshot exists.

```json
{"type":"ball","seq":7,"matchId":"demo","cycleId":"example","innings":1,"over":2,"ballInOver":1,"eventType":"FOUR","totalRuns":4,"score":{"runs":12,"wickets":0,"overs":"1.1"}}
```

This is an illustrative envelope. Live messages may also carry `sentAt`. Replay ends with `{"type":"synced","lastSeq":7}`. Apply only the next contiguous sequence. Discard duplicates, recover gaps through the balls endpoint or reconnect with backoff. Sequence continues across cycles.

| Other type | Data and action |
|---|---|
| `pong` | Reply with `ts` to a client JSON message `{"type":"ping"}` |
| `chat` | messageId, userId, displayName, text and timestamp |
| `commentary.created` | seq, text and source for a delivery |
| `innings.summary` | innings, highlights and source |
| `leaderboard.updated`, `match.completed` | Refresh the corresponding REST view |

Only ball history is replayable. Refresh other resources after reconnect. The [server](../apps/api/src/realtime/ws-server.ts) closes invalid origins or cursors with 1008, oversized data with 1009, internal replay errors with 1011 and overloaded or slow connections with 1013.
