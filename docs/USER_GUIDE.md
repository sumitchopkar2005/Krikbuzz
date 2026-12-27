# Watch, participate and administer

Start at the [public demo](https://krikbuzz-live-delta-bice.vercel.app/matches/demo) or the [local gateway](http://localhost:4000). Every capture below comes from the simulated application. Scores change as new cycles begin.

## Follow a match

1. Choose **Matches** and open a live fixture. Select **Live now** on a small screen. The demo resets to a new cycle when a match ends. Sequence numbers keep increasing.
2. Read `42/2` as 42 runs and two wickets down. `6.5` means six completed overs and five legal balls. Wides and no-balls change the total without using a legal ball.
3. Open **Scorecard** for batting, bowling and innings totals. Use **Commentary** to inspect delivery descriptions, wickets and extras. A stored line may be a fallback. **Stats** shows trends and an estimated win probability, not a guarantee.
4. If the connection drops, wait for the reconnect indicator to clear. A saved scorecard can be stale. Check its sequence when live data returns.

## Join as a fan

Choose **Create account**, enter your name and email, set and confirm a password with letters and digits and sign up. Returning fans use **Sign in**. Use the account menu for profile, preferences and sign-out. Admin roles cannot be requested through registration.

- **Predictions** shows the open over. Choose 0–5, 6–10 or 11+ runs before its first delivery. A wide can lock it. If the window closes, refresh the panel and pick the next available over. Review settled history, accuracy, streak and leaderboard. Exact picks score ten, neighbouring ranges three and distant picks zero. An incomplete final over is cancelled.
- **Chat** accepts short messages from signed-in fans. Keep within five submissions in ten seconds. Use the report action for abuse. Moderation can reject or temporarily block sending.
- **Ask** accepts questions such as “Who is the top scorer?” and “How many runs in the last over?” Compare the answer with the scorecard. For voice, grant microphone permission, review the transcript, submit and use **Speak answer**. Use text if speech controls are unavailable.
- **Settings** controls preferences. For wicket alerts, use HTTPS or localhost, enable notifications and grant browser permission. Confirm registration before relying on the device. OS delivery and tap navigation still require verification.
- **Offline** works after a successful online visit to the demo scorecard. Install from the browser menu where available. Reopen the visited scorecard offline, look for saved data and reconnect to resume updates. Chat and picks require connectivity.

## Admin walkthrough

Use a privately provisioned administrator account. For local evaluation, use the seed account you configured before database initialization. Open [Admin](https://krikbuzz-live-delta-bice.vercel.app/admin). Anonymous users are sent to login. A fan account cannot operate the admin API.

| Section | What to try |
|---|---|
| Overview | Review users, teams, saved deliveries and simulator activity. Compare trends with the analytics endpoint in the [reference](API_REFERENCE.md). |
| Matches | Create an exhibition with distinct teams, start time and venue. Edit while upcoming or cancel before the first ball. The permanent demo is protected. Scheduling is separate from automatic demo cycling. |
| Teams and Players | Create a team and add players with unique squad numbers. Edit records as needed. Match-linked records may block deletion. |
| Simulator | Inspect heartbeat and sequence. A manual step writes a real simulated delivery. Use a private environment. Pause requires development mode and explicit enablement. |
| Monitoring | Inspect AI availability, failed jobs, subscription totals, outbox and socket activity. Retry only a failed job after resolving its cause. Review reported messages before removal. |
| User controls | Search for a fan, confirm the match and apply or lift a mute. Suspension affects chat across matches. UI restrictions last one hour. This is not full user provisioning. |
| System and audit | Check dependencies and review recorded admin actions. Investigate stale data using [service logs](DEPLOYMENT.md). |

## Screenshot gallery

Select a capture to view it at full resolution. The predictions panel includes the leaderboard. The commentary screen shows the reading experience. A screenshot cannot establish model provenance.

### Desktop

- [home dark](screenshots/desktop/01-home-dark.png)
- [home light](screenshots/desktop/02-home-light.png)
- [matches dark](screenshots/desktop/03-matches-dark.png)
- [match live dark](screenshots/desktop/04-match-live-dark.png)
- [match scorecard dark](screenshots/desktop/05-match-scorecard-dark.png)
- [match commentary dark](screenshots/desktop/06-match-commentary-dark.png)
- [match stats dark](screenshots/desktop/07-match-stats-dark.png)
- [match info dark](screenshots/desktop/08-match-info-dark.png)
- [teams dark](screenshots/desktop/09-teams-dark.png)
- [login dark](screenshots/desktop/10-login-dark.png)
- [signup dark](screenshots/desktop/11-signup-dark.png)

### Features

- [predictions desktop dark](screenshots/features/22-predictions-desktop-dark.png)
- [chat desktop dark](screenshots/features/23-chat-desktop-dark.png)
- [ask desktop dark](screenshots/features/24-ask-desktop-dark.png)
- [settings desktop dark](screenshots/features/25-settings-desktop-dark.png)

### Admin

- [admin dashboard dark](screenshots/admin/12-admin-dashboard-dark.png)
- [admin simulator dark](screenshots/admin/13-admin-simulator-dark.png)
- [admin teams dark](screenshots/admin/14-admin-teams-dark.png)
- [admin audit logs dark](screenshots/admin/15-admin-audit-logs-dark.png)
- [admin system health dark](screenshots/admin/16-admin-system-health-dark.png)
- [admin monitoring dark](screenshots/admin/21-admin-monitoring-dark.png)

### Mobile

- [mobile home dark](screenshots/mobile/17-mobile-home-dark.png)
- [mobile match live dark](screenshots/mobile/18-mobile-match-live-dark.png)
- [mobile scorecard dark](screenshots/mobile/19-mobile-scorecard-dark.png)
- [mobile navigation dark](screenshots/mobile/20-mobile-navigation-dark.png)
- [mobile predictions dark](screenshots/mobile/26-mobile-predictions-dark.png)
- [mobile chat dark](screenshots/mobile/27-mobile-chat-dark.png)
- [mobile ask dark](screenshots/mobile/28-mobile-ask-dark.png)
- [mobile stats dark](screenshots/mobile/29-mobile-stats-dark.png)
