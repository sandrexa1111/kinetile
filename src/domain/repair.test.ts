import { describe, expect, it } from "vitest";
import { SEEDED_MISSIONS } from "./missions.ts";
import { verifiedRepair } from "./repair.ts";
import { runProgram } from "./simulator.ts";

describe("verified repair", () => {
  it("finds a 2-edit repair of First Bay and labels the exhaustive search", () => {
    const mission = SEEDED_MISSIONS.find((item) => item.id === "first-bay");
    if (!mission) throw new Error("missing first-bay");
    const repair = verifiedRepair(mission, mission.traineeAttempt);
    expect(repair.found).toBe(true);
    expect(repair.exhaustive).toBe(true);
    expect(repair.edits).toBe(1);
    expect(repair.changes).toEqual([{ op: "replace", index: 1, from: "forward", command: "reverse" }]);
    expect(repair.commands).toEqual(["forward", "reverse", "forward", "forward", "forward"]);
    expect(repair.label).toBe("Verified repair (1 edit, exhaustive within ≤2 edits)");
    expect(repair.optimalLength).toBe(3);
    expect(repair.excess).toBe(2);
    expect(repair.commands && runProgram(mission, repair.commands).outcome).toBe("success");
  });

  it("reports an exhaustive miss when two edits cannot save Aisle Three", () => {
    const mission = SEEDED_MISSIONS.find((item) => item.id === "aisle-three");
    if (!mission) throw new Error("missing aisle-three");
    const repair = verifiedRepair(mission, mission.traineeAttempt);
    expect(repair.found).toBe(false);
    expect(repair.exhaustive).toBe(true);
    expect(repair.label).toBe("No verified repair within 2 edits. The search was exhaustive.");
    expect(repair.optimalLength).toBeGreaterThan(0);
  });
});
