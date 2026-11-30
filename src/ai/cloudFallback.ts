import { FALLBACK_CLOUD_MODEL } from "./policy.ts";

export interface CloudReply {
  text: string;
  inferenceSource: string | null;
}

export interface AnsweredCloudReply extends CloudReply {
  model: string;
  fellBack: boolean;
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
    return { ...result, model: primary, fellBack: false };
  } catch (error) {
    if (primary === fallback || !shouldFallbackCloudModel(error)) throw error;
    try {
      const result = await call(fallback);
      return { ...result, model: fallback, fellBack: true };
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
