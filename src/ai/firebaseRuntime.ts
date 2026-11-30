import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema, type AI } from "firebase/ai";
import type { CloudClient } from "./generateMission.ts";
import type { ImageClient } from "./recognize.ts";
import { generateWithCandidates, readModelVersion } from "./cloudFallback.ts";
import { appCheckInitGuard } from "./appCheckGuard.ts";
import { appCheckDebugEnabled, liveModelCandidates, readAppCheck, readCloudLive, readCloudModel, readFirebaseConfig, type AppCheckConfig, type FirebaseConfigResult } from "./policy.ts";

export interface StudioBackend {
  firebase: FirebaseConfigResult;
  appCheck: AppCheckConfig;
  cloudModel: string;
  cloudLive: boolean;
}

let firebaseApp: FirebaseApp | null = null;
let appCheckInstance: AppCheck | null = null;
let ai: AI | null = null;

export type AppCheckRuntimeStatus = {
  phase: "token obtained" | "failed" | "not configured";
  detail: string;
};

function installDebugExchange(env: Record<string, string | undefined>): void {
  if (!appCheckDebugEnabled(env)) return;
  const host = (typeof self !== "undefined" ? self : globalThis) as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean };
  host.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export function readStudioBackend(env: Record<string, string | undefined>): StudioBackend {
  return {
    firebase: readFirebaseConfig(env),
    appCheck: readAppCheck(env),
    cloudModel: readCloudModel(env),
    cloudLive: readCloudLive(env),
  };
}

export function imageHybridParams(): {
  mode: typeof InferenceMode.ONLY_ON_DEVICE;
  onDeviceParams: {
    createOptions: {
      expectedInputs: Array<{ type: "text" | "image"; languages?: string[] }>;
      expectedOutputs: Array<{ type: "text"; languages: string[] }>;
    };
  };
} {
  return {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [
          { type: "text", languages: ["en"] },
          { type: "image" },
        ],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      },
    },
  };
}

const cellSchema = () =>
  Schema.object({
    description: "A zero-based floor cell. x increases east, y increases south.",
    properties: {
      x: Schema.integer(),
      y: Schema.integer(),
    },
  });

/** Structured output for a training floor. The local validator still has to accept it. */
export function missionResponseSchema() {
  return Schema.object({
    description: "One KINETILE warehouse training floor.",
    properties: {
      id: Schema.string({ description: "Short kebab-case id." }),
      title: Schema.string(),
      briefing: Schema.string({ description: "One sentence a trainer can read aloud." }),
      trainerNote: Schema.string(),
      kind: Schema.enumString({ description: "navigate has no crate. deliver has one crate and one dock.", enum: ["navigate", "deliver"] }),
      width: Schema.integer({ description: "Columns, from 4 to 10." }),
      height: Schema.integer({ description: "Rows, from 4 to 10." }),
      start: Schema.object({
        properties: {
          x: Schema.integer(),
          y: Schema.integer(),
          facing: Schema.enumString({ enum: ["N", "E", "S", "W"] }),
        },
      }),
      goal: cellSchema(),
      walls: Schema.array({ description: "Rack cells the vehicle cannot enter.", items: cellSchema() }),
      crate: Schema.object({
        nullable: true,
        description: "Null when kind is navigate.",
        properties: { x: Schema.integer(), y: Schema.integer() },
      }),
      dock: Schema.object({
        nullable: true,
        description: "Null when kind is navigate. May be the same cell as the goal.",
        properties: { x: Schema.integer(), y: Schema.integer() },
      }),
      maxSteps: Schema.integer({ description: "Step budget, long enough for a real route." }),
    },
  });
}

export function cloudHybridParams(model: string) {
  return {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model,
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: missionResponseSchema(),
      },
    },
  };
}

function ensureAi(env: Record<string, string | undefined>): AI {
  const backend = readStudioBackend(env);
  if (!backend.firebase.ok) throw new Error("Firebase config is incomplete.");
  if (ai && firebaseApp) return ai;
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(backend.firebase.config, { automaticDataCollectionEnabled: true });
  const guard = appCheckInitGuard(backend.appCheck);
  installDebugExchange(env);
  if (guard.initialize && guard.siteKey && !appCheckInstance) {
    appCheckInstance = initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaEnterpriseProvider(guard.siteKey),
      isTokenAutoRefreshEnabled: guard.isTokenAutoRefreshEnabled,
    });
  }
  ai = getAI(firebaseApp, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: guard.useLimitedUseAppCheckTokens });
  return ai;
}

export async function refreshAppCheckStatus(env: Record<string, string | undefined>): Promise<AppCheckRuntimeStatus> {
  const guard = appCheckInitGuard(readAppCheck(env));
  if (!guard.initialize || !guard.siteKey) {
    return { phase: "not configured", detail: "App Check not configured" };
  }
  try {
    ensureAi(env);
    if (!appCheckInstance) return { phase: "failed", detail: "App Check was not initialized." };
    const result = await getToken(appCheckInstance, false);
    if (!result.token) return { phase: "failed", detail: "App Check returned an empty token." };
    return { phase: "token obtained", detail: "App Check returned a token. The token is not shown." };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { phase: "failed", detail: message.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]") };
  }
}

function sourceOf(modelResult: { response: { inferenceSource?: string; text: () => string } }): string | null {
  return modelResult.response.inferenceSource ?? null;
}

export function createImageClient(env: Record<string, string | undefined>, onProgress?: (value: number) => void): ImageClient {
  return {
    async generate({ prompt, mimeType, base64 }) {
      const model = getGenerativeModel(ensureAi(env), imageHybridParams());
      await model.initializeDeviceModel((value) => onProgress?.(value));
      const result = await model.generateContent([
        prompt,
        { type: "inlineData", inlineData: { mimeType, data: base64 } },
      ]);
      return { text: result.response.text(), inferenceSource: sourceOf(result) };
    },
  };
}

export function createCloudClient(env: Record<string, string | undefined>): CloudClient {
  return {
    async generate(prompt) {
      if (!readCloudLive(env)) {
        throw new Error("Live cloud generation is disabled (VITE_CLOUD_LIVE is not true).");
      }
      const answered = await generateWithCandidates(liveModelCandidates(env), async (modelName) => {
        const model = getGenerativeModel(ensureAi(env), cloudHybridParams(modelName));
        const result = await model.generateContent(prompt);
        const modelVersion = readModelVersion(result.response);
        console.info("KINETILE cloud response", { requestedModel: modelName, modelVersion });
        return { text: result.response.text(), inferenceSource: sourceOf(result), modelVersion };
      });
      console.info("KINETILE cloud answer", {
        requestedModel: answered.requestedModel,
        modelVersion: answered.modelVersion,
        fellBack: answered.fellBack,
      });
      return answered;
    },
  };
}
