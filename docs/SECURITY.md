# Security boundaries

## Identity and session lifecycle

[Auth service](../apps/api/src/modules/auth/auth.service.ts) validates fan signup, hashes passwords with bcrypt and issues access and refresh credentials. [Bearer middleware](../apps/api/src/middleware/auth.ts) verifies HS256, issuer, audience, token type and subject, then checks the database user. Admin middleware restricts writes and operations independently of the UI. Public signup cannot grant admin rights.

The [token service](../apps/api/src/modules/auth/token.service.ts) stores SHA-256 hashes of random refresh values and tracks rotation families. Reuse of a replaced credential can revoke the family. Password changes invalidate sessions and issue replacement credentials. Logout revokes the presented refresh session. An issued access JWT can remain valid until expiry.

The browser holds access tokens in memory. The [cookie](../apps/api/src/modules/auth/auth.controller.ts) is HttpOnly, SameSite=Lax, scoped to `/api/auth`, and Secure for HTTPS or explicit secure configuration. The API also supports JSON refresh credentials, so protect response bodies and traces. Vercel rewrites auth to preserve a first-party cookie. Rotate signing secrets deliberately across replicas.

## Request controls

- [Express setup](../apps/api/src/app.ts) applies Helmet, a 100 KB JSON limit, request context and concurrency controls. CORS allows credentialed requests from the configured frontend. Production excludes the extra development origins. One proxy hop is trusted. Ensure the ingress controls forwarded headers.
- Cookie refresh checks supplied origins. Missing Origin is permitted for non-browser clients. Logout clears the cookie even on a rejected origin. SameSite and origin checks provide CSRF protection within these boundaries. CORS does not authenticate a client.
- [WebSocket connections](../apps/api/src/realtime/ws-server.ts) validate supplied origins, match and cursor. Originless clients are possible. Only expose public events. Apply edge controls for connection floods.
- Zod bounds request inputs. Prisma queries and parameterized tagged SQL bind values, including match locks. Avoid interpolating untrusted SQL. Domain errors use stable codes. Limit access to API logs, audit records and browser artifacts.
- Password attempts, signup and password changes share 30 requests per IP per 15 minutes by default. Empty refreshes and token-bearing refreshes each have a separate 60 per minute bucket. Manual simulation allows 30 per 10 seconds. Redis coordinates limits across replicas. Disabled Redis uses local limits. Unavailable distributed checks can return 503. Test mode bypasses selected middleware, so CI also exercises production-mode services.
- Fan chat uses five submissions per user in a rolling ten seconds. Match mutes and global chat suspensions precede publication. Local moderation and optional AI rules are described in [AI system](AI_SYSTEM.md). Restrictions do not disable the account.
- Push registration validates supported HTTPS destinations and subscription ownership. Share stable VAPID keys across replicas. Cache public scorecard data only. Test sign-out on shared devices.

## Operations and outstanding risk

Keep `.env`, database exports, service keys, signing secrets, refresh values and unredacted traces out of Git. Use private host settings, disable demo credential display and replace all sample secrets before first seed. The example, tests and Compose defaults contain development values. Never reuse them for a public deployment. Keep database and Redis off the public network.

On 27 December 2026 the production dependency audit reported **one high-severity advisory** in `deepmerge-ts` via Prisma configuration, [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx). The advisory concerns recursive merge exhaustion. Dependency presence does not establish runtime reachability. Update the affected chain in a separate tested change, regenerate Prisma Client and repeat `pnpm audit --prod`. Passing CI does not clear this finding.

Tracked-file checks covered environment filenames, private key markers and common token patterns. They cannot certify every historical commit or provider setting. If exposure is suspected, revoke and replace the credential and review access logs.
