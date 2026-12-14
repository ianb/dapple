// Three mid-century robots fight over one drafting board: coral paints a sun, teal leaps in and paints a
// house over it, the little green one dives from above and scribbles over both, and coral yanks the
// sheet away, flinging everyone off. Printed inks on cream stock, off-register, with screen-print grit.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, Msg, RootDrawing, Style, DrawTools } from "@ianb/dapple";
import { twoBone } from "@ianb/dapple/geometry";
import { type PoseEase, type PoseMove, poseTrack } from "@ianb/dapple/motion";

export const accepts = { time: "request" } as const satisfies AcceptsDecl;

export const size = { width: 1600, height: 900 };
// The timeline below is in frames of an 8-second loop (192 at 24 fps, drawn on twos). From the green
// robot's scribble on (frame 108), the loop plays at two-thirds speed, so the scene runs 9.75 s.
export const LOOP = 192;
const SLOW_FROM = 108, SLOW = 1.5;
const SHOWN = SLOW_FROM + (LOOP - SLOW_FROM) * SLOW;
/** frame counts drawings at 24 a second, whatever the page's tick rate */
export interface Model { readonly frame: number; readonly next: number }
export function init(): Model {
  return { frame: 0, next: 1 };
}
export function wake(model: DeepReadonly<Model>): Wake {
  return { at: model.next };
}

export function update(_model: DeepReadonly<Model>, msg: Msg<typeof accepts>): Model {
  // Tick 1 establishes the run's rate. Match draw's floor even at floating-point boundaries.
  const rate = Math.round(msg.tick / msg.t);
  const frame = Math.floor(msg.t * 24);
  const boundary = (Math.floor(frame / 2) + 1) * 2;
  let next = Math.max(msg.tick + 1, Math.ceil(boundary * rate / 24));
  if (Math.floor(next / rate * 24) < boundary) next++;
  return { frame, next };
}

type P = readonly [number, number];
const C = {
  cream: "#efe4cc",
  paper: "#f8f2e2",
  teal: "#2f7f7a",
  tealDk: "#235f5b",
  mustard: "#d9a23a",
  coral: "#e0603f",
  olive: "#8a8f4a",
  oliveDk: "#6d7239",
  char: "#2b2722",
  sky: "#9cc3c0",
  wood: "#a8673a",
  blue: "#3d5f8f",
  red: "#d2412c",
  pink: "#eab3a0",
};
const LINE: Style = { stroke: C.char, strokeWidth: 2.6, brush: { preset: "ink", thinning: 0.35 }, strokeLinejoin: "round", strokeLinecap: "round" };
const THIN: Style = { ...LINE, strokeWidth: 1.8 };
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const smooth = (k: number): number => k * k * (3 - 2 * k);
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const scl = (a: P, k: number): P => [a[0] * k, a[1] * k];
const mixP = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
const len = (a: P): number => Math.hypot(a[0], a[1]);
const off = (pts: readonly P[], d: P): P[] => pts.map((p) => add(p, d));
const ell = (c: P, rx: number, ry = rx, n = 40): P[] => Array.from({ length: n }, (_, i): P => [c[0] + rx * Math.cos((i / n) * TAU), c[1] + ry * Math.sin((i / n) * TAU)]);
const rot = (p: P, a: number): P => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];

const MIS: P = [6, -4];
function plate(d: DrawTools, pts: readonly P[], fill: string, line: Style | null = LINE, mis: P = MIS): Drawing {
  return [d.polygon(off(pts, mis), { fill }), line ? d.polygon(pts, line) : []];
}

// ================= timing: hold, then snap with anticipation and overshoot =================
// Over s in 0..1: pull back a little, whip past the target, settle.
function snapCurve(s: number): number {
  if (s < 0.28) return -0.16 * Math.sin((s / 0.28) * (Math.PI / 2));
  const x = (s - 0.28) / 0.72;
  return -0.16 + 1.16 * (1 - Math.exp(-6 * x) * Math.cos(8.5 * x));
}
interface Pose { x: number; y: number; lean: number; bend: number; stretch: number; tilt: number; lookX: number; lookY: number; eye: number }
/** A move that arrives at frame `at` after `over` frames (default 6), snapping unless told to ease smoothly. */
const key = (at: number, to: Partial<Pose>, over = 6, smoothly = false): PoseMove<Pose, PoseEase> => ({ at: at - over, over, to, ease: smoothly ? "smooth" : snapCurve });

// ================= the line-of-action rig =================
// A body is a spine from hip along `lean` (radians from straight up), bowed by
// `bend`, stretched by `stretch` with its width squashed to keep its area.
interface Rig { at: (s: number) => P; tan: (s: number) => P; nrm: (s: number) => P; outline: P[]; top: P; angle: number; w: number }
function rig(p: Pose, length: number, width: number, profile: (s: number) => number): Rig {
  const L = length * p.stretch, w = width / Math.sqrt(p.stretch);
  const d: P = [Math.sin(p.lean), -Math.cos(p.lean)], n: P = [-d[1], d[0]];
  const h: P = [p.x, p.y], e = add(h, scl(d, L)), c = add(mixP(h, e, 0.5), scl(n, p.bend * L));
  const at = (s: number): P => add(add(scl(h, (1 - s) * (1 - s)), scl(c, 2 * s * (1 - s))), scl(e, s * s));
  const tan = (s: number): P => {
    const t = add(scl(sub(c, h), 2 * (1 - s)), scl(sub(e, c), 2 * s)), l = len(t) || 1;
    return [t[0] / l, t[1] / l];
  };
  const nrm = (s: number): P => { const t = tan(s); return [-t[1], t[0]]; };
  const N = 24, left: P[] = [], right: P[] = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, q = at(s), m = nrm(s), ww = w * profile(s);
    left.push(add(q, scl(m, ww)));
    right.push(add(q, scl(m, -ww)));
  }
  const t1 = tan(1);
  return { at, tan, nrm, outline: [...left, ...right.reverse()], top: e, angle: Math.atan2(t1[0], -t1[1]), w };
}
// Place local-frame points (y up the spine, x across it) at the top of the spine.
const onTop = (r: Rig, tilt: number, pts: readonly P[]): P[] => pts.map((q) => add(r.top, rot(q, r.angle + tilt)));

// A noodle limb, bowed.
function noodle(d: DrawTools, a: P, b: P, bow: number, color: string, w = 4.5): Drawing {
  const m = add(mixP(a, b, 0.5), scl([-(b[1] - a[1]), b[0] - a[0]], bow / (len(sub(b, a)) || 1)));
  return [d.curve([a, m, b], false, { stroke: C.char, strokeWidth: w + 4.5, strokeLinecap: "round" }), d.curve([a, m, b], false, { stroke: color, strokeWidth: w, strokeLinecap: "round" })];
}
// A limb through its joints, drawn as one smooth noodle.
function limb(d: DrawTools, pts: readonly P[], color: string, w = 4.5): Drawing {
  return [d.curve(pts, false, { stroke: C.char, strokeWidth: w + 4.5, strokeLinecap: "round" }), d.curve(pts, false, { stroke: color, strokeWidth: w, strokeLinecap: "round" })];
}
function hand(d: DrawTools, p: P, r = 18): Drawing {
  return d.circle(p[0], p[1], r, { fill: C.cream, stroke: C.char, strokeWidth: 2.4 });
}
function brushAt(d: DrawTools, h: P, tip: P, paint: string): Drawing {
  const delta = sub(tip, h), L = len(delta) || 1, n: P = [-delta[1] / L, delta[0] / L], neck = add(h, scl(delta, 0.7));
  return [
    d.line(h[0], h[1], neck[0], neck[1], { stroke: C.char, strokeWidth: 15, strokeLinecap: "round" }),
    d.line(h[0], h[1], neck[0], neck[1], { stroke: C.wood, strokeWidth: 10, strokeLinecap: "round" }),
    d.polygon([add(neck, scl(n, 11)), tip, add(neck, scl(n, -11))], { fill: paint, stroke: C.char, strokeWidth: 1.6 }),
  ];
}
// Dry-brush speed streaks from where a thing was to where it is.
function smear(d: DrawTools, from: P, to: P, color: string, width = 26): Drawing {
  const delta = sub(to, from), L = len(delta);
  if (L < 40) return [];
  const n: P = [-delta[1] / L, delta[0] / L];
  return [-1, -0.4, 0.3, 1].map((o, i) =>
    d.line(...add(from, scl(n, o * width * 0.5)), ...add(mixP(from, to, 0.85 - i * 0.05), scl(n, o * width * 0.5)), { stroke: color, strokeWidth: 5 - Math.abs(o) * 2, brush: { preset: "chalk" }, strokeLinecap: "round" }),
  );
}
function eyes(d: DrawTools, c: P, angle: number, look: P, r: number, open: number): Drawing {
  return [-1, 1].map((s) => {
    const e = add(c, rot([s * r * 2.2, 0], angle));
    return [d.ellipse(e[0], e[1], r * (open > 1 ? 1.2 : 1), r * open, { fill: C.paper, stroke: C.char, strokeWidth: 2 }), d.circle(e[0] + look[0] * r * 0.45, e[1] + look[1] * r * 0.45 * open, r * 0.5, { fill: C.char })];
  });
}
function burst(d: DrawTools, c: P, mark: string, radius: number, color = C.mustard): Drawing {
  const pts = Array.from({ length: 24 }, (_, i): P => {
    const r = (i % 2 ? 0.5 : 1) * radius;
    return [c[0] + r * Math.cos((i / 24) * TAU + 0.2), c[1] + r * Math.sin((i / 24) * TAU + 0.2)];
  });
  return [plate(d, pts, color, THIN, [3, -2]), mark ? d.text(mark, { x: c[0], y: c[1] + 1 }, { fontSize: radius * 0.9, fill: C.char, align: "center", valign: "middle", fontWeight: "bold" }) : []];
}

const HEAD: readonly P[] = [[-62, 12], [62, 12], [56, -100], [-56, -100]];

// ================= the board and the marks =================
const PAPER: { fl: P; fr: P; br: P; bl: P } = { fl: [470, 700], fr: [1140, 646], br: [1062, 420], bl: [560, 454] };
function uv(u: number, w: number): P {
  return mixP(mixP(PAPER.bl, PAPER.br, u), mixP(PAPER.fl, PAPER.fr, u), w);
}
const mapAll = (pts: readonly P[]): P[] => pts.map(([u, w]) => uv(u, w));
interface Mark { dabs: P[]; draw: (d: DrawTools) => Drawing }
const SUN: Mark = {
  dabs: [[0.3, 0.35], [0.44, 0.7], [0.5, 0.3], [0.34, 0.62], [0.42, 0.45]],
  draw: (d) => [
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * TAU, c: P = [0.4, 0.5];
      return d.polygon(mapAll([[c[0] + 0.1 * Math.cos(a - 0.13), c[1] + 0.25 * Math.sin(a - 0.13)], [c[0] + 0.19 * Math.cos(a), c[1] + 0.47 * Math.sin(a)], [c[0] + 0.1 * Math.cos(a + 0.13), c[1] + 0.25 * Math.sin(a + 0.13)]]), { fill: C.mustard });
    }),
    d.polygon(mapAll(ell([0.4, 0.5], 0.1, 0.25)), { fill: C.red }),
    d.curve(mapAll(ell([0.4, 0.5], 0.085, 0.21, 9)), true, { stroke: "#b8321f", strokeWidth: 12, brush: { preset: "gouache" } }),
  ],
};
const HOUSE: Mark = {
  dabs: [[0.53, 0.8], [0.78, 0.55], [0.58, 0.3], [0.76, 0.85], [0.66, 0.15], [0.64, 0.7]],
  draw: (d) => [
    d.polygon(mapAll([[0.48, 0.45], [0.82, 0.45], [0.82, 0.92], [0.48, 0.92]]), { fill: C.blue }),
    d.polygon(mapAll([[0.43, 0.48], [0.65, 0.06], [0.87, 0.48]]), { fill: C.teal }),
    d.polygon(mapAll([[0.6, 0.65], [0.68, 0.65], [0.68, 0.92], [0.6, 0.92]]), { fill: C.mustard }),
    d.curve(mapAll([[0.46, 0.47], [0.65, 0.1], [0.84, 0.47]]), false, { stroke: "#1f5552", strokeWidth: 12, brush: { preset: "gouache" } }),
    d.curve(mapAll([[0.5, 0.6], [0.66, 0.58], [0.8, 0.62]]), false, { stroke: "#2c4a73", strokeWidth: 10, brush: { preset: "gouache" } }),
  ],
};
const SCRIB: P[] = Array.from({ length: 46 }, (_, i): P => {
  const a = i * 1.25, r = 0.6 + 0.4 * Math.sin(i * 0.37);
  return [0.2 + 0.55 * (i / 46) + 0.09 * r * Math.cos(a) + 0.04 * Math.sin(i * 2.9), 0.5 + 0.36 * r * Math.sin(a) + 0.05 * Math.cos(i * 3.7)];
});
const SCRIBBLE: Mark = {
  dabs: SCRIB.filter((_, i) => i % 2 === 0),
  draw: (d) => d.curve(mapAll(SCRIB), false, { stroke: "#4d5222", strokeWidth: 9, brush: { preset: "ink", thinning: 0.6 } }),
};

// Painting schedule: [mark, first frame, frames per dab].
const PAINT: { mark: Mark; start: number; per: number; paint: string }[] = [
  { mark: SUN, start: 4, per: 6, paint: C.red },
  { mark: HOUSE, start: 64, per: 4, paint: C.blue },
  { mark: SCRIBBLE, start: 108, per: 2, paint: "#4d5222" },
];
function dabIndex(i: number, f: number): number {
  const p = PAINT[i]!;
  return Math.floor((f - p.start) / p.per);
}
function painting(i: number, f: number): boolean {
  const d = dabIndex(i, f);
  return d >= 0 && d < PAINT[i]!.mark.dabs.length;
}
function tipAt(i: number, f: number): P {
  const p = PAINT[i]!, d = clamp(dabIndex(i, f), 0, p.mark.dabs.length - 1);
  return uv(...p.mark.dabs[d]!);
}
const SHEET_GONE = 164;
function reveal(i: number, f: number): number {
  if (f >= SHEET_GONE) return 0;
  const p = PAINT[i]!;
  return clamp((dabIndex(i, f) + 1) / p.mark.dabs.length);
}
function drawMark(d: DrawTools, i: number, r: number): Drawing {
  if (r <= 0) return [];
  if (r >= 1) return PAINT[i]!.mark.draw(d);
  // reveal in a blob around the dabs reached so far
  const dabs = PAINT[i]!.mark.dabs.slice(0, Math.ceil(r * PAINT[i]!.mark.dabs.length));
  return d.clip(dabs.map((dab) => mapAll(ell(dab, 0.13, 0.32, 14))), PAINT[i]!.mark.draw(d));
}

// Paint flecks thrown off each dab; they stay until the sheet goes.
function splats(d: DrawTools, f: number): Drawing {
  if (f >= SHEET_GONE) return [];
  return PAINT.map((p, i) => p.mark.dabs.slice(0, Math.max(0, Math.min(p.mark.dabs.length, dabIndex(i, f) + 1))).map((dab, j) => {
    return [0, 1, 2].map((q) => {
      const a = (j * 2.4 + q * 2.1 + i) % TAU, dist = 0.16 + ((j * 7 + q * 3) % 5) * 0.03;
      const c = uv(dab[0] + Math.cos(a) * dist * 0.4, dab[1] + Math.sin(a) * dist);
      const radius = 5 + ((j + q * 2) % 3) * 3;
      return d.polygon(Array.from({ length: 10 }, (_, k): P => [c[0] + Math.cos((k / 10) * TAU + a) * radius * (k % 2 ? 0.45 : 1.3), c[1] + Math.sin((k / 10) * TAU + a) * radius * (k % 2 ? 0.45 : 0.8)]), { fill: p.paint });
    });
  }));
}
function table(d: DrawTools): Drawing {
  const top: P[] = [[420, 722], [1182, 664], [1092, 398], [518, 432]];
  return [
    d.polygon([[470, 740], [380, 880], [398, 880], [494, 740]], { fill: C.char }),
    d.polygon([[1140, 684], [1250, 880], [1232, 880], [1116, 684]], { fill: C.char }),
    d.polygon([[760, 720], [740, 860], [754, 860], [778, 720]], { fill: C.char }),
    [[389, 882], [1241, 882], [747, 862]].map(([x, y]) => d.circle(x!, y!, 8, { fill: C.mustard, stroke: C.char, strokeWidth: 2 })),
    plate(d, [[420, 722], [1182, 664], [1182, 688], [420, 746]], C.wood),
    plate(d, top, C.wood),
  ];
}
function sheet(d: DrawTools, f: number): Drawing {
  const quad = [PAPER.fl, PAPER.fr, PAPER.br, PAPER.bl];
  return [d.polygon(quad, { fill: C.paper }), [0, 1, 2].map((i) => drawMark(d, i, reveal(i, f))), splats(d, f), d.polygon(quad, THIN)];
}
// The yanked sheet: whips left and up off the frame.
function flyingSheet(d: DrawTools, f: number): Drawing {
  if (f < SHEET_GONE || f > SHEET_GONE + 14) return [];
  const k = (f - SHEET_GONE) / 14, c: P = [lerp(800, -300, k * k * 0.6 + k * 0.4), lerp(560, 120, k) - Math.sin(k * Math.PI) * 120];
  return [
    smear(d, [880 + k * 200, 560], c, C.char, 160),
    d.group({ translate: c }, d.group({ rotate: (-k * 3.5) * (180 / Math.PI) }, d.group({ scale: [lerp(1, 0.5, k), lerp(0.7, 1.1, k)] }, d.group({ translate: [-800, -560] }, [
      d.polygon([PAPER.fl, PAPER.fr, PAPER.br, PAPER.bl], { fill: C.paper }),
      PAINT.map((p) => p.mark.draw(d)),
      d.polygon([PAPER.fl, PAPER.fr, PAPER.br, PAPER.bl], THIN),
    ])))),
  ];
}

// ================= the robots =================
const BASE: Pose = { x: 0, y: 0, lean: 0, bend: 0, stretch: 1, tilt: 0, lookX: 0.6, lookY: 0.3, eye: 1 };

// Coral: tall box in the foreground left, lunging along one C-curve.
const K = 1.7, HK = 1.35;
const CORAL: Pose = { ...BASE, x: 390, y: 770, lean: 0.4, bend: 0.22, stretch: 1.06 };
const CORAL_KEYS = [
  key(40, { lean: -0.12, bend: -0.18, stretch: 1.12, lookX: 0.5, lookY: -0.2 }, 8),
  key(54, { lean: -0.42, bend: -0.3, stretch: 0.82, tilt: -0.3, eye: 1.5, lookX: 1, lookY: 0 }, 4),
  key(80, { lean: 0.15, bend: 0.32, stretch: 0.88, tilt: 0.25, eye: 0.6, lookX: 0.8, lookY: 0.5 }, 10),
  key(98, { lean: -0.25, bend: -0.25, stretch: 0.95, tilt: -0.2, eye: 0.7, lookX: 1, lookY: 0.3 }, 4),
  key(108, { lean: 0.12, bend: 0.3, stretch: 0.84, tilt: 0.35, eye: 0.55, lookX: 1, lookY: 0.6 }, 4),
  key(118, { lean: -0.3, bend: -0.2, stretch: 1.22, tilt: -0.1, eye: 1.3, lookX: 0.8, lookY: 0.1 }, 6),
  key(150, { lean: 0.8, bend: 0.35, stretch: 1.12, eye: 1, lookX: 1, lookY: 0.4 }, 6),
  key(158, { lean: 0.6, bend: 0.25, stretch: 0.74, eye: 0.45 }, 4),
  key(164, { lean: -0.5, bend: -0.45, stretch: 1.3, tilt: -0.3, eye: 1, lookX: -1, lookY: -0.4 }, 4),
  key(176, { lean: -0.44, bend: -0.4, stretch: 1.24 }, 8, true),
  key(190, { lean: 0.4, bend: 0.22, stretch: 1.06, tilt: 0, eye: 1, lookX: 0.6, lookY: 0.3 }, 12),
];
function coral(d: DrawTools, f: number): Drawing {
  const p = poseTrack(CORAL, CORAL_KEYS, f), r = rig(p, 200 * K, 66 * K, (s) => 0.82 + 0.18 * (1 - s));
  const shoulder = r.at(0.86), chest = r.at(0.52), m = r.nrm(0.86);
  const paintTip = painting(0, f) ? tipAt(0, f) : null;
  const yank = f >= 146 && f < 178;
  let handR: P;
  if (paintTip) handR = add(paintTip, [-96, -52]);
  else if (yank) handR = f < 156 ? uv(0.02, 0.98) : f < 164 ? add(uv(0.02, 0.98), [-30, 10]) : add(shoulder, [-150, -60]);
  else handR = add(shoulder, rot([110, 100], p.lean * 0.3));
  const handL = add(r.at(0.3), rot([-70, 40], p.lean * 0.5));
  const head = onTop(r, p.tilt, HEAD.map((q) => scl(q, K * HK)));
  const hc = onTop(r, p.tilt, [[0, -54 * K * HK]])[0]!;
  const ant = onTop(r, p.tilt, [[4, -100 * K * HK], [10, -150 * K * HK]]);
  const ha = r.angle + p.tilt;
  const grit = f >= 150 && f < 164;
  const mouth = grit ? [d.polygon(onTop(r, p.tilt, [[-36, -54 * K * HK + 36], [36, -54 * K * HK + 36], [36, -54 * K * HK + 58], [-36, -54 * K * HK + 58]]), { fill: C.paper, stroke: C.char, strokeWidth: 3 }), [-18, 0, 18].map((x) => d.line(...onTop(r, p.tilt, [[x, -54 * K * HK + 36]])[0]!, ...onTop(r, p.tilt, [[x, -54 * K * HK + 58]])[0]!, THIN))]
    : p.eye > 1.2 ? d.ellipse(...add(hc, rot([0, 50], ha)), 14, 18, { fill: C.char })
    : paintTip || f >= 164 ? d.polygon(onTop(r, p.tilt, Array.from({ length: 12 }, (_, i): P => [Math.cos((i / 11) * Math.PI) * 40, -54 * K * HK + 40 + Math.sin((i / 11) * Math.PI) * 34])), { fill: C.char })
    : p.eye < 0.8 ? d.curve([add(hc, rot([-20, 40], ha)), add(hc, rot([0, 32], ha)), add(hc, rot([20, 40], ha))], false, THIN)
    : d.line(...add(hc, rot([-18, 34], ha)), ...add(hc, rot([18, 34], ha)), THIN);
  const prev = painting(0, f - 2) ? add(tipAt(0, f - 2), [-96, -52]) : null;
  const legs: P[] = [[p.x - 80, 940], [p.x + 110, 940]];
  return [
    // the feet stand below the frame
    legs.map((ft, i) => noodle(d, add([p.x, p.y], [i ? 24 : -24, 0]), ft, i ? 18 : -18, C.char, 4)),
    noodle(d, r.at(0.82), handL, 30, C.coral),
    hand(d, handL),
    plate(d, r.outline, C.coral),
    d.circle(chest[0], chest[1], 32 / Math.sqrt(p.stretch), { fill: C.cream, stroke: C.char, strokeWidth: 2.4 }),
    d.line(...ant[0]!, ...ant[1]!, LINE),
    d.circle(ant[1]![0], ant[1]![1], 12, { fill: C.mustard, stroke: C.char, strokeWidth: 2 }),
    plate(d, head, C.pink),
    eyes(d, add(hc, rot([0, -14], ha)), ha, [p.lookX, p.lookY], 21, p.eye),
    mouth,
    prev && paintTip ? smear(d, prev, handR, C.red) : [],
    noodle(d, add(shoulder, scl(m, r.w * 0.6)), handR, -40, C.coral),
    paintTip ? brushAt(d, handR, paintTip, C.red) : [],
    hand(d, handR, 21),
    f >= 52 && f < 72 ? burst(d, add(hc, [-40, -120]), "!", f < 54 ? 30 : 44) : [],
    paintTip && dabIndex(0, f) !== dabIndex(0, f - 2) ? burst(d, paintTip, "", 22, C.red) : [],
  ];
}

// Teal: round one-eyed bot that leaps in from the right.
const TEAL_IN = 48, TEAL_LAND = 58;
const TEAL: Pose = { ...BASE, x: 1220, y: 712, lookX: -1, lookY: 0.2 };
const TEAL_KEYS = [
  key(TEAL_LAND + 2, { stretch: 0.68 }, 2),
  key(TEAL_LAND + 7, { stretch: 1.06, lean: -0.3, bend: -0.18 }, 5),
  key(100, { lean: 0.35, bend: 0.3, stretch: 0.8, tilt: 0.3, eye: 1.5, lookX: -0.6, lookY: -1 }, 4),
  key(126, { lean: 0.1, bend: 0.1, stretch: 0.95, tilt: 0.15, eye: 1.1, lookX: -1, lookY: -0.3 }, 10),
];
function tealPos(f: number): { p: Pose; air: number } {
  let p = poseTrack(TEAL, TEAL_KEYS, f);
  if (f < TEAL_IN) return { p: { ...p, x: 1900 }, air: 1 };
  if (f < TEAL_LAND) {
    const k = (f - TEAL_IN) / (TEAL_LAND - TEAL_IN);
    p = { ...p, x: lerp(1900, 1220, k), y: lerp(560, 712, k) - Math.sin(k * Math.PI) * 300, lean: lerp(-1.1, -0.3, k), bend: -0.25, stretch: 1.45, tilt: -0.4 };
    return { p, air: 1 };
  }
  if (f >= SHEET_GONE) {
    const k = clamp((f - SHEET_GONE) / 14);
    p = { ...p, x: lerp(1220, 1950, k * k), y: 712 - Math.sin(k * Math.PI * 0.8) * 260, lean: p.lean + k * 7, stretch: 1.25, eye: 1.6 };
    return { p, air: 1 };
  }
  if (painting(1, f)) {
    const d = dabIndex(1, f);
    p = { ...p, lean: d % 2 ? -0.42 : 0.18, bend: d % 2 ? -0.28 : 0.22, tilt: d % 2 ? -0.2 : 0.2, lookX: -1, lookY: 0 };
  }
  return { p, air: 0 };
}
function teal(d: DrawTools, f: number): Drawing {
  const { p, air } = tealPos(f);
  if (p.x > 1800) return [];
  const profile = (s: number): number => Math.pow(Math.sin(Math.PI * (0.06 + 0.9 * s)), 0.7);
  const r = rig(p, 210, 104, profile);
  // the hips sit on the body's lower curve, so the legs follow it as it leans and swings
  const HIP = 0.16, hipW = r.w * profile(HIP) * 0.55;
  const hips: P[] = [-1, 1].map((sg) => add(r.at(HIP), scl(r.nrm(HIP), sg * hipW)));
  const paintTip = painting(1, f) && !air ? tipAt(1, f) : null;
  const handR: P = paintTip ? add(paintTip, [100, -58]) : add(r.at(0.75), rot([-120, air ? -60 : 30], p.lean));
  const handL = add(r.at(0.6), rot([120, air ? -80 : 50], p.lean));
  const dome = onTop(r, p.tilt, ell([0, 0], 66, 52).filter((q) => q[1] <= 1));
  const band = onTop(r, p.tilt, [[-70, 18], [70, 18], [62, -14], [-62, -14]]);
  const eyeC = onTop(r, p.tilt, [[0, -14]])[0]!;
  const ant = onTop(r, p.tilt, [[0, -50], [0, -84]]);
  const feet: P[] = air ? [add([p.x, p.y], rot([-40, 90], p.lean)), add([p.x, p.y], rot([40, 100], p.lean))] : [[p.x - 60, 862], [p.x + 60, 862]];
  const belly = add(r.at(0.4), [0, 0]);
  const prevPaint = painting(1, f - 2) ? add(tipAt(1, f - 2), [100, -58]) : null;
  const prevBody = tealPos(f - 2).p;
  return [
    air && f < TEAL_LAND ? smear(d, [prevBody.x + 60, prevBody.y - 100], [p.x + 40, p.y - 100], C.tealDk, 160) : [],
    air && f >= SHEET_GONE ? smear(d, [prevBody.x - 60, prevBody.y - 100], [p.x, p.y - 100], C.tealDk, 160) : [],
    feet.map((ft, i) => {
      // each leg keeps its own hip; the knee bends toward the board (screen left) in the body's own turn
      const { joint, end } = twoBone(hips[i]!, ft, { upper: 110, lower: 110, bend: 1 });
      return [limb(d, [hips[i]!, joint, end], C.char, 4), d.ellipse(end[0], end[1] + 4, 30, 9, { fill: C.char })];
    }),
    noodle(d, r.at(0.62), handL, 30, C.teal),
    hand(d, handL),
    plate(d, r.outline, C.teal),
    plate(d, ell(belly, 50 / Math.sqrt(p.stretch), 38 * p.stretch), C.sky, THIN, [4, -3]),
    plate(d, dome, C.mustard),
    d.polygon(band, { fill: C.tealDk, stroke: C.char, strokeWidth: 2.4 }),
    d.line(...ant[0]!, ...ant[1]!, LINE),
    d.polygon(onTop(r, p.tilt, [[-14, -82], [14, -82], [0, -104]]), { fill: C.coral, stroke: C.char, strokeWidth: 2 }),
    d.ellipse(eyeC[0], eyeC[1], 32, 32 * p.eye, { fill: C.paper, stroke: C.char, strokeWidth: 2.6 }),
    d.circle(eyeC[0] + p.lookX * 14, eyeC[1] + p.lookY * 14 * p.eye, 14, { fill: C.char }),
    paintTip || air ? d.polygon(onTop(r, p.tilt, Array.from({ length: 12 }, (_, i): P => [Math.cos((i / 11) * Math.PI) * 24, 34 + Math.sin((i / 11) * Math.PI) * (air ? 26 : 18)])), { fill: C.char })
      : d.curve(onTop(r, p.tilt, [[-18, 40], [0, p.eye > 1.2 ? 36 : 46], [18, 40]]), false, LINE),
    prevPaint && paintTip ? smear(d, prevPaint, handR, C.blue) : [],
    noodle(d, r.at(0.72), handR, -40, C.teal),
    paintTip ? brushAt(d, handR, paintTip, C.blue) : [],
    hand(d, handR, 21),
    f >= 98 && f < 118 ? burst(d, add(eyeC, [70, -120]), "!", f < 100 ? 30 : 44) : [],
    paintTip && dabIndex(1, f) !== dabIndex(1, f - 2) ? burst(d, paintTip, "", 26, C.blue) : [],
  ];
}

// Mustard: small box that dives in from above onto the back of the board.
const M_IN = 92, M_LAND = 102;
function mustardPose(f: number): { p: Pose; air: number } {
  const base: Pose = { ...BASE, x: 820, y: 452, lookX: 0, lookY: 1 };
  if (f < M_IN) return { p: { ...base, y: -400 }, air: 1 };
  if (f < M_LAND) {
    const k = (f - M_IN) / (M_LAND - M_IN);
    return { p: { ...base, x: lerp(980, 820, k), y: lerp(-150, 452, k * k), lean: Math.PI - 0.3, stretch: 1.6, eye: 1.4 }, air: 1 };
  }
  if (f >= SHEET_GONE) {
    const k = clamp((f - SHEET_GONE) / 12);
    return { p: { ...base, x: lerp(820, 600, k), y: lerp(452, -300, k), lean: -k * 9, stretch: 1.3, eye: 1.6, lookX: 0, lookY: 1 }, air: 1 };
  }
  // hangs upside down from the back edge, over the drawing
  const hang: Pose = { ...base, y: 436, lean: Math.PI, lookX: 0, lookY: -1 };
  if (f < M_LAND + 4) return { p: { ...hang, stretch: lerp(0.55, 1, smooth((f - M_LAND) / 4)) }, air: 0 };
  const d = painting(2, f) ? dabIndex(2, f) : 0;
  return { p: { ...hang, lean: Math.PI + (painting(2, f) ? (d % 2 ? 0.3 : -0.3) : 0), stretch: painting(2, f) ? (d % 2 ? 0.85 : 1.15) : 1 }, air: 0 };
}
function mustard(d: DrawTools, f: number): { back: Drawing; front: Drawing } {
  const { p, air } = mustardPose(f);
  if (p.y < -300) return { back: [], front: [] };
  const r = rig(p, 124, 70, () => 1);
  const c = r.at(0.55);
  const paintTip = painting(2, f) && !air ? tipAt(2, f) : null;
  const handR: P = paintTip ? add(paintTip, [24, -80]) : add(r.at(0.7), rot([80, air ? -80 : 40], p.lean));
  const handL: P = air ? add(r.at(0.7), rot([-80, -80], p.lean)) : [p.x - 110, 520];
  const ants = onTop(r, 0, [[-50, 0], [-74, -34], [50, 0], [74, -34]]);
  const prevPaint = painting(2, f - 2) ? add(tipAt(2, f - 2), [24, -80]) : null;
  const prevBody = mustardPose(f - 2).p;
  const body = [
    air ? smear(d, [prevBody.x, prevBody.y], [p.x, p.y], C.oliveDk, 120) : [],
    d.line(...ants[0]!, ...ants[1]!, LINE),
    d.line(...ants[2]!, ...ants[3]!, LINE),
    d.circle(ants[1]![0], ants[1]![1], 7, { fill: C.coral, stroke: C.char, strokeWidth: 2 }),
    d.circle(ants[3]![0], ants[3]![1], 7, { fill: C.coral, stroke: C.char, strokeWidth: 2 }),
    plate(d, r.outline, C.olive),
    eyes(d, c, r.angle, [p.lookX, p.lookY], 10, p.eye),
    d.polygon(onTop(r, 0, [[-12, 70], [12, 70], [0, 78]]), { fill: C.char }),
  ];
  const arms = [
    noodle(d, r.at(0.5), handL, 20, C.mustard),
    hand(d, handL, 15),
    prevPaint && paintTip ? smear(d, prevPaint, handR, C.char, 20) : [],
    noodle(d, r.at(0.5), handR, -26, C.mustard),
    paintTip ? brushAt(d, handR, paintTip, C.char) : [],
    hand(d, handR, 16),
  ];
  const legs = air ? [] : [-1, 1].map((sg) => noodle(d, add([p.x, p.y], [sg * 20, 0]), [p.x + sg * 46, p.y - 80], sg * 14, C.char, 4));
  return { back: legs, front: [body, arms] };
}

function room(d: DrawTools, f: number): Drawing {
  const hands = (f / LOOP) * TAU * 2;
  const cc: P = [1210, 300];
  return [
    d.background(C.cream),
    plate(d, [[60, 40], [700, 10], [740, 470], [100, 500]], C.sky, null),
    d.circle(1210, 300, 120, { fill: C.mustard }),
    d.polygon([[-200, 790], [1800, 730], [1800, 1100], [-200, 1100]], { fill: C.olive }),
    Array.from({ length: 11 }, (_, i) => d.line(i * 220 - 300, 1100, i * 170 + 100, 760, { stroke: C.oliveDk, strokeWidth: 3 })),
    d.line(-200, 790, 1800, 730, LINE),
    [[360, 330], [640, 300], [1020, 310]].map(([x, y], i) => d.group({ translate: [x!, y!] }, d.group({ rotate: (i * 1.1 - 0.5 + Math.sin(f * 0.3) * 0.02) * (180 / Math.PI) }, plate(d, [[-70, 0], [0, -28], [70, 0], [52, 9], [0, -7], [-52, 9]], [C.coral, C.teal, C.coral][i]!, THIN, [3, -2])))),
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * TAU, r0 = 40, r1 = i % 3 === 0 ? 82 : 62;
      return [d.line(cc[0] + r0 * Math.cos(a), cc[1] + r0 * Math.sin(a), cc[0] + r1 * Math.cos(a), cc[1] + r1 * Math.sin(a), LINE), d.circle(cc[0] + r1 * Math.cos(a), cc[1] + r1 * Math.sin(a), i % 3 === 0 ? 9 : 5, { fill: C.char })];
    }),
    plate(d, ell(cc, 38), C.paper),
    d.line(cc[0], cc[1], cc[0] + 34 * Math.sin(hands * 6), cc[1] - 34 * Math.cos(hands * 6), { ...LINE, strokeWidth: 3 }),
    d.line(cc[0], cc[1], cc[0] + 24 * Math.sin(hands), cc[1] - 24 * Math.cos(hands), { ...LINE, strokeWidth: 5 }),
  ];
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const g = Math.floor((model.frame % SHOWN) / 2) * 2;
  const f = g < SLOW_FROM ? g : Math.round(SLOW_FROM + (g - SLOW_FROM) / SLOW);
  const m = mustard(d, f);
  const hit = [58, 102, 164].find((h) => f >= h && f < h + 6);
  const shake: P = hit === undefined ? [0, 0] : [((f - hit) / 2) % 2 ? -12 : 12, ((f - hit) / 2) % 2 ? 6 : -8];
  return d.group({ effects: { paper: 0.55 } }, [
    d.group({ translate: add([800, 450], shake) }, d.group({ rotate: -12.60507149287811 }, d.group({ scale: 1.32 }, d.group({ translate: [-830, -560] }, [
      room(d, f),
      m.back,
      table(d),
      sheet(d, f),
      m.front,
      teal(d, f),
      coral(d, f),
      flyingSheet(d, f),
    ])))),
  ]);
}
