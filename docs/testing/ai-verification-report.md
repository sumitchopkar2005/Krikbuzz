# AI verification — 27 December 2026

> Historical evidence recorded in `dd98808`. The exact pre-commit working tree was not independently fingerprinted. See [current checks](../TESTING.md).

The provider probe ran against the configured Gemini project, using its existing shared Redis counters and committed synthetic match facts. It allowed one attempt per operation. It did not start another commentary consumer on the live queue.

| Check | Observation |
|---|---|
| Ask | The top batter response included Lakshya Luthra with 22 runs from 14 balls. The endpoint constrains the answer to the verified line or its prefixed variants. The result alone cannot distinguish model selection from deterministic fallback. |
| Unsupported | A question about tomorrow's winner returned the recorded-data refusal. |
| Moderation | Gemini allowed a benign cricket message without an unavailable flag. Local abuse rejection returned 422. No live model-only abuse challenge was verified. |
| Summary | The model selected Harbour City Hawks 182/4 in 20.0 overs, rate 9.10, Arjun Mehta 46 and Tanmay Bajaj 2/32. Three complete sentences passed validation. This was a direct provider check using the worker's approved sentences and validator, outside the queue. |
| Commentary | The old installation had 929 AI-labelled records and 21,361 fallback rows against 37,069 balls across matches when sampled. These historical labels cannot certify generation. The fresh isolated QA worker had no API key. No fresh every-ball AI coverage was demonstrated. |

Run the metered probe only on an authorised provider with the database and Redis configured. Use VERIFY_PROVIDER=yes pnpm exec tsx tests/load/provider-check.ts. The probe can consume quota. The [operating guide](../AI_SYSTEM.md) gives per-feature ceilings and workload assumptions. Never disclose API keys or store provider request URLs in logs.
