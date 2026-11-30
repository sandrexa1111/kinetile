import type { Mission } from "./types.ts";

/**
 * One real generateContent response, saved as it arrived.
 * Requested model gemini-4-hydrogen. HTTP 200, finishReason STOP.
 * responseId iNkNa8f9I8TH-sAPjL_1gA0. modelVersion from that body.
 * recordedAt is the UTC time the body was received in this session.
 * The earlier "Chicane Navigation" grid was not retained, so it is not here.
 */
export interface RecordedMission {
  id: string;
  requestedModel: string;
  modelVersion: string;
  recordedAt: string;
  responseId: string;
  badge: "Recorded";
  mission: Mission;
}

export const RECORDED_MISSIONS: RecordedMission[] = [
  {
    id: "open-corridor",
    requestedModel: "gemini-4-hydrogen",
    modelVersion: "gemini-4-hydrogen",
    recordedAt: "2026-11-30T20:16:17Z",
    responseId: "iNkNa8f9I8TH-sAPjL_1gA0",
    badge: "Recorded",
    mission: {
      id: "nav-floor-01",
      title: "Open Corridor",
      briefing: "Navigate from the start pad to the goal pad while avoiding the two interior pillars.",
      trainerNote: "Watch your facing direction before committing to forward moves.",
      kind: "navigate",
      width: 6,
      height: 4,
      start: { x: 0, y: 0, facing: "E" },
      goal: { x: 5, y: 3 },
      walls: [
        { x: 2, y: 1 },
        { x: 3, y: 2 },
      ],
      crate: null,
      dock: null,
      maxSteps: 18,
    },
  },
];
