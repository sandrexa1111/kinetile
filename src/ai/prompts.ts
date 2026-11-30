export const CARD_PROMPT = `You read one photograph of KINETILE paper instruction cards laid in a single row.
Each card has a large order number and exactly one command.
The only commands are: forward, turn_left, turn_right, reverse, pick, drop.
Return JSON only, with this shape:
{"tiles":[{"index":1,"command":"forward","confidence":0.0,"raw":"what is printed","status":"recognized"}]}
Rules:
- index is the printed order number, starting at 1. If a number is unreadable, keep left-to-right order.
- command is one of the six commands, or null when you cannot tell.
- confidence is a number from 0 to 1.
- status is "recognized" only when you are sure. Use "uncertain" below 0.6, "unreadable" when the mark is hidden, and "ambiguous" when the mark could be two commands.
- Do not invent cards that are not visible. Do not explain. JSON only.`;

export function missionPrompt(difficulty: "intro" | "floor" | "delivery", note: string): string {
  const shape = `Return one JSON object and nothing else:
{"id":"kebab-case","title":"short title","briefing":"one sentence a trainer can read aloud","trainerNote":"one sentence","kind":"navigate","width":6,"height":5,"start":{"x":0,"y":4,"facing":"E"},"goal":{"x":5,"y":1},"walls":[{"x":2,"y":2}],"crate":null,"dock":null,"maxSteps":24}
Coordinates are zero-based. x increases east, y increases south. width and height are integers from 4 to 10.
Walls are racks the vehicle cannot enter. The start cell, goal, crate, and dock must lie inside the floor and must not sit on a wall.
kind "navigate" must set crate and dock to null, and the start cell must differ from the goal.
kind "deliver" needs one crate and one dock. The dock may be the same cell as the goal. The crate must be a different cell. Success means the crate was picked up and dropped on the dock, and the vehicle is standing on the goal.
maxSteps must be an integer from 8 to 40 and must be long enough for a real route.
Do not include the solution program.`;

  const brief =
    difficulty === "intro"
      ? "Design an introductory navigate floor, 5 or 6 cells wide and 4 tall, with at most two racks and a short route."
      : difficulty === "delivery"
        ? "Design a deliver floor, 6 to 8 cells wide and 5 or 6 tall, with one crate, one dock, and a few racks that force a turn."
        : "Design a navigate floor, 7 or 8 cells wide and 5 or 6 tall, with several racks so the route must turn at least once.";

  const extra = note.trim() ? `Trainer note to respect: ${note.trim()}` : "No extra trainer note.";
  return `You design warehouse training floors for KINETILE, a studio where people program a vehicle with paper cards.\n${brief}\n${extra}\n${shape}`;
}
