// Stroke lettering: text set in a stroke font is a path, so a brush can draw
// it. Each row is one face under one stroke or brush. docs/draw-text.md,
// "Stroke lettering", links this example.
import type { AcceptsDecl, Drawing, RootDrawing, Style, DrawTools } from "@ianb/dapple";
import { strokeText, emsAllure, emsElfin, emsTech, hersheyCursive, hersheySans, hersheySerifItalic, type StrokeFont } from "@ianb/dapple/lettering";

export const accepts = {} as const satisfies AcceptsDecl;
export const size = { width: 720, height: 620 };

const INK = "#1d2a44";
const ROUND = { strokeLinecap: "round", strokeLinejoin: "round" } as const;
const TEXT = "Café Zürich, 1894 & after";
// [label, font, fontSize, style, text]. A plain stroke takes round ends; a brush ignores them.
const ROWS: ReadonlyArray<readonly [string, StrokeFont, number, Style, string]> = [
  ["plain stroke · hersheySans", hersheySans, 44, { stroke: INK, strokeWidth: 2.5, ...ROUND }, TEXT],
  ["ink · emsTech", emsTech, 46, { brush: "ink", stroke: INK, strokeWidth: 3.5 }, TEXT],
  // hersheyCursive has ASCII only: an accented letter would be skipped and listed in `missing`.
  ["pencil · hersheyCursive", hersheyCursive, 46, { brush: "pencil", stroke: "#3a3a3a", strokeWidth: 3 }, "Thimble Quay, 1894 & after"],
  ["marker · emsElfin", emsElfin, 50, { brush: "marker", stroke: "#2f6f4f", strokeWidth: 6 }, TEXT],
  ["gouache · emsAllure", emsAllure, 58, { brush: "gouache", stroke: "#b0563a", strokeWidth: 4.5 }, TEXT],
  ["ink · hersheySerifItalic", hersheySerifItalic, 44, { brush: "ink", stroke: INK, strokeWidth: 2.2 }, TEXT],
];

function row(d: DrawTools, entry: (typeof ROWS)[number], i: number): Drawing {
  const [label, font, fontSize, style, text] = entry;
  const y = 78 + i * 84;
  const set = strokeText(text, { font, fontSize, x: 24, y });
  return [
    d.text(label, { x: 24, y: y + 22 }, { fontSize: 12, fill: "#555", valign: "baseline" }),
    d.path(set.data, { fill: "none", ...style }),
  ];
}

export function draw(d: DrawTools): RootDrawing {
  // Centered lines: `align` places each line by its own width.
  const sign = strokeText("two lines,\ncentered", { font: hersheySans, fontSize: 20, x: 360, y: 570, align: "middle" });
  return d.group({ effects: { paper: 0.2 } }, [
    d.background("#f4efe2"),
    ROWS.map((entry, i) => row(d, entry, i)),
    d.path(sign.data, { fill: "none", stroke: "#555", strokeWidth: 1.4, ...ROUND }),
  ]);
}
