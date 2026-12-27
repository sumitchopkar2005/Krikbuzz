# AI Workload and Provider Capacity

Measured against the continuous simulator cadence in this repository.

## Daily workload at the simulator cadence

- Simulator interval (`SIMULATOR_INTERVAL_MS`): 2500 ms per ball (one ball every 2.5 s).
- Balls per minute: 24. Balls per hour: 1,440. Balls per day: **34,560** (per continuous match).
- Innings summaries: 2 per 120-ball innings → 576/day if every innings ended; practical demo cycles are longer, so budget is 40/day.
- Ask the Match: interactive. At 100 questions/day the provider sees 100 requests.
- Chat moderation: one request per user message that passes heuristics. Budget 60/day for LLM escalation; heuristic moderation covers the rest.

## What genuine every-ball LLM commentary needs

34,560 commentary calls/day is an average of **0.40 requests/second** (bursts from batching are smaller than one request per ball if balls are batched).

With batching of 4 balls per request (`AI_COMMENTARY_BATCH_SIZE=4`), every-ball AI commentary needs:

- 34,560 / 4 = **8,640 requests/day** (~0.1 req/s average).
- Tokens: each ball fact line is ~45 tokens; a batch of 4 is ~180 input tokens plus ~40 system tokens and ~120 output tokens → ~340 tokens/request. 8,640 × 340 ≈ **2.9M tokens/day**.
- Without batching: 34,560 requests/day, ~1.6M tokens/day.

### Free tier versus required capacity

The configured Gemini free tier allows **500 generateContent requests/day** (observed: HTTP 429 `generate_content_free_tier_requests`, limit 500, retry after ~11h). That covers ~1.4% of every-ball commentary and is exhausted within minutes at 2.5 s/ball if every ball calls the model.

- Free tier (500 req/day): only sampled commentary is possible. With the default strategy (key moments + every 20th ball, minimum 30 s between calls), a 2.5 s/ball match produces at most ~120 LLM calls/hour → the 250/day commentary budget is reached in ~2–3 hours.
- Paid Gemini tier or another paid provider: every-ball batched commentary needs ~8,640 requests/day and ~3M tokens/day. A paid tier with rate limit ≥ 1 req/s and daily quota ≥ 10,000 requests is sufficient. A self-hosted OpenAI-compatible model (vLLM/Ollama behind `AI_BASE_URL`) removes provider quotas at the cost of GPU capacity.
- Exact provider billing/quota must be confirmed in the provider console; this project never assumes a quota it has not observed.

## Sustainable strategy implemented

| Control | Default | Where |
| --- | --- | --- |
| Daily total LLM budget | 450 | `AI_DAILY_TOTAL_BUDGET` (shared Redis counter, API + worker) |
| Commentary budget | 250 | `AI_DAILY_COMMENTARY_BUDGET` |
| Summary budget | 40 | `AI_DAILY_SUMMARY_BUDGET` |
| Ask the Match budget | 100 | `AI_DAILY_ASK_BUDGET` |
| Moderation budget | 60 | `AI_DAILY_MODERATION_BUDGET` |
| Commentary reserve | summary + ask + moderation | commentary is blocked once total usage reaches `total - reserve` |
| Commentary sampling | key moments (wicket/FOUR/SIX) + every 20th ball | `AI_COMMENTARY_EVERY_N` |
| Minimum AI commentary interval | 30 s | `AI_MIN_INTERVAL_MS` |
| Commentary batching | 4 balls / 400 ms window | `AI_COMMENTARY_BATCH_SIZE`, `AI_COMMENTARY_BATCH_MS` |
| Rate-limit-aware retry | 3 attempts, `Retry-After` / Gemini `retryDelay` parsed | API + worker |
| Shared cooldown | Redis key `krikbuzz:ai:cooldown` | API + worker |
| Provider/model selection | `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL`, `AI_API_KEY` | API + worker |
| Availability indicator | `GET /api/ai/status`, admin monitoring, Ask page | API + web |

Every LLM call is counted (`llm_requests`, `llm_429`, `llm_failures`). Commentary and summaries store `source: "ai"` only when a provider response was accepted and passed validation; fallback is always stored as `source: "fallback"`.

## Non-blocking behaviour

Commentary and summaries are generated asynchronously by BullMQ workers after the ball transaction commits. Live ball delivery goes through Redis pub/sub and WebSocket fan-out, which never awaits an AI call. When a provider is in cooldown, out of budget, or unavailable, the worker writes deterministic fallback text immediately and still publishes the commentary event.

## Moderation fallback

Chat moderation runs heuristics first (no provider cost). LLM moderation only runs when heuristics do not decide and budget/cooldown permit. If the provider is rate-limited or out of budget, the heuristic verdict is accepted and counted as `moderation_heuristic_fallback`; other provider failures fail closed.
