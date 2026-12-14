// The front page's code sample. The site build renders it, so the code shown
// is code that runs.
import type { AcceptsDecl, Msg, RootDrawing, DrawTools } from "@ianb/dapple";

export const accepts = { time: "always" } as const satisfies AcceptsDecl;

export const size = { width: 480, height: 240 };

interface Model {
  t: number;
}

export function init(): Model {
  return { t: 0 };
}

export function update(_model: Model, msg: Msg<typeof accepts>): Model {
  return { t: msg.t };
}

const INKS = ["#1d2a44", "#b0563a", "#2f6b3a"];

export function draw(d: DrawTools, model: Model): RootDrawing {
  const waves = INKS.map((stroke, i) => {
    const y = 70 + i * 50;
    const points = [0, 1, 2, 3, 4].map((k): [number, number] => {
      const lift = 18 * Math.sin(model.t * 1.5 + k + i);
      return [40 + k * 100, y + lift];
    });
    // A seed keeps each stroke's bristles the same as its points move.
    const gesture = { seed: i + 1 };
    const brush = { brush: "bristle", gesture, strokeWidth: 16, stroke } as const;
    return d.curve(points, false, brush);
  });
  const paper = { effects: { paper: 0.25 } };
  return d.group({ ...paper, isolate: true }, [d.background("#f4efe2"), waves]);
}
