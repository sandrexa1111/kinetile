# KINETILE — The Physical Programming Studio

**Tagline:** Photograph paper instruction cards, confirm the reading, and prove the route on a training floor.

**Platform:** Web (Chrome)

**Project status:** New. Written for #BuildHybridAI 2026. No pre-existing app.

**License:** MIT (`LICENSE`)

**Demo video:** Not recorded yet. A two-minute script is in `DEMO_SCRIPT.md`. Judges should use that script; this file does not link a video that does not exist.

**Hosted URL:** Not deployed. Run it locally at `http://localhost:4317` (see `README.md`). Firebase Hosting config is in `firebase.json` and `.firebaserc` for project `kinetile-studio-2026`.

## Text description

KINETILE is a studio for people who teach warehouse vehicles with paper, not with a screen. A trainer prints numbered instruction cards — forward, turn left, turn right, reverse, pick, drop — and a student lays them in a row. The photograph of that row is read on the student’s computer by Gemini Nano through Firebase AI Logic. The student sees every card, including the ones Nano is unsure about, edits the row, and runs it on a training grid. The grid is deterministic. If a card would drive into a rack or off the floor, the run stops on that card. The student changes the card and runs again. The failed row and the corrected row stay on screen together.

New training floors can be requested from Cloud Gemini. The model must answer with JSON. The app then checks the coordinates, the shape of the floor, and whether a route exists. The route check is a breadth-first search. An impossible floor is rejected and is not presented as a mission. Four built-in floors, digital tiles, and the simulator need no network and no model.

### How Firebase AI Logic is used

All model calls go through Firebase AI Logic (`firebase/ai`):

```ts
getAI(app, { backend: new GoogleAIBackend() })
```

**On device, photographs only.** `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE })`, with on-device options that expect English text and an image. PNG and JPEG only. If the call throws, it is not retried in the cloud. If the response reports in-cloud inference, the reading is discarded and is not badged as Nano. The header reports the real Prompt API state. When multimodal Gemini Nano is unavailable, the button stays disabled and the app says so.

**In the cloud, new floors only.** `getGenerativeModel` with `InferenceMode.ONLY_IN_CLOUD`, JSON mime type, and a response schema. The primary model is `gemini-3.5-flash`. If that call returns HTTP 5xx, the studio asks `gemini-3.8-flash` once. The badge names the model that actually answered.

Live checks against this Firebase project (Gemini Developer API, free Spark tier):

- `gemini-3.5-flash` returned HTTP 200. It is the primary model.
- `gemini-3.8-flash` can return HTTP 500 when demand is high. It is only the server-error fallback.
- `gemini-2.5-flash` returned HTTP 404 for new users. It is not used.
- `gemini-4-neon` returned HTTP 429 because the free tier’s quota for it is 0. It needs billing. It is not used. Billing was not enabled.

404 and 429 do not switch models. Only a 5xx does.

The public web config for `kinetile-studio-2026` is the default. It is not a secret. Vite env vars can override each field. App Check is strictly optional: with no site key the app does not initialize it and does not block calls. This project’s AI Logic accepts `gemini-3.5-flash` with no App Check token. A site key and debug token can be set later; no debug token is committed. Built-in floors still run when a model call cannot.

### Features

- Paper-card photograph reader, on device only, with uncertain, ambiguous, and unreadable cards flagged.
- Digital tiles: click to add, drag to reorder, edit any card.
- A printable sheet of the six numbered command cards (`public/fixtures/sheet.png` and `sheet.pdf`) and three labeled synthetic sequence images. The upload control accepts those PNGs. The printed key is badged Manual, not as a model reading.
- Four built-in warehouse floors, including a crate delivery.
- Step, run, and replay on a large floor. Collisions and illegal picks or drops name the card.
- Failed-versus-corrected comparison after the student changes the row.
- Cloud mission drafts validated locally, including a solvability check. Invalid drafts are shown as errors and not installed.
- Source badges: On-device Nano, Cloud Gemini (with the answering model), Manual, Built-in.

### Value

The people who stand to use this are warehouse trainers and vocational students. A wrong card on paper is cheap. A wrong card on a vehicle is not. Nano keeps the photograph on the machine in front of them. The cloud is used for the part that is not private and not time-critical: inventing the next exercise. The floor, not the model, decides whether the route is safe.

## Inspiration

Paper command cards are already how some classrooms and training bays teach a sequence before anyone touches a robot. The missing piece is a fast, honest check: did we read the row the student actually laid down, and does that row survive the racks?

## What it does

You pick a floor, lay or photograph a program, confirm the cards, and watch a vehicle try it. The run stops on the instruction that fails. You fix that card and see the two programs side by side.

## How we built it

Vite, TypeScript, and React. Firebase AI Logic for both inference modes. A pure TypeScript simulator, validator, parser, and BFS, covered by Vitest. Synthetic PNG fixtures drawn with Sharp. Warm industrial UI: ivory ground, graphite racks, orange as the primary, a little teal for the bay and the trail.

## Challenges

On-device Chrome inference is easy to fake in a demo and wrong to fake in a product. The image path has no cloud client. The capability check is allowed to say “unavailable.”

Picking a cloud model on the free tier took live calls. Gemini 2.5 Flash is gone for new users (404). Gemini 4 Neon has no free quota (429, limit 0) and was not used, because turning on billing was not authorized. Gemini 3.8 Flash can 500 under load. Gemini 3.5 Flash answered. The studio uses that result and falls back only on server errors, then says which model answered.

## Accomplishments

A complete local studio: built-in floors, digital tiles, collision pinpointing, comparison, validated cloud drafts, and an on-device photo path that refuses to pretend. Unit tests cover the deterministic parts. See `TEST_RESULTS.md`.

## What we learned

Hybrid inference is a product decision per feature, not a single mode for the whole app. Photographs stay on device because they are a picture of someone’s cards. Floor drafts can go to the cloud because they are not that picture, and because Nano is the wrong tool for authoring a level. The vehicle never needs a model at all.

## What’s next

- Record a Chrome run where Nano reads the printed sheet. App Check stays off unless a site key is added later.
- Measure recognition on the synthetic fixtures and publish the misses. No accuracy figure is claimed today.
- A one-page print sheet of the six cards for a training bay.

## Built with

Firebase AI Logic, Gemini Nano (Chrome Prompt API), Gemini 3.5 Flash, Gemini 3.8 Flash as a 5xx fallback, Vite, TypeScript, React.

## What is not claimed

- No recognition accuracy, latency, or user counts.
- No production hosting.
- Nano output is not simulated in tests or in the UI.
- Gemini 4 Neon was not used. The free tier has no quota for it.
