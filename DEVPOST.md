# KINETILE — The Physical Intelligence Laboratory

**Tagline:** Program reality. Simulate possibilities.

**Platform:** Web (Chrome)

**Project status:** Written for #BuildHybridAI 2026.

**License:** MIT (`LICENSE`)

**Hosted URL:** https://kinetile-studio-2026.web.app — hosting config is in this repo. This build was not deployed from here.

## Text description

KINETILE is a laboratory for a vehicle that is programmed with paper. A trainer lays numbered cards — forward, turn left, turn right, reverse, pick, drop — and the floor runs that program. The simulation is the dominant surface. A model may read a photograph or, on a local machine, draft a new floor. The model does not decide whether the vehicle hits a rack.

The session is Program → Failure → Diagnosis → Verified Repair → Stress test.

**Program.** Digital tiles, a shipped trainee program, or a photograph. Photographs go to Gemini Nano on this computer through Firebase AI Logic (`InferenceMode.ONLY_ON_DEVICE`). There is no cloud fallback for an image. If Chrome has no multimodal Nano, the read button stays off. Recognition on the synthetic cards is still pending verification. No accuracy number is claimed.

**Failure.** The simulator is deterministic. A collision, an off-floor move, or an illegal pick or drop stops on that card. The failed trace is a dashed orange ghost, with a mark on the blocked cell.

**Diagnosis.** A scorecard and an execution trace show the outcome, the failing card, and the breadth-first length of the shortest route. Those numbers come from this run.

**Verified repair.** The search tries one card edit, then two, through the same simulator: replace, insert, or delete. It reports a repair only when the simulator reaches the goal, and it calls the search exhaustive only when the two-edit space was fully enumerated. The Aisle Three trainee turns right at the end of the rack. The search repairs that with one edit, card 5, Turn right → Turn left. A four-card early turn on the same floor still has no repair inside two edits. In that case the floor offers “Use verified shortest route (BFS)”, labeled as BFS.

**Stress test.** After a program already succeeds, the lab adds one rack on every free cell that leaves the floor solvable and reruns that program. The scope is “exhaustive over all single added-rack variations that remain solvable.” The default experiment stresses the verified repair on Aisle Three: tested 19, pass 14, fail 5. The first counterexample is column 5, row 3, card 6. A failing program is not given invented counts; tested, pass, and fail stay 0.

### Firebase AI Logic

```ts
getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: false })
```

App Check uses reCAPTCHA Enterprise. The public site key is the default (`VITE_RECAPTCHA_SITE_KEY` overrides it). `ReCaptchaEnterpriseProvider` is initialized before `getAI`, with token refresh on. The header says whether a token was obtained or the exchange failed. The token is never shown. Localhost does not validate the key; `VITE_APPCHECK_DEBUG=true` only sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true`. No debug token is shipped. App Check enforcement is ON for Firebase AI Logic on this project: a direct request without a token now returns HTTP 401 "Firebase App Check token is invalid" (checked 2026-11-30 22:42 EET).

### Recorded missions, and the EEA flag

The production build leaves `VITE_CLOUD_LIVE` unset, so live Generate is off. In its place the desk lists **Recorded Gemini missions**: real prior responses, each with the requested model, response `modelVersion`, a timestamp, and a Recorded badge. Installing one validates the floor again with BFS in the browser.

The note on that desk is: “Live cloud generation is disabled on this public demo to comply with Gemini API terms for EEA users; enable locally with VITE_CLOUD_LIVE=true.”

The catalog holds Open Corridor, from a `gemini-4-hydrogen` `generateContent` that returned HTTP 200 on 2026-11-30T20:16:17Z. `modelVersion` in that body is `gemini-4-hydrogen`. Response id `iNkNa8f9I8TH-sAPjL_1gA0`. Local BFS length 9. An earlier studio floor, Chicane Navigation, was not kept as JSON, so it is not presented as a recorded mission.

Set `VITE_CLOUD_LIVE=true` to call the cloud. The order is `gemini-4-neon` (requires the Blaze plan; on this free-tier project it returns 429/403 and the studio says "Neon unavailable on this project (requires Blaze)"), then `gemini-4-hydrogen`, then `gemini-3.5-flash`. No Neon output is claimed. `gemini-3.8-flash` runs only after the last of those returns HTTP 5xx. A 404 or 429 does not switch to it. The UI and the console report response `modelVersion` when it is present and say when the SDK left it out.

On-device Nano is unchanged by this flag.

## Inspiration

Paper cards are already how some training bays teach a sequence before anyone drives a vehicle. The missing piece is an honest check: the program fails on a specific card, a small edit either repairs it or it does not, and one extra rack either breaks the route or it does not.

## What it does

You run the first experiment and watch Aisle Three fail on card 6. The repair search finds one edit, card 5, Turn right → Turn left, after examining 2,710 programs. Applying it and stressing that program reports 19 floors, 14 that still succeed, and 5 that do not, and it names the first rack that breaks the route.

A reviewer can also draw a floor without an account or a network: 5–9 columns and rows, click to place racks, set the start heading and the bay, and read “Solvable in N steps” or “Unreachable” from the same BFS the simulator uses. Save keeps the floor and the program in My lab (localStorage). Share copies a `#lab=` link; opening it validates the payload and loads it. Cards can be added from the palette, reordered by drag or arrow buttons, and driven from the keyboard. Export run report downloads JSON for the floor, program, trace, outcome, repair, and stress numbers. A three-step first-visit guide dismisses itself into localStorage. Nothing is behind a login.

## How we built it

Vite, TypeScript, and React. Firebase AI Logic for on-device photographs and, when the flag is on, for cloud floors. A pure TypeScript simulator, validator, parser, BFS, repair search, and stress test, covered by Vitest. Synthetic PNG fixtures. The floor stays the largest thing on the screen.

## Challenges

On-device Chrome inference is easy to fake and wrong to fake. The image path has no cloud client, and the capability check is allowed to say unavailable.

The public demo cannot offer a live Generate button to EEA users under the Gemini API terms, so the shipped build uses recorded responses and says so. `modelVersion` is on the raw HTTP body and is often missing from the Firebase SDK’s mapped response, so the UI does not pretend the requested id is the version.

The original four-card early turn on Aisle Three still has no repair inside two edits. The default trainee is a wrong turn that the same search repairs in one edit. Both results come from the search.

## Accomplishments

A laboratory loop from a paper-style program to a named failure, an exhaustive two-edit search, and a single-rack stress test with a counterexample. Unit tests cover those deterministic parts. See `TEST_RESULTS.md`.

## What we learned

The useful hybrid split is by job. A photograph of someone’s cards stays on the device. A floor draft can be a recorded cloud response, checked again locally. The vehicle never needs a model: the simulator, the repair search, and the stress test are enough to say what the program does.

## What’s next

- A Chrome session where Nano reads the printed sheet, with the misses written down. No accuracy figure until then.
- Live generation stays opt-in with `VITE_CLOUD_LIVE=true`.

## Built with

Firebase AI Logic, reCAPTCHA Enterprise App Check, Gemini Nano (Chrome Prompt API, pending verification), recorded `gemini-4-hydrogen` mission JSON, Vite, TypeScript, React.

## What is not claimed

- No recognition accuracy, latency, or user counts.
- This session did not deploy. The hosting URL is the configured site.
- Nano output is not simulated in tests or in the UI.
- Recorded missions are not new live calls, and a floor whose JSON was not saved is not in the catalog.
- The stress numbers above are the shortest route on Aisle Three. They are not the failing trainee program.
