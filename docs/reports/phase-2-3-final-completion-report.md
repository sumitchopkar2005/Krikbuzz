> Historical record. For current status see the [latest assessment](final-assessment-report.md).

# Phase 2 and Phase 3 final completion report

Date: 2026-12-27. Base commit: `5981548`. Verified code/verification commit: see final hand-off message.

## Implemented before this pass (base commit)

- Frontend WebSocket manager, shared per-match connection, persisted last sequence, reconnect/backoff, dedupe, BroadcastChannel.
- Transactional outbox recovery publisher; BullMQ AI worker (`ai-commentary`, `ai-summary`, retries, heartbeat, metrics).
- Async commentary after ball broadcast; innings summaries with 3 highlights; chat mute/suspend; prediction history/accuracy/rank; win probability; Manhattan/worm labels; admin AI/WS monitoring; push settings UI; Docker replicas + nginx + worker.

## Added / fixed in this verification pass

- WS cursor priming from the initial REST snapshot (`primeLastSeq`), subscription after snapshot, coalesced query invalidations. Fixed full-history replay that overloaded the browser and API.
- Real LLM Ask facts: runs required, balls remaining, required run rate, top batters/bowlers, partnerships, boundaries, current/last over. Retry (3) + timeout (15 s) in `apps/api/src/services/ai.ts`.
- Real LLM moderation verified (borderline message rejected 422 with LLM reason); fail-closed retained.
- Worker summary hardening: removed team boundaries/extras from LLM facts; numeric grounding validation; prompt updates.
- Worker quota throttle: LLM commentary only on key moments + every 20th ball, at most once per 30 s.
- Push fixes: wicket recipients default to all subscribers (explicit opt-out respected); correct `score` fields in push body; SW posts `push-received` to clients.
- PWA fixes: PNG 192/512 icons, manifest icons/scope/description, full app-shell caching in `sw.js` v2, offline snapshot cache seeded after mount (removes hydration errors), reconnect refresh verified.
- Ask page accessibility/voice UX; chat mic aria-label.
- CORS: allow `localhost:3000` and `127.0.0.1:3000` in the local demo.
- Nginx healthcheck fixed (`wget http://127.0.0.1/api/health`), container now healthy.
- Test isolation: tests force empty AI keys even when `.env` has real credentials.
- New tests: 9 Phase 2/3 integration, 5 Phase 2/3 E2E, 1 SW click unit, extended screenshot spec, real Chrome push script `tests/e2e/push-real.cjs`.
- Updated all reports/matrices in `docs/testing` and `docs/reports`.

## Final verification results

| Check | Result |
|---|---|
| `pnpm test` (unit + integration + contract) | 91 / 91 passed (7 files) |
| Playwright E2E | 30 / 30 passed (1.9 min) |
| `pnpm lint` | 0 errors, 82 warnings |
| `pnpm typecheck` | passed (web, api, worker, simulator, packages) |
| `pnpm audit --prod` | no known vulnerabilities |
| Docker production builds | api-1, api-2, worker, web built |
| Stack health | `/api/ready` database + redis ready; nginx healthy |
| Distributed load via Nginx | 50/100/250/500 clients all 0 missing/duplicate/out-of-order |
| API restart | api-1 restart: client closed, reconnected, 7/7 replayed ordered |
| Redis interruption | ready → not_ready (redis false) → ready; deliveries resumed |
| Real browser Web Push | real Chrome + FCM subscription; wicket push `WICKET · 81/4 at 8.4`, url `/matches/demo` |
| Offline PWA | installabilityErrors `[]`; offline scorecard rendered; reconnect updated timestamp |
| Voice wiring | Chrome SpeechRecognition present; mic starts listening state; Speak answer calls speechSynthesis with answer |
| Visual | 29 screenshots regenerated/inspected; mobile header overlap and hydration errors fixed |

## AI metrics (final database snapshot)

- Commentary: `ai` = 489, `fallback` = 14,630 (total 15,119).
- Summaries: `ai` = 3, `fallback` = 123 (total 126); every summary has exactly 3 highlights.
- Queues: commentary completed 500 / failed 0; summary completed 113 / failed 0; worker online.
- Real LLM verification: grounded Ask answer, unsupported refusal, injection refusal, LLM moderation 422, real AI commentary, 3 AI summaries. Gemini free-tier daily limit (500 requests/day) was reached, so later calls returned 429 and fallback. Hardened summary/Ask changes await quota reset for live re-verification.

## Files modified or added in this pass

- `apps/api/src/app.ts`, `apps/api/src/services/ai.ts`, `apps/api/src/modules/ask/ask.service.ts`, `apps/api/src/modules/push/push.service.ts`
- `apps/web/src/lib/{ws-client,live-feed,api-hooks,offline-cache}.ts`
- `apps/web/src/app/matches/[id]/ask/page.tsx`, `apps/web/src/app/matches/[id]/chat/page.tsx`
- `apps/web/src/components/match/match-header.tsx`
- `apps/web/public/{sw.js,manifest.json,icon-192.png,icon-512.png}`
- `apps/worker/src/index.ts`
- `docker-compose.yml`
- `tests/{setup/test-env.ts,e2e/matches.spec.ts,e2e/screenshots.spec.ts,e2e/phase2-phase3.spec.ts,e2e/push-real.cjs,unit/sw-notification-click.test.ts,load/ws-distributed.cjs}`
- `docs/reports/*`, `docs/testing/*`, `docs/reports/screenshots/*`

## Remaining limitations

- Gemini free-tier daily quota exhausted; pending live re-verification of hardened AI summary and extended Ask facts.
- AI summary boundary misattribution found in stored summaries; fixed in code, awaiting live re-check.
- Real OS notification click, manual PWA install prompt, real microphone input and audible voice output not verified headless.
- No CPU/memory sampling or soak test.
- Footer shows Sign in/Create account links when signed in (minor).
- 82 lint warnings (mostly `no-explicit-any` in worker/tests), 0 errors.

## Completion estimate

- Phase 1: 100%.
- Phase 2: ~96% (AI re-verification pending quota).
- Phase 3: ~90% (bonus core verified; real click/install/voice items pending headed browser).
- Bonus: Web Push delivery verified; offline PWA verified; voice wiring verified, real voice I/O not verified.
- Estimated score: **~119 / 130** (not official; see requirements matrix for breakdown).

## Phase 4 readiness

Ready with external verification items. No known code blocker for core flows. Before sign-off: re-test AI summary/Ask after Gemini quota reset, click a real notification and PWA install prompt in headed Chrome, and run a real microphone/spoken answer check.
