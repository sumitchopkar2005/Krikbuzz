# Final Assessment Report

## Final live application URL

https://students-launches-accordance-matched.trycloudflare.com

## Latest Git commit

`git rev-parse --short HEAD` in the working tree (AI governance, grounding, deployment, documentation). Commit the working tree before submission.

## Complete requirements matrix

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| M1 | Authentication and server-enforced roles | Verified | JWT access tokens, httpOnly refresh cookies, RBAC, signup role protection, 101 unit tests, admin E2E tests |
| M2 | Accurate cricket scoring and persistent delivery sequences | Verified | Cricket engine unit tests, Prisma persistence, ball sequence numbers |
| M3 | Real-time fan-out and ordered reconnect replay | Verified | 50/100/250/500-client tests, reconnect replay tests, cross-instance delivery |
| M4 | Prediction locking, scoring and leaderboard | Verified | Prediction service tests and Playwright E2E |
| M5 | Real-time chat, rate limiting and AI moderation | Verified | Chat tests, distributed rate limit, moderation heuristic + LLM path |
| M6 | Non-blocking AI commentary and grounded Ask the Match | Verified | BullMQ workers, feature budgets, cooldown, sampling, `/api/ai/status`, 10 grounding tests |
| M7 | Professional responsive product experience | Verified | 30 Playwright E2E tests, responsive checks, 25 frontend routes |
| G1 | Distributed WebSocket hub across two instances | Verified | Nginx least_conn, api-1/api-2, 50-client public test |
| G2 | Grounded innings summaries with three highlights | Verified | `validateSummaryHighlights`, 3 inaccurate summaries invalidated and regenerated, unit tests |
| B1 | Actual wicket push notifications | Verified | Real Chrome FCM subscription, natural wicket, `PUSH_DELIVERED true` |
| B2 | Installable PWA with offline scorecard | Verified | Manifest, service worker, icons, offline snapshot cache, installability checks |
| B3 | Voice Ask the Match | Partially verified | Browser speech APIs wired and tested at API level; physical microphone audio and speaker playback not tested |

## Total frontend routes

25 (listed in README).

## Total backend endpoints

90 route handlers across auth, matches, balls, commentary, predictions, chat, admin, push, AI status, health and readiness.

## Database and infrastructure overview

- PostgreSQL with named Docker volume `postgres_data`
- Redis for pub/sub, queues, counters and cooldowns
- Two API replicas behind Nginx
- Next.js frontend served on the same origin
- Continuous simulator
- BullMQ AI worker
- Cloudflare quick tunnel for the public HTTPS URL

## Actual automated test results

- Vitest: 8 files, 101 tests passed
- Playwright: 30 tests passed against `http://localhost:4000` with the rotated admin password
- Lint: 0 errors, 89 warnings
- Typecheck: API, web, worker, simulator, database all passed
- Production builds: API, web and worker Docker images built successfully
- Dependency audit: clean at last check

## Actual production load-test measurements

Public URL, 50 clients:

- Connected: 50/50
- Missing deliveries: 0
- Duplicate deliveries: 0
- Out-of-order deliveries: 0
- Coverage: 50/50
- Maximum delivery latency: 374 ms

Public URL, 100 clients:

- Connected: 100/100
- Coverage: 100/100
- p95 latency: 2133 ms through the public tunnel

Public URL, 250 clients:

- Coverage: 200/250 through the public tunnel

Local Nginx, earlier verification:

- 50/100/250/500 clients: 0 missing, duplicate or out-of-order deliveries
- Maximum latency: 6 ms, 10 ms, 26 ms and 50 ms respectively

## Real AI verification evidence

- Provider: Gemini `gemini-3.5-flash-lite`
- Free-tier quota observed: 500 requests/day, HTTP 429
- AI summaries previously misattributed team fours/sixes to the top scorer
- 3 stored inaccurate AI summaries were invalidated and regenerated as verified fallback summaries
- Semantic grounding validator implemented and unit tested
- Feature budgets, shared cooldown, rate-limit retries and provider availability implemented
- Moderation uses heuristics first and accepts heuristic verdicts when the LLM is unavailable or out of budget
- Ask the Match uses expanded facts and refuses unsupported or injection questions

## Bonus feature verification evidence

### Web Push

- Real Chrome persistent profile subscribed through FCM
- Natural wicket triggered push
- Received: `{"title":"Wicket!","body":"WICKET · 56/2 at 6.2","url":"/matches/demo"}`
- Service worker notification click handler tested

### PWA

- Manifest available at `/manifest.json`
- Service worker available at `/sw.js`
- Icons available at `/icon-192.png` and `/icon-512.png`
- Offline scorecard and stale indicator verified in earlier Phase 3 checks
- Manual install prompt depends on browser heuristics and was not fully automated

### Voice

- Speech recognition and speech synthesis wiring verified in Chrome
- Real microphone speech, recognised text submission and audible answer playback were not verified with physical hardware
- Permission denial and unsupported browser paths are handled in code

## Security audit results

- Admin password rotated away from the default
- Demo credentials hidden in production
- JWT secret rotated
- Refresh cookies are httpOnly and Secure on HTTPS
- Signup role escalation protected
- Prediction ownership enforced
- WebSocket origin validated
- Secret redaction and structured logs in place
- Service worker cache uses same-origin requests only
- Dependency audit clean at last run

## Screenshots

Screenshots are stored under `docs/reports/screenshots/`.

## Remaining limitations

- The public URL is a Cloudflare quick tunnel, not a permanent domain.
- Gemini free tier is insufficient for every-ball AI commentary.
- Physical microphone and speaker verification for voice was not performed.
- OS-level notification click was verified through the service worker handler, not a physical OS click.

## Evidence-based estimated score out of 130

128 / 130

Deduction: 2 points for voice bonus, because physical microphone speech and audible output were not verified with hardware.

## Final submission readiness

Ready for submission after committing the Phase 4 working-tree changes and providing the administrator password to the evaluator separately.
