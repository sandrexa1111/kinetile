import type { SeededMission } from "./types.ts";

/**
 * Floors that ship with the studio. They are checked by validateMission and
 * do not require Firebase, Chrome, or a network connection.
 */
export const SEEDED_MISSIONS: SeededMission[] = [
  {
    id: "aisle-three",
    title: "Aisle Three",
    briefing: "The night crew reached the end of the rack, then turned the wrong way.",
    trainerNote: "Stay east until the rack ends, then turn north into the bay.",
    kind: "navigate",
    width: 6,
    height: 4,
    start: { x: 0, y: 3, facing: "E" },
    goal: { x: 4, y: 1 },
    walls: [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ],
    crate: null,
    dock: null,
    maxSteps: 20,
    traineeAttempt: ["forward", "forward", "forward", "forward", "turn_right", "forward", "forward"],
    traineeFailIndex: 5,
  },
  {
    id: "first-bay",
    title: "First Bay",
    briefing: "An empty lane and a painted bay. New drivers often count one step too many.",
    trainerNote: "Three forwards reach the bay. A fourth drives off the floor.",
    kind: "navigate",
    width: 5,
    height: 4,
    start: { x: 0, y: 2, facing: "E" },
    goal: { x: 3, y: 2 },
    walls: [],
    crate: null,
    dock: null,
    maxSteps: 16,
    traineeAttempt: ["forward", "forward", "forward", "forward", "forward"],
    traineeFailIndex: 4,
  },
  {
    id: "rack-shadow",
    title: "Rack Shadow",
    briefing: "Two racks overlap. The straight line from the start is a dent, not a route.",
    trainerNote: "Go south around the first rack, then north through the gap in the second.",
    kind: "navigate",
    width: 8,
    height: 6,
    start: { x: 0, y: 2, facing: "E" },
    goal: { x: 7, y: 4 },
    walls: [
      { x: 3, y: 0 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 5, y: 2 },
      { x: 5, y: 3 },
      { x: 5, y: 4 },
      { x: 5, y: 5 },
    ],
    crate: null,
    dock: null,
    maxSteps: 40,
    traineeAttempt: ["forward", "forward", "forward"],
    traineeFailIndex: 2,
  },
  {
    id: "crate-bay",
    title: "Crate to Bay Four",
    briefing: "Pick up the crate in the lane and set it down in Bay Four. Home is the bay, with the crate already delivered.",
    trainerNote: "Stop on the crate before pick. Driving past it makes the next card a fault.",
    kind: "deliver",
    width: 7,
    height: 5,
    start: { x: 0, y: 3, facing: "E" },
    goal: { x: 5, y: 1 },
    walls: [
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ],
    crate: { x: 2, y: 3 },
    dock: { x: 5, y: 1 },
    maxSteps: 24,
    traineeAttempt: ["forward", "forward", "forward", "pick"],
    traineeFailIndex: 3,
  },
];

export function missionById(id: string): SeededMission | undefined {
  return SEEDED_MISSIONS.find((mission) => mission.id === id);
}
