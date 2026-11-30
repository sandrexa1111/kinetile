import { shortestPath } from "./bfs.ts";
import { missionById } from "./missions.ts";
import type { Command } from "./types.ts";

export interface FixtureCard {
  id: string;
  command: Command | "smudge";
  file: string;
  title: string;
}

export interface FixtureTile {
  command: Command | null;
  /** Ground truth printed into the artwork. This is not a model reading. */
  status: "printed" | "unreadable";
}

export interface FixtureSequence {
  id: string;
  title: string;
  caption: string;
  missionId: string;
  file: string;
  tiles: FixtureTile[];
}

export const FIXTURE_CARDS: FixtureCard[] = [
  { id: "forward", command: "forward", file: "/fixtures/cards/forward.png", title: "Forward" },
  { id: "turn_left", command: "turn_left", file: "/fixtures/cards/turn-left.png", title: "Turn left" },
  { id: "turn_right", command: "turn_right", file: "/fixtures/cards/turn-right.png", title: "Turn right" },
  { id: "reverse", command: "reverse", file: "/fixtures/cards/reverse.png", title: "Reverse" },
  { id: "pick", command: "pick", file: "/fixtures/cards/pick.png", title: "Pick" },
  { id: "drop", command: "drop", file: "/fixtures/cards/drop.png", title: "Drop" },
  { id: "smudge", command: "smudge", file: "/fixtures/cards/smudge.png", title: "Smudged card" },
];

function sequence(id: string, title: string, caption: string, missionId: string, tiles: FixtureTile[]): FixtureSequence {
  return { id, title, caption, missionId, file: `/fixtures/sequences/${id}.png`, tiles };
}

const aisle = missionById("aisle-three");
if (!aisle) throw new Error("Aisle Three is missing from the seeded floors.");
const aislePlan = shortestPath(aisle);

export const FIXTURE_SEQUENCES: FixtureSequence[] = [
  sequence(
    "aisle-trainee",
    "Aisle Three, trainee row",
    "Synthetic arranged sequence. The printed key is the trainee attempt for Aisle Three, not a model reading.",
    "aisle-three",
    aisle.traineeAttempt.map((command) => ({ command, status: "printed" as const })),
  ),
  sequence(
    "aisle-planner",
    "Aisle Three, planner row",
    "Synthetic arranged sequence. The printed key is the deterministic shortest route, not a model reading.",
    "aisle-three",
    aislePlan.commands.map((command) => ({ command, status: "printed" as const })),
  ),
  sequence(
    "smudged-row",
    "Row with a smudge",
    "Synthetic arranged sequence. Card 2 is an unreadable smudge. The key records that on purpose.",
    "aisle-three",
    [
      { command: "forward", status: "printed" },
      { command: null, status: "unreadable" },
      { command: "turn_right", status: "printed" },
      { command: "forward", status: "printed" },
    ],
  ),
];

export const FIXTURE_SHEET = {
  png: "/fixtures/sheet.png",
  pdf: "/fixtures/sheet.pdf",
} as const;

export const FIXTURE_PROVENANCE =
  "These PNG files are vector artwork drawn by scripts/generate-fixtures.ts. They are not photographs of paper, people, or a warehouse. Each image is labeled synthetic in the picture and in this catalog. public/fixtures/sheet.png and sheet.pdf are the numbered command cards, ready to print.";
