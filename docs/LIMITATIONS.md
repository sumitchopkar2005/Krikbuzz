# Operating limits

[Verification ledger](TESTING.md) · [Deployment](DEPLOYMENT.md)

| Cause | User or engineering impact | Current mitigation | Next improvement |
|---|---|---|---|
| Free web service sleep | Cold first request, interrupted simulation and sockets | Check readiness, reconnect from sequence | Always-on service with separate simulator |
| One public API and colocated worker | Shared memory and CPU pressure can interrupt several features at once | Bounded concurrency, outbox and replay | Separate processes onto independent hosts and load-test replicas |
| Time-limited free PostgreSQL | Expiry can stop login, history and scoring | Monitor expiry and back up before it | Migrate to persistent managed storage and test restores |
| Provider budget and cooldown | Fallback lines or summaries, unavailable configured moderation | Reserve feature quotas, expose status and fail closed for classifier errors | Provision measured throughput and track generation quality |
| Bounded Ask patterns | Unsupported wording can produce a refusal | Display recorded facts and keep text input available | Expand validated intents with regression fixtures |
| Browser and OS capabilities | Voice input, audible speech, installed launch and push taps remain unconfirmed | Text Ask and online views remain usable | Test real microphones, speakers, installation and natural wickets on target devices |
| Contended local runs | Short tests reached 500 fans but missed latency thresholds in some windows | Backpressure, replay and shared fan-out | Independent public soak, slow-client and outage drills |
| Unlimited match history on full REST replay | Old demo cycles increase response size | Resume from the latest cursor | Add server-side page limits and retention policy |
| Demo-centred operations | General fixture automation and full account administration are incomplete | Upcoming fixture edits, protected demo and timed chat restrictions | Add audited lifecycle scheduling and account workflows |
| Partial quality coverage | Lint warnings, generic supplemental OpenAPI schemas and limited accessibility review remain | [Green application baseline](TESTING.md), manual contracts and responsive tests | Add screen-reader, keyboard and schema coverage |
| [Dependency advisory](SECURITY.md) | A transitive production package was flagged | Record affected chain and review exposure | Upgrade and rerun dependency audit and CI |
| Hosting visibility | Public smoke tests cannot establish dashboard settings, worker identity or build revision | Publish observed results separately from deployment recipes | Verify host logs and add version metadata |

See [Render free limits](https://render.com/docs/free) for applicable plan conditions. No public load certification or external live cricket feed is claimed.
