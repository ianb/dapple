// Smudge and wet strokes for the GPU `smears` entry (dapple-gpu-brushes.subplan.md,
// chunk 8): the smear sheet with a rotated, scaled, wobbled smudge and a wet
// stroke of two contours (one a single sample) added.
import type { Drawing, View } from "../../src/core/tea.js";
import { drawSmear } from "./brush-sheet.js";

export const SMEARS_SIZE = { width: 320, height: 160 };

export function drawSmears(v: View): Drawing {
  return [
    drawSmear(v),
    v.group({ translate: [160, 80], rotate: 0.4 * (180 / Math.PI), scale: [1.3, 0.8] }, v.curve([[-60, 0], [0, 12], [60, -6]], false, { stroke: "#000", strokeWidth: 10, brush: "smudge", gesture: { wobble: 1.5 } })),
    v.path([["M", 40, 140], ["L", 40, 140], ["M", 60, 140], ["L", 200, 150]], { stroke: "#f2f2f2", strokeWidth: 8, brush: "wet" }),
  ];
}
