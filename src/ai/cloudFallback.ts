import { FALLBACK_CLOUD_MODEL, NEON_CLOUD_MODEL, NEON_UNAVAILABLE_NOTE } from "./policy.ts";

export interface CloudReply {
  text: string;
  inferenceSource: string | null;
  modelVersion?: string | null;
}

export interface AnsweredCloudReply extends CloudReply {
  model: string;
  fellBack: boolean;
  requestedModel?: string;
  modelVersion: string | null;
  notices: string[];
}

/** True only for HTTP 5xx. 404 and 429 must not switch models. */
export function shouldFallbackCloudModel(error: unknown): boolean {
  const status = cloudErrorStatus(error);
  return status != null && status >= 500 && status <= 599;
}

export function cloudErrorStatus(error: unknown): number | null {
  if (typeof error === "number" && error >= 100 && error <= 599) return error;
  if (typeof error === "string") return statusInText(error);
  if (!error || typeof error !== "object") return null;
  const record = error as Record<string, unknown>;
  for (const key of ["status", "statusCode", "httpStatus"]) {
    const value = record[key];
    if (typeof value === "number" && value >= 100 && value <= 599) return value;
    if (typeof value === "string" && /^\d{3}$/.test(value)) return Number(value);
  }
  if (record.customData && record.customData !== error) {
    const nested = cloudErrorStatus(record.customData);
    if (nested != null) return nested;
  }
  const message = typeof record.message === "string" ? record.message : "";
  return statusInText(message);
}

function statusInText(text: string): number | null {
  const match = text.match(/\b([45]\d\d)\b/);
  return match ? Number(match[1]) : null;
}

/**
 * Ask the primary cloud model. If that call fails with 5xx, ask gemini-3.8-flash
 * once. The returned model name is the one that actually answered.
 */
export async function generateWithCloudFallback(
  primary: string,
  call: (model: string) => Promise<CloudReply>,
  fallback: string = FALLBACK_CLOUD_MODEL,
): Promise<AnsweredCloudReply> {
  try {
    const result = await call(primary);
    return pack(result, primary, false, []);
  } catch (error) {
    if (primary === fallback || !shouldFallbackCloudModel(error)) throw error;
    try {
      const result = await call(fallback);
      return pack(result, fallback, true, []);
    } catch (fallbackError) {
      const primaryStatus = cloudErrorStatus(error);
      const fallbackStatus = cloudErrorStatus(fallbackError);
      const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new Error(
        `${primary} returned ${primaryStatus ?? "a server error"}. Fallback ${fallback} also failed${fallbackStatus ? ` (${fallbackStatus})` : ""}: ${fallbackMessage}`,
      );
    }
  }
}

/**
 * Try each live candidate. Any failure moves to the next candidate.
 * gemini-3.8-flash is called only when the last candidate returns HTTP 5xx.
 */
export async function generateWithCandidates(
  candidates: string[],
  call: (model: string) => Promise<CloudReply>,
  serverFallback: string = FALLBACK_CLOUD_MODEL,
): Promise<AnsweredCloudReply> {
  const list = [...new Set(candidates.filter((model) => model.trim().length > 0))];
  if (list.length === 0) throw new Error("No cloud model candidates.");
  const notices: string[] = [];
  let lastError: unknown = new Error("Cloud generation failed.");
  for (let index = 0; index < list.length; index += 1) {
    const requested = list[index] ?? "";
    try {
      return pack(await call(requested), requested, index > 0, notices);
    } catch (error) {
      lastError = error;
      noteNeonBlock(requested, error, notices);
      if (index < list.length - 1) continue;
      if (!shouldFallbackCloudModel(error) || list.includes(serverFallback)) throw withNotices(error, notices);
      try {
        return pack(await call(serverFallback), serverFallback, true, notices);
      } catch (fallbackError) {
        const primaryStatus = cloudErrorStatus(error);
        const fallbackStatus = cloudErrorStatus(fallbackError);
        const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        const note = notices.length ? `${notices.join(" ")} ` : "";
        throw new Error(
          `${note}${requested} returned ${primaryStatus ?? "a server error"}. Fallback ${serverFallback} also failed${fallbackStatus ? ` (${fallbackStatus})` : ""}: ${fallbackMessage}`,
        );
      }
    }
  }
  throw withNotices(lastError, notices);
}

export function readModelVersion(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.modelVersion === "string" && record.modelVersion.trim()) return record.modelVersion.trim();
  const response = record.response;
  if (response && typeof response === "object") {
    const nested = (response as Record<string, unknown>).modelVersion;
    if (typeof nested === "string" && nested.trim()) return nested.trim();
  }
  return null;
}

function pack(result: CloudReply, requested: string, fellBack: boolean, notices: string[]): AnsweredCloudReply {
  const modelVersion = result.modelVersion?.trim() || null;
  const model = modelVersion ?? (requested === NEON_CLOUD_MODEL ? "" : requested);
  return { ...result, modelVersion, requestedModel: requested, model, fellBack, notices: [...notices] };
}

function noteNeonBlock(requested: string, error: unknown, notices: string[]): void {
  if (requested !== NEON_CLOUD_MODEL || notices.includes(NEON_UNAVAILABLE_NOTE)) return;
  const status = cloudErrorStatus(error);
  if (status === 429 || status === 403) notices.push(NEON_UNAVAILABLE_NOTE);
}

function withNotices(error: unknown, notices: string[]): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (notices.length === 0 || message.includes(NEON_UNAVAILABLE_NOTE)) {
    return error instanceof Error ? error : new Error(message);
  }
  return new Error(`${notices.join(" ")} ${message}`);
}
