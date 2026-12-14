// A paper silhouette theatre in the manner of Lotte Reiniger's films: black cut-paper puppets jointed with
// brass pins, in front of a tinted dusk sky with lacy filigree trees, framed by a red-and-gilt proscenium
// with curtains. The puppets were drawn by the image model as silhouettes, mapped into parts, and cut into
// pieces whose joints were measured from where the parts meet (rig.py, the prototype of `cli partmap`); everything else is drawn in code.
// Drag the girl or the stag along the stage and they walk; the girl's braid swings behind her; the stag
// turns its head toward her and bows when she is near. Drag the moon on its wire. Click a curtain to draw it.
import type { AcceptsDecl, DeepReadonly, Drawing, Msg, PointerMsg, RootDrawing, Vec2, DrawTools } from "@ianb/dapple";
import { rng } from "@ianb/dapple/random";
import gBody from "./piece-girl-body.png";
import gBraid from "./piece-girl-braid.png";
import gFUpper from "./piece-girl-fUpper.png";
import gFFore from "./piece-girl-fFore.png";
import gBUpper from "./piece-girl-bUpper.png";
import gBFore from "./piece-girl-bFore.png";
import gRLeg from "./piece-girl-rLeg.png";
import gLLeg from "./piece-girl-lLeg.png";
import sBody from "./piece-stag-body.png";
import sNeck from "./piece-stag-neck.png";
import sFl1 from "./piece-stag-fl1.png";
import sFl2 from "./piece-stag-fl2.png";
import sHl1 from "./piece-stag-hl1.png";
import sHl2 from "./piece-stag-hl2.png";
import { GIRL, STAG, type Piece } from "./rig-data-tea.js";

export const accepts = { time: "always", pointer: ["drag"] } as const satisfies AcceptsDecl;

export const images = {
  "girl-body": gBody, "girl-braid": gBraid, "girl-fUpper": gFUpper, "girl-fFore": gFFore, "girl-bUpper": gBUpper, "girl-bFore": gBFore, "girl-rLeg": gRLeg, "girl-lLeg": gLLeg,
  "stag-body": sBody, "stag-neck": sNeck, "stag-fl1": sFl1, "stag-fl2": sFl2, "stag-hl1": sHl1, "stag-hl2": sHl2,
};
export const size = { width: 1200, height: 800 };

const STAGE = { x0: 150, x1: 1050, y0: 96, floor: 650, y1: 708 };
const S = 0.31; // puppet scale
const GIRL_FEET: Vec2 = [470, 1016], STAG_FEET: Vec2 = [500, 992];
const STRIDE = 70; // pixels of travel per half step

interface Walker { readonly x: number; readonly vx: number; readonly phase: number; readonly amp: number; readonly facing: 1 | -1 }
type Drag = { readonly who: "girl" | "stag" | "moon"; readonly dx: number; readonly dy: number } | null;
export interface Model {
  readonly f: number;
  readonly girl: Walker; readonly braid: number; readonly braidV: number;
  readonly stag: Walker; readonly head: number;
  readonly moon: Vec2; readonly curtain: number; readonly curtainTarget: number;
  readonly drag: Drag; readonly px: number;
}
export function init(): Model {
  return {
    f: 0, girl: { x: 380, vx: 0, phase: 0, amp: 0, facing: 1 }, braid: 0, braidV: 0,
    stag: { x: 820, vx: 0, phase: 0, amp: 0, facing: -1 }, head: 0,
    moon: [820, 210], curtain: 0.86, curtainTarget: 0.86, drag: null, px: 600,
  };
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const walkTo = (w: Walker, x: number): Walker => {
  const nx = clamp(x, STAGE.x0 + 70, STAGE.x1 - 70), dx = nx - w.x;
  return { x: nx, vx: dx, phase: w.phase + (Math.abs(dx) / STRIDE) * Math.PI, amp: Math.min(1, w.amp + Math.abs(dx) / 30), facing: Math.abs(dx) > 0.4 ? (dx > 0 ? 1 : -1) : w.facing };
};
const settle = (w: Walker, dragged: boolean): Walker => ({ ...w, vx: dragged ? w.vx * 0.5 : w.vx * 0.7, amp: dragged ? w.amp * 0.97 : w.amp * 0.9 });

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>): Model {
  const model: Model = m;
  if (msg.type === "tick") {
    const g = settle(model.girl, model.drag?.who === "girl"), st = settle(model.stag, model.drag?.who === "stag");
    // the braid hangs back against the motion, on a spring
    const target = clamp(-g.vx * 0.05 * g.facing, -0.6, 0.6) + 0.05 * Math.sin(model.f / 40);
    const braidV = (model.braidV + (target - model.braid) * 0.12) * 0.86;
    // the stag looks toward the girl, and bows its head when she comes close
    const d = model.girl.x - model.stag.x, near = Math.abs(d) < 190;
    const headTarget = near ? -0.32 : clamp((d * model.stag.facing) / 900, -0.15, 0.15) * -1;
    return {
      ...model, f: model.f + 1, girl: g, braid: model.braid + braidV, braidV,
      head: model.head + (headTarget - model.head) * 0.06,
      curtain: model.curtain + (model.curtainTarget - model.curtain) * 0.08,
      stag: st.amp < 0.05 && !near ? { ...st, facing: d > 0 ? 1 : -1 } : st,
    };
  }
  return msg.type === "pointer" ? onPointer(model, msg) : model;
}

function onPointer(model: Model, msg: PointerMsg): Model {
  if (msg.phase === "leave") return { ...model, drag: null };
  const p: Vec2 = [msg.x, msg.y];
  if (msg.phase === "down") {
    if (Math.hypot(p[0] - model.moon[0], p[1] - model.moon[1]) < 46) return { ...model, px: p[0], drag: { who: "moon", dx: p[0] - model.moon[0], dy: p[1] - model.moon[1] } };
    const onWalker = (w: Walker, half: number, h: number): boolean => Math.abs(p[0] - w.x) < half && p[1] > STAGE.floor - h && p[1] < STAGE.floor + 20;
    if (onWalker(model.girl, 70, 330)) return { ...model, px: p[0], drag: { who: "girl", dx: p[0] - model.girl.x, dy: 0 } };
    if (onWalker(model.stag, 120, 320)) return { ...model, px: p[0], drag: { who: "stag", dx: p[0] - model.stag.x, dy: 0 } };
    // anywhere else on the stage: draw the curtains or open them
    if (p[1] > STAGE.y0 && p[1] < STAGE.y1 && p[0] > STAGE.x0 && p[0] < STAGE.x1) return { ...model, curtainTarget: model.curtainTarget > 0.5 ? 0.08 : 0.86 };
    return model;
  }
  if (msg.phase === "move") {
    const d = model.drag;
    if (d?.who === "girl") return { ...model, px: p[0], girl: walkTo(model.girl, p[0] - d.dx) };
    if (d?.who === "stag") return { ...model, px: p[0], stag: walkTo(model.stag, p[0] - d.dx) };
    if (d?.who === "moon") return { ...model, px: p[0], moon: [clamp(p[0] - d.dx, STAGE.x0 + 60, STAGE.x1 - 60), clamp(p[1] - d.dy, STAGE.y0 + 70, 420)] };
    return { ...model, px: p[0] };
  }
  if (msg.phase === "up") return { ...model, drag: null };
  return model;
}

// ---- the scenery, drawn in code ----

// the scenery behind the actors is a deep plum, so only the puppets (and the grass in front) are pure black
const INK_TREE = "#3a1a30";
function filigreeTree(d: DrawTools, x: number, y: number, h: number, seed: number): Drawing {
  const r = rng(seed), marks: Drawing[] = [];
  const branch = (bx: number, by: number, ang: number, len: number, w: number, depth: number): void => {
    const bend = (r() - 0.5) * 0.5, pts: Vec2[] = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, a = ang + bend * t; pts.push([bx + Math.cos(a) * len * t, by + Math.sin(a) * len * t]); }
    marks.push(d.curve(pts, false, { stroke: INK_TREE, strokeWidth: w, strokeLinecap: "round" }));
    const [ex, ey] = pts[6]!;
    // leaves along the branch: little teardrops alternating left and right
    if (depth < 3) for (let i = 1; i < 5; i++) {
      const [lx, ly] = pts[i]!, side = i % 2 ? 1 : -1, la = ang + bend * (i / 6) + side * 1.1;
      marks.push(d.ellipse(lx + Math.cos(la) * 7, ly + Math.sin(la) * 7, 6, 2.6, { fill: INK_TREE }));
    }
    if (depth === 0) {
      // a curl at the tip
      const curl: Vec2[] = [], dir = r() < 0.5 ? 1 : -1;
      for (let k = 0; k < 18; k++) { const rr = 9 * (1 - k / 20), a = ang + bend + dir * (k / 18) * Math.PI * 2.2; curl.push([ex + Math.cos(a - dir * Math.PI / 2) * rr, ey + Math.sin(a - dir * Math.PI / 2) * rr]); }
      marks.push(d.curve(curl, false, { stroke: INK_TREE, strokeWidth: 1.6, strokeLinecap: "round" }));
      return;
    }
    const n = depth > 2 ? 2 : 2 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) branch(ex, ey, ang + bend + (i - (n - 1) / 2) * (0.55 + r() * 0.3), len * (0.62 + r() * 0.12), w * 0.66, depth - 1);
  };
  branch(x, y, -Math.PI / 2 + (r() - 0.5) * 0.15, h * 0.34, 9, 5);
  return marks;
}

function grassFringe(d: DrawTools, x0: number, x1: number, y: number, seed: number): Drawing {
  const r = rng(seed), out: Drawing[] = [];
  for (let x = x0; x < x1; x += 7 + r() * 6) {
    const h = 14 + r() * 26, lean = (r() - 0.5) * 16;
    out.push(d.curve([[x, y], [x + lean * 0.4, y - h * 0.6], [x + lean, y - h]], false, { stroke: "#0b0709", strokeWidth: 2.2, strokeLinecap: "round" }));
    if (r() < 0.12) out.push(d.circle(x + lean, y - h - 4, 4.5, { fill: "#0b0709" }), d.circle(x + lean, y - h - 4, 1.8, { fill: "#e9b45e" }));
  }
  return out;
}

function hills(d: DrawTools, y: number, amp: number, freq: number, phase: number, fill: string): Drawing {
  const pts: Vec2[] = [[STAGE.x0 - 40, STAGE.y1]];
  for (let x = STAGE.x0 - 40; x <= STAGE.x1 + 40; x += 12) pts.push([x, y - amp * (0.6 + 0.4 * Math.sin(x * freq + phase)) - amp * 0.3 * Math.sin(x * freq * 2.7 + phase * 2)]);
  pts.push([STAGE.x1 + 40, STAGE.y1]);
  return d.polygon(pts, { fill });
}

const SKY = (d: DrawTools) => d.linearGradient(0, STAGE.y0, 0, STAGE.floor, [[0, "#2c1a3a"], [0.42, "#9c3f62"], [0.75, "#e38a5c"], [1, "#f6c873"]]);

// ---- the puppets ----

type Pose = Record<string, number>;
function puppet(d: DrawTools, prefix: string, rig: Record<string, Piece>, pose: Pose, feet: Vec2, at: Vec2, facing: 1 | -1, tilt: number): Drawing {
  const kids = (id: string | null): Piece[] => Object.values(rig).filter((p) => p.parent === id);
  const node = (p: Piece): Drawing => {
    const img = d.use(d.image(`${prefix}-${p.id}`), p.x, p.y);
    if (p.parent === null) return [img, kids(p.id).map(node)];
    const jx = p.jx!, jy = p.jy!, tab = clamp(p.jr ?? 10, 8, 26);
    return d.group({ rotate: (pose[p.id] ?? 0) * (180 / Math.PI), pivot: [jx, jy] }, [
      d.circle(jx, jy, tab, { fill: "#000000" }), img, kids(p.id).map(node),
      // the brass pin
      d.circle(jx, jy, 9, { fill: "#b8893a" }), d.circle(jx - 2.5, jy - 2.5, 3.5, { fill: "#f0d28a" }),
    ]);
  };
  const root = kids(null)[0]!;
  return d.group({ translate: at, scale: [S * facing, S] }, [d.group({ rotate: tilt * (180 / Math.PI), pivot: [feet[0], feet[1] - 400] }, [d.group({ translate: [-feet[0], -feet[1]] }, [node(root)])])]);
}

export function draw(d: DrawTools, m: DeepReadonly<Model>): RootDrawing {
  const par = (k: number): number => (m.px - 600) * k;
  const g = m.girl, st = m.stag, t = m.f / 60;
  const gs = Math.sin(g.phase), ss = Math.sin(st.phase);
  const girlPose: Pose = {
    rLeg: 0.42 * g.amp * gs, lLeg: -0.42 * g.amp * gs,
    fUpper: -0.32 * g.amp * gs + 0.05 * Math.sin(t * 1.3), fFore: -0.18 * g.amp * gs - 0.06,
    bUpper: 0.32 * g.amp * gs + 0.05 * Math.sin(t * 1.1 + 1), bFore: 0.15 * g.amp * gs,
    braid: m.braid,
  };
  const stagPose: Pose = { fl1: 0.3 * st.amp * ss, hl2: 0.3 * st.amp * ss, fl2: -0.3 * st.amp * ss, hl1: -0.3 * st.amp * ss, neck: m.head + 0.03 * Math.sin(t * 0.9) };
  const bob = (a: number, s: number): number => -7 * a * Math.abs(s);
  const half = (STAGE.x1 - STAGE.x0) / 2;
  const curtainW = half * (1 - m.curtain) + 30;
  const opening: Vec2[] = [[STAGE.x0, STAGE.y1]];
  for (let i = 0; i <= 24; i++) { const a = Math.PI + (i / 24) * Math.PI; opening.push([600 + Math.cos(a) * half, STAGE.y0 + 70 + Math.sin(a) * 70]); }
  opening.push([STAGE.x1, STAGE.y1]);
  const curtain = (left: boolean): Drawing => {
    const x0 = left ? STAGE.x0 - 20 : STAGE.x1 + 20 - curtainW, w = curtainW, folds = Math.max(3, Math.round(w / 38));
    const pts: Vec2[] = left ? [[x0, STAGE.y0 - 10], [x0 + w, STAGE.y0 - 10]] : [[x0, STAGE.y0 - 10], [x0 + w, STAGE.y0 - 10]];
    // the hem swings a little, and is caught up toward the outside edge
    const hem = (u: number): number => STAGE.y1 - (left ? u : 1 - u) * 40 * (1 - m.curtain) + 3 * Math.sin(t * 2 + u * 6);
    for (let i = 0; i <= 16; i++) { const u = 1 - i / 16; pts.push([x0 + w * u, hem(u)]); }
    return [
      d.polygon(pts, { fill: "#8c1d2c" }),
      d.clip(pts, [Array.from({ length: folds }, (_, i) => d.rect(x0 + (i + 0.55) * (w / folds), STAGE.y0 - 20, w / folds / 3.2, 700, { fill: "#661321" }))]),
      d.rect(x0, STAGE.y0 - 10, w, 6, { fill: "#d6a84a" }),
    ];
  };
  return [
    d.background("#1a0d12"),
    // the stage, clipped to the proscenium opening
    d.clip(opening, [
      d.rect(STAGE.x0, STAGE.y0, STAGE.x1 - STAGE.x0, STAGE.y1 - STAGE.y0, { fill: SKY(d) }),
      d.group({ translate: [par(-0.01), 0] }, [d.line(m.moon[0], STAGE.y0, m.moon[0], m.moon[1] - 40, { stroke: "#2a1d24", strokeWidth: 1.5 }), d.circle(m.moon[0], m.moon[1], 60, { fill: "rgba(255,236,190,0.16)" }), d.circle(m.moon[0], m.moon[1], 40, { fill: "#fbefcd" })]),
      d.group({ translate: [par(-0.015), 0] }, [d.use(d.symbol({ key: "hills", width: 1200, height: 800 }, () => [hills(d, 520, 70, 0.006, 1.3, "#6b3552"), hills(d, 570, 55, 0.009, 4.1, "#3d1f33")]), 0, 0)]),
      d.group({ translate: [par(-0.03), 0] }, [
        d.use(d.symbol({ key: "trees", width: 1200, height: 800 }, () => [filigreeTree(d, 230, STAGE.floor + 4, 520, 3), filigreeTree(d, 1000, STAGE.floor + 4, 600, 11), filigreeTree(d, 610, STAGE.floor + 4, 260, 19)]), 0, 0),
        d.rect(STAGE.x0 - 40, STAGE.floor, STAGE.x1 - STAGE.x0 + 80, 80, { fill: "#140a10" }),
      ]),
      // the puppets on their rods
      d.line(st.x, STAGE.floor - 120 + bob(st.amp, ss), st.x + 6, STAGE.y1 + 4, { stroke: "#20151a", strokeWidth: 3 }),
      puppet(d, "stag", STAG, stagPose, STAG_FEET, [st.x, STAGE.floor + bob(st.amp, ss)], st.facing === 1 ? -1 : 1, 0),
      d.line(g.x, STAGE.floor - 150 + bob(g.amp, gs), g.x - 6, STAGE.y1 + 4, { stroke: "#20151a", strokeWidth: 3 }),
      puppet(d, "girl", GIRL, girlPose, GIRL_FEET, [g.x, STAGE.floor + bob(g.amp, gs)], g.facing, 0.05 * g.amp * g.facing),
      d.group({ translate: [par(-0.05), 0] }, [d.use(d.symbol({ key: "grass", width: 1200, height: 800 }, () => grassFringe(d, STAGE.x0 - 40, STAGE.x1 + 40, STAGE.floor + 18, 5)), 0, 0)]),
      curtain(true), curtain(false),
    ]),
    d.use(d.symbol({ key: "frame", width: 1200, height: 800 }, () => proscenium(d, opening)), 0, 0),
  ];
}

// The footlights, the red-paper proscenium around the opening, and the hint line: none of it moves.
function proscenium(d: DrawTools, opening: readonly Vec2[]): Drawing {
  return [
    // footlights
    Array.from({ length: 9 }, (_, i) => { const x = STAGE.x0 + 50 + i * ((STAGE.x1 - STAGE.x0 - 100) / 8); return [d.circle(x, STAGE.y1 + 4, 26, { fill: d.radialGradient(x, STAGE.y1 + 4, 26, [[0, "rgba(255,214,140,0.55)"], [1, "rgba(255,214,140,0)"]]) }), d.ellipse(x, STAGE.y1 + 6, 9, 5, { fill: "#f3d088" })]; }),
    // the proscenium: red paper with gilt edging, scallops along the arch, a medallion at the top
    d.path([
      ["M", 0, 0], ["L", 1200, 0], ["L", 1200, 800], ["L", 0, 800], ["Z"],
      // the opening, the other way round, so it is cut out of the frame
      ...opening.slice().reverse().map((p, i): ["M" | "L", number, number] => [i === 0 ? "M" : "L", p[0], p[1]]), ["Z"],
    ], { fill: "#6d1a26" }),
    d.curve(opening.slice(1, -1), false, { stroke: "#d6a84a", strokeWidth: 5 }),
    d.line(STAGE.x0, opening[1]![1], STAGE.x0, STAGE.y1, { stroke: "#d6a84a", strokeWidth: 5 }), d.line(STAGE.x1, opening[1]![1], STAGE.x1, STAGE.y1, { stroke: "#d6a84a", strokeWidth: 5 }),
    opening.slice(1, -1).filter((_, i) => i % 2 === 0).map((p) => d.circle(p[0], p[1] - 9, 6, { fill: "#d6a84a" })),
    d.rect(STAGE.x0 - 30, STAGE.y1, STAGE.x1 - STAGE.x0 + 60, 14, { fill: "#d6a84a" }),
    d.circle(600, STAGE.y0 - 34, 26, { fill: "#d6a84a" }), d.circle(600, STAGE.y0 - 34, 18, { fill: "#6d1a26" }), d.circle(600, STAGE.y0 - 34, 8, { fill: "#d6a84a" }),
    [-1, 1].map((s) => d.curve([[600 + s * 30, STAGE.y0 - 34], [600 + s * 70, STAGE.y0 - 56], [600 + s * 120, STAGE.y0 - 40], [600 + s * 150, STAGE.y0 - 58]], false, { stroke: "#d6a84a", strokeWidth: 4, strokeLinecap: "round" })),
    d.text("drag the puppets · drag the moon · click the stage to draw the curtains", { x: 600, y: 770 }, { fontSize: 15, fontFamily: "Georgia, serif", fontStyle: "italic", fill: "#d6a84a", align: "center", valign: "middle" }),
  ];
}
