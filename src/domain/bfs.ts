import { initialState, isSuccess, stateKey, transition } from "./motion.ts";
import { COMMANDS, type Command, type Mission, type RobotState } from "./types.ts";

export interface Plan {
  solvable: boolean;
  distance: number;
  commands: Command[];
}

/**
 * Shortest program in command-steps. Uniform-cost BFS with a fixed action
 * order, so ties resolve the same way every call. Facing, carrying, and
 * delivery are part of the state.
 */
export function shortestPath(mission: Mission): Plan {
  const start = initialState(mission);
  const startKey = stateKey(start);
  if (isSuccess(mission, start)) return { solvable: true, distance: 0, commands: [] };

  const queue: RobotState[] = [start];
  const seen = new Set<string>([startKey]);
  const previous = new Map<string, { from: string; command: Command }>();
  let head = 0;

  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    const currentKey = stateKey(current);
    for (const command of COMMANDS) {
      const next = transition(mission, current, command);
      if (!next) continue;
      const key = stateKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      previous.set(key, { from: currentKey, command });
      if (isSuccess(mission, next)) {
        const commands: Command[] = [];
        let walk: string | undefined = key;
        while (walk && walk !== startKey) {
          const step = previous.get(walk);
          if (!step) break;
          commands.push(step.command);
          walk = step.from;
        }
        commands.reverse();
        return { solvable: true, distance: commands.length, commands };
      }
      queue.push(next);
    }
  }

  return { solvable: false, distance: Number.POSITIVE_INFINITY, commands: [] };
}
