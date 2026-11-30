import type { Command } from "../domain/types.ts";

export function Glyph({ command }: { command: Command | "smudge" | null }) {
  const stroke = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg className="glyph" viewBox="0 0 48 48" aria-hidden="true">
      {command === "forward" && <path {...stroke} d="M24 40 V12 M13 23 L24 10 L35 23" />}
      {command === "reverse" && <path {...stroke} d="M24 8 V36 M13 25 L24 38 L35 25" />}
      {command === "turn_left" && (
        <path {...stroke} d="M36 34 H22 A12 12 0 0 1 14 18 M14 18 L22 16 M14 18 L16 26" />
      )}
      {command === "turn_right" && (
        <path {...stroke} d="M12 34 H26 A12 12 0 0 0 34 18 M34 18 L26 16 M34 18 L32 26" />
      )}
      {command === "pick" && (
        <>
          <path {...stroke} d="M14 30 H34 V40 H14 Z" />
          <path {...stroke} d="M24 28 V10 M16 18 L24 8 L32 18" />
        </>
      )}
      {command === "drop" && (
        <>
          <path {...stroke} d="M14 18 H34 V28 H14 Z" />
          <path {...stroke} d="M24 30 V42 M16 34 L24 42 L32 34" />
        </>
      )}
      {(command === null || command === "smudge") && <path {...stroke} d="M16 16 C20 28 28 12 32 32 M18 36 H30" />}
    </svg>
  );
}
