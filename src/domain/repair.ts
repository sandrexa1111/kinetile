import { shortestPath } from "./bfs.ts";
import { runProgram } from "./simulator.ts";
import { COMMANDS, type Command, type Mission, type RunResult } from "./types.ts";

export type CardEdit =
  | { op: "replace"; index: number; from: Command | null; command: Command }
  | { op: "insert"; index: number; command: Command }
  | { op: "delete"; index: number; command: Command | null };

export interface VerifiedRepair {
  found: boolean;
  edits: number | null;
  changes: CardEdit[];
  commands: Array<Command | null> | null;
  result: RunResult | null;
  examined: number;
  exhaustive: boolean;
  label: string;
  optimalLength: number | null;
  excess: number | null;
}

const EXHAUSTIVE_CAP = 25000;

function keyOf(commands: Array<Command | null>): string {
  return commands.map((command) => command ?? "_").join(",");
}

function oneEdits(commands: Array<Command | null>): CardEdit[] {
  const edits: CardEdit[] = [];
  for (let index = 0; index < commands.length; index += 1) {
    for (const command of COMMANDS) {
      if (commands[index] === command) continue;
      edits.push({ op: "replace", index, from: commands[index] ?? null, command });
    }
  }
  for (let index = 0; index <= commands.length; index += 1) {
    for (const command of COMMANDS) edits.push({ op: "insert", index, command });
  }
  for (let index = 0; index < commands.length; index += 1) {
    edits.push({ op: "delete", index, command: commands[index] ?? null });
  }
  return edits;
}

function applyEdit(commands: Array<Command | null>, edit: CardEdit): Array<Command | null> {
  const next = commands.slice();
  if (edit.op === "replace") next[edit.index] = edit.command;
  else if (edit.op === "insert") next.splice(edit.index, 0, edit.command);
  else next.splice(edit.index, 1);
  return next;
}

/**
 * Smallest 1-edit, else 2-edit, program that the real simulator drives to the goal.
 * Enumeration order is fixed: replace, then insert, then delete, commands in alphabet order.
 */
export function verifiedRepair(mission: Mission, commands: Array<Command | null>): VerifiedRepair {
  const plan = shortestPath(mission);
  const optimalLength = plan.solvable ? plan.distance : null;
  const base = {
    optimalLength,
    excess: null,
    commands: null,
    result: null,
    changes: [] as CardEdit[],
    edits: null,
  };

  if (!plan.solvable) {
    return {
      ...base,
      found: false,
      examined: 0,
      exhaustive: false,
      label: "No verified repair. This floor has no route.",
    };
  }

  const seen = new Set<string>([keyOf(commands)]);
  let examined = 0;
  let exhaustive = true;
  const box: { winner: { commands: Array<Command | null>; changes: CardEdit[]; result: RunResult } | null } = { winner: null };

  const consider = (next: Array<Command | null>, changes: CardEdit[]): boolean => {
    const key = keyOf(next);
    if (seen.has(key)) return false;
    seen.add(key);
    examined += 1;
    if (examined > EXHAUSTIVE_CAP) {
      exhaustive = false;
      return true;
    }
    if (!box.winner) {
      const result = runProgram(mission, next);
      if (result.outcome === "success") box.winner = { commands: next, changes, result };
    }
    return false;
  };

  const first = oneEdits(commands).map((edit) => ({ commands: applyEdit(commands, edit), changes: [edit] }));
  for (const candidate of first) {
    if (consider(candidate.commands, candidate.changes)) break;
  }

  if (exhaustive) {
    for (const candidate of first) {
      for (const edit of oneEdits(candidate.commands)) {
        if (consider(applyEdit(candidate.commands, edit), [...candidate.changes, edit])) break;
      }
      if (!exhaustive) break;
    }
  }

  const winner = box.winner;
  if (!winner) {
    return {
      ...base,
      found: false,
      examined,
      exhaustive,
      label: exhaustive ? "No verified repair within 2 edits. The search was exhaustive." : "verified repair",
    };
  }

  const edits = winner.changes.length;
  const excess = optimalLength == null ? null : winner.commands.length - optimalLength;
  const label = exhaustive
    ? `Verified repair (${edits} ${edits === 1 ? "edit" : "edits"}, exhaustive within ≤2 edits)`
    : "verified repair";
  return {
    found: true,
    edits,
    changes: winner.changes,
    commands: winner.commands,
    result: winner.result,
    examined,
    exhaustive,
    label,
    optimalLength,
    excess,
  };
}
