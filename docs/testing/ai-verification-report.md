# AI verification report

- Provider configuration inspected: `AI_PROVIDER`, `AI_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`.
- Credentials present: none.
- Real LLM requests: 0.
- Commentary records: all stored with `source='fallback'`. No fallback is relabeled as AI.
- Worker pipeline verified in fallback mode: BullMQ queues `ai-commentary` and `ai-summary` completed 12 commentary jobs and 3 summary jobs; 3 innings summaries persisted with exactly 3 highlights.
- Async path: ball is persisted and broadcast first; commentary job is enqueued durably; job ids are `commentary-<match>-<seq>` and `summary-<match>-<cycle>-<innings>`; attempts=3 with exponential backoff.
- Validation: worker checks ball exists and uses committed ball fields only.
- Ask-the-Match uses database-derived facts; prompt instructs refusal when facts are missing.

External blocker: set `AI_API_KEY` (or `GROQ_API_KEY` / `GEMINI_API_KEY`) and optionally `AI_MODEL` / `AI_PROVIDER`. Then re-run live provider smoke tests.
