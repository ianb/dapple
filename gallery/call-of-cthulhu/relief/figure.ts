// Wilcox's clay bas-relief. Raking light follows the pointer, so moving across
// it brings out the carving. The figure's feelers only move while nobody is
// looking at it: hover over the tablet and they stop.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, Msg, ParamsDecl, ParamValues, RootDrawing, DrawTools } from "@ianb/dapple";

const params = {
  progress: { type: "number", min: 0, max: 1, default: 0, step: 0.001, panel: false },
} as const satisfies ParamsDecl;

export const accepts = { time: "request", pointer: ["down", "up", "hover"], params } as const satisfies AcceptsDecl;
export const size = { width: 520, height: 420 };

type P = readonly [number, number];
const TAU = Math.PI * 2;
export interface Model { readonly tick: number; readonly hover: boolean; readonly light: P; readonly unseen: number }
export function init(): Model {
  return { tick: 0, hover: false, light: [-0.6, -0.8], unseen: 0 };
}
export function wake(model: DeepReadonly<Model>): Wake {
  return model.hover ? "never" : "next";
}

export function update(model: Model, msg: Msg<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      // the light drifts on its own when no one holds it; the feelers live only while unwatched
      const t = msg.tick / 60;
      const light: P = model.hover ? model.light : [model.light[0] + (Math.cos(t * 0.3) * 0.7 - model.light[0]) * 0.02, model.light[1] + (-0.75 + Math.sin(t * 0.23) * 0.2 - model.light[1]) * 0.02];
      return { ...model, tick: msg.tick, light, unseen: model.hover ? model.unseen : model.unseen + 1 / 60 };
    }
    case "pointer": {
      if (msg.phase === "leave") return { ...model, hover: false };
      const dx = (msg.x - 260) / 260, dy = (msg.y - 210) / 210, L = Math.hypot(dx, dy) || 1;
      return { ...model, hover: true, light: [dx / Math.max(1, L), dy / Math.max(1, L)] };
    }
  }
}

const CLAY = "#8d7058", LIGHT = "#d9bf9c", DARK = "#2e2117";
// A raised piece: shadow on the side away from the light, a bright rim toward it.
function raised(d: DrawTools, light: P, h: number, paint: (style: { fill: string }) => Drawing, body = CLAY): Drawing {
  return [
    d.group({ translate: [-light[0] * h * 1.6, -light[1] * h * 1.6] }, d.group({ opacity: 0.75 }, paint({ fill: DARK }))),
    d.group({ translate: [light[0] * h * 0.7, light[1] * h * 0.7] }, d.group({ opacity: 0.85 }, paint({ fill: LIGHT }))),
    paint({ fill: body }),
  ];
}
// Incised: the reverse, a groove.
function incised(d: DrawTools, light: P, paint: (style: { stroke: string; strokeWidth: number; strokeLinecap: "round" }) => Drawing): Drawing {
  return [
    d.group({ translate: [light[0] * 1.2, light[1] * 1.2] }, paint({ stroke: DARK, strokeWidth: 3.2, strokeLinecap: "round" })),
    d.group({ translate: [-light[0] * 1.4, -light[1] * 1.4] }, paint({ stroke: LIGHT, strokeWidth: 1.6, strokeLinecap: "round" })),
  ];
}
const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function draw(d: DrawTools, m: DeepReadonly<Model>, p: ParamValues<typeof params>): RootDrawing {
  const L = m.light, t = m.unseen;
  const slab: P[] = [[24, 30], [492, 18], [500, 396], [16, 404]];
  // cyclopean buildings behind the figure, at angles that do not agree
  const blocks = Array.from({ length: 7 }, (_, i): P[] => {
    const x = 50 + i * 62, h = 120 + hash(i, 1) * 120, lean = (hash(i, 2) - 0.5) * 0.5;
    return [[x, 300], [x + 44, 300 + lean * 20], [x + 44 + lean * 60, 300 - h], [x + lean * 50, 300 - h + 14]];
  });
  // the feelers: still while watched, writhing while not
  const feelers = Array.from({ length: 10 }, (_, i) => {
    const x0 = 216 + i * 10 + (hash(i, 8) - 0.5) * 6, pts: P[] = [[x0, 168]];
    const n = 6 + Math.floor(hash(i, 9) * 4);
    for (let k = 1; k <= n; k++) {
      const sway = Math.sin(t * 1.6 + i * 1.3 + k * 0.7) * (k * 1.8) * Math.min(1, t * 0.4);
      const curl = k > n - 2 ? (hash(i, 11) - 0.5) * 16 : 0;
      pts.push([x0 + (i - 4.5) * k * 1.9 + sway + curl, 168 + k * 13]);
    }
    return pts;
  });
  const head: P[] = Array.from({ length: 28 }, (_, i): P => {
    const a = (i / 28) * TAU, lump = 1 + 0.08 * Math.sin(a * 5 + 1) + 0.05 * (hash(i, 12) - 0.5);
    const top = Math.sin(a) < 0 ? 1.25 : 0.85; // bulbous above, narrowing to the feelers
    return [258 + 50 * lump * Math.cos(a) * (Math.sin(a) < 0 ? 1 : 0.8), 142 + 44 * lump * Math.sin(a) * top];
  });
  const glyphs = Array.from({ length: 2 }, (_r, row) => Array.from({ length: 9 }, (_g, i) => {
    const c: P = [62 + i * 46, 340 + row * 30];
    const strokes = Array.from({ length: 2 + Math.floor(hash(i, row) * 3) }, (_s, k): P[] => {
      const a = hash(i * 7 + k, row) * TAU, r = 9;
      return [[c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.8], [c[0] - Math.cos(a + k) * r, c[1] - Math.sin(a + k) * r * 0.8]];
    });
    return strokes;
  }));
  const wet = p.progress;
  return [
    d.background("rgba(0,0,0,0)"),
    d.polygon(slab.map(([x, y]): P => [x + 8, y + 12]), { fill: "rgba(0,0,0,0.45)" }),
    d.polygon(slab, { fill: CLAY }),
    // clay tooth and fingerprints
    Array.from({ length: 160 }, (_, i) => d.circle(30 + hash(i, 3) * 460, 30 + hash(i, 4) * 360, 1 + hash(i, 5) * 2.5, { fill: hash(i, 6) > 0.5 ? "rgba(255,230,200,0.12)" : "rgba(30,20,10,0.18)" })),
    blocks.map((b) => raised(d, L, 1.2, (s) => d.polygon(b, s), "#836650")),
    // wings
    raised(d, L, 2, (s) => [d.polygon([[208, 214], [150, 168], [160, 190], [128, 176], [146, 204], [118, 206], [178, 246]], s), d.polygon([[312, 212], [372, 160], [362, 186], [394, 170], [374, 200], [404, 198], [346, 244]], s)]),
    // body: scaly, crouched
    raised(d, L, 3, (s) => d.polygon([[220, 198], [300, 196], [318, 240], [338, 298], [292, 286], [262, 300], [226, 288], [184, 300], [204, 240]], s)),
    // forearms ending in claws
    raised(d, L, 2.4, (s) => [d.polygon([[210, 236], [176, 262], [168, 286], [182, 284], [190, 266], [216, 252]], s), d.polygon([[312, 234], [344, 258], [356, 284], [342, 282], [332, 262], [306, 250]], s)]),
    incised(d, L, (st) => [d.line(168, 286, 160, 296, st), d.line(175, 286, 170, 298, st), d.line(356, 284, 364, 294, st), d.line(349, 284, 354, 297, st)]),
    Array.from({ length: 18 }, (_, i) => incised(d, L, (st) => d.arc(214 + (i % 6) * 18, 222 + Math.floor(i / 6) * 22, 7, 11.459, 168.541, st))),
    // head
    raised(d, L, 3.5, (s) => d.polygon(head, s)),
    incised(d, L, (st) => [d.line(236, 150, 248, 153, st), d.line(270, 153, 282, 149, st), d.curve([[226, 118], [256, 108], [290, 120]], false, st)]),
    feelers.map((f) => raised(d, L, 1.6, (s) => d.curve(f, false, { stroke: s.fill, strokeWidth: 5, strokeLinecap: "round" }))),
    glyphs.map((row) => row.map((g) => g.map((seg) => incised(d, L, (st) => d.line(seg[0]![0], seg[0]![1], seg[1]![0], seg[1]![1], st))))),
    // it darkens as if wet, the further in you read
    d.polygon(slab, { fill: `rgba(20,30,24,${(wet * 0.35).toFixed(3)})` }),
  ];
}
