# Bonus feature verification report

Date: 2026-12-27. Verified code commit: see final message (base `5981548`).

## Web Push (B1)

### Configuration

- Real VAPID key pair generated and stored only in local `.env` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:admin@krikbuzz.test`). Not committed.
- `GET /api/push/vapid-public-key` returns the configured public key.

### Real browser subscription and delivery

Tool: `tests/e2e/push-real.cjs` with installed Google Chrome (`channel: 'chrome'`, persistent profile because the Push API is unavailable in incognito contexts). Playwright's bundled Chromium cannot subscribe: `AbortError: Registration failed - permission denied`.

- `Notification.permission` = `granted`; `PushManager` supported.
- The settings page "Enable push notifications" button created a real FCM subscription:
  `https://fcm.googleapis.com/fcm/send/...` with `p256dh` and `auth` keys, saved by `POST /api/push/subscribe` (`PushSubscription` rows in DB = 2 test subscriptions).
- A natural simulated wicket triggered a real push through `web-push` → FCM → Chrome service worker.
- First run exposed two bugs, both fixed:
  1. Wicket push body showed `0/0` because `BallDto` carries `score: { runs, wickets, overs }`, not flat `scoreRuns`/`scoreWickets`. Fixed in `push.service.ts`.
  2. No `NotificationPreference` row exists for seeded users, so `notifyWicket` found zero recipients even with a valid subscription. `notifyWicket` now targets all push subscribers unless their preference explicitly sets `wickets=false`.
- Re-run after the fixes delivered the real push:
  `{"type":"push-received","title":"Wicket!","body":"WICKET · 81/4 at 8.4","url":"/matches/demo"}`.
- Service worker `push` handler shows the notification and posts `push-received` to open clients.

### Notification click navigation

- `notificationclick` handler in `apps/web/public/sw.js` closes the notification and opens or focuses the URL from `notification.data.url`.
- Unit test `tests/unit/sw-notification-click.test.ts` runs the real `sw.js` in a worker-like sandbox and confirms it calls `clients.openWindow('/matches/demo')` from the same payload delivered by the real push.
- Not verified: an actual OS notification click in a headed browser. Headless Chrome auto-dismissed the notification (`getNotifications()` returned `[]`), so a real click could not be dispatched.
- Status: real push delivery verified; click URL payload verified; handler logic verified by unit test; real OS click not verified.

## Offline PWA scorecard (B2)

Fixes made in this pass:

- Added PNG icons `icon-192.png` and `icon-512.png`; manifest now lists 192/512 `any` + 512 `maskable` icons, scope, description.
- Rewrote `sw.js` (`krikbuzz-v2`): precache manifest/icons, cache-first for `/_next/static/*`, logos, fonts; network-first with cache fallback for pages including `/scorecard`; cache cleanup on activate.
- Added `src/lib/offline-cache.ts`: last good match and scorecard responses are stored in `localStorage` and seeded into React Query after mount (avoids SSR hydration mismatch).
- `offline-cache` is written on every successful match/scorecard fetch; React Query refetches on reconnect.

Actual browser verification (Playwright, `http://localhost:3000`):

- Service worker active and controlling: `{"active":true,"controller":true,"scope":"http://localhost:3000/"}`.
- Cache after one scorecard visit: `krikbuzz-v2` with 38 cached requests including `/matches/demo/scorecard` and `/_next/static/*` chunks.
- Installability (Chrome DevTools Protocol): `Page.getAppManifest` errors `[]`; `Page.getInstallabilityErrors` `[]`.
- Offline condition (`context.setOffline(true)` then reload): scorecard rendered from cache — `OFFLINE_OK true`, content began `All matches T20 · 20 OVERS ... Harbour City Hawks vs Deccan Dynamos — Live Demo`. `localStorage` scorecard snapshot was 8360 bytes.
- Reconnect (`context.setOffline(false)`): page refreshed; "Last updated" text changed and the stored snapshot grew to 8378 bytes.
- Console errors: first test showed React hydration error #418 on offline reload. Fixed by seeding offline snapshots after mount instead of via `initialData`; the rebuilt app was re-tested in the final E2E run without failures.

Not verified: a manual "Install app" prompt click in a headed browser (installability criteria pass via CDP; headless Chrome has no install UI).

## Voice Ask the Match (B3)

Implemented / improved in `apps/web/src/app/matches/[id]/ask/page.tsx`:

- Microphone button with accessible label (`Ask with your voice` / `Listening for your question`), `aria-label`, disabled while listening.
- Web Speech Recognition (`SpeechRecognition` / `webkitSpeechRecognition`) fills the question input; graceful notice when unsupported or permission denied.
- `speechSynthesis` "Speak answer" button reads the answer aloud; labelled input; busy/error states; sign-in prompt for anonymous users.
- Chat page microphone button also got an accessible label.

Verified in real Google Chrome (headless):

- `webkitSpeechRecognition` and `speechSynthesis` are available in the browser.
- Mic button exists with label `Ask with your voice`; clicking it with a fake media device started recognition and switched the button state to disabled (`Listening for your question`).
- "Speak answer" wiring: after stubbing `speechSynthesis.speak`, clicking the button passed the exact answer text to `speak()`.

Not verified:

- Real spoken microphone input (transcript from human speech). Headless Chrome with a fake audio device produced no speech transcript.
- Audible spoken output. Headless environment has no speaker/audio output.
- Live LLM Ask answer in the browser: the test ran after the Gemini daily quota was exhausted, so the page displayed `"AI service unavailable. Please try again."` (and spoke that text). The grounded Ask answer itself was verified earlier through the API (see AI report).

Status: UI, browser API wiring and error handling verified; real voice input/audio output not verified in this environment.
