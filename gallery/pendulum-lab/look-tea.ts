// Shared look: palette, fonts and a one-line text helper.
import type { Drawing, DrawTools } from "@ianb/dapple";

export const FONT = "Avenir Next, Helvetica Neue, Helvetica, Arial, sans-serif";
export const PAGE = "#f3efe6";
export const CARD = "#fffdf8";
export const CARD_EDGE = "#ddd3bf";
export const INK = "#2a2833";
export const SOFT = "#6d6878";
export const FAINT = "#a39d8f";
export const GRID = "#ece5d6";
export const GOOD = "#2f8a4a";
export const ACCENT = "#7a3fc2";

export interface Say {
  fontSize: number;
  fill?: string;
  bold?: boolean;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom" | "baseline";
  italic?: boolean;
}

/** One line of text in the page font; (x, y) is on the baseline unless `valign` says otherwise. */
export function say(d: DrawTools, s: string, at: { x: number; y: number }, o: Say): Drawing {
  return d.text(s, at, {
    fontSize: o.fontSize,
    fontFamily: FONT,
    fontWeight: o.bold === true ? "bold" : 400, fontStyle: o.italic === true ? "italic" : "normal",
    fill: o.fill ?? INK,
    align: o.align ?? "left",
    valign: o.valign ?? "baseline",
  });
}

export function sayWidth(d: DrawTools, s: string, o: Say): number {
  return d.textWidth(s, { fontSize: o.fontSize, fontFamily: FONT, fontWeight: o.bold === true ? "bold" : 400, fontStyle: o.italic === true ? "italic" : "normal" });
}

export function card(d: DrawTools, box: { x: number; y: number; w: number; h: number }): Drawing {
  return [
    d.roundRect(box.x + 2, box.y + 3, box.w, box.h, 12, { fill: "rgba(80, 60, 30, 0.08)" }),
    d.roundRect(box.x, box.y, box.w, box.h, 12, { fill: CARD, stroke: CARD_EDGE, strokeWidth: 1.25 }),
  ];
}
