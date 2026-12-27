// Text set in a stroke font, as path data for `d.path` (docs/draw-text.md).
// Pure: the same text and options give the same path.
import { SketchUsageError } from "../errors.js";
import type { StrokeFont } from "./stroke-font.js";

export interface StrokeTextOptions {
  readonly font: StrokeFont;
  /** The em size, as `d.text`'s `fontSize`: capitals come to about two thirds of it. */
  readonly fontSize: number;
  /** Where the first line's baseline starts (or its middle or end, by `align`). Default 0, 0. */
  readonly x?: number;
  readonly y?: number;
  /** Which part of each line sits at `x`. Default `"start"`. */
  readonly align?: "start" | "middle" | "end";
  /** Extra space after each character, in the figure's units. Default 0. */
  readonly letterSpacing?: number;
  /** The distance between baselines, as a multiple of `fontSize`. Default 1.3. */
  readonly lineHeight?: number;
}

export interface StrokeText {
  /** SVG path data: draw it with `d.path(data, { fill: "none", stroke, … })`. */
  readonly data: string;
  /** The widest line's advance width. */
  readonly width: number;
  /** Each line's advance width, in order. */
  readonly lineWidths: readonly number[];
  /** The characters the font has no glyph for, each once, in the order met. */
  readonly missing: readonly string[];
}

const TOKEN = /[CLMZ]|-?\d+(?:\.\d+)?/g;
/** The advance of a character the font lacks, when it has no space either, in ems. */
const FALLBACK_ADVANCE = 0.35;

const round = (v: number): number => Math.round(v * 100) / 100;

/** One glyph's path data, scaled by `k` and moved so its origin is at (`x`, `y`), with y down. */
function place(data: string, at: { x: number; y: number; k: number }): string {
  let isX = true;
  const out: string[] = [];
  for (const token of data.match(TOKEN) ?? []) {
    if (token === "M" || token === "L" || token === "C" || token === "Z") {
      isX = true;
      out.push(token);
    } else {
      out.push(String(round(isX ? at.x + Number(token) * at.k : at.y - Number(token) * at.k)));
      isX = !isX;
    }
  }
  return out.join(" ");
}

/** One line: its glyphs laid from pen position 0, and the advance width. */
function setLine(line: string, o: StrokeTextOptions & { missing: Set<string> }): { glyphs: { data: string; pen: number }[]; width: number } {
  const k = o.fontSize / o.font.unitsPerEm;
  const space = (o.font.glyphs[" "]?.[0] ?? FALLBACK_ADVANCE * o.font.unitsPerEm) * k;
  const spacing = o.letterSpacing ?? 0;
  const glyphs: { data: string; pen: number }[] = [];
  let pen = 0;
  for (const ch of line) {
    const glyph = o.font.glyphs[ch];
    if (glyph === undefined) o.missing.add(ch);
    else if (glyph[1] !== "") glyphs.push({ data: glyph[1], pen });
    pen += (glyph === undefined ? space : glyph[0] * k) + spacing;
  }
  // The spacing after the last character is not part of the line.
  return { glyphs, width: Math.max(0, pen - (line === "" ? 0 : spacing)) };
}

/**
 * Set `text` in a stroke font and return it as path data. `\n` starts a new
 * line; nothing wraps. A character the font lacks is skipped at a space's
 * width and listed in `missing`.
 */
export function strokeText(text: string, options: StrokeTextOptions): StrokeText {
  const { font, fontSize } = options;
  if (!Number.isFinite(fontSize) || fontSize <= 0) throw new SketchUsageError({ detail: `strokeText: fontSize must be a positive number, got ${String(fontSize)}` });
  const k = fontSize / font.unitsPerEm;
  const missing = new Set<string>();
  const shift = { start: 0, middle: 0.5, end: 1 }[options.align ?? "start"];
  const lead = (options.lineHeight ?? 1.3) * fontSize;
  const lines = text.split("\n").map((line) => setLine(line, { ...options, missing }));
  const parts = lines.flatMap((line, i) => {
    const x = (options.x ?? 0) - line.width * shift;
    const y = (options.y ?? 0) + i * lead;
    return line.glyphs.map((glyph) => place(glyph.data, { x: x + glyph.pen, y, k }));
  });
  const lineWidths = lines.map((line) => round(line.width));
  return { data: parts.join(" "), width: Math.max(0, ...lineWidths), lineWidths, missing: [...missing] };
}
