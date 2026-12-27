# Operating Krikbuzz Live

## Bring up the assessment host

Use a dedicated Linux host with Docker Compose v2.24.4 or newer and a public DNS record. Allow inbound TCP 80 and 443 for Caddy. Keep internal services private. The overlay resets database, cache, web and Nginx host ports. Caddy terminates HTTPS and forwards WebSocket upgrades to Nginx. Two API processes share PostgreSQL, Redis and one signing secret. Named volumes preserve PostgreSQL, Redis AOF and certificates. Back up the database, Redis and keys before upgrading. An existing installation using an anonymous Redis volume needs its data migrated before switching volumes.

Copy .env.example to a private .env. Replace **all** example secrets before first seed. Use a URL-safe database password, a random JWT secret of at least 32 characters, different fan and admin passwords and a stable VAPID pair. Set SITE_HOST to the bare DNS name, WEB_ORIGIN to its https origin, NEXT_PUBLIC_API_URL empty, NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=false, COOKIE_SECURE=true and ALLOW_SIMULATOR_PAUSE=false. Keep provider credentials server-side. Changing seed passwords does not update existing users.

```sh
docker compose -f docker-compose.yml -f compose.production.yaml config -q
docker compose -f docker-compose.yml -f compose.production.yaml up --build -d
docker compose -f docker-compose.yml -f compose.production.yaml ps
curl -fsS https://YOUR_HOST/api/ready
BASE_URL=https://YOUR_HOST node tests/load/ws-distributed.cjs 50 60000
```

Run the client from an independent synchronised clock. Check /api/health, /api/ready, login, live scores, reconnect, push and both replicas. Verify backups and restore on a separate database. Monitor worker heartbeat, failed jobs, outbox age, AI denials and Redis persistence. Rebuild the previous known-good revision on rollback after checking migration compatibility. Never reset demo fixtures in production.

## Security and trust

Use the edge as the only public ingress. The API trusts one proxy hop. Public origin configuration must match the address bar. Sessions use short-lived bearer tokens and rotating refresh cookies. Admin routes authenticate and check the database role. Push endpoint ownership and provider checks run server-side. Only public scorecard navigation pages and public assets are eligible for service worker caching. Never include .env, keys, browser profiles, test traces or a Git directory in the submission.

## AI capacity

Set AI_PROVIDER=gemini, AI_MODEL to an enabled Gemini model ID, AI_API_KEY to its authorised key and AI_TIMEOUT_MS=12000. Do not set a different provider's key as a fallback. Use a single provider project and Redis budget domain across replicas. Redis counters reserve one unit per attempt in UTC, including retries. The provider's own limits and reset time still apply. When Redis is unavailable, requests can be denied. Verify the account's actual limits before increasing the application ceilings.

At 2.5 seconds per delivery, budget for 34,560 singles per day and 24 per minute plus additional traffic. A 400 ms batch window cannot combine normal deliveries 2.5 s apart. Size for singles. For example, a workload with 400 summary calls, 1,000 Ask calls and 2,000 moderation calls needs 37,960 calls/day without retries. With up to three attempts for every call, reserve 103,680 commentary, 1,200 summary, 3,000 Ask and 6,000 moderation attempts. Because the commentary cap also preserves the full priority allowance, a conservative total is 124,080. These are engineering ceilings, not quota grants. Configure AI_DAILY_TOTAL_BUDGET and AI_DAILY_{COMMENTARY,SUMMARY,ASK,MODERATION}_BUDGET accordingly only when authorised. Validate token and per-minute capacity separately. Six concurrent commentary tasks permit roughly 15 seconds per delivery at steady state with no headroom. Increase concurrency only after measuring provider latency. Ordinary fallback records are not AI coverage. Failed jobs can be inspected and retried in monitoring. Existing fallback records need a separate verified regeneration policy.

## Verification

Use TEST_DATABASE_URL for disposable data only. Run pnpm build:packages, pnpm test, pnpm typecheck, pnpm lint, pnpm build and pnpm audit --prod. For browser tests, use separate seeded storage, an isolated Redis instance, a shared VAPID pair and E2E_BASE_URL. Set test credentials through E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, E2E_FAN_EMAIL and E2E_FAN_PASSWORD. The screenshot suite repeatedly logs in and reloads pages. Use an isolated test environment with enough authentication capacity. Never change the public limit for test traffic.

For the two-process chat test, start two test APIs on separate ports with shared Redis, the same JWT secret, a seeded demo and no external AI credentials. Run node tests/load/distributed-check.cjs http://127.0.0.1:4041 http://127.0.0.1:4042. This creates a test fan and messages.

See [the evidence matrix](reports/final-requirements-matrix.md) before presenting a feature as verified.
## Vercel and Render authentication

Set Render's `NODE_ENV=production` and `WEB_ORIGIN` to the exact HTTPS frontend origin.
Render supplies `PORT`. The API binds to that port, enables Secure cookies, and checks
the same frontend origin for CORS, cookie-based requests and WebSockets.
Keep the JWT secret and database credentials on the server. Disable public demo credentials
and use unique account passwords outside disposable CI environments.

Set Vercel's `NEXT_PUBLIC_API_URL` to the HTTPS Render origin without a path.
Redeploy the frontend after changing it. The Vercel build rewrites only `/api/auth/*`
to that origin so the browser stores a host-only HttpOnly, SameSite=Lax cookie on
the frontend. Other API requests and WebSockets still connect directly to Render.
Use `PROXY_AUTH=true` to exercise this routing in a local production build.

Check that login succeeds, reloading a protected page rotates the cookie, and
signing out clears it. A guest refresh can return 401. A 429 on login indicates
the password attempt budget was used. CI checks rate-limit isolation after the browser suite.
