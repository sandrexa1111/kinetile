# Test results

Recorded 2026-11-30. Command: `npm test` (`vitest run`). Vitest 5.1.2.

**59 passed, 0 failed, 10 files.**

These tests check the simulator, collision pinpointing, mission validation, BFS, the card parser, verified repair, single-rack stress, the photograph path’s refusal to call the cloud, App Check init, the EEA cloud flag, live model order, `modelVersion`, and the recorded mission catalog. They do not measure Gemini Nano recognition accuracy. That needs a real on-device run and is still pending. No accuracy number is invented here.

## Last run

```
Test Files  10 passed (10)
     Tests  59 passed (59)
```

Files: `simulator.test.ts`, `repair.test.ts`, `stress.test.ts`, `validate.test.ts`, `parser.test.ts`, `inference.test.ts`, `cloudFallback.test.ts`, `cloudLive.test.ts`, `recordedMissions.test.ts`, `appCheckGuard.test.ts`.

## Repair, ghost, and stress

- **Verified repair** is implemented and tested. First Bay’s trainee: 1 edit, replace index 1 forward → reverse, program `[forward, reverse, forward, forward, forward]`, label `Verified repair (1 edit, exhaustive within ≤2 edits)`, optimal length 3, excess 2, simulator outcome success. Aisle Three’s trainee: found false, exhaustive true, label `No verified repair within 2 edits. The search was exhaustive.`
- **Ghost overlay** draws in `Floor` when a failed run (and, when a repair exists, a repaired run) is passed in. The first experiment passes the Aisle Three failure. There is no repaired polyline on that floor because the search found none.
- **Stress** is implemented and tested. A program that does not succeed returns tested 0, pass 0, fail 0. The hand-checked lane fixture names cell (1, 1). The default experiment stresses the Aisle Three shortest route: tested 19, pass 14, fail 5, first counterexample cell (4, 2), failing index 5.

## What else is covered

- **Simulator.** Same input, same trace. Turns, reverse, rack collisions, leaving the floor, unreadable cards, pick and drop. Every seeded floor: the planner route succeeds and the trainee program fails on a known card.
- **Validation and parser.** Out-of-bounds floors, unsolvable floors, and ambiguous or unreadable card text are rejected or flagged. Nothing is invented to fill a gap.
- **Image path.** `InferenceMode.ONLY_ON_DEVICE` only. A thrown on-device call is not retried in the cloud. An in-cloud response is discarded.
- **App Check.** The Enterprise site key initializes `ReCaptchaEnterpriseProvider` before a model call. `VITE_RECAPTCHA_SITE_KEY` overrides it. `VITE_APPCHECK_DEBUG=true` is the only debug switch, and a token string is not stored.
- **Cloud flag.** `VITE_CLOUD_LIVE` is off unless it is exactly `true`. Live order is `gemini-4-hydrogen`, then `gemini-3.5-flash`. `gemini-3.8-flash` runs only after a 5xx from the last candidate. 404 and 429 do not.
- **Recorded catalog.** Open Corridor is rechecked with BFS (9 steps). Badge `Recorded`, `modelVersion` `gemini-4-hydrogen`, received `2026-11-30T20:16:17Z`.

## Not run

- A live Gemini Nano reading of `public/fixtures/`. Pending a desktop Chrome session with the multimodal Prompt API flag and the on-device model downloaded.
