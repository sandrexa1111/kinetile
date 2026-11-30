import { describe, expect, it } from "vitest";
import { SEEDED_MISSIONS } from "./missions.ts";
import {
  MAX_LAB_ENTRIES,
  MAX_PROGRAM_CARDS,
  buildRunReport,
  decodeShare,
  dismissGuide,
  editorStatus,
  encodeShare,
  faceStart,
  guideDismissed,
  memoryStore,
  missionFromDraft,
  newDraft,
  placeBay,
  placeStart,
  readLabs,
  removeLab,
  resizeDraft,
  toggleRack,
  upsertLab,
  writeLabs,
} from "./lab.ts";
import type { SavedLab } from "./lab.ts";

describe("floor editor", () => {
  it("starts from a solvable floor inside 5 to 9", () => {
    const draft = newDraft(6, 5);
    expect(draft.width).toBe(6);
    expect(draft.height).toBe(5);
    const status = editorStatus(draft);
    expect(status.solvable).toBe(true);
    expect(status.label).toBe(`Solvable in ${status.distance} steps`);
    expect(status.distance).toBeGreaterThan(0);
  });

  it("clamps a requested size into 5 to 9", () => {
    expect(newDraft(2, 40).width).toBe(5);
    expect(newDraft(2, 40).height).toBe(9);
  });

  it("toggles a rack and refuses to cover the start or the bay", () => {
    const draft = newDraft(5, 5);
    const withRack = toggleRack(draft, { x: 2, y: 2 });
    expect(withRack.walls).toEqual([{ x: 2, y: 2 }]);
    expect(toggleRack(withRack, { x: 2, y: 2 }).walls).toEqual([]);
    expect(toggleRack(draft, draft.start).walls).toEqual([]);
    expect(toggleRack(draft, draft.goal).walls).toEqual([]);
  });

  it("moves the start and the bay without stacking them", () => {
    const draft = newDraft(5, 5);
    const started = placeStart(draft, { x: 1, y: 1 });
    expect(started.start).toMatchObject({ x: 1, y: 1, facing: "E" });
    expect(placeStart(started, started.goal)).toBe(started);
    const bay = placeBay(started, { x: 3, y: 3 });
    expect(bay.goal).toEqual({ x: 3, y: 3 });
    expect(placeBay(bay, bay.start)).toBe(bay);
    expect(faceStart(bay, "N").start.facing).toBe("N");
  });

  it("drops racks that fall outside a smaller floor", () => {
    const drafted = toggleRack(newDraft(9, 9), { x: 8, y: 8 });
    const smaller = resizeDraft(drafted, 5, 5);
    expect(smaller.width).toBe(5);
    expect(smaller.walls).toEqual([]);
  });

  it("says Unreachable when racks seal the bay", () => {
    let draft = newDraft(5, 5);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) draft = toggleRack(draft, { x, y });
    }
    expect(editorStatus(draft).label).toBe("Unreachable");
    expect(missionFromDraft(draft, "Sealed", "custom-sealed").ok).toBe(false);
  });

  it("saves a solvable draft as a validated navigate floor", () => {
    const draft = faceStart(toggleRack(newDraft(5, 5), { x: 2, y: 2 }), "N");
    const saved = missionFromDraft(draft, "  Night aisle  ", "custom-night");
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.mission.id).toBe("custom-night");
    expect(saved.mission.title).toBe("Night aisle");
    expect(saved.mission.kind).toBe("navigate");
    expect(saved.mission.crate).toBeNull();
    expect(saved.mission.start.facing).toBe("N");
    expect(editorStatus(draft).label).toMatch(/^Solvable in \d+ steps$/);
  });
});

describe("share links", () => {
  const aisle = SEEDED_MISSIONS[0];
  const program = aisle.traineeAttempt;

  it("round-trips a floor and a program through the hash", () => {
    const encoded = encodeShare(aisle, program);
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const decoded = decodeShare(encoded.hash);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.mission.title).toBe(aisle.title);
    expect(decoded.program).toEqual(program);
    expect(decoded.mission.walls).toEqual(aisle.walls);
  });

  it("rejects a bad version, an unknown card, a broken token, and an unsolvable floor", () => {
    const encoded = encodeShare(aisle, program);
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const padded = encoded.hash.slice("#lab=".length).replaceAll("-", "+").replaceAll("_", "/");
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0)))) as { v: number; mission: unknown; program: string[] };
    expect(decodeShare(`#lab=${shareToken({ ...json, v: 2 })}`).ok).toBe(false);
    expect(encodeShare(aisle, ["fly" as never]).ok).toBe(false);
    expect(decodeShare("#lab=!!!!").ok).toBe(false);
    expect(decodeShare("#lab=").ok).toBe(false);
    expect(decodeShare(`#lab=${shareToken({ v: 1, mission: { ...aisle, walls: fullWalls() }, program })}`).ok).toBe(false);
  });

  it("rejects a payload over the size limit and a program over the card limit", () => {
    const huge = btoa("x".repeat(9000)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
    const decoded = decodeShare(`#lab=${huge}`);
    expect(decoded.ok).toBe(false);
    if (!decoded.ok) expect(decoded.error).toMatch(/too large/);
    const long = Array.from({ length: MAX_PROGRAM_CARDS + 1 }, () => "forward" as const);
    expect(encodeShare(aisle, long).ok).toBe(false);
  });
});

describe("my lab storage", () => {
  it("skips corrupt entries and round-trips a valid one", () => {
    const saved = missionFromDraft(newDraft(5, 5), "Kept", "custom-kept");
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const entry: SavedLab = { id: "custom-kept", title: "Kept", savedAt: "2026-11-30T21:00:00Z", mission: saved.mission, program: ["forward", "turn_left"] };
    const store = memoryStore({ "kinetile.my-lab.v1": JSON.stringify([{ id: 4 }, entry, { nope: true }]) });
    expect(readLabs(store)).toEqual([entry]);
    writeLabs(store, []);
    expect(readLabs(store)).toEqual([]);
  });

  it("replaces the same id, caps the list, and deletes", () => {
    const saved = missionFromDraft(newDraft(5, 5), "Kept", "custom-kept");
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const base = (id: string): SavedLab => ({ id, title: id, savedAt: "2026-11-30T21:00:00Z", mission: saved.mission, program: [] });
    let labs = Array.from({ length: MAX_LAB_ENTRIES }, (_, index) => base(`id-${index}`));
    labs = upsertLab(labs, { ...base("id-3"), title: "Updated" });
    expect(labs).toHaveLength(MAX_LAB_ENTRIES);
    expect(labs[0]?.title).toBe("Updated");
    expect(labs.filter((lab) => lab.id === "id-3")).toHaveLength(1);
    labs = upsertLab(labs, base("fresh"));
    expect(labs).toHaveLength(MAX_LAB_ENTRIES);
    expect(labs.some((lab) => lab.id === "id-23")).toBe(false);
    expect(removeLab(labs, "fresh").some((lab) => lab.id === "fresh")).toBe(false);
  });

  it("remembers that the guide was dismissed", () => {
    const store = memoryStore();
    expect(guideDismissed(store)).toBe(false);
    dismissGuide(store);
    expect(guideDismissed(store)).toBe(true);
  });
});

describe("run report", () => {
  it("keeps the floor, the program, and the stress numbers", () => {
    const aisle = SEEDED_MISSIONS[0];
    const report = buildRunReport({
      exportedAt: "2026-11-30T21:05:00Z",
      floor: aisle,
      program: aisle.traineeAttempt,
      result: null,
      repair: null,
      stress: {
        scope: "exhaustive over all single added-rack variations that remain solvable",
        originalSucceeded: true,
        tested: 19,
        pass: 14,
        fail: 5,
        counterexample: {
          cell: { x: 4, y: 2 },
          failingIndex: 5,
          message: "Card 6: Forward would strike the rack at column 5, row 3.",
          result: { steps: [], outcome: "collision", failingIndex: 5, message: "Card 6", final: { x: 0, y: 0, facing: "E", carrying: false, delivered: false } },
        },
      },
    });
    expect(report.kind).toBe("kinetile-run-report");
    expect(report.floor.id).toBe("aisle-three");
    expect(report.program).toEqual(aisle.traineeAttempt);
    expect(report.outcome).toBeNull();
    expect(report.stress).toEqual({
      tested: 19,
      pass: 14,
      fail: 5,
      counterexample: { x: 4, y: 2, failingIndex: 5, message: "Card 6: Forward would strike the rack at column 5, row 3." },
    });
  });
});

function shareToken(value: unknown): string {
  return btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function fullWalls() {
  const walls = [];
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 6; x += 1) {
      if (x === 0 && y === 3) continue;
      walls.push({ x, y });
    }
  }
  return walls;
}
