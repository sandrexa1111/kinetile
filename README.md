# KINETILE

The physical programming studio. Trainers and students lay numbered paper instruction cards, photograph the row, confirm what was read, and run the program on a warehouse training floor before it ever reaches a vehicle.

Photographs are read on this computer with Gemini Nano through Firebase AI Logic, and only on this computer. New floors are requested from Cloud Gemini, then rejected unless a local check can prove a route exists. The vehicle’s motion is ordinary deterministic code.

## Run locally

Chrome’s on-device model is available on `http://localhost`. Use that host, not a raw IP address.

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:4317](http://localhost:4317).

Production bundle, still on localhost:

```bash
npm run build
npm run preview
```

`npm run preview` serves `dist/` at [http://localhost:4317](http://localhost:4317). Firebase Hosting is configured in `firebase.json` (`site`: `kinetile-studio-2026`, `public: dist`, SPA rewrite) and `.firebaserc` (project `kinetile-studio-2026`). The live app is [https://kinetile-studio-2026.web.app](https://kinetile-studio-2026.web.app).

Regenerate the synthetic card artwork with `npm run fixtures`. The PNGs in `public/fixtures/` are already committed.

## Firebase

The public web config for the Spark project `kinetile-studio-2026` is the default in `src/ai/policy.ts`. Web API keys are not secret. Any of these Vite variables overrides one field; empty values and placeholders are ignored:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Copy `.env.example` to `.env.local` only when you need an override. Do not commit `.env.local`.

The app calls:

```ts
getAI(app, { backend: new GoogleAIBackend() })
```

Card photographs:

```ts
getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams })
```

There is no cloud fallback on that path. A cloud `inferenceSource` is discarded and is never labeled as Nano.

Training missions:

```ts
getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: {
    model, // gemini-3.5-flash, or gemini-3.8-flash after a 5xx
    generationConfig: { responseMimeType: "application/json", responseSchema },
  },
})
```

Live calls against this project’s Gemini Developer API, free tier:

| Model | Result |
| --- | --- |
| `gemini-3.5-flash` | HTTP 200. This is the primary mission model. |
| `gemini-3.8-flash` | Can return HTTP 500 under load. Used only as the fallback after a 5xx from the primary. |
| `gemini-2.5-flash` | HTTP 404 for new users. Not used. |
| `gemini-4-neon` | HTTP 429, free-tier quota limit 0. It needs billing. It is not used. |

`VITE_GEMINI_CLOUD_MODEL` replaces the primary model. A 5xx from that primary still tries `gemini-3.8-flash` once. The floor badge names the model that actually answered (`Cloud Gemini · gemini-3.5-flash`, or `gemini-3.8-flash` after a fallback). 404 and 429 do not switch models.

Built-in floors, digital tiles, and the simulator work with no network. Cloud generation and on-device reading need the Firebase project.

### App Check

The public reCAPTCHA Enterprise score key is the default. It is initialized with `ReCaptchaEnterpriseProvider` before `getAI`, with token refresh on. `VITE_RECAPTCHA_SITE_KEY` overrides that key at build time. The header reports whether a token was obtained or the exchange failed. The token itself is never shown.

The key is registered for `kinetile-studio-2026.web.app` and `kinetile-studio-2026.firebaseapp.com`. It does not validate on localhost. For local model calls, set `VITE_APPCHECK_DEBUG=true`. That sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` and nothing else. Do not commit a debug token. Register the token the browser prints in the Firebase console.

## On-device Nano in Chrome

Card photographs need desktop Chrome 139 or newer.

1. Open `chrome://settings/help` and update Chrome.
2. Set `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` to **Enabled**.
3. Restart Chrome.
4. Serve the app from `http://localhost:4317` (or HTTPS).
5. In the DevTools console, `await LanguageModel.availability({ expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }] })` should be `available`, `downloadable`, or `downloading`.
6. If it is `downloadable`, the first **Read cards on this device** click calls `initializeDeviceModel()` after your gesture. The download can take several minutes.

The studio shows the Prompt API check in the header. If Nano is unavailable, the read button stays off. Digital tiles and the printed fixture key still work, and they are badged **Manual**, not Nano.

Supported photograph types are PNG and JPEG.

## How a session works

1. Pick a built-in floor, or ask Cloud Gemini for one. Invalid or unsolvable floors are rejected and are not installed.
2. Lay digital tiles, load the trainee attempt, or photograph cards.
3. Uncertain, ambiguous, and unreadable cards stay flagged. Confirm or edit them. Editing switches the program badge to **Manual**.
4. Run the floor. A collision or a bad pick/drop stops on that card.
5. Change the row and run again. The failed program and the later one are shown together.

The shortest route button is a breadth-first search over position, facing, and whether the crate has been delivered. It is not a model.

## Tests

```bash
npm test
```

`TEST_RESULTS.md` records the last run. Those tests cover the simulator, collisions, mission validation, BFS, the card parser, the image path’s refusal to use the cloud, and which cloud model is reported. They do not measure Gemini Nano’s recognition accuracy. That needs a real on-device run and is still pending.

## Fixture provenance

`public/fixtures/` is vector artwork from `scripts/generate-fixtures.ts`. The files are not photographs. Every card and every arranged row is labeled **SYNTHETIC FIXTURE**.

- `public/fixtures/sheet.png` and `public/fixtures/sheet.pdf` — the six command cards, numbered 1–6, on one printable sheet.
- `public/fixtures/sequences/aisle-trainee.png`, `aisle-planner.png`, and `smudged-row.png` — three labeled arranged rows.
- `public/fixtures/cards/` — one card per command, plus a smudge with no command word.

The photograph control accepts PNG and JPEG, including those sequence images and the sheet PNG, by file picker or drag and drop. “Enter printed key” copies a sequence’s known order and badges it **Manual**.

## Limitations

- On-device reading needs desktop Chrome with the multimodal Prompt API flag and a downloaded Gemini Nano model. Other browsers are told so, plainly.
- App Check initializes with the Enterprise site key. On localhost the token exchange fails until `VITE_APPCHECK_DEBUG=true` and the printed debug token is registered. Enforcement of App Check is controlled in the Firebase console.
- A direct `generateContent` to `gemini-3.5-flash` from this workspace, with no App Check token, returned HTTP 200. The studio then installed “Chicane Navigation” from that model after BFS found a 19-step route. Invalid drafts are still rejected.
- Recognition accuracy of Nano on the synthetic cards has not been measured. No accuracy number is claimed.
- The live app is https://kinetile-studio-2026.web.app.
