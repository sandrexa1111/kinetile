import { describe, expect, it, vi } from "vitest";
import { InferenceMode } from "firebase/ai";
import { interpretPromptApi } from "./capability.ts";
import { requestMission } from "./generateMission.ts";
import { cloudHybridParams, imageHybridParams } from "./firebaseRuntime.ts";
import {
  acceptCloudInference,
  acceptImageInference,
  cloudModelRequest,
  DEFAULT_CLOUD_MODEL,
  DEFAULT_FIREBASE_CONFIG,
  FALLBACK_CLOUD_MODEL,
  imageModelRequest,
  readAppCheck,
  readFirebaseConfig,
  sourceBadge,
  SOURCE_IN_CLOUD,
  SOURCE_ON_DEVICE,
} from "./policy.ts";
import { recognizeCards, type ImageClient } from "./recognize.ts";

const ready = { canAttempt: true, summary: "Multimodal Gemini Nano is available on this device." };
const blocked = { canAttempt: false, summary: "On-device Nano is unavailable in this browser." };

function client(response: { text: string; inferenceSource: string | null }, calls: string[]): ImageClient {
  return {
    generate: vi.fn(async () => {
      calls.push("on-device");
      return response;
    }),
  };
}

describe("inference policy", () => {
  it("hard-wires photographs to on-device and missions to the cloud", () => {
    expect(imageModelRequest()).toEqual({
      mode: "only_on_device",
      allowsCloudFallback: false,
      allowsOnDeviceFallback: false,
    });
    expect(cloudModelRequest("gemini-3.5-flash")).toMatchObject({
      mode: "only_in_cloud",
      model: "gemini-3.5-flash",
      allowsOnDeviceFallback: false,
    });
    expect(imageHybridParams().mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(imageHybridParams()).not.toHaveProperty("inCloudParams");
    const cloud = cloudHybridParams("gemini-3.5-flash");
    expect(cloud.mode).toBe(InferenceMode.ONLY_IN_CLOUD);
    expect(cloud.inCloudParams.model).toBe("gemini-3.5-flash");
    expect(cloud.inCloudParams.generationConfig.responseMimeType).toBe("application/json");
    expect(cloud.inCloudParams.generationConfig.responseSchema).toBeTruthy();
    expect(cloud).not.toHaveProperty("onDeviceParams");
  });

  it("reports the four sources without renaming a cloud image response", () => {
    expect(sourceBadge("on-device-nano").label).toBe("On-device Nano");
    expect(sourceBadge("cloud-gemini").label).toBe("Cloud Gemini");
    expect(sourceBadge("manual").label).toBe("Manual");
    expect(sourceBadge("built-in").label).toBe("Built-in");
    expect(acceptImageInference(SOURCE_IN_CLOUD).accept).toBe(false);
    expect(acceptImageInference("IN_CLOUD").accept).toBe(false);
    expect(acceptImageInference(SOURCE_ON_DEVICE)).toMatchObject({ accept: true, source: "on-device-nano" });
    expect(acceptCloudInference(SOURCE_ON_DEVICE).accept).toBe(false);
    expect(acceptCloudInference(SOURCE_IN_CLOUD).accept).toBe(true);
  });

  it("uses the public web config and lets env vars override it", () => {
    expect(DEFAULT_CLOUD_MODEL).toBe("gemini-3.5-flash");
    expect(FALLBACK_CLOUD_MODEL).toBe("gemini-3.8-flash");
    const builtIn = readFirebaseConfig({});
    expect(builtIn.ok).toBe(true);
    expect(builtIn.config).toEqual(DEFAULT_FIREBASE_CONFIG);
    expect(builtIn.config.projectId).toBe("kinetile-studio-2026");
    expect(builtIn.overridden).toEqual([]);

    const placeholders = readFirebaseConfig({ VITE_FIREBASE_API_KEY: "your-api-key", VITE_FIREBASE_PROJECT_ID: "" });
    expect(placeholders.config.apiKey).toBe(DEFAULT_FIREBASE_CONFIG.apiKey);
    expect(placeholders.overridden).toEqual([]);

    const overridden = readFirebaseConfig({ VITE_FIREBASE_PROJECT_ID: "other-project" });
    expect(overridden.config.projectId).toBe("other-project");
    expect(overridden.config.apiKey).toBe(DEFAULT_FIREBASE_CONFIG.apiKey);
    expect(overridden.overridden).toEqual(["VITE_FIREBASE_PROJECT_ID"]);
  });

  it("leaves App Check off, and does not block, unless a site key is set", () => {
    const off = readAppCheck({});
    expect(off.active).toBe(false);
    expect(off.siteKey).toBeNull();
    const tokenOnly = readAppCheck({ VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: "local-token" });
    expect(tokenOnly.active).toBe(false);
    expect(tokenOnly.siteKey).toBeNull();
    const on = readAppCheck({ VITE_FIREBASE_APPCHECK_SITE_KEY: "site-key" });
    expect(on.active).toBe(true);
    expect(on.siteKey).toBe("site-key");
  });
});

describe("photograph path", () => {
  it("does not call a model when Nano or Firebase is unavailable", async () => {
    const calls: string[] = [];
    const local = client({ text: "{}", inferenceSource: SOURCE_ON_DEVICE }, calls);
    const noFirebase = await recognizeCards({
      mimeType: "image/png",
      base64: "abc",
      client: local,
      capability: ready,
      firebaseConfigured: false,
    });
    const noNano = await recognizeCards({
      mimeType: "image/png",
      base64: "abc",
      client: local,
      capability: blocked,
      firebaseConfigured: true,
    });
    expect(noFirebase.ok).toBe(false);
    expect(noNano.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it("never retries in the cloud when the on-device call throws", async () => {
    const calls: string[] = [];
    const failing: ImageClient = {
      generate: vi.fn(async () => {
        calls.push("on-device");
        throw new Error("model unavailable");
      }),
    };
    const result = await recognizeCards({
      mimeType: "image/jpeg",
      base64: "abc",
      client: failing,
      capability: ready,
      firebaseConfigured: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("did not retry in the cloud");
    expect(calls).toEqual(["on-device"]);
  });

  it("discards a cloud response instead of showing it as Nano", async () => {
    const calls: string[] = [];
    const result = await recognizeCards({
      mimeType: "image/png",
      base64: "abc",
      client: client({ text: JSON.stringify({ tiles: [{ index: 1, command: "forward", confidence: 0.99, raw: "forward" }] }), inferenceSource: SOURCE_IN_CLOUD }, calls),
      capability: ready,
      firebaseConfigured: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("cloud");
    expect(calls).toEqual(["on-device"]);
  });

  it("accepts an on-device JSON reading and flags uncertain cards", async () => {
    const calls: string[] = [];
    const result = await recognizeCards({
      mimeType: "image/png",
      base64: "abc",
      client: client({
        text: JSON.stringify({
          tiles: [
            { index: 1, command: "forward", confidence: 0.93, raw: "FWD" },
            { index: 2, command: "turn", confidence: 0.4, raw: "turn" },
          ],
        }),
        inferenceSource: SOURCE_ON_DEVICE,
      }, calls),
      capability: ready,
      firebaseConfigured: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toBe("on-device-nano");
      expect(result.tiles[0]?.status).toBe("recognized");
      expect(result.tiles[1]?.status).toBe("ambiguous");
    }
  });
});

describe("mission generation", () => {
  it("rejects an invalid cloud floor and does not invent a replacement", async () => {
    const calls: string[] = [];
    const result = await requestMission({
      firebaseConfigured: true,
      difficulty: "floor",
      note: "",
      client: {
        generate: vi.fn(async () => {
          calls.push("cloud");
          return {
            text: JSON.stringify({
              id: "bad-floor",
              title: "Bad floor",
              briefing: "The bay is off the map.",
              trainerNote: "",
              kind: "navigate",
              width: 5,
              height: 4,
              start: { x: 0, y: 1, facing: "E" },
              goal: { x: 20, y: 1 },
              walls: [],
              crate: null,
              dock: null,
              maxSteps: 12,
            }),
            inferenceSource: SOURCE_IN_CLOUD,
            model: "gemini-3.5-flash",
          };
        }),
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((error) => error.includes("outside"))).toBe(true);
    expect(calls).toEqual(["cloud"]);
  });

  it("accepts a solvable cloud floor and records the cloud source", async () => {
    const result = await requestMission({
      firebaseConfigured: true,
      difficulty: "intro",
      note: "",
      client: {
        generate: async () => ({
          text: JSON.stringify({
            id: "cloud-lane",
            title: "Cloud lane",
            briefing: "A short lane with one rack beside the bay.",
            trainerNote: "Pass the rack on the south side.",
            kind: "navigate",
            width: 5,
            height: 4,
            start: { x: 0, y: 2, facing: "E" },
            goal: { x: 3, y: 2 },
            walls: [{ x: 2, y: 1 }],
            crate: null,
            dock: null,
            maxSteps: 12,
          }),
          inferenceSource: "in_cloud",
          model: "gemini-3.5-flash",
        }),
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mission.id).toBe("cloud-lane");
      expect(result.model).toBe("gemini-3.5-flash");
      expect(result.plan.distance).toBeGreaterThan(0);
      expect(result.detail).toContain("gemini-3.5-flash");
      expect(result.detail).toContain("BFS");
    }
  });

  it("does not call the cloud when Firebase is missing", async () => {
    const generate = vi.fn();
    const result = await requestMission({ firebaseConfigured: false, difficulty: "intro", note: "", client: { generate } });
    expect(result.ok).toBe(false);
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("capability reporting", () => {
  it("says when the Prompt API or the multimodal model is missing", () => {
    const absent = interpretPromptApi({ hasLanguageModel: false, availability: null });
    expect(absent.multimodalReady).toBe(false);
    expect(absent.canAttempt).toBe(false);
    expect(absent.summary).toContain("unavailable");
    expect(absent.reasons.join(" ")).toContain("will not invent");

    const unavailable = interpretPromptApi({ hasLanguageModel: true, availability: "unavailable" });
    expect(unavailable.canAttempt).toBe(false);
    expect(unavailable.reasons.join(" ")).toContain("cloud");

    const readyReport = interpretPromptApi({ hasLanguageModel: true, availability: "available" });
    expect(readyReport.multimodalReady).toBe(true);
    expect(readyReport.canAttempt).toBe(true);

    const downloading = interpretPromptApi({ hasLanguageModel: true, availability: "downloadable" });
    expect(downloading.multimodalReady).toBe(false);
    expect(downloading.canAttempt).toBe(true);
  });
});
