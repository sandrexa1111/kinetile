import { describe, expect, it } from "vitest";
import { SEEDED_MISSIONS } from "./missions.ts";
import type { Mission } from "./types.ts";
import { validateMission } from "./validate.ts";

function floor(overrides: Partial<Mission> = {}): Mission {
  return {
    id: "checked-floor",
    title: "Checked floor",
    briefing: "A floor the validator should accept.",
    trainerNote: "Keep the lane clear.",
    kind: "navigate",
    width: 5,
    height: 4,
    start: { x: 0, y: 1, facing: "E" },
    goal: { x: 3, y: 1 },
    walls: [],
    crate: null,
    dock: null,
    maxSteps: 12,
    ...overrides,
  };
}

describe("mission validation", () => {
  it("accepts every seeded floor and reports a solvable route", () => {
    for (const mission of SEEDED_MISSIONS) {
      const result = validateMission(mission);
      expect(result.ok, `${mission.id}: ${result.errors.join(" ")}`).toBe(true);
      expect(result.plan?.solvable).toBe(true);
      expect(result.plan?.distance).toBeLessThanOrEqual(mission.maxSteps);
    }
  });

  it("rejects coordinates outside the floor", () => {
    const result = validateMission(floor({ goal: { x: 9, y: 1 } }));
    expect(result.ok).toBe(false);
    expect(result.mission).toBeNull();
    expect(result.errors.some((error) => error.includes("outside"))).toBe(true);
  });

  it("rejects a malformed payload", () => {
    const result = validateMission({ title: "Missing the rest" });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(1);
  });

  it("rejects a crate without a dock", () => {
    const result = validateMission(floor({ kind: "deliver", crate: { x: 1, y: 1 }, dock: null }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes("dock"))).toBe(true);
  });

  it("rejects a navigate floor that smuggles in a crate", () => {
    const result = validateMission(floor({ crate: { x: 1, y: 1 } }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes("crate"))).toBe(true);
  });

  it("rejects an unsolvable floor", () => {
    const result = validateMission(
      floor({
        goal: { x: 4, y: 3 },
        walls: [
          { x: 3, y: 3 },
          { x: 4, y: 2 },
        ],
        maxSteps: 30,
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes("No route"))).toBe(true);
  });

  it("rejects a step limit that is shorter than the shortest route", () => {
    const result = validateMission(floor({ maxSteps: 1 }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes("shortest route"))).toBe(true);
    expect(result.mission).toBeNull();
  });

  it("rejects overlapping racks and a start cell on a rack", () => {
    const overlap = validateMission(floor({ walls: [{ x: 2, y: 1 }, { x: 2, y: 1 }] }));
    expect(overlap.ok).toBe(false);
    const startOnRack = validateMission(floor({ walls: [{ x: 0, y: 1 }] }));
    expect(startOnRack.ok).toBe(false);
  });
});
