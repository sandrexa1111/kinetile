import { COMMANDS, type Command, type ParsedTile, type TileReadStatus } from "./types.ts";

const CONFIDENCE_FLOOR = 0.6;

const UNREADABLE = new Set([
  "",
  "?",
  "??",
  "???",
  "unknown",
  "unreadable",
  "illegible",
  "blank",
  "smudge",
  "smudged",
  "none",
  "null",
  "n/a",
  "na",
  "unclear",
]);

const AMBIGUOUS_EXACT = new Set(["turn", "rotate", "spin", "move", "go", "arrow", "card"]);

const FILLERS = new Set(["a", "the", "card", "one", "then", "and", "please", "robot", "vehicle"]);

const PHRASES: Array<[string, Command]> = [
  ["turn left", "turn_left"],
  ["rotate left", "turn_left"],
  ["left turn", "turn_left"],
  ["turn right", "turn_right"],
  ["rotate right", "turn_right"],
  ["right turn", "turn_right"],
  ["pick up", "pick"],
  ["drop off", "drop"],
  ["put down", "drop"],
  ["move forward", "forward"],
  ["go forward", "forward"],
  ["step forward", "forward"],
  ["move ahead", "forward"],
  ["step", "forward"],
  ["straight", "forward"],
  ["ahead", "forward"],
  ["forward", "forward"],
  ["forwards", "forward"],
  ["fwd", "forward"],
  ["reverse", "reverse"],
  ["backward", "reverse"],
  ["backwards", "reverse"],
  ["back", "reverse"],
  ["left", "turn_left"],
  ["right", "turn_right"],
  ["pick", "pick"],
  ["pickup", "pick"],
  ["grab", "pick"],
  ["lift", "pick"],
  ["drop", "drop"],
  ["place", "drop"],
  ["deliver", "drop"],
  ["unload", "drop"],
  ["tl", "turn_left"],
  ["tr", "turn_right"],
  ["l", "turn_left"],
  ["r", "turn_right"],
  ["f", "forward"],
  ["b", "reverse"],
  ["p", "pick"],
  ["d", "drop"],
];

const PHRASE_MAP = new Map(PHRASES);

export interface ClassifiedText {
  command: Command | null;
  status: "recognized" | "ambiguous" | "unreadable";
}

export function normalizeCardText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[“”"'.,!;:()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyText(raw: string): ClassifiedText {
  const text = normalizeCardText(raw);
  if (UNREADABLE.has(text)) return { command: null, status: "unreadable" };
  if (AMBIGUOUS_EXACT.has(text)) return { command: null, status: "ambiguous" };

  const pieces = text.split(/\s*(?:\/|\||\bor\b)\s*/).filter(Boolean);
  if (pieces.length > 1) return { command: null, status: "ambiguous" };

  const direct = PHRASE_MAP.get(text);
  if (direct) return { command: direct, status: "recognized" };

  const words = text.split(" ").filter(Boolean);
  const hits = new Set<Command>();
  const used = new Set<number>();
  for (let start = 0; start < words.length; start += 1) {
    if (used.has(start)) continue;
    let matched = false;
    for (let end = words.length; end > start; end -= 1) {
      const slice = words.slice(start, end).join(" ");
      const command = PHRASE_MAP.get(slice);
      if (!command) continue;
      hits.add(command);
      for (let mark = start; mark < end; mark += 1) used.add(mark);
      matched = true;
      break;
    }
    if (!matched && AMBIGUOUS_EXACT.has(words[start])) {
      return { command: null, status: "ambiguous" };
    }
  }

  if (hits.size > 1) return { command: null, status: "ambiguous" };
  if (hits.size === 1) {
    const leftover = words.filter((_, index) => !used.has(index) && !FILLERS.has(words[index]) && !/^\d+$/.test(words[index]));
    if (leftover.length > 0) return { command: null, status: "ambiguous" };
    return { command: [...hits][0], status: "recognized" };
  }
  return { command: null, status: "unreadable" };
}

function asConfidence(value: unknown): { confidence: number | null; note: string } {
  if (value == null || value === "") return { confidence: null, note: "" };
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    return { confidence: null, note: "The model did not give a confidence between 0 and 1." };
  }
  return { confidence: number, note: "" };
}

function applyConfidence(status: ClassifiedText["status"], confidence: number | null): TileReadStatus {
  if (status === "ambiguous" || status === "unreadable") return status;
  if (confidence == null || confidence < CONFIDENCE_FLOOR) return "uncertain";
  return "recognized";
}

interface LooseTile {
  index: number | null;
  command: unknown;
  confidence: unknown;
  raw: unknown;
  status: unknown;
  note: unknown;
}

function interpretLoose(entry: LooseTile, requireConfidence: boolean): Omit<ParsedTile, "index"> {
  const raw =
    typeof entry.raw === "string"
      ? entry.raw
      : typeof entry.command === "string"
        ? entry.command
        : "";
  const fromCommand = typeof entry.command === "string" ? classifyText(entry.command) : { command: null, status: "unreadable" as const };
  const fromRaw = classifyText(raw);
  let classified: ClassifiedText = fromRaw.status === "unreadable" && fromCommand.command ? fromCommand : fromRaw;
  if (fromCommand.command && fromRaw.command && fromCommand.command !== fromRaw.command) {
    classified = { command: null, status: "ambiguous" };
  }
  if (entry.command == null && (raw.trim() === "" || UNREADABLE.has(normalizeCardText(raw)))) {
    classified = { command: null, status: "unreadable" };
  }

  const modelStatus = typeof entry.status === "string" ? entry.status.toLowerCase().trim() : "";
  if (modelStatus === "ambiguous") classified = { command: null, status: "ambiguous" };
  if (modelStatus === "unreadable") classified = { command: null, status: "unreadable" };

  const { confidence, note: confidenceNote } = asConfidence(entry.confidence);
  let status = requireConfidence
    ? applyConfidence(classified.status, confidence)
    : classified.status === "recognized"
      ? "recognized"
      : classified.status;
  if (modelStatus === "uncertain" && status === "recognized") status = "uncertain";

  const noteParts = [typeof entry.note === "string" ? entry.note.trim() : "", confidenceNote].filter(Boolean);
  if (!requireConfidence && status === "recognized") {
    noteParts.push("Read from a plain-text list, which has no confidence score.");
  }
  if (status === "uncertain" && classified.command && confidence != null && confidence < CONFIDENCE_FLOOR) {
    noteParts.push("Confidence is below 0.6, so this card stays flagged.");
  }
  if (status === "uncertain" && confidence == null && classified.command) {
    noteParts.push("No confidence score. Confirm this card before you trust it.");
  }
  if (status === "ambiguous") noteParts.push("This mark could be more than one instruction.");
  if (status === "unreadable") noteParts.push("The mark could not be read.");

  return {
    command: status === "ambiguous" || status === "unreadable" ? null : classified.command,
    status,
    confidence,
    raw,
    note: noteParts.join(" "),
  };
}

function extractJson(text: string): unknown | undefined {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? text).trim();
  if (!body) return undefined;
  const objectAt = body.indexOf("{");
  const arrayAt = body.indexOf("[");
  const start =
    objectAt === -1 ? arrayAt : arrayAt === -1 ? objectAt : Math.min(objectAt, arrayAt);
  if (start < 0) return undefined;
  const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"));
  if (end <= start) return undefined;
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    return undefined;
  }
}

function asLoose(value: unknown, index: number | null): LooseTile | null {
  if (typeof value === "string") {
    return { index, command: value, confidence: null, raw: value, status: null, note: null };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const declared = record.index ?? record.position ?? record.number;
  const parsedIndex = typeof declared === "number" && Number.isInteger(declared) ? declared : index;
  return {
    index: parsedIndex,
    command: record.command ?? record.action ?? null,
    confidence: record.confidence ?? record.score ?? null,
    raw: record.raw ?? record.text ?? record.label ?? record.command ?? "",
    status: record.status ?? null,
    note: record.note ?? record.reason ?? null,
  };
}

function linesToLoose(text: string): LooseTile[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("```"))
    .map((line) => {
      const numbered = line.match(/^(?:card\s*)?(\d+)\s*[.):\-]\s*(.+)$/i);
      if (numbered) {
        return { index: Number(numbered[1]), command: numbered[2], confidence: null, raw: numbered[2], status: null, note: null };
      }
      return { index: null, command: line, confidence: null, raw: line, status: null, note: null };
    });
}

export interface ParseResult {
  tiles: ParsedTile[];
  errors: string[];
  format: "json" | "lines" | "empty";
}

function place(entries: LooseTile[], requireConfidence: boolean): { tiles: ParsedTile[]; errors: string[] } {
  const errors: string[] = [];
  if (entries.length === 0) {
    return { tiles: [], errors: ["The model output did not contain any cards."] };
  }

  const numbered = entries.map((entry, offset) => ({
    entry,
    order: entry.index ?? offset + 1,
  }));
  numbered.sort((a, b) => a.order - b.order || 0);

  const min = numbered[0]?.order ?? 1;
  const oneBased = min >= 1;
  const tiles: ParsedTile[] = [];
  const seen = new Set<number>();

  for (const item of numbered) {
    const index = oneBased ? item.order - 1 : item.order;
    if (index < 0) {
      errors.push(`Ignored a card with index ${item.order}.`);
      continue;
    }
    const interpreted = interpretLoose(item.entry, requireConfidence);
    if (seen.has(index)) {
      errors.push(`Card ${index + 1} was reported more than once. The extra reading was dropped.`);
      continue;
    }
    seen.add(index);
    tiles.push({ index, ...interpreted });
  }

  if (tiles.length === 0) return { tiles: [], errors };

  const byIndex = new Map(tiles.map((tile) => [tile.index, tile]));
  const last = Math.max(...tiles.map((tile) => tile.index));
  const filled: ParsedTile[] = [];
  for (let index = 0; index <= last; index += 1) {
    const existing = byIndex.get(index);
    if (existing) filled.push(existing);
    else {
      filled.push({
        index,
        command: null,
        status: "unreadable",
        confidence: null,
        raw: "",
        note: "No card was returned for this position.",
      });
      errors.push(`Card ${index + 1} is missing from the model output.`);
    }
  }
  return { tiles: filled, errors };
}

export function parseModelOutput(text: string): ParseResult {
  const trimmed = text.trim();
  if (!trimmed) return { tiles: [], errors: ["The model returned an empty response."], format: "empty" };

  const json = extractJson(trimmed);
  if (json !== undefined) {
    const list = Array.isArray(json)
      ? json
      : typeof json === "object" && json !== null && Array.isArray((json as { tiles?: unknown }).tiles)
        ? (json as { tiles: unknown[] }).tiles
        : null;
    if (!list) {
      return { tiles: [], errors: ["JSON was found, but it did not contain a tiles list."], format: "json" };
    }
    const loose = list.map((entry, index) => asLoose(entry, null) ?? {
      index: index + 1,
      command: null,
      confidence: null,
      raw: "",
      status: "unreadable",
      note: "This entry was not a card.",
    });
    const placed = place(loose, true);
    return { ...placed, format: "json" };
  }

  const loose = linesToLoose(trimmed).filter((line) => {
    const textValue = typeof line.raw === "string" ? line.raw : "";
    return classifyText(textValue).status !== "unreadable" || UNREADABLE.has(normalizeCardText(textValue)) || /[?]/.test(textValue);
  });
  if (loose.length === 0) {
    return { tiles: [], errors: ["Could not find a command list in the model output."], format: "lines" };
  }
  const placed = place(loose, false);
  return { ...placed, format: "lines" };
}

export function isCommand(value: string): value is Command {
  return (COMMANDS as readonly string[]).includes(value);
}
