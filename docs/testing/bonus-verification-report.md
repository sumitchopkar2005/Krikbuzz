# Bonus feature verification report

## PWA
- Manifest: `apps/web/public/manifest.json` with name, start_url, display standalone, theme color, icon.
- Service worker: `apps/web/public/sw.js` registers, caches `/scorecard` responses, serves cached response when offline.
- Offline state: application shell is Next.js; scorecard cache implemented.
- Not verified: installability prompt and real browser offline test.

## Web Push
- `web-push` installed; VAPID keys from `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, with ephemeral generation fallback.
- Frontend: `src/lib/push-client.ts` and `PushSettingsCard` on settings page request permission, subscribe, register with backend, and unsubscribe.
- Backend: subscribe/unsubscribe/preferences, `GET /api/push/vapid-public-key`, wicket dispatch from committed ball event.
- Deduplication: Redis `setIfAbsent` key per match and sequence; expired subscriptions (404/410) deleted.
- Service worker: `push` shows notification, `notificationclick` focuses or opens match URL.
- Verified in API tests: VAPID public key endpoint. Not verified: real browser delivery (no HTTPS origin or browser push session).

## Voice Ask the Match
- Ask page has microphone button using SpeechRecognition/webkitSpeechRecognition, recognized text fills question input, text fallback remains, and spoken answer uses speechSynthesis.
- Not verified in a real browser/device with microphone.
