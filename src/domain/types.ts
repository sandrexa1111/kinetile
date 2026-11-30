export const DIRECTIONS = ["N", "E", "S", "W"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const COMMANDS = [
  "forward",
  "turn_left",
  "turn_right",
  "reverse",
  "pick",
  "drop",
] as const;
export type Command = (typeof COMMANDS)[number];

export type MissionKind = "navigate" | "deliver";

export interface Cell {
  x: number;
  y: number;
}

export interface Mission {
  id: string;
  title: string;
  briefing: string;
  trainerNote: string;
  kind: MissionKind;
  width: number;
  height: number;
  start: { x: number; y: number; facing: Direction };
  goal: Cell;
  walls: Cell[];
  crate: Cell | null;
  dock: Cell | null;
  maxSteps: number;
}

export interface SeededMission extends Mission {
  traineeAttempt: Command[];
  /** 0-based index of the instruction that makes the trainee attempt fail. */
  traineeFailIndex: number;
}

export interface RobotState {
  x: number;
  y: number;
  facing: Direction;
  carrying: boolean;
  delivered: boolean;
}

export type StepStatus = "ok" | "collision" | "fault";
export type RunOutcome = "success" | "collision" | "fault" | "incomplete";

export interface StepTrace {
  index: number;
  command: Command | null;
  before: RobotState;
  after: RobotState;
  status: StepStatus;
  message: string;
  blocked: Cell | null;
  outOfBounds: boolean;
}

export interface RunResult {
  steps: StepTrace[];
  outcome: RunOutcome;
  failingIndex: number | null;
  message: string;
  final: RobotState;
}

export type TileReadStatus = "recognized" | "uncertain" | "unreadable" | "ambiguous";

export type InferenceSource = "on-device-nano" | "cloud-gemini" | "recorded" | "manual" | "built-in";

export interface ParsedTile {
  index: number;
  command: Command | null;
  status: TileReadStatus;
  confidence: number | null;
  raw: string;
  note: string;
}
