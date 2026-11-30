import { describe, expect, it } from "vitest";
import { shortestPath } from "./bfs.ts";
import { stressAddedRacks, STRESS_SCOPE } from "./stress.ts";
import { runProgram } from "./simulator.ts";
import type { Mission } from "./types.ts";

const lane: Mission = {
  id: "lane",
  title: "Lane",
  briefing: "Two steps east.",
  trainerNote: "",
  kind: "navigate",
  width: 4,
  height: 3,
  start: { x: 0, y: 1, facing: "E" },
  goal: { x: 2, y: 1 },
  walls: [],
  crate: null,
  dock: null,
  maxSteps: 12,
};

describe("single-rack stress", () => {
  it("refuses to invent counts when the program does not already succeed", () => {
    const report = stressAddedRacks(lane, ["forward"]);
    expect(report.originalSucceeded).toBe(false);
    expect(report.tested).toBe(0);
    expect(report.pass).toBe(0);
    expect(report.fail).toBe(0);
    expect(report.counterexample).toBeNull();
  });

  it("is exhaustive over solvable one-rack floors and names the first miss", () => {
    const program = ["forward", "forward"] as const;
    const report = stressAddedRacks(lane, [...program]);
    expect(report.scope).toBe(STRESS_SCOPE);
    expect(report.originalSucceeded).toBe(true);
    expect(report.pass + report.fail).toBe(report.tested);
    expect(report.tested).toBeGreaterThan(0);
    expect(report.counterexample).toEqual(expect.objectContaining({ cell: { x: 1, y: 1 }, failingIndex: 0 }));
    expect(report.fail).toBeGreaterThan(0);

    let solvable = 0;
    for (let y = 0; y < lane.height; y += 1) {
      for (let x = 0; x < lane.width; x += 1) {
        if ((x === 0 && y === 1) || (x === 2 && y === 1)) continue;
        const varied = { ...lane, walls: [{ x, y }] };
        if (!shortestPath(varied).solvable) continue;
        solvable += 1;
        const outcome = runProgram(varied, [...program]).outcome;
        if (outcome === "success") expect(report.pass).toBeGreaterThan(0);
      }
    }
    expect(report.tested).toBe(solvable);
  });
});
