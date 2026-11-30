import { shortestPath, type Plan } from "./bfs.ts";
import { inBounds, sameCell } from "./motion.ts";
import { DIRECTIONS, type Cell, type Direction, type Mission, type MissionKind } from "./types.ts";

export interface Validation {
  ok: boolean;
  errors: string[];
  mission: Mission | null;
  plan: Plan | null;
}

const MIN_SIZE = 4;
const MAX_SIZE = 12;
const MAX_STEPS = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCell(value: unknown, label: string, errors: string[]): Cell | null {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object with x and y.`);
    return null;
  }
  if (!Number.isInteger(value.x) || !Number.isInteger(value.y)) {
    errors.push(`${label} coordinates must be integers.`);
    return null;
  }
  return { x: value.x as number, y: value.y as number };
}

function cellList(value: unknown, errors: string[]): Cell[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    errors.push("walls must be a list of coordinates.");
    return [];
  }
  const cells: Cell[] = [];
  value.forEach((entry, index) => {
    const cell = readCell(entry, `walls[${index}]`, errors);
    if (cell) cells.push(cell);
  });
  return cells;
}

function keyOf(cell: Cell): string {
  return `${cell.x},${cell.y}`;
}

/**
 * Accept a model payload or a hand-built object. Geometric problems and
 * unsolvable floors are rejected. A floor is playable only when BFS finds
 * a route no longer than maxSteps.
 */
export function validateMission(input: unknown): Validation {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["A mission must be a JSON object."], mission: null, plan: null };
  }

  const id = typeof input.id === "string" ? input.id.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const briefing = typeof input.briefing === "string" ? input.briefing.trim() : "";
  const trainerNote = typeof input.trainerNote === "string" ? input.trainerNote.trim() : "";
  if (!id || id.length > 80) errors.push("id must be a non-empty string up to 80 characters.");
  if (!title || title.length > 80) errors.push("title must be a non-empty string up to 80 characters.");
  if (!briefing || briefing.length > 500) errors.push("briefing must be a non-empty string up to 500 characters.");

  const kind = input.kind;
  if (kind !== "navigate" && kind !== "deliver") errors.push('kind must be "navigate" or "deliver".');

  if (!Number.isInteger(input.width) || !Number.isInteger(input.height)) {
    errors.push("width and height must be integers.");
  }
  const width = input.width as number;
  const height = input.height as number;
  if (Number.isInteger(width) && (width < MIN_SIZE || width > MAX_SIZE)) {
    errors.push(`width must be between ${MIN_SIZE} and ${MAX_SIZE}.`);
  }
  if (Number.isInteger(height) && (height < MIN_SIZE || height > MAX_SIZE)) {
    errors.push(`height must be between ${MIN_SIZE} and ${MAX_SIZE}.`);
  }

  if (!Number.isInteger(input.maxSteps)) errors.push("maxSteps must be an integer.");
  const maxSteps = input.maxSteps as number;
  if (Number.isInteger(maxSteps) && (maxSteps < 1 || maxSteps > MAX_STEPS)) {
    errors.push(`maxSteps must be between 1 and ${MAX_STEPS}.`);
  }

  const startCell = isRecord(input.start) ? readCell(input.start, "start", errors) : null;
  if (!isRecord(input.start)) errors.push("start must be an object with x, y, and facing.");
  const facing = isRecord(input.start) ? input.start.facing : undefined;
  if (!DIRECTIONS.includes(facing as Direction)) errors.push('start.facing must be "N", "E", "S", or "W".');

  const goal = readCell(input.goal, "goal", errors);
  const walls = cellList(input.walls, errors);
  const crate = input.crate == null ? null : readCell(input.crate, "crate", errors);
  const dock = input.dock == null ? null : readCell(input.dock, "dock", errors);

  if ((kind as MissionKind) === "navigate") {
    if (input.crate != null) errors.push("A navigate floor cannot include a crate.");
    if (input.dock != null) errors.push("A navigate floor cannot include a dock.");
  }
  if ((kind as MissionKind) === "deliver") {
    if (input.crate == null) errors.push("A deliver floor needs a crate.");
    if (input.dock == null) errors.push("A deliver floor needs a dock.");
  }

  const sizeOk = Number.isInteger(width) && Number.isInteger(height) && width >= MIN_SIZE && width <= MAX_SIZE && height >= MIN_SIZE && height <= MAX_SIZE;
  const draft: Mission | null =
    sizeOk && startCell && goal && facing && DIRECTIONS.includes(facing as Direction) && (kind === "navigate" || kind === "deliver")
      ? {
          id: id || "untitled",
          title: title || "Untitled",
          briefing: briefing || "Missing briefing.",
          trainerNote,
          kind,
          width,
          height,
          start: { x: startCell.x, y: startCell.y, facing: facing as Direction },
          goal,
          walls,
          crate: kind === "deliver" ? crate : null,
          dock: kind === "deliver" ? dock : null,
          maxSteps: Number.isInteger(maxSteps) ? maxSteps : 0,
        }
      : null;

  if (draft) {
    const exclusive = new Map<string, string>();
    const claim = (cell: Cell | null, label: string) => {
      if (!cell) return;
      if (!inBounds(draft, cell.x, cell.y)) {
        errors.push(`${label} is outside the floor (${cell.x}, ${cell.y}).`);
        return;
      }
      const key = keyOf(cell);
      const prior = exclusive.get(key);
      if (prior) errors.push(`${label} overlaps ${prior} at column ${cell.x + 1}, row ${cell.y + 1}.`);
      else exclusive.set(key, label);
    };

    if (!inBounds(draft, draft.start.x, draft.start.y)) {
      errors.push(`start is outside the floor (${draft.start.x}, ${draft.start.y}).`);
    } else exclusive.set(keyOf(draft.start), "start");

    if (!inBounds(draft, draft.goal.x, draft.goal.y)) {
      errors.push(`goal is outside the floor (${draft.goal.x}, ${draft.goal.y}).`);
    } else if (draft.kind === "navigate" && sameCell(draft.start, draft.goal)) {
      errors.push("The vehicle already starts on the bay. A navigate floor needs a real route.");
    }

    draft.walls.forEach((wall, index) => claim(wall, `wall ${index + 1}`));
    if (draft.goal && inBounds(draft, draft.goal.x, draft.goal.y) && exclusive.has(keyOf(draft.goal))) {
      errors.push(`goal overlaps ${exclusive.get(keyOf(draft.goal))} at column ${draft.goal.x + 1}, row ${draft.goal.y + 1}.`);
    }
    claim(draft.crate, "crate");
    if (draft.crate && sameCell(draft.crate, draft.goal)) {
      errors.push("The crate cannot sit on the goal cell.");
    }
    if (draft.dock && draft.goal && sameCell(draft.dock, draft.goal)) {
      if (!inBounds(draft, draft.dock.x, draft.dock.y)) {
        errors.push(`dock is outside the floor (${draft.dock.x}, ${draft.dock.y}).`);
      } else if (exclusive.has(keyOf(draft.dock))) {
        errors.push(`dock overlaps ${exclusive.get(keyOf(draft.dock))} at column ${draft.dock.x + 1}, row ${draft.dock.y + 1}.`);
      }
    } else {
      claim(draft.dock, "dock");
    }
  }

  if (errors.length > 0 || !draft) {
    return { ok: false, errors, mission: null, plan: null };
  }

  const plan = shortestPath(draft);
  if (!plan.solvable) {
    errors.push("No route exists. The racks, crate, or bay make this floor impossible.");
    return { ok: false, errors, mission: null, plan: null };
  }
  if (plan.distance > draft.maxSteps) {
    errors.push(`maxSteps is ${draft.maxSteps}, but the shortest route is ${plan.distance} steps.`);
    return { ok: false, errors, mission: null, plan };
  }

  return { ok: true, errors: [], mission: draft, plan };
}
