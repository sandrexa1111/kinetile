# KINETILE — The Physical Intelligence Laboratory

Program reality. Simulate possibilities.

KINETILE is a laboratory for a warehouse vehicle that is programmed with paper cards. You lay a program, the floor runs it, a collision stops on the failing card, a search looks for a verified repair, and a stress test asks whether that route still works when one more rack appears. The simulation is the product. The model is only a way to read cards or to draft a floor.

Photographs are read on this computer with Gemini Nano through Firebase AI Logic, and only on this computer. Nano recognition on the synthetic cards is still pending verification. No accuracy number is claimed. The vehicle’s motion, the repair search, and the stress test are ordinary deterministic code.

## Try it in 60 seconds

No login. The public demo is [https://kinetile-studio-2026.web.app](https://kinetile-studio-2026.web.app). Locally, `npm run dev` or `npm run preview` serves [http://localhost:4317](http://localhost:4317).

1. **Run your first experiment.** Aisle Three stops on card 6. The search reports a verified repair of 1 edit (card 5, Turn right → Turn left, 2,710 programs). Apply it, then stress the program on the table: 19 tested, 14 pass, 5 fail.
2. **New floor.** Pick 5–9 columns and rows, click cells to toggle racks, set the start and its heading, and set the bay. The editor says “Solvable in N steps” or “Unreachable”. Save. It is stored in **My lab** on this computer and works with the network off.
3. **Share.** The Share button copies a `#lab=` link for the floor and the program. Opening that link loads it after the same validator runs again. Save to My lab, Open, and Delete stay in the browser.
4. **Cards without paper.** Tap the command chips, drag a card, or use the arrow buttons. Keys: F, L, R, B, P, D, Enter to run, Backspace to delete, arrows to move the selected card.
5. **Export run report.** Downloads a JSON file with the floor, the program, the trace, the outcome, the repair, and the stress numbers.

A three-step guide (Load sample → Run → Repair / Stress) sits on the first visit. Dismiss it once. It is not behind an account.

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

Training missions, only when `VITE_CLOUD_LIVE=true`:

```ts
getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: {
    model, // gemini-4-neon, then gemini-4-hydrogen, then gemini-3.5-flash; gemini-3.8-flash only after a 5xx
    generationConfig: { responseMimeType: "application/json", responseSchema },
  },
})
```

The public demo leaves `VITE_CLOUD_LIVE` unset, so it is false in the production build. Live Generate is replaced by **Recorded Gemini missions**. Each entry is a previously generated floor, stored with the requested model, the response `modelVersion`, and the time the body was received. The badge says **Recorded**. Opening one runs the local validator and BFS again in the browser. The catalog currently holds Open Corridor (`gemini-4-hydrogen`, `modelVersion` `gemini-4-hydrogen`, received `2026-11-30T20:16:17Z`, response id `iNkNa8f9I8TH-sAPjL_1gA0`). BFS length 9. An earlier floor titled Chicane Navigation was generated in the studio, but its coordinates were not saved, so it is not in the catalog.

The panel says: “Live cloud generation is disabled on this public demo to comply with Gemini API terms for EEA users; enable locally with VITE_CLOUD_LIVE=true.”

When that flag is exactly `true`, the live order is `gemini-4-neon`, then `gemini-4-hydrogen`, then `gemini-3.5-flash` (or `VITE_GEMINI_CLOUD_MODEL` in the last slot). A 429 or 403 from Neon falls through and the studio says “Neon unavailable on this project (requires Blaze)”. It names Neon as the answer only when response `modelVersion` itself says so. `gemini-3.8-flash` is called only when the last candidate returns HTTP 5xx. A 404 or 429 from that last candidate does not switch. The UI and the console report response `modelVersion` when the body includes it, and they say it was absent when the SDK omits it.

Built-in floors, digital tiles, repair, stress, and the simulator work with no network. On-device reading needs the Firebase project and Chrome. Live floor generation needs `VITE_CLOUD_LIVE=true`.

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

Program → Failure → Diagnosis → Verified Repair → Stress test.

1. **Run your first experiment.** It loads the trainee program on Aisle Three, runs it, and stops on the collision. The dashed orange ghost is that failed trace.
2. The verified-repair search tries every one-card edit, then every two-card edit, through the same simulator. The Aisle Three trainee turns right at the end of the rack. The search repairs that with one edit, card 5, Turn right → Turn left. The label is “Verified repair (1 edit, exhaustive within ≤2 edits)”. A shorter four-card early turn still has no repair inside two edits. If a search finds nothing, the floor offers “Use verified shortest route (BFS)”, labeled as BFS, so the ghost can still show a corrected path.
3. The stress test adds one rack on every free cell that stays solvable and reruns the program. It counts nothing when the program already fails. The experiment stresses the verified repair on Aisle Three: tested 19, pass 14, fail 5. The first counterexample is column 5, row 3 (cell 4, 2), card 6, “Forward would strike the rack.”
4. The execution trace is under the stress result. The scorecard shows only values this run computed.

The shortest route is a breadth-first search over position, facing, and whether the crate has been delivered. It is not a model, and it is not labeled as a verified repair.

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
- The public demo does not call Cloud Gemini. Recorded missions are prior responses, checked again locally. Enable live generation only with `VITE_CLOUD_LIVE=true`.
- The Firebase JS SDK’s mapped response often drops `modelVersion`. The recorded Open Corridor entry has it because it was read from the raw HTTP body. A live call reports the field only when it is present.
- A verified repair is a program the simulator can finish after one or two card edits. The Aisle Three trainee is repaired in one edit. A shorter four-card early turn on that floor still has no repair inside two edits. The search cap is 25,000 simulations.
- Recognition accuracy of Nano on the synthetic cards has not been measured. No accuracy number is claimed.
- The hosting config points at https://kinetile-studio-2026.web.app. This session did not deploy.
