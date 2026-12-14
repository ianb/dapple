// Zoom in on a ladybird to reveal spots, then dew (docs/regions.md,
// Detail by width). The leaf, insect and additions share one camera.
import type { Msg, ParamsDecl, ParamValues, RootDrawing, View } from "@ianb/dapple";
import { regions } from "@ianb/dapple/regions";

export const canvas = { width: 480, height: 350 };
export const params = {
  zoom: { type: "number", default: 1, min: 1, max: 5, step: 0.1, label: "Zoom" },
} as const satisfies ParamsDecl;
type Model = Record<string, never>;
export function init(): Model { return {}; }
export function update(model: Model, _msg: Msg): Model { return model; }

const ink = "#252636";
const garden = regions({ key: "garden" }, [
  {
    key: "leaf", box: { x: -230, y: -160, w: 460, h: 320 },
    draw: (v) => [
      v.path("M-210 100 Q-130 -145 210 -100 Q120 145 -210 100", { fill: "#61aa72" }),
      v.line(-210, 100, 210, -100, { stroke: "#abd574", strokeWidth: 4 }),
      [-120, -60, 0, 60, 120].map((x) => [-1, 1].map((s) => {
        const length = 60 - Math.abs(x) / 5;
        return v.line(x, -x / 2, x + 28 * s, -x / 2 - length * s, { stroke: "#abd574", strokeWidth: 2 });
      })),
    ],
  },
  {
    key: "ladybird", box: { x: -34, y: -34, w: 68, h: 68 }, width: 40,
    draw: (v) => [
      v.ellipse(2, 5, 21, 23, { fill: "#275d5177" }),
      [-1, 1].map((s) => [
        v.line(4 * s, -17, 11 * s, -29, { stroke: ink, strokeWidth: 1.4 }),
        v.circle(11 * s, -29, 1.6, { fill: ink }),
        [-9, 2, 13].map((y) => v.line(0, 0, s * 24, y, { stroke: ink, strokeWidth: 2 })),
      ]),
      v.circle(0, -15, 10, { fill: ink }),
      v.ellipse(0, 3, 20, 21, { fill: "#f64a34", stroke: ink, strokeWidth: 1 }),
      v.line(0, -18, 0, 24, { stroke: ink, strokeWidth: 1 }),
    ],
    details: [
      { key: "spots", minPx: 60, draw: (v) => [-1, 1].map((s) => [
        v.circle(7 * s, -7, 3, { fill: ink }), v.circle(12 * s, 3, 4, { fill: ink }),
        v.circle(6 * s, 14, 3, { fill: ink }), v.circle(4 * s, -20, 1.6, { fill: "#fff9d8" }),
      ]) },
      { key: "dew", minPx: 120, fadePx: 40, draw: (v) => [2, 1, 0.7].map((r, i) => v.group({ translate: [-6 - 3 * i, 3 + 3 * i], scale: r }, [
        v.circle(0.2, 0.3, 1, { fill: "#9e2d32" }), v.circle(0, 0, 1, { fill: "#ff9679" }),
        v.circle(-0.3, -0.3, 0.32, { fill: "#fff" }),
      ])) },
    ],
  },
]);

export function draw(v: View, _model: Model, { zoom }: ParamValues<typeof params>): RootDrawing {
  const w = v.width / zoom, h = v.height / zoom;
  const view = { x: -w / 2, y: -h / 2, w, h };
  return [
    v.background("#183f41"),
    v.group({ translate: [v.width / 2, v.height / 2], scale: zoom }, garden(v, { view, scale: zoom })),
  ];
}
