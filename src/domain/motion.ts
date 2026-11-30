import type { Cell, Command, Direction, Mission, RobotState } from "./types.ts";

export const LEFT: Record<Direction, Direction> = { N: "W", W: "S", S: "E", E: "N" };
export const RIGHT: Record<Direction, Direction> = { N: "E", E: "S", S: "W", W: "N" };

export const DELTA: Record<Direction, Cell> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export function opposite(direction: Direction): Direction {
  return LEFT[LEFT[direction]];
}

export function inBounds(mission: Mission, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < mission.width && y < mission.height;
}

export function isWall(mission: Mission, x: number, y: number): boolean {
  return mission.walls.some((wall) => wall.x === x && wall.y === y);
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

export function initialState(mission: Mission): RobotState {
  return {
    x: mission.start.x,
    y: mission.start.y,
    facing: mission.start.facing,
    carrying: false,
    delivered: false,
  };
}

export function stateKey(state: RobotState): string {
  return `${state.x},${state.y},${state.facing},${state.carrying ? 1 : 0},${state.delivered ? 1 : 0}`;
}

/** A legal command returns the next state. An illegal command returns null. */
export function transition(mission: Mission, state: RobotState, command: Command): RobotState | null {
  if (command === "turn_left") return { ...state, facing: LEFT[state.facing] };
  if (command === "turn_right") return { ...state, facing: RIGHT[state.facing] };
  if (command === "forward" || command === "reverse") {
    const facing = command === "forward" ? state.facing : opposite(state.facing);
    const step = DELTA[facing];
    const x = state.x + step.x;
    const y = state.y + step.y;
    if (!inBounds(mission, x, y) || isWall(mission, x, y)) return null;
    return { ...state, x, y };
  }
  if (command === "pick") {
    if (mission.kind !== "deliver" || !mission.crate) return null;
    if (state.carrying || state.delivered) return null;
    if (state.x !== mission.crate.x || state.y !== mission.crate.y) return null;
    return { ...state, carrying: true };
  }
  if (command === "drop") {
    if (!state.carrying || !mission.dock) return null;
    if (state.x !== mission.dock.x || state.y !== mission.dock.y) return null;
    return { ...state, carrying: false, delivered: true };
  }
  return null;
}

export function isSuccess(mission: Mission, state: RobotState): boolean {
  const home = state.x === mission.goal.x && state.y === mission.goal.y;
  if (!home || state.carrying) return false;
  if (mission.kind === "deliver") return state.delivered;
  return true;
}

export interface IllegalMove {
  status: "collision" | "fault";
  message: string;
  blocked: Cell | null;
  outOfBounds: boolean;
}

export function explainIllegal(mission: Mission, state: RobotState, command: Command, index: number): IllegalMove {
  const card = `Card ${index + 1}`;
  if (command === "forward" || command === "reverse") {
    const facing = command === "forward" ? state.facing : opposite(state.facing);
    const step = DELTA[facing];
    const x = state.x + step.x;
    const y = state.y + step.y;
    const verb = command === "forward" ? "Forward" : "Reverse";
    if (!inBounds(mission, x, y)) {
      return {
        status: "collision",
        message: `${card}: ${verb} would leave the floor.`,
        blocked: null,
        outOfBounds: true,
      };
    }
    return {
      status: "collision",
      message: `${card}: ${verb} would strike the rack at column ${x + 1}, row ${y + 1}.`,
      blocked: { x, y },
      outOfBounds: false,
    };
  }
  if (command === "pick") {
    if (mission.kind !== "deliver" || !mission.crate) {
      return { status: "fault", message: `${card}: this floor has no crate to pick up.`, blocked: null, outOfBounds: false };
    }
    if (state.delivered) {
      return { status: "fault", message: `${card}: the crate is already in the bay.`, blocked: null, outOfBounds: false };
    }
    if (state.carrying) {
      return { status: "fault", message: `${card}: the vehicle is already carrying the crate.`, blocked: null, outOfBounds: false };
    }
    return {
      status: "fault",
      message: `${card}: pick only works when the vehicle is standing on the crate.`,
      blocked: null,
      outOfBounds: false,
    };
  }
  if (command === "drop") {
    if (!state.carrying) {
      return { status: "fault", message: `${card}: drop needs a crate in the forks.`, blocked: null, outOfBounds: false };
    }
    return {
      status: "fault",
      message: `${card}: drop only works while the vehicle is standing on the painted bay.`,
      blocked: null,
      outOfBounds: false,
    };
  }
  return { status: "fault", message: `${card}: that instruction cannot be run.`, blocked: null, outOfBounds: false };
}

export function commandLabel(command: Command | null): string {
  switch (command) {
    case "forward":
      return "Forward";
    case "turn_left":
      return "Turn left";
    case "turn_right":
      return "Turn right";
    case "reverse":
      return "Reverse";
    case "pick":
      return "Pick";
    case "drop":
      return "Drop";
    default:
      return "Unreadable";
  }
}

export function directionLabel(direction: Direction): string {
  switch (direction) {
    case "N":
      return "north";
    case "E":
      return "east";
    case "S":
      return "south";
    case "W":
      return "west";
  }
}
