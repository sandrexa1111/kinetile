import type { InferenceSource } from "../domain/types.ts";

/**
 * Runtime values from firebase/ai InferenceMode and InferenceSource.
 * Image reading is hard-wired to only_on_device. There is no cloud fallback.
 */
export const IMAGE_INFERENCE_MODE = "only_on_device" as const;
export const CLOUD_INFERENCE_MODE = "only_in_cloud" as const;
export const SOURCE_ON_DEVICE = "on_device" as const;
export const SOURCE_IN_CLOUD = "in_cloud" as const;

/**
 * Cloud missions use gemini-3.5-flash. Live calls against this Firebase project
 * on the free tier: gemini-2.5-flash is 404 for new users, gemini-4-neon is 429
 * with quota 0 (billing required — not used), gemini-3.8-flash can 500 under load,
 * and gemini-3.5-flash returned 200. Server errors fall back to gemini-3.8-flash.
 */
export const DEFAULT_CLOUD_MODEL = "gemini-3.5-flash";
export const FALLBACK_CLOUD_MODEL = "gemini-3.8-flash";
export const NEON_CLOUD_MODEL = "gemini-4-neon";
export const HYDROGEN_CLOUD_MODEL = "gemini-4-hydrogen";
export const NEON_UNAVAILABLE_NOTE = "Neon unavailable on this project (requires Blaze)";

export const EEA_CLOUD_NOTE =
  "Live cloud generation is disabled on this public demo to comply with Gemini API terms for EEA users; enable locally with VITE_CLOUD_LIVE=true.";

/** Public reCAPTCHA Enterprise score key for kinetile-studio-2026.web.app and .firebaseapp.com. */
export const DEFAULT_RECAPTCHA_SITE_KEY = "6Lf7MzouAAAAALVBobqoffyfa-wqPjeYXCmpNU9W";

/** Public web config for the Spark project kinetile-studio-2026. Not a secret. Env vars override individual fields. */
export const DEFAULT_FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: "AIzaSyCB8wpJGfGK8xvt8ufJK5T4EdPS8sLUUc4",
  authDomain: "kinetile-studio-2026.firebaseapp.com",
  projectId: "kinetile-studio-2026",
  storageBucket: "kinetile-studio-2026.firebasestorage.app",
  messagingSenderId: "744093422243",
  appId: "1:744093422243:web:3ad27880054b7c46532516",
};

export const FIREBASE_FIELDS = [
  ["VITE_FIREBASE_API_KEY", "apiKey"],
  ["VITE_FIREBASE_AUTH_DOMAIN", "authDomain"],
  ["VITE_FIREBASE_PROJECT_ID", "projectId"],
  ["VITE_FIREBASE_STORAGE_BUCKET", "storageBucket"],
  ["VITE_FIREBASE_MESSAGING_SENDER_ID", "messagingSenderId"],
  ["VITE_FIREBASE_APP_ID", "appId"],
] as const;

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseConfigResult {
  ok: true;
  config: FirebaseWebConfig;
  overridden: string[];
}

const PLACEHOLDER = /^(your-|replace|placeholder|todo|xxx)/i;

/** Built-in web config, with any real VITE_FIREBASE_* values substituted. Placeholders are ignored. */
export function readFirebaseConfig(env: Record<string, string | undefined>): FirebaseConfigResult {
  const config: FirebaseWebConfig = { ...DEFAULT_FIREBASE_CONFIG };
  const overridden: string[] = [];
  for (const [envKey, field] of FIREBASE_FIELDS) {
    const value = env[envKey]?.trim() ?? "";
    if (!value || PLACEHOLDER.test(value)) continue;
    config[field] = value;
    overridden.push(envKey);
  }
  return { ok: true, config, overridden };
}

/** Production builds leave this unset. Only the literal true enables a live Generate call. */
export function readCloudLive(env: Record<string, string | undefined>): boolean {
  return env.VITE_CLOUD_LIVE === "true";
}

/**
 * Live local-dev order: gemini-4-neon, then gemini-4-hydrogen, then gemini-3.5-flash
 * (or VITE_GEMINI_CLOUD_MODEL in the last slot). gemini-3.8-flash is only the 5xx fallback.
 */
export function liveModelCandidates(env: Record<string, string | undefined>): string[] {
  const override = env.VITE_GEMINI_CLOUD_MODEL?.trim() ?? "";
  const last = override && !PLACEHOLDER.test(override) ? override : DEFAULT_CLOUD_MODEL;
  return [...new Set([NEON_CLOUD_MODEL, HYDROGEN_CLOUD_MODEL, last])];
}

/** True only when the response body itself names Neon. A requested id is not enough. */
export function neonAnswered(modelVersion: string | null | undefined): boolean {
  return Boolean(modelVersion && modelVersion.toLowerCase().includes("gemini-4-neon"));
}

export function readCloudModel(env: Record<string, string | undefined>): string {
  const override = env.VITE_GEMINI_CLOUD_MODEL?.trim();
  if (!override || PLACEHOLDER.test(override)) return DEFAULT_CLOUD_MODEL;
  return override;
}

export interface AppCheckConfig {
  siteKey: string | null;
  debugToken: string | null;
  active: boolean;
  /** Exact panel copy when the reCAPTCHA key is absent. */
  status: "App Check not configured" | "App Check on";
  note: string;
}

/** True only for the literal flag. This never reads or returns a debug token. */
export function appCheckDebugEnabled(env: Record<string, string | undefined>): boolean {
  return env.VITE_APPCHECK_DEBUG?.trim() === "true";
}

export function readAppCheck(env: Record<string, string | undefined>): AppCheckConfig {
  const recaptcha = env.VITE_RECAPTCHA_SITE_KEY?.trim() ?? "";
  const legacy = env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim() ?? "";
  const override = [recaptcha, legacy].find((value) => value && !PLACEHOLDER.test(value)) ?? "";
  const site = override || DEFAULT_RECAPTCHA_SITE_KEY;
  const debug = appCheckDebugEnabled(env);
  return {
    siteKey: site,
    debugToken: null,
    active: true,
    status: "App Check on",
    note: debug
      ? "App Check is on with the localhost debug exchange. No debug token is shipped in the build."
      : "App Check uses reCAPTCHA Enterprise. Token refresh is on. Enforcement is separate from this build.",
  };
}

export interface HybridRequest {
  mode: typeof IMAGE_INFERENCE_MODE | typeof CLOUD_INFERENCE_MODE;
  allowsCloudFallback: false;
  allowsOnDeviceFallback: false;
  model?: string;
}

/** The only model options used for photographs. */
export function imageModelRequest(): HybridRequest {
  return {
    mode: IMAGE_INFERENCE_MODE,
    allowsCloudFallback: false,
    allowsOnDeviceFallback: false,
  };
}

/** The only model options used to invent a new floor. */
export function cloudModelRequest(model: string): HybridRequest {
  return {
    mode: CLOUD_INFERENCE_MODE,
    allowsCloudFallback: false,
    allowsOnDeviceFallback: false,
    model,
  };
}

export type ImageAcceptance =
  | { accept: true; source: "on-device-nano"; detail: string }
  | { accept: false; reason: string };

export function acceptImageInference(reported: string | null | undefined): ImageAcceptance {
  if (reported === SOURCE_IN_CLOUD || reported === "IN_CLOUD") {
    return {
      accept: false,
      reason: "The photograph was answered by a cloud model. KINETILE refuses that reading and will not fall back to the cloud.",
    };
  }
  if (reported === SOURCE_ON_DEVICE || reported === "ON_DEVICE") {
    return {
      accept: true,
      source: "on-device-nano",
      detail: "Firebase AI Logic reported on-device inference. Gemini Nano read this photograph on this computer.",
    };
  }
  if (reported == null || reported === "") {
    return {
      accept: true,
      source: "on-device-nano",
      detail:
        "The request used InferenceMode.ONLY_ON_DEVICE and succeeded. The SDK did not echo inferenceSource. A cloud fallback would have thrown instead of returning a result.",
    };
  }
  return {
    accept: false,
    reason: `Unexpected inference source “${reported}”. The photograph was discarded.`,
  };
}

export type CloudAcceptance = { accept: true; detail: string } | { accept: false; reason: string };

export function acceptCloudInference(reported: string | null | undefined): CloudAcceptance {
  if (reported === SOURCE_ON_DEVICE || reported === "ON_DEVICE") {
    return {
      accept: false,
      reason: "Mission generation came back from an on-device model. New floors are requested from Cloud Gemini only.",
    };
  }
  if (reported === SOURCE_IN_CLOUD || reported === "IN_CLOUD") {
    return { accept: true, detail: "Firebase AI Logic reported in-cloud inference." };
  }
  if (reported == null || reported === "") {
    return {
      accept: true,
      detail: "The request used InferenceMode.ONLY_IN_CLOUD and succeeded. The SDK did not echo inferenceSource.",
    };
  }
  return { accept: false, reason: `Unexpected inference source “${reported}”. The floor was discarded.` };
}

export const SOURCE_BADGES: Record<InferenceSource, { label: string; detail: string }> = {
  "on-device-nano": {
    label: "On-device Nano",
    detail: "Read on this computer with Gemini Nano through Firebase AI Logic. Photographs never fall back to the cloud.",
  },
  "cloud-gemini": {
    label: "Cloud Gemini",
    detail: "Requested from Cloud Gemini through Firebase AI Logic, then accepted only if the local validator and BFS both pass.",
  },
  manual: {
    label: "Manual",
    detail: "Entered or edited by hand. No model produced this.",
  },
  recorded: {
    label: "Recorded",
    detail: "A previously generated Cloud Gemini mission stored with its model id and timestamp. This build validates it again with BFS. It is not a new live call.",
  },
  "built-in": {
    label: "Built-in",
    detail: "Shipped with KINETILE. Available offline, with no model call.",
  },
};

export function sourceBadge(source: InferenceSource): { source: InferenceSource; label: string; detail: string } {
  return { source, ...SOURCE_BADGES[source] };
}
