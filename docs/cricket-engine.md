# Cricket engine — Phase 1

Location: `packages/cricket-engine`.

## Responsibilities

- Generate a deterministic sequence of deliveries for a match using a seeded RNG.
- Update innings state: runs, wickets, overs, run rate, required rate.
- Track batting and bowling statistics, partnerships and events.
- Produce commentary text per delivery.
- Emit a `Ball` record with a monotonically increasing `seq`.

## Determinism

- RNG is seeded from match id + cycle number. Re-running the same cycle produces identical output.
- The engine is pure: it takes current state and returns the next state plus the delivery. Persistence is handled by the simulation service.

## Delivery cadence

- Simulator delivers one ball every ~2500 ms for the demo match.
- Each delivery increments `Match.lastSeq` by 1. `lastSeq` never resets across cycles or restarts.

## Non-demo matches

- Completed non-demo matches reject further simulation with `MATCH_NOT_SIMULATABLE` (HTTP 409).
- Only the `demo` match starts new cycles automatically.

## Validation

- Unit tests: `tests/unit/cricket-engine.test.ts` (29 tests) cover scoring, wickets, extras, strike rotation, innings transitions and determinism.
