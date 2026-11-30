import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import sharp from "sharp";
import { FIXTURE_CARDS, FIXTURE_SEQUENCES } from "../src/domain/fixtures.ts";
import type { Command } from "../src/domain/types.ts";

const root = resolve(import.meta.dirname, "..");
const out = resolve(root, "public/fixtures");

const arrows: Record<Command | "smudge", string> = {
  forward: `<path d="M120 250 V70 M70 120 L120 55 L170 120" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  reverse: `<path d="M120 70 V250 M70 200 L120 265 L170 200" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  turn_left: `<path d="M190 230 H110 A55 55 0 0 1 70 150 M70 150 L105 142 M70 150 L78 186" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  turn_right: `<path d="M50 230 H130 A55 55 0 0 0 170 150 M170 150 L135 142 M170 150 L162 186" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  pick: `<path d="M70 190 H170 V250 H70 Z M120 175 V70 M78 112 L120 62 L162 112" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  drop: `<path d="M70 80 H170 V140 H70 Z M120 155 V250 M78 205 L120 250 L162 205" fill="none" stroke="#2C2824" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  smudge: `<path d="M60 90 C100 150 90 70 150 140 C180 170 70 190 90 230" fill="none" stroke="#2C2824" stroke-width="16" stroke-linecap="round" opacity="0.35"/><path d="M80 160 C130 120 150 210 190 170" fill="none" stroke="#E15A24" stroke-width="12" stroke-linecap="round" opacity="0.45"/>`,
};

const titles: Record<Command | "smudge", string> = {
  forward: "FORWARD",
  turn_left: "TURN LEFT",
  turn_right: "TURN RIGHT",
  reverse: "REVERSE",
  pick: "PICK",
  drop: "DROP",
  smudge: "",
};

function cardSvg(kind: Command | "smudge", number: string | null, width: number, height: number): string {
  const showWord = kind !== "smudge";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 240 340">
  <rect width="240" height="340" rx="18" fill="#F7F1E6"/>
  <rect x="10" y="10" width="220" height="320" rx="12" fill="none" stroke="#2C2824" stroke-width="3"/>
  <text x="28" y="58" font-family="Noto Serif, serif" font-size="36" fill="#E15A24">${number ?? "No."}</text>
  <g transform="translate(0, 8)">${arrows[kind]}</g>
  ${showWord ? `<text x="120" y="292" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="22" letter-spacing="1.5" fill="#2C2824">${titles[kind]}</text>` : ""}
  <text x="120" y="322" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="11" fill="#5E564C">SYNTHETIC FIXTURE</text>
</svg>`;
}

async function cardPng(kind: Command | "smudge", number: string | null, width = 480, height = 680): Promise<Buffer> {
  return sharp(Buffer.from(cardSvg(kind, number, width, height))).png().toBuffer();
}

async function main(): Promise<void> {
  mkdirSync(resolve(out, "cards"), { recursive: true });
  mkdirSync(resolve(out, "sequences"), { recursive: true });

  for (const card of FIXTURE_CARDS) {
    const png = await cardPng(card.command, null);
    const file = resolve(root, "public", card.file.slice(1));
    mkdirSync(dirname(file), { recursive: true });
    await sharp(png).toFile(file);
  }

  for (const sequence of FIXTURE_SEQUENCES) {
    const rendered = await Promise.all(
      sequence.tiles.map(async (tile, index) => {
        const kind = tile.command ?? "smudge";
        const png = await cardPng(kind, String(index + 1), 220, 312);
        const tilted = await sharp(png).rotate(index % 2 === 0 ? -3 : 2, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
        return tilted;
      }),
    );
    const boardWidth = 80 + rendered.length * 200;
    const composites = rendered.map((input, index) => ({ input, left: 36 + index * 196, top: 92 }));
    const caption = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${boardWidth}" height="64">
  <text x="24" y="40" font-family="Noto Sans, sans-serif" font-size="22" fill="#2C2824">SYNTHETIC FIXTURE — generated artwork, not a photograph</text>
</svg>`);
    const file = resolve(root, "public", sequence.file.slice(1));
    await sharp({
      create: { width: boardWidth, height: 460, channels: 4, background: { r: 239, g: 230, b: 216, alpha: 1 } },
    })
      .composite([{ input: caption, left: 0, top: 8 }, ...composites])
      .png()
      .toFile(file);
  }

  const commands = FIXTURE_CARDS.filter((card) => card.command !== "smudge");
  const sheetCards = await Promise.all(
    commands.map(async (card, index) => cardPng(card.command, String(index + 1), 360, 510)),
  );
  const sheetWidth = 48 + 3 * 380;
  const sheetHeight = 120 + 2 * 540;
  const sheet = await sharp({
    create: { width: sheetWidth, height: sheetHeight, channels: 4, background: { r: 243, g: 238, b: 228, alpha: 1 } },
  })
    .composite([
      {
        input: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sheetWidth}" height="90">
  <text x="36" y="42" font-family="Noto Serif, serif" font-size="28" fill="#241F1A">KINETILE command cards</text>
  <text x="36" y="72" font-family="Noto Sans, sans-serif" font-size="16" fill="#5E564C">SYNTHETIC FIXTURE — print and cut. Not a photograph.</text>
</svg>`),
        left: 0,
        top: 8,
      },
      ...sheetCards.map((input, index) => ({
        input,
        left: 36 + (index % 3) * 380,
        top: 110 + Math.floor(index / 3) * 540,
      })),
    ])
    .png()
    .toBuffer();
  const sheetPng = resolve(out, "sheet.png");
  const sheetPdf = resolve(out, "sheet.pdf");
  const sheetHtml = resolve(out, "sheet.print.html");
  await sharp(sheet).toFile(sheetPng);
  writeFileSync(
    sheetHtml,
    `<!doctype html><meta charset="utf-8"><title>KINETILE command cards</title><style>@page{margin:12mm}body{margin:0}img{width:100%}</style><img src="sheet.png" alt="Numbered synthetic command cards">`,
  );
  const printed = spawnSync(
    "google-chrome",
    ["--headless", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer", `--print-to-pdf=${sheetPdf}`, `file://${sheetHtml}`],
    { stdio: "inherit", timeout: 15000 },
  );
  if (existsSync(sheetHtml)) unlinkSync(sheetHtml);
  if (!existsSync(sheetPdf) || (printed.status !== 0 && printed.signal !== "SIGTERM")) {
    throw new Error("Could not write the printable card sheet PDF.");
  }
}

await main();
