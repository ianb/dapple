// Ten brush presets and five pressure profiles, chosen with params, on three
// strokes and a ring. Linked from docs/brush-strokes.md.
import type { InputsDecl, Drawing, Msg, ParamValues, ParamsDecl, RootDrawing, Style, UpdateTools, DrawTools } from "@ianb/dapple";

const params = {
  brush: { type: "select", options: ["ink", "marker", "pencil", "chalk", "airbrush", "wash", "bristle", "oil", "acrylic", "gouache"] as const, default: "bristle" },
  pressure: { type: "select", options: ["taper", "even", "swell", "press", "taper-out"] as const, default: "taper" },
  strokeWidth: { type: "number", min: 1, max: 60, step: 1, default: 18 },
  wobble: { type: "number", min: 0, max: 8, step: 0.5, default: 1.5 },
  paper: { type: "number", min: 0, max: 1, step: 0.05, default: 0.2 },
} as const satisfies ParamsDecl;

export const inputs = { params } as const satisfies InputsDecl;

export const size = { width: 480, height: 320 };

type Model = Record<string, never>;

export function init(_u: UpdateTools<typeof inputs>): Model {
  return {};
}

export function update(model: Model, _msg: Msg<typeof inputs>, _u: UpdateTools<typeof inputs>): Model {
  return model;
}

const COLORS = ["#1d2a44", "#b0563a", "#2f6b3a"] as const;

function strokes(d: DrawTools, brush: Style): Drawing {
  return COLORS.map((stroke, i) => {
    const y = 85 + i * 70;
    return d.curve([[30, y + 10], [130, y - 20], [250, y + 18], [330, y - 6]], false, { ...brush, stroke });
  });
}

export function draw(d: DrawTools, _model: Model, p: ParamValues<typeof params>): RootDrawing {
  const brush: Style = { brush: p.brush, gesture: { pressure: p.pressure, wobble: p.wobble }, strokeWidth: p.strokeWidth };
  return d.group({ effects: { paper: p.paper } }, [
    d.background("#f4efe2"),
    strokes(d, brush),
    d.circle(400, 160, 46, { ...brush, stroke: "#6a3d7a", fill: "#eadfcf" }),
  ]);
}
