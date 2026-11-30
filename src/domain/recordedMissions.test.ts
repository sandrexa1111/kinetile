import { describe, expect, it } from "vitest";
import { validateMission } from "./validate.ts";
import { RECORDED_MISSIONS } from "./recordedMissions.ts";

describe("recorded Gemini missions", () => {
  it("keeps at least one real response and rechecks it with BFS", () => {
    expect(RECORDED_MISSIONS.length).toBeGreaterThan(0);
    for (const item of RECORDED_MISSIONS) {
      expect(item.badge).toBe("Recorded");
      expect(item.requestedModel.length).toBeGreaterThan(0);
      expect(item.modelVersion.length).toBeGreaterThan(0);
      expect(item.recordedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      const validation = validateMission(item.mission);
      expect(validation.ok).toBe(true);
      expect(validation.plan?.solvable).toBe(true);
    }
  });

  it("matches the saved Open Corridor response", () => {
    const item = RECORDED_MISSIONS[0];
    expect(item?.mission.title).toBe("Open Corridor");
    expect(item?.requestedModel).toBe("gemini-4-hydrogen");
    expect(item?.modelVersion).toBe("gemini-4-hydrogen");
    expect(item?.recordedAt).toBe("2026-11-30T20:16:17Z");
    expect(item?.responseId).toBe("iNkNa8f9I8TH-sAPjL_1gA0");
    const validation = validateMission(item?.mission);
    expect(validation.plan?.distance).toBe(9);
  });
});
