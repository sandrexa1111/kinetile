# Test results

Recorded 2026-11-30. Command: `npm test` (`vitest run`). Vitest 5.1.2, Node v22.23.4.

**42 passed, 0 failed, 5 files.**

These tests check the simulator, collision pinpointing, mission validation, BFS, the card parser, the photograph path’s refusal to call the cloud, inference-source badges, and cloud-model fallback. They do not measure Gemini Nano recognition accuracy. That needs a real on-device run and is still pending. No accuracy number is invented here.

## Last run

```
✓ src/domain/parser.test.ts (7)
✓ src/domain/simulator.test.ts (12)
✓ src/ai/inference.test.ts (11)
✓ src/domain/validate.test.ts (9)
✓ src/ai/cloudFallback.test.ts (3)

Test Files  5 passed (5)
     Tests  42 passed (42)
```

## What each group covers

- **Simulator.** Same input, same trace. Turns, reverse, rack collisions, leaving the floor, unreadable cards, pick and drop, success and incomplete runs. Every seeded floor: the planner route succeeds and the trainee program fails on a known card. Failed-versus-corrected comparison.
- **BFS.** Facing costs a step. A sealed bay is unsolvable. A delivery includes pick and drop. Repeated calls match.
- **Validation.** Seeded floors pass. Out-of-bounds coordinates, malformed JSON, a crate without a dock, a navigate floor with a crate, an unsolvable floor, a step limit shorter than the shortest route, and overlapping cells are rejected.
- **Parser.** Aliases, ambiguous marks (`turn`, `F/L`, `move left`), unreadable marks, fenced JSON, low or missing confidence, conflicting fields, gaps, duplicates.
- **Image path.** `InferenceMode.ONLY_ON_DEVICE` only. No call when Nano or Firebase is unavailable. A thrown on-device call is not retried in the cloud. An in-cloud response is discarded and not labeled Nano.
- **Cloud models.** Primary `gemini-3.5-flash`. Fallback `gemini-3.8-flash` only after HTTP 5xx, and the reply records which model answered. HTTP 404 and 429 do not switch models. `gemini-4-neon` is not a fallback: the free tier’s quota for it is 0.

## Not run

- A live Gemini Nano reading of `public/fixtures/`. Pending a desktop Chrome session with the multimodal Prompt API flag and the on-device model downloaded.
- A live cloud generation from this workspace after the model change. Model choice follows live HTTP results already observed on project `kinetile-studio-2026`: `gemini-3.5-flash` 200, `gemini-3.8-flash` 500 under load, `gemini-2.5-flash` 404, `gemini-4-neon` 429 with quota 0.
