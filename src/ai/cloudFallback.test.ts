import { describe, expect, it, vi } from "vitest";
import { generateWithCloudFallback, shouldFallbackCloudModel } from "./cloudFallback.ts";

describe("cloud model fallback", () => {
  it("does not switch models on 404 or 429", () => {
    expect(shouldFallbackCloudModel({ status: 404, message: "models/gemini-2.5-flash is not found" })).toBe(false);
    expect(shouldFallbackCloudModel({ status: 429, message: "Quota exceeded for gemini-4-neon, limit 0" })).toBe(false);
    expect(shouldFallbackCloudModel(new Error("404 NOT_FOUND"))).toBe(false);
  });

  it("switches only when the primary call returns 5xx, and reports the model that answered", async () => {
    expect(shouldFallbackCloudModel({ status: 500, message: "high demand" })).toBe(true);
    expect(shouldFallbackCloudModel(new Error("500 internal"))).toBe(true);

    const call = vi.fn(async (model: string) => {
      if (model === "gemini-3.5-flash") {
        const error = new Error("500 high demand");
        (error as Error & { status: number }).status = 500;
        throw error;
      }
      return { text: "{\"id\":\"ok\"}", inferenceSource: "in_cloud" };
    });

    const answered = await generateWithCloudFallback("gemini-3.5-flash", call);
    expect(answered.model).toBe("gemini-3.8-flash");
    expect(answered.fellBack).toBe(true);
    expect(call.mock.calls.map((args) => args[0])).toEqual(["gemini-3.5-flash", "gemini-3.8-flash"]);
  });

  it("keeps gemini-3.5-flash when it answers", async () => {
    const call = vi.fn(async () => ({ text: "{}", inferenceSource: "in_cloud" as string | null }));
    const answered = await generateWithCloudFallback("gemini-3.5-flash", call);
    expect(answered.model).toBe("gemini-3.5-flash");
    expect(answered.fellBack).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
