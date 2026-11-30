# Test results

Recorded 2026-11-30. Command: `npm test` (`vitest run`). Vitest 5.1.2.

**76 passed, 0 failed, 11 files.**

These tests check the simulator, collision pinpointing, mission validation, BFS, the card parser, verified repair, single-rack stress, the floor editor, share-link validation, My lab storage, the run report, the photograph path’s refusal to call the cloud, App Check init, the EEA cloud flag, live model order, `modelVersion`, and the recorded mission catalog. They do not measure Gemini Nano recognition accuracy. That needs a real on-device run and is still pending. No accuracy number is invented here.

## Last run

```
Test Files  11 passed (11)
     Tests  76 passed (76)
```

Files: `simulator.test.ts`, `repair.test.ts`, `stress.test.ts`, `validate.test.ts`, `parser.test.ts`, `lab.test.ts`, `inference.test.ts`, `cloudFallback.test.ts`, `cloudLive.test.ts`, `recordedMissions.test.ts`, `appCheckGuard.test.ts`.

## Repair, ghost, and stress

- **Verified repair** is implemented and tested. First Bay’s trainee: 1 edit, replace index 1 forward → reverse. Aisle Three’s trainee turns the wrong way and is repaired by 1 edit, card 5, turn right → turn left. The four-card early turn on the same floor is still an exhaustive miss.
- **Ghost overlay** draws in `Floor` when a failed run and a repaired run are passed in. The first experiment passes the Aisle Three failure and, after the search, the repaired trace.
- **Stress** is implemented and tested. A program that does not succeed returns tested 0, pass 0, fail 0. The default experiment stresses the verified repair on Aisle Three: tested 19, pass 14, fail 5, first counterexample cell (4, 2), failing index 5.

## What else is covered

- **Simulator.** Same input, same trace. Turns, reverse, rack collisions, leaving the floor, unreadable cards, pick and drop. Every seeded floor: the planner route succeeds and the trainee program fails on a known card.
- **Validation and parser.** Out-of-bounds floors, unsolvable floors, and ambiguous or unreadable card text are rejected or flagged. Nothing is invented to fill a gap.
- **Image path.** `InferenceMode.ONLY_ON_DEVICE` only. A thrown on-device call is not retried in the cloud. An in-cloud response is discarded.
- **App Check.** The Enterprise site key initializes `ReCaptchaEnterpriseProvider` before a model call. `VITE_RECAPTCHA_SITE_KEY` overrides it. `VITE_APPCHECK_DEBUG=true` is the only debug switch, and a token string is not stored.
- **Cloud flag.** `VITE_CLOUD_LIVE` is off unless it is exactly `true`. Live order is `gemini-4-neon`, then `gemini-4-hydrogen`, then `gemini-3.5-flash`. A 429 or 403 from Neon falls through with “Neon unavailable on this project (requires Blaze)”. The UI names Neon only when response `modelVersion` says so. `gemini-3.8-flash` runs only after a 5xx from the last candidate. 404 and 429 do not.
- **Floor editor, share, My lab, report.** Editor sizes clamp to 5–9. A sealed bay is “Unreachable” and cannot be saved. A clear floor is “Solvable in N steps”. Share hashes round-trip only after `validateMission`. Bad version, unknown cards, broken tokens, unsolvable floors, oversized payloads, and programs over 40 cards are rejected. My lab skips corrupt entries, replaces the same id, and caps at 24. The report builder keeps the stress counts it is given; the 19 / 14 / 5 figure in that test is supplied by the test, not recomputed.
- **Recorded catalog.** Open Corridor is rechecked with BFS (9 steps). Badge `Recorded`, `modelVersion` `gemini-4-hydrogen`, received `2026-11-30T20:16:17Z`.

## Not run

- A live Gemini Nano reading of `public/fixtures/`. Pending a desktop Chrome session with the multimodal Prompt API flag and the on-device model downloaded.
