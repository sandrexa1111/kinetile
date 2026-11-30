# KINETILE — Devpost submission text (paste-ready)

> Fields marked **[USER]** must be filled in by the entrant at submission time.

**Project name:** KINETILE — The Physical Programming Studio

**Tagline / elevator pitch:** Build it on your table. Run it in your browser.

**Category / platform:** Web (Chrome). No Android or iOS build is claimed.

**Try it (free, no login):** https://kinetile-studio-2026.web.app

**Source code (MIT license):** https://github.com/sandrexa1111/kinetile

**Demo video:** **[USER]** YouTube link after upload (file prepared: `kinetile-demo.mp4`, 2:32, 1080p).

---

## Inspiration

Robotics and warehouse onboarding usually needs either the physical machine or a code editor. Paper instruction cards are a cheap, tactile way to practice sequencing and route planning, and some training bays already use them. What is missing is a fast, honest check: did we read the row of cards the learner actually laid down, and does that row survive the racks? KINETILE is our attempt at that check for adult engineering students and robotics trainees. Tangible programming and grid simulators are not new; our contribution is wiring a cloud mission designer, an on-device card reader and a deterministic simulator into one short loop.

## What it does

1. **Cloud Gemini designs the exercise.** A trainer picks a difficulty and adds a note. Firebase AI Logic (`InferenceMode.ONLY_IN_CLOUD`, `gemini-3.5-flash`) returns a warehouse floor as structured JSON.
2. **The app refuses bad missions.** Every draft is validated locally: schema, coordinates, overlapping cells, crate/dock rules, step limit, and a breadth-first search that must find a route. Unsolvable or malformed floors are shown as errors and never installed.
3. **Gemini Nano reads the paper cards on the device.** The learner photographs a row of numbered arrow cards (Forward, Turn left, Turn right, Reverse, Pick, Drop). The image goes only to Firebase AI Logic with `InferenceMode.ONLY_ON_DEVICE`. Uncertain, ambiguous and unreadable cards are flagged, and the learner confirms or edits the sequence before it runs.
4. **A deterministic simulator runs it.** The vehicle moves step by step. If a card would drive into a rack or off the floor, the run stops on that exact card and says why (e.g. "Card 4: Forward would strike the rack at column 3, row 3").
5. **Correct and compare.** The learner changes the cards, re-runs with no extra cloud call, and sees the failed and corrected programs side by side with the first differing card highlighted.

Four built-in floors, digital tiles and the simulator work with no network and no model. Every result carries a source badge: On-device Nano, Cloud Gemini (with the model that actually answered), Manual, or Built-in. No real machinery is controlled; this is a simulation.

## How we built it

- **Frontend:** Vite, React 19, TypeScript. Ivory / graphite / orange "industrial" design, responsive desktop and mobile layout.
- **Firebase AI Logic** (`firebase/ai`, Gemini Developer API backend via `getAI(app, { backend: new GoogleAIBackend() })`):
  - *Cloud:* `getGenerativeModel` with `ONLY_IN_CLOUD`, JSON MIME type and a response schema. Primary `gemini-3.5-flash`; one retry on `gemini-3.8-flash` only after an HTTP 5xx. 404/429 never switch models.
  - *On device:* `getGenerativeModel` with `ONLY_ON_DEVICE` and image + English text expected inputs, PNG/JPEG only. A thrown on-device call is **not** retried in the cloud; a response whose inference source is in-cloud is discarded and never labeled as Nano. The header shows the real Prompt API availability.
- **Deterministic core (pure TypeScript):** grid simulator, collision and fault reporting, BFS shortest-path solver (turns cost a step; pick/drop for delivery floors), mission validator, tolerant card parser.
- **Tests:** Vitest, 43 unit tests.
- **Fixtures:** printable card sheet (PNG/PDF) and three labeled *synthetic* sequence images generated with Sharp (`npm run fixtures`).
- **Hosting:** Firebase Hosting (free Spark plan), project `kinetile-studio-2026`.
- **App Check:** supported but optional. With no reCAPTCHA site key configured it is not initialized; no debug token is committed.
- Everything was built during the contest period; no pre-existing app code.

## Challenges we ran into

- **Honest on-device inference.** It is easy to fake a local model in a demo. We made the photo path physically unable to reach the cloud and let the UI say "unavailable" instead of inventing a reading.
- **Picking a cloud model on the free tier took live calls:** `gemini-3.5-flash` returned HTTP 200 (used). `gemini-2.5-flash` returned 404 for new users. `gemini-3.8-flash` can return 500 under load (5xx fallback only). `gemini-4-neon` returned 429 with a free-tier quota of 0, so it is not used; enabling billing was not authorized.
- **Validating generated levels.** Model output can be valid JSON and still be an impossible floor, so solvability is proven by BFS before anything is shown as a mission.
- **Still open:** Gemini Nano recognition has not yet been measured on real hardware (see below).

## Accomplishments that we're proud of (measured results only)

- **43 / 43 unit tests pass** (`npm test`, Vitest, 5 files): simulator determinism, collision pinpointing, BFS, mission validation (out-of-bounds, malformed JSON, unsolvable, step limit too short, overlaps), card parser (aliases, ambiguous and unreadable marks), the image path's refusal to use the cloud, source badges, cloud-model fallback rules.
- **Real cloud generation:** a live Firebase AI Logic call to `gemini-3.5-flash` generated the floor "Chicane Navigation"; local BFS accepted it with a 19-step shortest route, and it is badged Cloud Gemini · gemini-3.5-flash. (Shown in the video.)
- **Collision pinpointing:** on the built-in floor "Aisle Three" the trainee program stops on card 4 ("Forward would strike the rack at column 3, row 3"); the corrected 7-step route reaches the bay, and the comparison marks card 3 as the first difference. (Shown in the video.)
- **Not claimed:** no Gemini Nano recognition accuracy or latency figures; the cards in the video were loaded as digital tiles (badged Manual) because Chrome on the recording machine reported Nano not ready.

## What we learned

Hybrid inference is a per-feature decision, not one app-wide mode. Photos of a learner's cards stay on the device. Mission authoring goes to the cloud because it is not private and Nano is the wrong tool for designing levels. The vehicle itself needs no model: deterministic code decides whether a route is safe.

## What's next for KINETILE

- Run and publish a real-hardware Gemini Nano test on the printed sheet and synthetic fixtures, including the misses.
- Turn on App Check with a reCAPTCHA site key for the hosted build.
- Adult vocational training modules, richer card syntax (loops, conditionals), and accessibility improvements. These are plans, not current features.

## Built with

firebase-ai-logic, gemini-3.5-flash, gemini-nano, chrome-prompt-api, firebase-hosting, typescript, react, vite, vitest, sharp

## Testing instructions for judges

1. Open https://kinetile-studio-2026.web.app in desktop Chrome. No account needed.
2. On "Aisle Three", press **Load trainee cards**, then **Run the floor**: the run stops on card 4. Press **Lay planner route** and run again: the vehicle reaches the bay and the failed vs corrected comparison appears.
3. Under **Ask Cloud Gemini**, press **Generate a floor** (live `gemini-3.5-flash` call; validated by BFS before install). **Reject a bad sample** shows validation refusing an impossible floor.
4. On-device Nano (optional): Chrome with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled and Gemini Nano downloaded. Upload `https://kinetile-studio-2026.web.app/fixtures/sequences/aisle-trainee.png` or a photo of the printed sheet (`/fixtures/sheet.png`). If Nano is unavailable the app says so and does not fall back to the cloud.
5. Local run and tests: see the repository README (`npm install`, `npm test`, `npm run dev`).

## Disclosure

- Built during the BuildHybridAI 2026 submission period as a new project; a separate, substantially different entry from the same entrant.
- AI coding assistance was used, as the rules allow: the code, tests, fixtures, docs and demo video were produced with AI agents (Grok Bot, an autonomous AI agent, plus cloud coding agents) directed and reviewed by the entrant.
- Open-source dependencies: Firebase JS SDK, React, Vite, TypeScript, Vitest, Sharp, Fontsource (Fraunces, Outfit). All under their own licenses.
- Synthetic card images are generated by our own script and labeled as synthetic.
- **[USER]** Confirm eligibility, your role, and ownership on the Devpost form.
