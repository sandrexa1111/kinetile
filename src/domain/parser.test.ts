import { describe, expect, it } from "vitest";
import { classifyText, parseModelOutput } from "./parser.ts";

describe("card text classification", () => {
  it("maps aliases onto one command", () => {
    expect(classifyText("FORWARD")).toEqual({ command: "forward", status: "recognized" });
    expect(classifyText("turn left").command).toBe("turn_left");
    expect(classifyText("TL").command).toBe("turn_left");
    expect(classifyText("back").command).toBe("reverse");
    expect(classifyText("pick up").command).toBe("pick");
    expect(classifyText("put down").command).toBe("drop");
  });

  it("flags ambiguous marks and unreadable ones", () => {
    expect(classifyText("turn")).toEqual({ command: null, status: "ambiguous" });
    expect(classifyText("move left").status).toBe("ambiguous");
    expect(classifyText("F/L").status).toBe("ambiguous");
    expect(classifyText("forward or left").status).toBe("ambiguous");
    expect(classifyText("???").status).toBe("unreadable");
    expect(classifyText("smudge").status).toBe("unreadable");
  });
});

describe("model output parser", () => {
  it("parses fenced JSON, keeps confidence, and sorts cards", () => {
    const text = `Here is the row:\n\`\`\`json\n{"tiles":[{"index":3,"command":"drop","confidence":0.91,"raw":"DROP"},{"index":1,"command":"forward","confidence":0.95,"raw":"FWD"}]}\n\`\`\``;
    const parsed = parseModelOutput(text);
    expect(parsed.format).toBe("json");
    expect(parsed.tiles.map((tile) => tile.command)).toEqual(["forward", null, "drop"]);
    expect(parsed.tiles[0]?.status).toBe("recognized");
    expect(parsed.tiles[1]?.status).toBe("unreadable");
    expect(parsed.errors.some((error) => error.includes("Card 2"))).toBe(true);
  });

  it("downgrades a low or missing confidence without erasing the guess", () => {
    const low = parseModelOutput(JSON.stringify({ tiles: [{ index: 1, command: "forward", confidence: 0.42, raw: "forward" }] }));
    expect(low.tiles[0]).toMatchObject({ command: "forward", status: "uncertain" });

    const missing = parseModelOutput(JSON.stringify({ tiles: [{ index: 1, command: "turn_right", raw: "right" }] }));
    expect(missing.tiles[0]?.status).toBe("uncertain");
    expect(missing.tiles[0]?.command).toBe("turn_right");
  });

  it("honors an explicit ambiguous or unreadable status and conflicting fields", () => {
    const ambiguous = parseModelOutput(JSON.stringify({ tiles: [{ index: 1, command: "forward", confidence: 0.99, status: "ambiguous", raw: "forward" }] }));
    expect(ambiguous.tiles[0]).toMatchObject({ command: null, status: "ambiguous" });

    const conflict = parseModelOutput(JSON.stringify({ tiles: [{ index: 1, command: "forward", confidence: 0.9, raw: "turn left" }] }));
    expect(conflict.tiles[0]?.status).toBe("ambiguous");

    const blank = parseModelOutput(JSON.stringify({ tiles: [{ index: 1, command: null, confidence: 0.1, raw: "???", status: "unreadable" }] }));
    expect(blank.tiles[0]).toMatchObject({ command: null, status: "unreadable" });
  });

  it("parses a plain list, including an ambiguous line", () => {
    const parsed = parseModelOutput("1. forward\n2. turn\n3. ???");
    expect(parsed.format).toBe("lines");
    expect(parsed.tiles.map((tile) => tile.status)).toEqual(["recognized", "ambiguous", "unreadable"]);
    expect(parsed.tiles[0]?.command).toBe("forward");
    expect(parsed.tiles[1]?.command).toBeNull();
  });

  it("drops a duplicate index and rejects empty output", () => {
    const parsed = parseModelOutput(JSON.stringify({
      tiles: [
        { index: 1, command: "forward", confidence: 0.9, raw: "forward" },
        { index: 1, command: "reverse", confidence: 0.9, raw: "reverse" },
      ],
    }));
    expect(parsed.tiles).toHaveLength(1);
    expect(parsed.tiles[0]?.command).toBe("forward");
    expect(parsed.errors.some((error) => error.includes("more than once"))).toBe(true);
    expect(parseModelOutput("   ").format).toBe("empty");
    expect(parseModelOutput("the model chatted instead").tiles).toHaveLength(0);
  });
});
