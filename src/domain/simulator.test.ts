import { describe, expect, it } from "vitest";
import { shortestPath } from "./bfs.ts";
import { compareAttempts } from "./compare.ts";
import { SEEDED_MISSIONS } from "./missions.ts";
import { initialState } from "./motion.ts";
import { runProgram } from "./simulator.ts";
import type { Mission } from "./types.ts";

function floor(overrides: Partial<Mission> = {}): Mission {
  return {
    id: "test-floor",
    title: "Test floor",
    briefing: "A floor used by the unit tests.",
    trainerNote: "",
    kind: "navigate",
    width: 5,
    height: 4,
    start: { x: 0, y: 1, facing: "E" },
    goal: { x: 3, y: 1 },
    walls: [],
    crate: null,
    dock: null,
    maxSteps: 20,
    ...overrides,
  };
}

describe("simulator", () => {
  it("is deterministic for the same mission and program", () => {
    const mission = SEEDED_MISSIONS[0];
    const first = runProgram(mission, mission.traineeAttempt);
    const second = runProgram(mission, mission.traineeAttempt);
    expect(second).toEqual(first);
  });

  it("moves forward and turns through a full circle", () => {
    const mission = floor();
    const turned = runProgram(mission, ["turn_left", "turn_left", "turn_left", "turn_left"]);
    expect(turned.outcome).toBe("incomplete");
    expect(turned.final.facing).toBe("E");
    expect(turned.final).toEqual(initialState(mission));

    const right = runProgram(mission, ["turn_right"]);
    expect(right.final.facing).toBe("S");
    const moved = runProgram(mission, ["forward"]);
    expect(moved.final).toMatchObject({ x: 1, y: 1, facing: "E" });
  });

  it("reverses without changing heading", () => {
    const mission = floor({ start: { x: 2, y: 1, facing: "E" } });
    const result = runProgram(mission, ["reverse"]);
    expect(result.final).toMatchObject({ x: 1, y: 1, facing: "E" });
    expect(result.steps[0]?.status).toBe("ok");
  });

  it("stops on the card that would hit a rack and does not run the rest", () => {
    const mission = floor({ walls: [{ x: 1, y: 1 }] });
    const result = runProgram(mission, ["forward", "forward", "turn_left"]);
    expect(result.outcome).toBe("collision");
    expect(result.failingIndex).toBe(0);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]?.blocked).toEqual({ x: 1, y: 1 });
    expect(result.steps[0]?.message).toContain("rack");
    expect(result.final).toEqual(initialState(mission));
  });

  it("stops on the card that would leave the floor", () => {
    const mission = floor({ start: { x: 0, y: 1, facing: "W" }, goal: { x: 2, y: 1 } });
    const result = runProgram(mission, ["forward"]);
    expect(result.outcome).toBe("collision");
    expect(result.failingIndex).toBe(0);
    expect(result.steps[0]?.outOfBounds).toBe(true);
    expect(result.steps[0]?.message).toContain("leave the floor");
  });

  it("faults on an unreadable card instead of guessing", () => {
    const mission = floor();
    const result = runProgram(mission, ["forward", null, "forward"]);
    expect(result.outcome).toBe("fault");
    expect(result.failingIndex).toBe(1);
    expect(result.steps).toHaveLength(2);
    expect(result.message).toContain("will not guess");
  });

  it("picks and drops only on the legal cells", () => {
    const mission = floor({
      kind: "deliver",
      start: { x: 0, y: 1, facing: "E" },
      crate: { x: 1, y: 1 },
      dock: { x: 3, y: 1 },
      goal: { x: 3, y: 1 },
    });
    const early = runProgram(mission, ["pick"]);
    expect(early.outcome).toBe("fault");
    expect(early.failingIndex).toBe(0);

    const success = runProgram(mission, ["forward", "pick", "forward", "forward", "drop"]);
    expect(success.outcome).toBe("success");
    expect(success.failingIndex).toBeNull();
    expect(success.final.delivered).toBe(true);

    const missedBay = runProgram(mission, ["forward", "pick", "drop"]);
    expect(missedBay.outcome).toBe("fault");
    expect(missedBay.failingIndex).toBe(2);
  });

  it("reaches a bay and reports an incomplete program when it stops short", () => {
    const mission = floor();
    expect(runProgram(mission, ["forward", "forward", "forward"]).outcome).toBe("success");
    expect(runProgram(mission, ["forward"]).outcome).toBe("incomplete");
    expect(runProgram(mission, []).message).toContain("no program");
  });

  it("runs every seeded floor: planner succeeds, trainee fails on the known card", () => {
    for (const mission of SEEDED_MISSIONS) {
      const plan = shortestPath(mission);
      expect(plan.solvable, mission.id).toBe(true);
      const solved = runProgram(mission, plan.commands);
      expect(solved.outcome, mission.id).toBe("success");
      expect(solved.steps, mission.id).toHaveLength(plan.distance);

      const trainee = runProgram(mission, mission.traineeAttempt);
      expect(trainee.outcome, mission.id).not.toBe("success");
      expect(trainee.failingIndex, mission.id).toBe(mission.traineeFailIndex);
    }
  });

  it("compares a failed attempt with the corrected program", () => {
    const mission = SEEDED_MISSIONS[0];
    const failedRun = runProgram(mission, mission.traineeAttempt);
    const plan = shortestPath(mission);
    const fixedRun = runProgram(mission, plan.commands);
    const comparison = compareAttempts(
      { commands: mission.traineeAttempt, result: failedRun, source: "manual", label: "Trainee" },
      { commands: plan.commands, result: fixedRun, source: "manual", label: "Planner" },
    );
    expect(comparison).not.toBeNull();
    expect(comparison?.corrected).toBe(true);
    expect(comparison?.firstDivergence).toBe(4);
    expect(compareAttempts(
      { commands: plan.commands, result: fixedRun, source: "manual", label: "Planner" },
      { commands: plan.commands, result: fixedRun, source: "manual", label: "Again" },
    )).toBeNull();
  });
});

describe("bfs", () => {
  it("counts a turn, so facing is part of the route", () => {
    const mission = floor({ start: { x: 0, y: 0, facing: "N" }, goal: { x: 1, y: 0 }, height: 4, width: 4 });
    const plan = shortestPath(mission);
    expect(plan.distance).toBe(2);
    expect(plan.commands).not.toEqual(["forward"]);
    expect(runProgram(mission, plan.commands).outcome).toBe("success");
    expect(shortestPath(mission)).toEqual(plan);
  });

  it("goes around a rack and refuses a sealed bay", () => {
    const around = floor({ walls: [{ x: 1, y: 1 }, { x: 2, y: 1 }], goal: { x: 3, y: 1 } });
    const plan = shortestPath(around);
    expect(plan.solvable).toBe(true);
    expect(plan.distance).toBeGreaterThan(3);
    expect(runProgram(around, plan.commands).outcome).toBe("success");

    const sealed = floor({
      goal: { x: 4, y: 3 },
      walls: [
        { x: 3, y: 3 },
        { x: 4, y: 2 },
      ],
    });
    expect(shortestPath(sealed).solvable).toBe(false);
  });

  it("solves a delivery, including the pick and the drop", () => {
    const mission = floor({
      kind: "deliver",
      crate: { x: 1, y: 1 },
      dock: { x: 3, y: 1 },
      goal: { x: 3, y: 1 },
    });
    const plan = shortestPath(mission);
    expect(plan.commands).toContain("pick");
    expect(plan.commands).toContain("drop");
    expect(runProgram(mission, plan.commands).outcome).toBe("success");
  });
});
