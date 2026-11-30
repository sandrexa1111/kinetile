import { parseModelOutput } from "../domain/parser.ts";
import type { ParsedTile } from "../domain/types.ts";
import { acceptImageInference } from "./policy.ts";
import { CARD_PROMPT } from "./prompts.ts";

export interface ImageClient {
  generate(input: { prompt: string; mimeType: string; base64: string }): Promise<{ text: string; inferenceSource: string | null }>;
}

export type RecognitionResult =
  | {
      ok: true;
      source: "on-device-nano";
      detail: string;
      tiles: ParsedTile[];
      raw: string;
      warnings: string[];
    }
  | { ok: false; error: string; raw: string | null };

export interface RecognizeInput {
  mimeType: string;
  base64: string;
  client: ImageClient | null;
  capability: { canAttempt: boolean; summary: string };
  firebaseConfigured: boolean;
}

const ALLOWED = new Set(["image/png", "image/jpeg"]);

/**
 * Read a photograph with the injected on-device client only.
 * This function has no cloud client parameter and does not retry.
 */
export async function recognizeCards(input: RecognizeInput): Promise<RecognitionResult> {
  const mimeType = input.mimeType === "image/jpg" ? "image/jpeg" : input.mimeType;
  if (!ALLOWED.has(mimeType)) {
    return { ok: false, error: "Photographs must be PNG or JPEG. Those are the image types on-device Nano accepts.", raw: null };
  }
  if (!input.firebaseConfigured || !input.client) {
    return {
      ok: false,
      error: "Firebase AI Logic is not configured, so this photograph was not sent anywhere. Digital tiles and built-in floors still run.",
      raw: null,
    };
  }
  if (!input.capability.canAttempt) {
    return {
      ok: false,
      error: `${input.capability.summary} The photograph was not sent to a model.`,
      raw: null,
    };
  }

  let response: { text: string; inferenceSource: string | null };
  try {
    response = await input.client.generate({ prompt: CARD_PROMPT, mimeType, base64: input.base64 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: `On-device reading failed: ${message}. KINETILE did not retry in the cloud.`,
      raw: null,
    };
  }

  const accepted = acceptImageInference(response.inferenceSource);
  if (!accepted.accept) return { ok: false, error: accepted.reason, raw: response.text };

  const parsed = parseModelOutput(response.text);
  if (parsed.tiles.length === 0) {
    return {
      ok: false,
      error: parsed.errors[0] ?? "Nano replied, but no cards could be parsed. Nothing was invented to fill the gap.",
      raw: response.text,
    };
  }
  return {
    ok: true,
    source: accepted.source,
    detail: accepted.detail,
    tiles: parsed.tiles,
    raw: response.text,
    warnings: parsed.errors,
  };
}
