import { shortestPath } from "./bfs.ts";
import type { VerifiedRepair } from "./repair.ts";
import type { StressReport } from "./stress.ts";
import { COMMANDS, type Cell, type Command, type Direction, type Mission, type RunResult } from "./types.ts";
import { validateMission } from "./validate.ts";

export const EDITOR_MIN = 5;
export const EDITOR_MAX = 9;
export const MAX_PROGRAM_CARDS = 40;
export const MAX_SHARE_JSON_BYTES = 8000;
export const MAX_SHARE_TOKEN_CHARS = 12000;
export const MAX_LAB_ENTRIES = 24;
export const LAB_STORAGE_KEY = "kinetile.my-lab.v1";
export const GUIDE_STORAGE_KEY = "kinetile.guide.dismissed";

export interface FloorDraft {
  width: number;
  height: number;
  walls: Cell[];
  start: { x: number; y: number; facing: Direction };
  goal: Cell;
}

export interface EditorStatus {
  solvable: boolean;
  distance: number;
  label: "Unreachable" | `Solvable in ${number} steps`;
}

export interface SavedLab {
  id: string;
  title: string;
  savedAt: string;
  mission: Mission;
  program: Command[];
}

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RunReport {
  kind: "kinetile-run-report";
  exportedAt: string;
  floor: Mission;
  program: Array<Command | null>;
  trace: RunResult["steps"] | null;
  outcome: RunResult["outcome"] | null;
  message: string | null;
  failingIndex: number | null;
  repair: {
    found: boolean;
    edits: number | null;
    examined: number;
    exhaustive: boolean;
    label: string;
  } | null;
  stress: {
    tested: number;
    pass: number;
    fail: number;
    counterexample: { x: number; y: number; failingIndex: number; message: string } | null;
  } | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function same(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

function inside(draft: FloorDraft, cell: Cell): boolean {
  return Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.y >= 0 && cell.x < draft.width && cell.y < draft.height;
}

export function clampEditorSize(value: number): number {
  if (!Number.isInteger(value)) return EDITOR_MIN;
  return Math.min(EDITOR_MAX, Math.max(EDITOR_MIN, value));
}

export function newDraft(width = 6, height = 5): FloorDraft {
  const columns = clampEditorSize(width);
  const rows = clampEditorSize(height);
  return {
    width: columns,
    height: rows,
    walls: [],
    start: { x: 0, y: rows - 1, facing: "E" },
    goal: { x: columns - 1, y: Math.min(1, rows - 1) },
  };
}

export function resizeDraft(draft: FloorDraft, width: number, height: number): FloorDraft {
  const next = newDraft(width, height);
  const start = inside({ ...draft, width: next.width, height: next.height }, draft.start) ? draft.start : next.start;
  let goal = inside({ ...draft, width: next.width, height: next.height }, draft.goal) ? draft.goal : next.goal;
  if (same(start, goal)) goal = next.goal.x === start.x && next.goal.y === start.y ? { x: Math.min(next.width - 1, start.x + 1), y: start.y } : next.goal;
  return {
    width: next.width,
    height: next.height,
    start: { x: start.x, y: start.y, facing: draft.start.facing },
    goal,
    walls: draft.walls.filter((wall) => inside({ ...next, start, goal }, wall) && !same(wall, start) && !same(wall, goal)),
  };
}

export function toggleRack(draft: FloorDraft, cell: Cell): FloorDraft {
  if (!inside(draft, cell) || same(cell, draft.start) || same(cell, draft.goal)) return draft;
  const exists = draft.walls.some((wall) => same(wall, cell));
  return {
    ...draft,
    walls: exists ? draft.walls.filter((wall) => !same(wall, cell)) : [...draft.walls, { x: cell.x, y: cell.y }],
  };
}

export function placeStart(draft: FloorDraft, cell: Cell): FloorDraft {
  if (!inside(draft, cell) || same(cell, draft.goal)) return draft;
  return {
    ...draft,
    start: { x: cell.x, y: cell.y, facing: draft.start.facing },
    walls: draft.walls.filter((wall) => !same(wall, cell)),
  };
}

export function placeBay(draft: FloorDraft, cell: Cell): FloorDraft {
  if (!inside(draft, cell) || same(cell, draft.start)) return draft;
  return {
    ...draft,
    goal: { x: cell.x, y: cell.y },
    walls: draft.walls.filter((wall) => !same(wall, cell)),
  };
}

export function faceStart(draft: FloorDraft, facing: Direction): FloorDraft {
  return { ...draft, start: { ...draft.start, facing } };
}

function asMission(draft: FloorDraft): Mission {
  return {
    id: "editor-draft",
    title: "Editor draft",
    briefing: "Draft floor. Not saved yet.",
    trainerNote: "",
    kind: "navigate",
    width: draft.width,
    height: draft.height,
    start: draft.start,
    goal: draft.goal,
    walls: draft.walls,
    crate: null,
    dock: null,
    maxSteps: 80,
  };
}

export function editorStatus(draft: FloorDraft): EditorStatus {
  const plan = shortestPath(asMission(draft));
  if (!plan.solvable) return { solvable: false, distance: Number.POSITIVE_INFINITY, label: "Unreachable" };
  return { solvable: true, distance: plan.distance, label: `Solvable in ${plan.distance} steps` };
}

export function missionFromDraft(draft: FloorDraft, title: string, id: string): { ok: true; mission: Mission } | { ok: false; error: string } {
  const status = editorStatus(draft);
  if (!status.solvable) return { ok: false, error: "Unreachable" };
  const trimmed = title.trim().slice(0, 80) || "Custom floor";
  const slug = id.trim().slice(0, 80) || "custom-floor";
  const validation = validateMission({
    ...asMission(draft),
    id: slug,
    title: trimmed,
    briefing: "A floor drawn in the editor. Racks, the start, and the bay were placed by hand.",
    trainerNote: "Stored on this computer. No model drew this floor.",
    maxSteps: Math.min(80, Math.max(status.distance, 12)),
  });
  if (!validation.ok || !validation.mission) return { ok: false, error: validation.errors[0] ?? "This floor is not valid." };
  return { ok: true, mission: validation.mission };
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function fromBase64Url(token: string): string {
  if (!/^[A-Za-z0-9_-]+$/u.test(token)) throw new Error("bad token");
  const padded = token.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (token.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function readProgram(value: unknown): Command[] | null {
  if (!Array.isArray(value) || value.length > MAX_PROGRAM_CARDS) return null;
  const program: Command[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !(COMMANDS as readonly string[]).includes(item)) return null;
    program.push(item as Command);
  }
  return program;
}

export function encodeShare(mission: Mission, program: Command[]): { ok: true; hash: string } | { ok: false; error: string } {
  const cards = readProgram(program);
  if (!cards || cards.length !== program.length) return { ok: false, error: "The program has a card this link cannot carry." };
  const validation = validateMission(mission);
  if (!validation.ok || !validation.mission) return { ok: false, error: validation.errors[0] ?? "This floor cannot be shared." };
  const json = JSON.stringify({ v: 1, mission: validation.mission, program: cards });
  if (new TextEncoder().encode(json).length > MAX_SHARE_JSON_BYTES) return { ok: false, error: "This floor is too large to share." };
  const hash = `#lab=${toBase64Url(json)}`;
  if (hash.length > MAX_SHARE_TOKEN_CHARS) return { ok: false, error: "This floor is too large to share." };
  return { ok: true, hash };
}

export function decodeShare(hash: string): { ok: true; mission: Mission; program: Command[] } | { ok: false; error: string } {
  if (!hash.startsWith("#lab=")) return { ok: false, error: "This link has no lab payload." };
  const token = hash.slice("#lab=".length);
  if (token.length === 0 || token.length > MAX_SHARE_TOKEN_CHARS) return { ok: false, error: "This shared link is empty or too large." };
  let json: string;
  try {
    json = fromBase64Url(token);
  } catch {
    return { ok: false, error: "This shared link is not valid." };
  }
  if (new TextEncoder().encode(json).length > MAX_SHARE_JSON_BYTES) return { ok: false, error: "This shared link is too large." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "This shared link is not JSON." };
  }
  if (!isRecord(parsed) || parsed.v !== 1) return { ok: false, error: "This shared link uses an unsupported version." };
  const program = readProgram(parsed.program);
  if (!program) return { ok: false, error: "The shared program contains an unknown card." };
  const validation = validateMission(parsed.mission);
  if (!validation.ok || !validation.mission) return { ok: false, error: validation.errors[0] ?? "The shared floor failed validation." };
  return { ok: true, mission: validation.mission, program };
}

function acceptLab(entry: unknown): SavedLab | null {
  if (!isRecord(entry)) return null;
  if (typeof entry.id !== "string" || typeof entry.title !== "string" || typeof entry.savedAt !== "string") return null;
  const program = readProgram(entry.program);
  if (!program) return null;
  const validation = validateMission(entry.mission);
  if (!validation.ok || !validation.mission) return null;
  return {
    id: entry.id.slice(0, 80),
    title: entry.title.slice(0, 80),
    savedAt: entry.savedAt.slice(0, 40),
    mission: validation.mission,
    program,
  };
}

export function readLabs(store: KeyValue): SavedLab[] {
  const raw = store.getItem(LAB_STORAGE_KEY);
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const labs: SavedLab[] = [];
  for (const entry of parsed) {
    const lab = acceptLab(entry);
    if (lab) labs.push(lab);
    if (labs.length >= MAX_LAB_ENTRIES) break;
  }
  return labs;
}

export function writeLabs(store: KeyValue, labs: SavedLab[]): void {
  store.setItem(LAB_STORAGE_KEY, JSON.stringify(labs.slice(0, MAX_LAB_ENTRIES)));
}

export function upsertLab(labs: SavedLab[], entry: SavedLab): SavedLab[] {
  return [entry, ...labs.filter((lab) => lab.id !== entry.id)].slice(0, MAX_LAB_ENTRIES);
}

export function removeLab(labs: SavedLab[], id: string): SavedLab[] {
  return labs.filter((lab) => lab.id !== id);
}

export function guideDismissed(store: KeyValue): boolean {
  return store.getItem(GUIDE_STORAGE_KEY) === "1";
}

export function dismissGuide(store: KeyValue): void {
  store.setItem(GUIDE_STORAGE_KEY, "1");
}

export function buildRunReport(input: {
  exportedAt: string;
  floor: Mission;
  program: Array<Command | null>;
  result: RunResult | null;
  repair: VerifiedRepair | null;
  stress: StressReport | null;
}): RunReport {
  return {
    kind: "kinetile-run-report",
    exportedAt: input.exportedAt,
    floor: input.floor,
    program: input.program,
    trace: input.result?.steps ?? null,
    outcome: input.result?.outcome ?? null,
    message: input.result?.message ?? null,
    failingIndex: input.result?.failingIndex ?? null,
    repair: input.repair
      ? {
          found: input.repair.found,
          edits: input.repair.edits,
          examined: input.repair.examined,
          exhaustive: input.repair.exhaustive,
          label: input.repair.label,
        }
      : null,
    stress: input.stress
      ? {
          tested: input.stress.tested,
          pass: input.stress.pass,
          fail: input.stress.fail,
          counterexample: input.stress.counterexample
            ? {
                x: input.stress.counterexample.cell.x,
                y: input.stress.counterexample.cell.y,
                failingIndex: input.stress.counterexample.failingIndex,
                message: input.stress.counterexample.message,
              }
            : null,
        }
      : null,
  };
}

export function memoryStore(initial: Record<string, string> = {}): KeyValue & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}
