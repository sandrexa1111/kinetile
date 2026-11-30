import type { Command, InferenceSource, RunResult } from "./types.ts";

export interface AttemptSnapshot {
  commands: Array<Command | null>;
  result: RunResult;
  source: InferenceSource;
  label: string;
}

export interface Comparison {
  failed: AttemptSnapshot;
  later: AttemptSnapshot;
  changedIndices: number[];
  firstDivergence: number | null;
  corrected: boolean;
}

/** Pair a failed run with a later run of the edited program. */
export function compareAttempts(failed: AttemptSnapshot, later: AttemptSnapshot): Comparison | null {
  if (failed.result.outcome === "success") return null;
  const length = Math.max(failed.commands.length, later.commands.length);
  const changedIndices: number[] = [];
  for (let index = 0; index < length; index += 1) {
    if ((failed.commands[index] ?? null) !== (later.commands[index] ?? null)) changedIndices.push(index);
  }
  return {
    failed,
    later,
    changedIndices,
    firstDivergence: changedIndices[0] ?? null,
    corrected: later.result.outcome === "success",
  };
}
