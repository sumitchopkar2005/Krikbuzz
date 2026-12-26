# Final requirements traceability matrix

Date: 2026-12-26. Base commit: `6f3456f`.

| Req | Requirement | Status | Source files | Verification evidence | Remaining work |
|---|---|---|---|---|---|
| M1 | Authentication and roles | Completed and verified | `apps/api/src/modules/auth/*` | 37 unit, 30+9 integration, 14 contract tests pass | none |
| M2 | Accurate persistent live feed | Completed and verified | `packages/database/src/simulation/*`, `apps/api/src/modules/matches/*` | Phase 1 simulation tests pass | none |
| M3 | Realtime fan-out and ordered reconnect replay | Completed and verified | `apps/api/src/realtime/ws-server.ts`, `apps/web/src/lib/ws-client.ts`, `live-feed.ts` | 50/100/250/500-client tests: 0 missing/dup/out-of-order; reconnect 0 missing | frontend WS integration not browser-tested |
| M4 | Predictions and leaderboard | Completed and verified | `apps/api/src/modules/predictions/*`, `apps/web/.../predictions/page.tsx` | Manual submit accepted + settled; history/accuracy UI added | distributed leaderboard UI test not run |
| M5 | Fan chat, rate limit, AI moderation | Partially implemented | `chat.service.ts`, `chat.routes.ts`, `services/ai.ts` | 6 new chat tests pass (401, 201, 422, 429, mute, 403) | real LLM moderation blocked (no credentials) |
| M6 | Non-blocking AI commentary and grounded Ask | Partially implemented | `apps/worker/src/index.ts`, `services/ai-queue.ts`, `ask.service.ts` | Worker processed 12 commentary + 3 summary jobs (fallback) | real LLM blocked (no credentials) |
| M7 | Responsive professional UX | Implemented but not verified | `apps/web/src/**` | typecheck + production build pass; lint 0 errors | fresh browser/visual check not run |
| G1 | Two-instance WebSocket scaling with Redis | Implemented but not verified | `docker-compose.yml`, `nginx/default.conf` | `docker compose config` passes | distributed run/load test not completed |
| G2 | AI innings summary (3 highlights) | Completed and verified (fallback path) | `apps/worker`, `analytics.service.ts`, commentary page | 3 summaries persisted; API returns 3 highlights | real LLM path blocked |
| B1 | Wicket Web Push | Partially implemented | `push.service.ts`, `sw.js`, `push-client.ts` | endpoints tested, VAPID key returned | real browser delivery not verified |
| B2 | Offline PWA scorecard | Partially implemented | `manifest.json`, `sw.js` | files exist | browser offline test not run |
| B3 | Voice Ask the Match | Partially implemented | `ask/page.tsx` | mic + speech synthesis code | browser voice test not run |

Other features added this pass:
- Outbox recovery publisher (`outbox-publisher.ts`).
- BullMQ AI worker (`apps/worker`).
- Mute/suspend/unmute/unsuspend chat moderation.
- Deterministic win probability endpoint and UI card.
- Admin AI/WS monitoring endpoint and page.
- Push subscription frontend card.
- Prediction history, accuracy, streak and rank UI.
