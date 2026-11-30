import { describe, expect, it, vi } from "vitest";
import { generateWithCandidates, readModelVersion } from "./cloudFallback.ts";
import { EEA_CLOUD_NOTE, NEON_UNAVAILABLE_NOTE, liveModelCandidates, neonAnswered, readCloudLive } from "./policy.ts";

describe("EEA cloud flag", () => {
  it("is off unless VITE_CLOUD_LIVE is exactly true", () => {
    expect(readCloudLive({})).toBe(false);
    expect(readCloudLive({ VITE_CLOUD_LIVE: "false" })).toBe(false);
    expect(readCloudLive({ VITE_CLOUD_LIVE: " TRUE " })).toBe(false);
    expect(readCloudLive({ VITE_CLOUD_LIVE: "true" })).toBe(true);
  });

  it("keeps the public-demo sentence exact", () => {
    expect(EEA_CLOUD_NOTE).toBe(
      "Live cloud generation is disabled on this public demo to comply with Gemini API terms for EEA users; enable locally with VITE_CLOUD_LIVE=true.",
    );
  });

  it("tries neon, then hydrogen, then gemini-3.5-flash", () => {
    expect(liveModelCandidates({})).toEqual(["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.5-flash"]);
  });
});

describe("live candidate order", () => {
  it("moves on after any hydrogen failure, and does not use 3.8-flash for a 404", async () => {
    const call = vi.fn(async (model: string) => {
      if (model === "gemini-4-hydrogen") throw Object.assign(new Error("404"), { status: 404 });
      return { text: "{}", inferenceSource: "in_cloud", modelVersion: "gemini-3.5-flash-001" };
    });
    const answered = await generateWithCandidates(["gemini-4-hydrogen", "gemini-3.5-flash"], call);
    expect(call.mock.calls.map((args) => args[0])).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash"]);
    expect(answered.requestedModel).toBe("gemini-3.5-flash");
    expect(answered.modelVersion).toBe("gemini-3.5-flash-001");
    expect(answered.model).toBe("gemini-3.5-flash-001");
    expect(answered.fellBack).toBe(true);
  });

  it("does not switch a 404 or 429 from the last candidate to gemini-3.8-flash", async () => {
    const call = vi.fn(async (model: string) => {
      throw Object.assign(new Error(`429 ${model}`), { status: 429 });
    });
    await expect(generateWithCandidates(["gemini-4-hydrogen", "gemini-3.5-flash"], call)).rejects.toThrow(/429/);
    expect(call.mock.calls.map((args) => args[0])).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash"]);
  });

  it("asks gemini-3.8-flash only after the last candidate returns 5xx", async () => {
    const call = vi.fn(async (model: string) => {
      if (model !== "gemini-3.8-flash") throw Object.assign(new Error("500"), { status: 500 });
      return { text: "{}", inferenceSource: "in_cloud", modelVersion: null };
    });
    const answered = await generateWithCandidates(["gemini-4-hydrogen", "gemini-3.5-flash"], call);
    expect(call.mock.calls.map((args) => args[0])).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash", "gemini-3.8-flash"]);
    expect(answered.model).toBe("gemini-3.8-flash");
    expect(answered.modelVersion).toBeNull();
  });
});

describe("neon quota", () => {
  it("falls through on 429 or 403 and names the Blaze limit", async () => {
    const call = vi.fn(async (model: string) => {
      if (model === "gemini-4-neon") throw Object.assign(new Error("429"), { status: 429 });
      if (model === "gemini-4-hydrogen") throw Object.assign(new Error("500"), { status: 500 });
      return { text: "{}", inferenceSource: "in_cloud", modelVersion: "gemini-3.5-flash" };
    });
    const answered = await generateWithCandidates(["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.5-flash"], call);
    expect(answered.notices).toEqual([NEON_UNAVAILABLE_NOTE]);
    expect(answered.modelVersion).toBe("gemini-3.5-flash");
    expect(neonAnswered(answered.modelVersion)).toBe(false);
    expect(answered.model).not.toContain("neon");
  });

  it("does not claim Neon answered unless modelVersion says so", async () => {
    const call = vi.fn(async () => ({ text: "{}", inferenceSource: "in_cloud", modelVersion: null }));
    const answered = await generateWithCandidates(["gemini-4-neon"], call);
    expect(answered.modelVersion).toBeNull();
    expect(answered.model).toBe("");
    expect(neonAnswered(answered.modelVersion)).toBe(false);
    expect(neonAnswered("gemini-4-neon")).toBe(true);
  });
});

describe("modelVersion", () => {
  it("reads the raw field and reports when it is absent", () => {
    expect(readModelVersion({ modelVersion: "gemini-4-hydrogen" })).toBe("gemini-4-hydrogen");
    expect(readModelVersion({ response: { modelVersion: "gemini-3.5-flash-001" } })).toBe("gemini-3.5-flash-001");
    expect(readModelVersion({ candidates: [] })).toBeNull();
    expect(readModelVersion(null)).toBeNull();
  });
});
