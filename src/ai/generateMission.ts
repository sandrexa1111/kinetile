import type { Plan } from "../domain/bfs.ts";
import type { Mission } from "../domain/types.ts";
import { validateMission } from "../domain/validate.ts";
import { acceptCloudInference } from "./policy.ts";
import { missionPrompt } from "./prompts.ts";

export interface CloudClient {
  generate(prompt: string): Promise<{
    text: string;
    inferenceSource: string | null;
    model: string;
    fellBack?: boolean;
    requestedModel?: string;
    modelVersion?: string | null;
    notices?: string[];
  }>;
}

export type MissionDraftResult =
  | { ok: true; mission: Mission; plan: Plan; detail: string; raw: string; model: string; modelVersion: string | null; notices: string[] }
  | { ok: false; errors: string[]; raw: string | null };

export async function requestMission(input: {
  client: CloudClient | null;
  firebaseConfigured: boolean;
  difficulty: "intro" | "floor" | "delivery";
  note: string;
}): Promise<MissionDraftResult> {
  if (!input.firebaseConfigured || !input.client) {
    return {
      ok: false,
      errors: ["Cloud Gemini is not configured. Built-in floors still work, and nothing was presented as a generated mission."],
      raw: null,
    };
  }

  let response: {
    text: string;
    inferenceSource: string | null;
    model: string;
    fellBack?: boolean;
    requestedModel?: string;
    modelVersion?: string | null;
    notices?: string[];
  };
  try {
    response = await input.client.generate(missionPrompt(input.difficulty, input.note));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`Cloud Gemini did not return a floor: ${message}`], raw: null };
  }

  const accepted = acceptCloudInference(response.inferenceSource);
  if (!accepted.accept) return { ok: false, errors: [accepted.reason], raw: response.text };

  const validation = validateMission(extractMissionJson(response.text));
  if (!validation.ok || !validation.mission || !validation.plan) {
    return {
      ok: false,
      errors: validation.errors.length > 0 ? validation.errors : ["The response was not a playable floor."],
      raw: response.text,
    };
  }
  const modelVersion = response.modelVersion?.trim() || null;
  const requested = response.requestedModel || response.model;
  const version = modelVersion ? `Response modelVersion: ${modelVersion}.` : "Response modelVersion was not included.";
  const earlier = response.fellBack ? " An earlier candidate failed before this answer." : "";
  const note = response.notices?.length ? ` ${response.notices.join(" ")}` : "";
  return {
    ok: true,
    mission: validation.mission,
    plan: validation.plan,
    detail: `${accepted.detail} Requested ${requested}. ${version}${note}${earlier} A deterministic BFS found a route of ${validation.plan.distance} steps.`,
    raw: response.text,
    model: modelVersion ?? requested,
    modelVersion,
    notices: response.notices ?? [],
  };
}

function extractMissionJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? text).trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return body;
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    return body;
  }
}
