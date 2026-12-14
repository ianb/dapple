// The desk behind the manuscript. `progress` (0..1, set by the page from how
// far the reader has got) drives everything: the lamp gutters and turns green,
// the dark closes in, damp spreads, things move in the corners, angles that
// should not meet do, and at the very end something opens an eye.
//
// Nothing here moves the way a living thing should. The tentacles are slow and
// never stop; they swallow along their length, and now and then a muscle in
// them contracts and lets go. While you move they slow almost to nothing, and
// once you rest they go on, bending toward where you rest. The eye holds a
// gaze, then darts: sometimes to you, late, sometimes to nothing.
import type { DeepReadonly, Drawing, Msg, ParamsDecl, ParamValues, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";

export const params = {
  progress: { type: "number", min: 0, max: 1, default: 0, step: 0.001, panel: false },
  px: { type: "number", min: -2000, max: 4000, default: -999, panel: false },
  py: { type: "number", min: -2000, max: 4000, default: -999, panel: false },
  front: { type: "boolean", default: false, panel: false },
} as const satisfies ParamsDecl;
export const size = { width: 1600, height: 1000 };

type P = readonly [number, number];
const TAU = Math.PI * 2;
export interface Model {
  readonly frame: number;
  readonly clock: number;
  /** The tentacles' own time: slow while the pointer moves, full speed while it rests. */
  readonly creep: number;
  readonly speed: number;
  /** Seconds the pointer has rested. */
  readonly still: number;
  readonly pointer: P;
  readonly eyeAt: P;
  readonly eyeFrom: P;
  readonly eyeSince: number;
  readonly eyeNext: number;
  readonly pupil: number;
  readonly pupilFrom: number;
}

export function init(): Model {
  return { frame: 0, clock: 0, creep: 0, speed: 1, still: 0, pointer: [-999, -999], eyeAt: [800, 500], eyeFrom: [800, 500], eyeSince: 0, eyeNext: 0, pupil: 10, pupilFrom: 10 };
}
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x: number, seed: number): number => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i, seed), hash(i + 1, seed), u);
};

export function update(model: Model, msg: Msg, u: UpdateTools<typeof params>): Model {
  switch (msg.type) {
    case "tick": {
      const f = msg.frame;
      const pointer: P = [u.params.px, u.params.py];
      const moved = Math.hypot(pointer[0] - model.pointer[0], pointer[1] - model.pointer[1]) > 0.5;
      const still = moved ? 0 : model.still + 1 / 60;
      // the eye: holds its gaze, then darts somewhere else
      let eyeAt: P = model.eyeAt, eyeFrom: P = model.eyeFrom, eyeSince = model.eyeSince, eyeNext = model.eyeNext, pupil = model.pupil, pupilFrom = model.pupilFrom;
      if (f >= eyeNext) {
        const k = hash(f, 7);
        eyeFrom = eyeLook(model);
        pupilFrom = pupilNow(model);
        eyeAt = k < 0.7 && pointer[0] > -900 ? pointer : [hash(f, 8) * 1600, hash(f, 9) * 1000];
        eyeSince = f;
        eyeNext = f + 50 + Math.floor(hash(f, 10) * 170);
        if (hash(f, 11) > 0.65) pupil = hash(f, 12) > 0.5 ? 34 : 6;
      }
      // never stopping: slow, viscous, slower still while you move
      const speed = model.speed + ((still > 0.4 ? 1 : 0.12) - model.speed) * 0.03;
      return { frame: f, clock: model.clock + 1 / 60, creep: model.creep + (speed * 0.7) / 60, speed, still, pointer, eyeAt, eyeFrom, eyeSince, eyeNext, pupil, pupilFrom };
    }
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "button":
    case "html":
      return model;
  }
}

const sacc = (m: DeepReadonly<Model>): number => { const k = clamp((m.frame - m.eyeSince) / 6); return 1 - (1 - k) ** 3; };
function eyeLook(m: DeepReadonly<Model>): P {
  const k = sacc(m);
  return [lerp(m.eyeFrom[0], m.eyeAt[0], k), lerp(m.eyeFrom[1], m.eyeAt[1], k)];
}
const pupilNow = (m: DeepReadonly<Model>): number => lerp(m.pupilFrom, m.pupil, clamp((m.frame - m.eyeSince) / 20));

// ---------- tentacles ----------
interface Root { at: P; dir: number; len: number; wid: number; from: number; seed: number }
const BACK_ROOTS: Root[] = [
  { at: [-40, 860], dir: -0.55, len: 520, wid: 46, from: 0.28, seed: 1 },
  { at: [1640, 900], dir: Math.PI + 0.6, len: 560, wid: 50, from: 0.34, seed: 2 },
  { at: [-40, 260], dir: 0.25, len: 420, wid: 34, from: 0.45, seed: 3 },
  { at: [1640, 220], dir: Math.PI - 0.3, len: 460, wid: 38, from: 0.5, seed: 4 },
  { at: [300, 1050], dir: -1.2, len: 380, wid: 30, from: 0.6, seed: 5 },
  { at: [1320, 1050], dir: -1.95, len: 400, wid: 32, from: 0.66, seed: 6 },
  { at: [-40, 560], dir: 0.05, len: 340, wid: 26, from: 0.74, seed: 7 },
];
// In front of the pages, late: long, thin, and reaching across the text.
const FRONT_ROOTS: Root[] = [
  { at: [-60, 700], dir: -0.18, len: 980, wid: 22, from: 0.8, seed: 11 },
  { at: [1660, 300], dir: Math.PI + 0.12, len: 900, wid: 18, from: 0.88, seed: 12 },
];
// A twitch: sudden onset, slow relaxation; most of the time, none.
function twitch(clock: number, seed: number): number {
  let out = 0;
  for (let back = 0; back < 3; back++) {
    const k = Math.floor(clock * 0.8) - back, start = k / 0.8;
    if (hash(k, seed) < 0.86) continue;
    const age = clock - start;
    out += (hash(k, seed + 5) - 0.5) * 2.2 * Math.exp(-age * 0.9) * (1 - Math.exp(-age * 7));
  }
  return out;
}
function spine(r: Root, m: DeepReadonly<Model>, progress: number, lunge = 1): P[] {
  const reach = sstep(r.from, r.from + 0.3, progress) * lunge;
  const L = r.len * reach, N = 26, c = m.creep;
  // toward wherever the pointer has rested, the longer it rests the more
  const toward = m.pointer[0] > -900 ? Math.atan2(m.pointer[1] - r.at[1], m.pointer[0] - r.at[0]) : r.dir;
  let diff = toward - r.dir;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  const pull = clamp((m.still - 1.5) / 9) * clamp(diff * 0.6, -0.7, 0.7);
  const tw = twitch(c, r.seed);
  const pts: P[] = [r.at];
  let ang = r.dir + pull, p = r.at;
  for (let k = 1; k <= N; k++) {
    const s = k / N;
    ang += ((noise1(c * 0.35 + s * 2.3, r.seed) - 0.5) * 0.22 + (noise1(c * 0.9 + s * 5, r.seed + 9) - 0.5) * 0.07) * (0.5 + s * 1.8) + (s > hash(r.seed, 3) * 0.5 ? tw * 0.09 : 0);
    p = [p[0] + Math.cos(ang) * (L / N), p[1] + Math.sin(ang) * (L / N)];
    pts.push(p);
  }
  return pts;
}
function tentacle(d: DrawTools, r: Root, m: DeepReadonly<Model>, progress: number, lunge = 1): Drawing {
  if (progress < r.from) return [];
  const pts = spine(r, m, progress, lunge), c = m.creep;
  const left: P[] = [], right: P[] = [], under: P[] = [];
  for (const [k, p] of pts.entries()) {
    const a = pts[Math.max(0, k - 1)]!, b = pts[Math.min(pts.length - 1, k + 1)]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, n: P = [-dy / L, dx / L];
    const s = k / (pts.length - 1);
    // swallowing: bulges travel from the root out to the tip
    const gulp = 1 + 0.28 * Math.max(0, Math.sin(s * 16 - c * 2.6)) ** 3;
    const w = (r.wid * Math.pow(1 - s, 0.85) + 1.2) * gulp;
    left.push([p[0] + n[0] * w, p[1] + n[1] * w]);
    right.push([p[0] - n[0] * w, p[1] - n[1] * w]);
    under.push([p[0] - n[0] * w * 0.55, p[1] - n[1] * w * 0.55]);
  }
  const shape = [...left, ...right.reverse()];
  const suckers = progress > 0.6 ? under.filter((_, k) => k % 2 === 0 && k > 1 && k < under.length - 3).map((q, k) => {
    // each one opens and closes on its own count
    const open = Math.max(0, Math.sin(c * (1.3 + hash(k, r.seed) * 2.5) + k * 2.1));
    return d.circle(q[0], q[1], Math.max(1, r.wid * 0.17 * (1 - k / 13) * (0.5 + open)), { fill: `rgba(70,84,72,${(0.18 + 0.25 * open).toFixed(3)})` });
  }) : [];
  return [d.polygon(shape, { fill: "#070b09" }), d.curve(left.slice(2, -2), false, { stroke: "rgba(60,96,80,0.3)", strokeWidth: 2 }), suckers];
}

// ---------- stains: they spread in lurches ----------
const STAINS = Array.from({ length: 9 }, (_, i) => ({
  c: [i % 2 ? 1600 - hash(i, 1) * 360 : hash(i, 1) * 360, 80 + hash(i, 2) * 840] satisfies P,
  r: 90 + hash(i, 3) * 150,
  from: 0.1 + hash(i, 4) * 0.55,
}));
function rough(c: P, r: number, seed: number, n = 70): P[] {
  return Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * TAU;
    let k = 1;
    for (let o = 1; o <= 4; o++) k += (0.24 / o) * Math.sin(a * (o * 2 + 1) + hash(seed, o) * TAU);
    return [c[0] + r * k * Math.cos(a), c[1] + r * k * Math.sin(a) * 0.82];
  });
}
function stains(d: DrawTools, progress: number): Drawing {
  return d.group({ effects: { wash: { edges: 0.9, blotch: 0.6, granulate: 0.5 } } }, STAINS.map((s, k) => {
    const g = Math.floor(sstep(s.from, s.from + 0.35, progress) * 6) / 6; // in steps, not smoothly
    if (g <= 0) return [];
    return [
      d.polygon(rough(s.c, s.r * g, k), { fill: "rgba(24,36,26,0.32)" }),
      d.polygon(rough([s.c[0] + s.r * 0.12, s.c[1] - s.r * 0.08], s.r * g * 0.62, k + 20), { fill: "rgba(16,24,18,0.22)" }),
      d.polygon(rough([s.c[0] - s.r * 0.2, s.c[1] + s.r * 0.15], s.r * g * 0.35, k + 40), { fill: "rgba(10,16,12,0.25)" }),
    ];
  }));
}

// ---------- geometry that should not close ----------
function angles(d: DrawTools, t: number, progress: number): Drawing {
  const a = sstep(0.62, 0.92, progress) * 0.42;
  if (a <= 0) return [];
  const col = `rgba(120,210,160,${a.toFixed(3)})`;
  const poly = (c: P, n: number, r: number, rot: number): Drawing => {
    const pts = Array.from({ length: n }, (_, i): P => [c[0] + r * Math.cos(rot + (i / n) * TAU), c[1] + r * Math.sin(rot + (i / n) * TAU) * 0.62]);
    return [d.polygon(pts, { stroke: col, strokeWidth: 1.3 }), d.line(pts[0]![0], pts[0]![1], pts[2]![0] + 30, pts[2]![1] - 18, { stroke: col, strokeWidth: 1.3 })];
  };
  return [
    poly([230, 300], 3, 150, t * 0.05), poly([230, 300], 5, 110, -t * 0.07), poly([230, 300], 7, 70, t * 0.11),
    poly([1380, 700], 4, 160, -t * 0.04), poly([1380, 700], 6, 115, t * 0.06), poly([1380, 700], 3, 60, -t * 0.13),
  ];
}

// ---------- the eye ----------
function eye(d: DrawTools, m: DeepReadonly<Model>, progress: number): Drawing {
  const open0 = sstep(0.86, 0.99, progress);
  if (open0 <= 0) return [];
  // it blinks rarely, and not on any rhythm
  const bk = Math.floor(m.clock / 3), bAge = m.clock - bk * 3;
  const blink = hash(bk, 31) > 0.7 && bAge < 0.25 ? Math.sin((bAge / 0.25) * Math.PI) : 0;
  const open = open0 * (1 - blink);
  const c: P = [150, 930], w = 330, h = 130 * open;
  const lid = (sgn: number): P[] => Array.from({ length: 24 }, (_, i): P => { const x = -w + (2 * w * i) / 23; return [c[0] + x, c[1] + sgn * h * (1 - (x / w) ** 2)]; });
  const almond = [...lid(-1), ...lid(1).reverse()];
  const at = eyeLook(m);
  const delta: P = [at[0] - c[0], at[1] - c[1]], L = Math.hypot(delta[0], delta[1]) || 1;
  const look: P = [(delta[0] / L) * 70, (delta[1] / L) * 26];
  return d.clip(almond, [
    d.rect(c[0] - w, c[1] - 160, 2 * w, 320, { fill: "#0b0e08" }),
    d.circle(c[0] + look[0], c[1] + look[1], 120, { fill: d.radialGradient(c[0] + look[0], c[1] + look[1], 120, [[0, "rgba(150,160,60,0.55)"], [0.55, "rgba(70,84,24,0.5)"], [1, "rgba(16,20,6,0.6)"]]) }),
    d.ellipse(c[0] + look[0], c[1] + look[1], pupilNow(m), 100, { fill: "#020301" }),
    d.rect(c[0] - w, c[1] - 160, 2 * w, 320, { fill: d.linearGradient(0, c[1] - h, 0, c[1] + h * 0.2, [[0, "rgba(0,0,0,0.75)"], [0.6, "rgba(0,0,0,0.2)"], [1, "rgba(0,0,0,0)"]]) }),
  ]);
}

export function draw(d: DrawTools, model: DeepReadonly<Model>, p: ParamValues<typeof params>): RootDrawing {
  const t = model.clock, pr = p.progress;
  if (p.front) {
    // in front of the pages: rarely, slowly, something reaches across, then is gone at once
    const cyc = Math.floor(t / 17), age = t - cyc * 17;
    const show = hash(cyc, 41) < 0.55 + pr * 0.4;
    const lunge = !show ? 0 : age < 9 ? sstep(0, 9, age) * 0.85 : age < 9.15 ? 0.85 * (1 - (age - 9) / 0.15) : 0;
    return [d.background("rgba(0,0,0,0)"), lunge > 0 ? FRONT_ROOTS.map((r, i) => (i === cyc % 2 ? tentacle(d, r, model, pr, lunge) : [])) : []];
  }
  const flickAmt = 0.04 + 0.42 * sstep(0.2, 1, pr);
  const dip = hash(Math.floor(t * 3), 7) > 0.95 - pr * 0.12 ? 0.45 : 1;
  const lamp = clamp((1 - flickAmt * noise1(t * 9, 3)) * dip);
  const green = sstep(0.68, 1, pr);
  const warm = [255, 196, 120], sick = [150, 255, 170];
  const lc = warm.map((w, i) => Math.round(lerp(w, sick[i]!, green)));
  const lampCol = (a: number): string => `rgba(${lc[0]},${lc[1]},${lc[2]},${a.toFixed(3)})`;
  const dark = 0.45 + 0.5 * pr;
  const grain = Array.from({ length: 46 }, (_, i) => {
    const y = (i / 46) * 1000 + hash(i, 5) * 20;
    return d.curve([[-20, y], [400, y + (hash(i, 6) - 0.5) * 30], [900, y + (hash(i, 7) - 0.5) * 34], [1620, y + (hash(i, 8) - 0.5) * 20]], false, { stroke: `rgba(0,0,0,${(0.12 + hash(i, 9) * 0.18).toFixed(3)})`, strokeWidth: 1 + hash(i, 10) * 3 });
  });
  return [
    d.background("#2b1d13"),
    grain,
    stains(d, pr),
    angles(d, t, pr),
    d.ellipse(800, 380, 1100, 900, { fill: d.radialGradient(800, 380, 1100, 900, [[0, lampCol(0.42 * lamp)], [0.45, lampCol(0.16 * lamp)], [1, lampCol(0)]]) }),
    d.rect(0, 0, 1600, 1000, { fill: d.radialGradient(800, 480, lerp(1150, 760, pr), lerp(900, 560, pr), [[0, "rgba(0,0,0,0)"], [0.55, `rgba(0,0,0,${(dark * 0.35).toFixed(3)})`], [1, `rgba(0,0,0,${dark.toFixed(3)})`]]) }),
    BACK_ROOTS.map((r) => tentacle(d, r, model, pr)),
    eye(d, model, pr),
  ];
}
