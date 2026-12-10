// The debugging page's brush sketch: a hillside of grass painted as short
// dabs, and a sun placed with a translate in the wrong units.
import type { RootDrawing, View } from "@ianb/dapple";

export const canvas = { width: 320, height: 200 };

export function init(): null {
  return null;
}

export function update(model: null): null {
  return model;
}

export function draw(v: View): RootDrawing {
  // Short strokes read as dots, not grass.
  const grass = Array.from({ length: 60 }, (_, i) => {
    const x = 10 + (i % 20) * 15;
    const y = 120 + Math.floor(i / 20) * 25;
    return v.line(x, y, x + 3, y - 2, { stroke: "#2f6b3a", weight: 6, brush: "ink" });
  });
  return [
    v.background("#f4efe2"),
    grass,
    // The sun's position is a fraction of the canvas, used as pixels times 1000.
    v.at({ translate: [0.8 * 1000, 0.2 * 1000] }, v.circle(0, 0, 20, { fill: "#e9b949" })),
  ];
}
