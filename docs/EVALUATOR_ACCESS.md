# Evaluator Access

## Live URL

https://students-launches-accordance-matched.trycloudflare.com

## Fan account

- Email: `fan@krikbuzz.test`
- Password: `Fan@12345`

The fan account can view matches, predictions, chat, Ask the Match, settings and push notifications.

## Administrator account

- Email: `admin@krikbuzz.test`
- Password: provided separately by the submitter (rotated away from the default and not committed to Git).

The administrator can open `/admin`, monitoring, players, teams, matches, simulator, audit logs and system pages.

## Demo match

- Public ID: `demo`
- Always available at `/matches/demo`
- The simulator keeps it live without a user opening the application.

## Recommended walkthrough

1. Open `/matches/demo`.
2. Watch the live score and commentary update.
3. Disconnect and reconnect to see ordered replay.
4. Open predictions and submit or view the leaderboard.
5. Open chat and send a message.
6. Open Ask the Match and ask a grounded cricket question.
7. Open the AI innings summary page.
8. Test PWA install/offline and push notification settings.
9. Open `/admin/monitoring` as administrator.
10. Review `/api/health` and `/api/ready`.
