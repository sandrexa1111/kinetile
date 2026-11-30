import { shortestPath } from "./bfs.ts";
import { runProgram } from "./simulator.ts";
import type { Cell, Command, Mission, RunResult } from "./types.ts";

export const STRESS_SCOPE = "exhaustive over all single added-rack variations that remain solvable";

export interface StressCounterexample {
  cell: Cell;
  failingIndex: number;
  message: string;
  result: RunResult;
}

export interface StressReport {
  scope: typeof STRESS_SCOPE;
  originalSucceeded: boolean;
  tested: number;
  pass: number;
  fail: number;
  counterexample: StressCounterexample | null;
}

function occupied(mission: Mission, x: number, y: number): boolean {
  if (mission.start.x === x && mission.start.y === y) return true;
  if (mission.goal.x === x && mission.goal.y === y) return true;
  if (mission.walls.some((wall) => wall.x === x && wall.y === y)) return true;
  if (mission.crate && mission.crate.x === x && mission.crate.y === y) return true;
  if (mission.dock && mission.dock.x === x && mission.dock.y === y) return true;
  return false;
}

/** Add one rack on every free cell that is not start or goal, keep solvable floors, run the program. */
export function stressAddedRacks(mission: Mission, commands: Array<Command | null>): StressReport {
  const original = runProgram(mission, commands);
  if (original.outcome !== "success") {
    return { scope: STRESS_SCOPE, originalSucceeded: false, tested: 0, pass: 0, fail: 0, counterexample: null };
  }

  let tested = 0;
  let pass = 0;
  let fail = 0;
  let counterexample: StressCounterexample | null = null;

  for (let y = 0; y < mission.height; y += 1) {
    for (let x = 0; x < mission.width; x += 1) {
      if (occupied(mission, x, y)) continue;
      const varied: Mission = { ...mission, walls: [...mission.walls, { x, y }] };
      if (!shortestPath(varied).solvable) continue;
      tested += 1;
      const result = runProgram(varied, commands);
      if (result.outcome === "success") {
        pass += 1;
        continue;
      }
      fail += 1;
      if (!counterexample && result.failingIndex != null) {
        counterexample = { cell: { x, y }, failingIndex: result.failingIndex, message: result.message, result };
      }
    }
  }

  return { scope: STRESS_SCOPE, originalSucceeded: true, tested, pass, fail, counterexample };
}
