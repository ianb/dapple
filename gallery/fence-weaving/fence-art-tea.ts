// Fence weaving: what things look like. The lot behind, the galvanised mesh,
// and each material on its side of the mesh.
import type { Drawing, PathCommand, Style, Vec2, DrawTools } from "@ianb/dapple";
import { lerp, smoothstep } from "@ianb/dapple/motion";
import { rng } from "@ianb/dapple/random";
import { COLORS, FENCE_H, NI, NJ, S, W, X0, Y0, at, segPoints, tailPoints, type Item, type Mat, type Pt, type Side } from "./fence-geom-tea.js";

export const HORIZON = 238;
const BASE = 610; // where the fence meets the ground, just below the view

export const color = (c: number): string => COLORS[c] ?? "#888";
export const dark = (c: string, k: number): string => `color-mix(in oklab, ${c}, #10141c ${Math.round(k * 100)}%)`;
export const light = (c: string, k: number): string => `color-mix(in oklab, ${c}, #ffffff ${Math.round(k * 100)}%)`;
/** What a color looks like behind the mesh: in its shade. */
const behind = (c: string): string => `color-mix(in oklab, ${c}, #1d2433 34%)`;

// ── The wire lattice ──
// Wire k zig-zags down between knuckle columns k and k + 1.
interface Bend {
  readonly v: Vec2;
  readonly dir: 1 | -1; // which way the bend points
}
const wobble = (c: number, j: number): Vec2 => {
  const r = rng(c * 131 + j * 7 + 5);
  return [(r() - 0.5) * 1.2, (r() - 0.5) * 1.2];
};
function wireBends(k: number): Bend[] {
  const out: Bend[] = [];
  for (let j = -2; j <= NJ + 2; j++) {
    const c = Math.abs(k + j) % 2 === 1 ? k : k + 1;
    const [wx, wy] = wobble(c, j);
    out.push({ v: [X0 + c * S + wx, Y0 + j * S + wy], dir: c === k ? -1 : 1 });
  }
  return out;
}
const WIRES: readonly Bend[][] = Array.from({ length: NI + 2 }, (_, n) => wireBends(n - 2));
// Each wire is a flattened helix: its "\\" runs pass in front of the mesh plane
// and its "/" runs behind, turning through the plane at each bend. At a
// knuckle the left wire's bend hooks the right wire's: the left's upper arm
// crosses over the right's, the right's lower arm over the left's. Drawing all
// back runs, then all front runs, makes every knuckle interlock.
const TIP = 3.6; // how far a bend's tip reaches past its knuckle
const ROUND = 6; // where a run starts to bend
const TAN = 3.2; // the tip's vertical tangent

function towards(a: Vec2, b: Vec2, d: number): Vec2 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
}
interface Run {
  readonly front: boolean;
  readonly cmds: PathCommand[]; // tip to tip, through the bends' halves
  readonly mid: [Vec2, Vec2]; // the straight middle of the run
}
function runs(): Run[] {
  const out: Run[] = [];
  for (const bends of WIRES) {
    for (let n = 1; n < bends.length; n++) {
      const P = bends[n - 1]!;
      const Q = bends[n]!;
      const tipP: Vec2 = [P.v[0] + P.dir * TIP, P.v[1]];
      const tipQ: Vec2 = [Q.v[0] + Q.dir * TIP, Q.v[1]];
      const aP = towards(P.v, Q.v, ROUND);
      const aQ = towards(Q.v, P.v, ROUND);
      const u = towards([0, 0], [Q.v[0] - P.v[0], Q.v[1] - P.v[1]], ROUND * 0.55);
      out.push({
        front: Q.v[0] > P.v[0],
        cmds: [
          ["M", tipP[0], tipP[1]],
          ["C", tipP[0], tipP[1] + TAN, aP[0] - u[0], aP[1] - u[1], aP[0], aP[1]],
          ["L", aQ[0], aQ[1]],
          ["C", aQ[0] + u[0], aQ[1] + u[1], tipQ[0], tipQ[1] - TAN, tipQ[0], tipQ[1]],
        ],
        mid: [aP, aQ],
      });
    }
  }
  return out;
}
const RUNS = runs();
const part = (r: Run, t0: number, t1: number, dx = 0, dy = 0): PathCommand[] => {
  const [a, b] = r.mid;
  return [["M", a[0] + (b[0] - a[0]) * t0 + dx, a[1] + (b[1] - a[1]) * t0 + dy], ["L", a[0] + (b[0] - a[0]) * t1 + dx, a[1] + (b[1] - a[1]) * t1 + dy]];
};
const allCmds = (front: boolean | null): PathCommand[] => RUNS.filter((r) => front === null || r.front === front).flatMap((r) => r.cmds);

function railArt(d: DrawTools): Drawing {
  const y = 26;
  return [
    d.rect(0, y + 14, W, 6, { fill: "rgba(20,24,30,0.25)", effects: { blur: 3 } }),
    d.rect(0, y, W, 16, { fill: d.linearGradient(0, y, 0, y + 16, [[0, "#6d757c"], [0.25, "#eef2f4"], [0.45, "#b9c1c7"], [1, "#545b62"]]) }),
    ...Array.from({ length: 12 }, (_, n) => {
      const x = 40 + n * 80;
      return d.path([["M", x - 3, y + 2], ["L", x + 3, y + 14], ["M", x + 3, y + 2], ["L", x - 3, y + 14]], { stroke: "#7d868d", strokeWidth: 1.6, strokeLinecap: "round" });
    }),
  ];
}

/** The galvanised mesh, lit from the upper left, and the top rail. */
export function meshArt(d: DrawTools): Drawing {
  const back = allCmds(false);
  const front = allCmds(true);
  const fronts = RUNS.filter((r) => r.front);
  const backs = RUNS.filter((r) => !r.front);
  const ROUNDED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return [
    // the runs behind: duller, their highlight short and dim
    d.path(back, { stroke: "#2c3237", strokeWidth: 3.6, ...ROUNDED }),
    d.path(back, { stroke: "#7f878e", strokeWidth: 2.4, ...ROUNDED }),
    d.path(backs.flatMap((r) => part(r, 0.25, 0.75, -0.5, -0.6)), { stroke: "#b9c1c7", strokeWidth: 0.8, strokeLinecap: "round" }),
    // the front runs' shadow, where it falls on the back runs
    d.mask(d.path(back, { stroke: "#000", strokeWidth: 3.6, ...ROUNDED }), d.group({ effects: { blur: 0.8 } }, d.group({ translate: [1.3, 1.7] }, d.path(front, { stroke: "rgba(10,12,16,0.7)", strokeWidth: 3.6, ...ROUNDED })))),
    // the front runs: bright in the middle, where the helix is nearest
    d.path(front, { stroke: "#353b41", strokeWidth: 3.7, ...ROUNDED }),
    d.path(front, { stroke: "#a4adb4", strokeWidth: 2.5, ...ROUNDED }),
    d.path(fronts.flatMap((r) => part(r, 0.05, 0.95, -0.5, -0.6)), { stroke: "#d6dde2", strokeWidth: 1, strokeLinecap: "round" }),
    d.path(fronts.flatMap((r) => part(r, 0.3, 0.7, -0.55, -0.65)), { stroke: "#ffffff", strokeWidth: 1.1, strokeLinecap: "round" }),
    railArt(d),
  ];
}

/**
 * The mesh's shadow on things close behind it: a sharp shadow of the wire, and
 * a wider soft one nearer the wire (the occlusion where a piece tucks under).
 */
export function meshShadowArt(d: DrawTools): Drawing {
  // Plain zig-zags: blurred, they read the same as the full runs and lower far faster.
  const all = WIRES.flatMap((bends) => bends.map((b, n): PathCommand => [n === 0 ? "M" : "L", b.v[0] + b.dir * TIP * 0.5, b.v[1]]));
  return [
    d.group({ effects: { blur: 2.5 } }, d.group({ translate: [-1.5, -1.5] }, d.path(all, { stroke: "rgba(6,8,14,0.4)", strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" }))),
    d.group({ effects: { blur: 0.9 } }, d.path(all, { stroke: "rgba(6,8,14,0.78)", strokeWidth: 3.4, strokeLinecap: "round", strokeLinejoin: "round" })),
  ];
}

// ── The lot behind ──
const G = rng(41);
const GRAVEL = Array.from({ length: 900 }, () => {
  const y = HORIZON + 4 + (G() ** 1.6) * (FENCE_H - HORIZON);
  const d = (y - HORIZON) / (FENCE_H - HORIZON);
  return { x: G() * W, y, r: 0.6 + d * 2.6 * G(), tone: Math.floor(G() * 3) };
});
const WEEDS = Array.from({ length: 34 }, () => {
  const y = HORIZON + 40 + G() * (FENCE_H - HORIZON - 30);
  return { x: G() * W, y, h: 6 + ((y - HORIZON) / 340) * 26 * (0.6 + G()), n: 4 + Math.floor(G() * 5), seed: Math.floor(G() * 1000) };
});
const SKYLINE = (() => {
  const pts: Vec2[] = [[0, HORIZON]];
  let x = 0;
  while (x < W) {
    const w = 30 + G() * 70;
    const h = 14 + G() * 46;
    pts.push([x, HORIZON - h], [x + w, HORIZON - h]);
    x += w + G() * 20;
    pts.push([x, HORIZON - 6 - G() * 6]);
  }
  pts.push([W, HORIZON]);
  return pts;
})();

/** Where a point of the fence casts its shadow on the ground, on screen. */
function groundShadow([x, y]: Vec2): Vec2 {
  const h = BASE - y;
  const d = h * 0.85; // depth behind the fence
  const D = 260;
  const f = D / (D + d);
  return [W / 2 + (x - W / 2) * f + d * 0.35 * f, HORIZON + (BASE - HORIZON) * f];
}
function groundShadowArt(d: DrawTools): Drawing {
  const cmds: PathCommand[] = [];
  for (const bends of WIRES) {
    for (let n = 1; n < bends.length; n++) {
      const a = bends[n - 1]?.v;
      const b = bends[n]?.v;
      if (a === undefined || b === undefined || a[1] < 30) continue;
      const pa = groundShadow(a);
      const pb = groundShadow(b);
      cmds.push(["M", pa[0], pa[1]], ["L", pb[0], pb[1]]);
    }
  }
  const top = groundShadow([0, 34])[1];
  return d.group({ effects: { blur: 1.2 } }, [
    d.path(cmds, { stroke: "rgba(52,38,24,0.38)", strokeWidth: 1.5 }),
    d.rect(0, top - 3, W, 7, { fill: "rgba(52,38,24,0.28)" }),
  ]);
}

export function lotArt(d: DrawTools): Drawing {
  const tones = ["#7d6a50", "#a8987c", "#5f5242"];
  return d.group({ effects: { blur: 0.9 } }, [
    d.rect(0, 0, W, HORIZON + 2, { fill: d.linearGradient(0, 0, 0, HORIZON, [[0, "#7fa6cc"], [0.7, "#c5d3dc"], [1, "#e7e1d2"]]) }),
    d.group({ effects: { blur: 14 } }, [
      d.ellipse(210, 92, 120, 22, { fill: "rgba(255,255,255,0.75)" }),
      d.ellipse(300, 80, 70, 18, { fill: "rgba(255,255,255,0.6)" }),
      d.ellipse(720, 130, 150, 20, { fill: "rgba(255,255,255,0.55)" }),
    ]),
    d.polygon(SKYLINE, { fill: "#a3acb3" }),
    d.rect(612, HORIZON - 92, 4, 90, { fill: "#8c959c" }),
    d.ellipse(614, HORIZON - 98, 18, 12, { fill: "#8c959c" }),
    d.line(120, HORIZON - 70, 120, HORIZON, { stroke: "#6f6156", strokeWidth: 2 }),
    d.line(108, HORIZON - 64, 132, HORIZON - 64, { stroke: "#6f6156", strokeWidth: 1.5 }),
    d.curve([[120, HORIZON - 63], [300, HORIZON - 50], [480, HORIZON - 58]], false, { stroke: "#57504a", strokeWidth: 0.8 }),
    d.rect(0, HORIZON, W, FENCE_H - HORIZON, { fill: d.linearGradient(0, HORIZON, 0, FENCE_H, [[0, "#c6b597"], [0.35, "#ad9877"], [1, "#857057"]]) }),
    // puddle with the sky in it
    d.ellipse(640, 470, 90, 16, { fill: d.radialGradient(640, 470, 90, 16, [[0, "#b8cbd8"], [0.8, "#97a9b4"], [1, "#857057"]]) }),
    // tyre tracks
    d.curve([[80, FENCE_H], [260, 420], [430, 300], [520, HORIZON + 6]], false, { stroke: "rgba(70,55,40,0.35)", strokeWidth: 9 }),
    d.curve([[180, FENCE_H], [330, 430], [470, 310], [540, HORIZON + 6]], false, { stroke: "rgba(70,55,40,0.3)", strokeWidth: 8 }),
    tones.map((tone, n) =>
      d.path(
        GRAVEL.filter((g) => g.tone === n).flatMap((g): PathCommand[] => [["M", g.x - g.r, g.y], ["L", g.x, g.y - g.r * 0.7], ["L", g.x + g.r, g.y], ["L", g.x, g.y + g.r * 0.6], ["Z"]]),
        { fill: tone },
      ),
    ),
    // an old tyre
    d.ellipse(820, 400, 34, 13, { fill: "#2c2a28" }),
    d.ellipse(820, 398, 17, 6, { fill: "#8f7b5f" }),
    groundShadowArt(d),
    WEEDS.map((w) =>
      Array.from({ length: w.n }, (_, k) => {
        const a = -Math.PI / 2 + (k / (w.n - 1) - 0.5) * 1.3;
        return d.curve([[w.x, w.y], [w.x + Math.cos(a) * w.h * 0.5 + 2, w.y + Math.sin(a) * w.h * 0.5], [w.x + Math.cos(a) * w.h, w.y + Math.sin(a) * w.h + 2]], false, {
          stroke: k % 2 === 0 ? "#6d7a3e" : "#8a8a4a",
          strokeWidth: 1 + w.h / 30,
          brush: "ink",
          gesture: { pressure: "taper", seed: w.seed + k },
        });
      }),
    ),
  ]);
}

// ── Strands ──
type Band = (u: number) => number;
/** A flat band's outline around a centerline; `notch` cuts a V into its end. */
function band(pts: readonly Vec2[], width: Band, notch = 0): Vec2[] {
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (const [k, p] of pts.entries()) {
    const a = pts[Math.max(0, k - 1)] ?? p;
    const b = pts[Math.min(pts.length - 1, k + 1)] ?? p;
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    const w = width(k / (pts.length - 1)) / 2;
    left.push([p[0] - (ty / l) * w, p[1] + (tx / l) * w]);
    right.push([p[0] + (ty / l) * w, p[1] - (tx / l) * w]);
  }
  const tip: Vec2[] = [];
  if (notch > 0 && pts.length > 1) {
    const e = pts[pts.length - 1]!;
    const d = pts[pts.length - 2]!;
    const l = Math.hypot(e[0] - d[0], e[1] - d[1]) || 1;
    tip.push([e[0] - ((e[0] - d[0]) / l) * notch, e[1] - ((e[1] - d[1]) / l) * notch]);
  }
  return [...left, ...tip, ...right.reverse()];
}
const shift = (pts: readonly Vec2[], d: number): Vec2[] =>
  pts.map((p, k) => {
    const a = pts[Math.max(0, k - 1)] ?? p;
    const b = pts[Math.min(pts.length - 1, k + 1)] ?? p;
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    let nx = -ty / l;
    let ny = tx / l;
    if (ny + nx * 0.3 > 0) {
      nx = -nx;
      ny = -ny;
    }
    return [p[0] + nx * d, p[1] + ny * d];
  });

const RIBBON_W = 11;
function ribbonSeg(d: DrawTools, pts: readonly Vec2[], c: string, back: boolean, twistA: boolean, twistB: boolean): Drawing {
  const wf: Band = (u) => RIBBON_W * (twistA ? lerp(0.3, 1, smoothstep(0, 0.16, u)) : 1) * (twistB ? lerp(0.3, 1, smoothstep(1, 0.84, u)) : 1);
  const body = back ? behind(c) : c;
  const outline = band(pts, wf);
  return [
    d.polygon(outline, { fill: body, stroke: dark(body, 0.35), strokeWidth: 0.7, strokeLinejoin: "round" }),
    !back && d.polygon(band(shift(pts, RIBBON_W * 0.22), (u) => wf(u) * 0.18), { fill: light(c, 0.4) }),
  ];
}
function yarnLine(d: DrawTools, pts: readonly Vec2[], c: string, seed: number, w = 8): Drawing {
  return [
    d.curve(pts, false, { stroke: dark(c, 0.18), strokeWidth: w * 0.6, strokeLinecap: "round" }),
    d.curve(pts, false, { stroke: c, strokeWidth: w * 1.15, brush: { preset: "chalk", grain: 0.45 }, gesture: { seed } }),
    d.curve(shift(pts, w * 0.15), false, { stroke: light(c, 0.35), strokeWidth: w * 0.3, brush: { preset: "pencil", opacity: 0.8 }, gesture: { seed: seed + 1 } }),
  ];
}
const SLAT_W = 14;
function slatSeg(d: DrawTools, a: Vec2, b: Vec2, c: string, back: boolean): Drawing {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / l;
  const uy = (b[1] - a[1]) / l;
  const a2: Vec2 = [a[0] - ux * 3, a[1] - uy * 3];
  const b2: Vec2 = [b[0] + ux * 3, b[1] + uy * 3];
  const nx = -uy * (SLAT_W / 2);
  const ny = ux * (SLAT_W / 2);
  const body = back ? behind(c) : c;
  const quad: Vec2[] = [[a2[0] + nx, a2[1] + ny], [b2[0] + nx, b2[1] + ny], [b2[0] - nx, b2[1] - ny], [a2[0] - nx, a2[1] - ny]];
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const grad = d.linearGradient(mid[0] + nx, mid[1] + ny, mid[0] - nx, mid[1] - ny, [[0, dark(body, 0.25)], [0.3, light(body, back ? 0.05 : 0.3)], [0.55, body], [1, dark(body, 0.3)]]);
  return [
    d.polygon(quad, { fill: grad, stroke: dark(body, 0.45), strokeWidth: 0.8, strokeLinejoin: "round" }),
    !back && d.line(a2[0] + nx * 0.45, a2[1] + ny * 0.45, b2[0] + nx * 0.45, b2[1] + ny * 0.45, { stroke: "rgba(255,255,255,0.55)", strokeWidth: 1.2 }),
  ];
}

function knot(d: DrawTools, p: Vec2, c: string, mat: Mat, back: boolean): Drawing {
  const body = back ? behind(c) : c;
  if (mat === "slat") return null;
  const r = mat === "ribbon" ? 6.5 : 4;
  return [
    d.ellipse(p[0], p[1], r * 1.15, r, { fill: body, stroke: dark(body, 0.4), strokeWidth: 0.9 }),
    d.ellipse(p[0] + r * 0.45, p[1] + r * 0.2, r * 0.6, r * 0.55, { fill: dark(body, 0.1), stroke: dark(body, 0.4), strokeWidth: 0.7 }),
    !back && d.circle(p[0] - r * 0.4, p[1] - r * 0.35, r * 0.3, { fill: light(c, 0.5) }),
  ];
}

/** The parts of strand `it` on one side of the mesh. */
export function strandSide(d: DrawTools, it: Item, side: Side): Drawing {
  const c = color(it.color);
  const back = side === "back";
  const pts = it.holes.map(at);
  const out: Drawing[] = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const s = it.sides[k];
    const a = pts[k];
    const b = pts[k + 1];
    if (a === undefined || b === undefined) continue;
    if (s === side) {
      const twistA = k === 0 || it.sides[k - 1] !== s;
      const twistB = k + 2 < pts.length && it.sides[k + 1] !== s;
      if (it.mat === "ribbon") out.push(ribbonSeg(d, segPoints(a, b, "ribbon"), c, back, twistA, twistB));
      else if (it.mat === "yarn") out.push(yarnLine(d, segPoints(a, b, "yarn"), back ? behind(c) : c, it.id * 97 + k));
      else out.push(slatSeg(d, a, b, c, back));
    }
    // A wrap: the strand goes through and comes back round the wire, on the other side.
    const next = it.sides[k + 1];
    if (k + 2 < pts.length && next === s && s !== side && it.mat !== "slat") {
      const ux = (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      const uy = (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      const loop: Vec2[] = [[b[0] - ux * 5, b[1] - uy * 5], [b[0] + uy * 10 + ux * 2, b[1] - ux * 10 + uy * 2], [b[0] + ux * 6, b[1] + uy * 6]];
      const lc = back ? behind(c) : c;
      out.push(it.mat === "ribbon" ? ribbonSeg(d, segPoints(loop[0]!, loop[2]!, "yarn", 6).map((p, n): Vec2 => [p[0] + uy * 9 * Math.sin((n / 6) * Math.PI), p[1] - ux * 9 * Math.sin((n / 6) * Math.PI)]), c, back, true, true) : yarnLine(d, loop, lc, it.id * 31 + k, 5));
    }
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (it.mat !== "slat" && first !== undefined && side === "back") out.push(knot(d, first, c, it.mat, true));
  if (it.mat !== "slat" && last !== undefined && side === "front" && pts.length > 1) out.push(knot(d, last, c, it.mat, false));
  return out;
}

/**
 * Shade along each piece on one side: darker toward the holes it goes through
 * (occlusion where it tucks under the wire), lighter mid-span. Drawn inside a
 * mask of the strand, so it darkens only the strand.
 */
export function strandShade(d: DrawTools, it: Item, side: Side): Drawing {
  const pts = it.holes.map(at);
  const back = side === "back";
  const out: Drawing[] = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    if (it.sides[k] !== side) continue;
    const a = pts[k]!;
    const b = pts[k + 1]!;
    // A front piece darkens only where it dips through a hole to the back.
    const last = k + 2 === pts.length;
    const dipA = back || k === 0 || it.sides[k - 1] !== side;
    const dipB = back || (last ? it.mat === "slat" : it.sides[k + 1] !== side);
    const delta = back ? 0.62 : 0.5;
    const d0 = dipA ? delta : 0;
    const d1 = dipB ? delta : 0;
    const u = towards([0, 0], [b[0] - a[0], b[1] - a[1]], 8);
    const stops: [number, string][] = back
      ? [[0, `rgba(4,6,12,${d0})`], [0.42, "rgba(4,6,12,0.04)"], [0.58, "rgba(4,6,12,0.04)"], [1, `rgba(4,6,12,${d1})`]]
      : [[0, `rgba(4,6,12,${d0})`], [0.2, "rgba(4,6,12,0)"], [0.8, "rgba(4,6,12,0)"], [1, `rgba(4,6,12,${d1})`]];
    out.push(d.line(a[0] - u[0], a[1] - u[1], b[0] + u[0], b[1] + u[1], { stroke: d.linearGradient(a[0], a[1], b[0], b[1], stops), strokeWidth: 40 }));
  }
  return out;
}

// ── Cups ──
export const CUP_R = 15.5;
export function cupArt(d: DrawTools, p: Pt, c: string, ghost = false): Drawing {
  const [x, y] = at(p);
  const body = [
    d.circle(x, y, CUP_R, { fill: c, stroke: dark(c, 0.4), strokeWidth: 1 }),
    d.circle(x + 0.6, y + 0.8, CUP_R - 3.2, { fill: d.radialGradient(x + 4, y + 5, CUP_R, [[0, dark(c, 0.05)], [0.55, dark(c, 0.3)], [1, dark(c, 0.62)]]) }),
    d.ellipse(x + 2.6, y + 3.2, 6.2, 5.6, { fill: dark(c, 0.22), stroke: dark(c, 0.4), strokeWidth: 0.6 }),
    d.arc(x, y, CUP_R - 1.6, 171, 279, { stroke: light(c, 0.55), strokeWidth: 2, strokeLinecap: "round" }),
    d.arc(x, y, CUP_R - 1.6, 18, 72, { stroke: dark(c, 0.25), strokeWidth: 1.5, strokeLinecap: "round" }),
  ];
  return ghost ? d.group({ opacity: 0.55 }, body) : body;
}

// ── Rag ties and tails ──
export function ragKnot(d: DrawTools, p: Pt, c: string): Drawing {
  const [x, y] = at(p);
  return [
    d.polygon([[x - 11, y - 3], [x - 3, y - 6], [x + 4, y - 5], [x + 11, y - 1], [x + 6, y + 6], [x - 2, y + 7], [x - 9, y + 4]], { fill: c, stroke: dark(c, 0.4), strokeWidth: 0.9, strokeLinejoin: "round" }),
    d.curve([[x - 7, y - 1], [x - 1, y + 3], [x + 6, y]], false, { stroke: dark(c, 0.35), strokeWidth: 1.2 }),
    d.curve([[x - 3, y - 4], [x + 1, y - 1], [x + 3, y + 5]], false, { stroke: dark(c, 0.25), strokeWidth: 1 }),
    d.ellipse(x - 4, y - 2.5, 3.5, 1.8, { fill: light(c, 0.4) }),
  ];
}
function fabricEnd(d: DrawTools, pts: readonly Vec2[], c: string, w: number, seed: number): Drawing {
  const outline = band(pts, (u) => w * (1 - 0.15 * u));
  const e = pts[pts.length - 1]!;
  const r = rng(seed);
  const ragged: Vec2[] = [0, 1, 2, 3].map((n): Vec2 => [e[0] + (n - 1.5) * w * 0.25, e[1] + r() * 2.5]);
  const half = outline.length / 2;
  const full = [...outline.slice(0, half), ...ragged.reverse(), ...outline.slice(half)];
  return [
    d.polygon(full, { fill: c, stroke: dark(c, 0.4), strokeWidth: 0.8, strokeLinejoin: "round" }),
    d.curve(shift(pts, w * 0.18), false, { stroke: light(c, 0.3), strokeWidth: 1.2 }),
    d.curve(shift(pts, -w * 0.25), false, { stroke: dark(c, 0.2), strokeWidth: 1 }),
  ];
}

/** Tails and loose ends of finished items, swung by the wind `g` at time `t`. */
export function tailsArt(d: DrawTools, items: readonly Item[], g: number, t: number): Drawing {
  return items.map((it) => {
    const c = color(it.color);
    const end = it.holes[it.holes.length - 1];
    if (end === undefined) return null;
    const p = at(end);
    if (it.mat === "rag") {
      return [
        fabricEnd(d, tailPoints([p[0] - 6, p[1] + 2], 46, g * 0.6, t, it.id, 0.42, 7), c, 8, it.id),
        fabricEnd(d, tailPoints([p[0] + 6, p[1] + 2], 38, g * 0.7, t + 0.4, it.id + 50, -0.34, 7), c, 7.5, it.id + 9),
      ];
    }
    if (it.holes.length < 2) return null;
    if (it.mat === "ribbon") {
      return [
        d.polygon(band(tailPoints([p[0] + 2, p[1] + 3], 30, g, t, it.id, -0.25), (u) => 9 - u, 4), { fill: c, stroke: dark(c, 0.35), strokeWidth: 0.7, strokeLinejoin: "round" }),
        d.polygon(band(tailPoints([p[0] - 2, p[1] + 3], 24, g * 1.15, t + 0.3, it.id + 3, 0.3), (u) => 9 - u, 4), { fill: dark(c, 0.08), stroke: dark(c, 0.35), strokeWidth: 0.7, strokeLinejoin: "round" }),
      ];
    }
    if (it.mat === "yarn") {
      const tail = tailPoints([p[0] + 1, p[1] + 3], 22, g * 1.1, t, it.id, 0.15);
      return yarnLine(d, tail, c, it.id * 13, 6.5);
    }
    return null;
  });
}
/** The knots over the tails' tops: they do not move. */
export function knotsArt(d: DrawTools, items: readonly Item[]): Drawing {
  return items.map((it) => {
    const end = it.holes[it.holes.length - 1];
    if (end === undefined) return null;
    if (it.mat === "rag") return ragKnot(d, end, color(it.color));
    return knot(d, at(end), color(it.color), it.mat, false);
  });
}
export const hasTail = (it: Item): boolean => it.mat === "rag" || ((it.mat === "ribbon" || it.mat === "yarn") && it.holes.length > 1);

// ── Toolbar ──
export const BAR = {
  matX: (n: number): number => 10 + n * 70,
  matY: 592,
  matW: 64,
  matH: 54,
  colX: (n: number): number => 390 + n * 28,
  colY: 619,
  colR: 11,
  stitch: { x: 676, y: 600, w: 106, h: 38 },
  undo: { x: 790, y: 600, w: 50, h: 38 },
  clear: { x: 846, y: 600, w: 50, h: 38 },
  demo: { x: 902, y: 600, w: 50, h: 38 },
} as const;

export function matIcon(d: DrawTools, mat: Mat, x: number, y: number, c: string): Drawing {
  switch (mat) {
    case "ribbon":
      return d.polygon(band([[x - 18, y + 4], [x - 6, y - 6], [x + 6, y + 4], [x + 18, y - 6]], () => 7), { fill: c, stroke: dark(c, 0.4), strokeWidth: 0.7 });
    case "yarn":
      return yarnLine(d, [[x - 18, y + 3], [x - 6, y - 6], [x + 6, y + 5], [x + 18, y - 4]], c, 7, 5);
    case "slat":
      return slatSeg(d, [x, y - 12], [x, y + 10], c, false);
    case "cup": {
      const r = 11;
      return [d.circle(x, y, r, { fill: c, stroke: dark(c, 0.4), strokeWidth: 1 }), d.circle(x + 0.6, y + 0.8, r - 2.6, { fill: dark(c, 0.4) }), d.circle(x + 2, y + 2, 4, { fill: dark(c, 0.2) })];
    }
    case "rag":
      return [
        fabricEnd(d, [[x - 3, y - 4], [x - 7, y + 4], [x - 6, y + 12]], c, 7, 3),
        fabricEnd(d, [[x + 3, y - 4], [x + 6, y + 3], [x + 8, y + 10]], c, 6, 4),
        d.ellipse(x, y - 5, 6, 5, { fill: c, stroke: dark(c, 0.4), strokeWidth: 0.8 }),
      ];
  }
}

const BTN: Style = { fill: "#33383e", stroke: "#4a5058", strokeWidth: 1 };
const LABEL = { fontSize: 11, fill: "#d9dde1", align: "center", valign: "middle" } as const;
export function toolbarArt(d: DrawTools, mat: Mat, col: number, whip: boolean): Drawing {
  const c = color(col);
  const box = (b: { x: number; y: number; w: number; h: number }, label: string, on = false): Drawing => [
    d.roundRect(b.x, b.y, b.w, b.h, 6, on ? { ...BTN, fill: "#4b535c", stroke: "#cfd6dc" } : BTN),
    d.text(label, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, LABEL),
  ];
  return [
    d.rect(0, FENCE_H, W, 96, { fill: d.linearGradient(0, FENCE_H, 0, FENCE_H + 96, [[0, "#2b2f34"], [1, "#1e2125"]]) }),
    d.line(0, FENCE_H + 0.5, W, FENCE_H + 0.5, { stroke: "#53595f", strokeWidth: 1 }),
    (["ribbon", "yarn", "slat", "cup", "rag"] satisfies Mat[]).map((m, n) => {
      const x = BAR.matX(n);
      const on = m === mat;
      return [
        d.roundRect(x, BAR.matY, BAR.matW, BAR.matH, 7, on ? { fill: "#4b535c", stroke: "#e8ecef", strokeWidth: 1.5 } : BTN),
        matIcon(d, m, x + BAR.matW / 2, BAR.matY + 20, on ? c : "#9aa2a9"),
        d.text(m === "rag" ? "Rag tie" : m[0]?.toUpperCase() + m.slice(1), { x: x + BAR.matW / 2, y: BAR.matY + 45 }, { ...LABEL, fill: on ? "#ffffff" : "#b5bcc2" }),
      ];
    }),
    COLORS.map((cc, n) => [
      n === col && d.circle(BAR.colX(n), BAR.colY, BAR.colR + 3.5, { stroke: "#ffffff", strokeWidth: 2 }),
      d.circle(BAR.colX(n), BAR.colY, BAR.colR, { fill: cc, stroke: "rgba(0,0,0,0.5)", strokeWidth: 1 }),
    ]),
    box(BAR.stitch, whip ? "Wrap stitch" : "Running stitch", whip),
    d.text(whip ? "stays on one side" : "front, back, front…", { x: BAR.stitch.x + BAR.stitch.w / 2, y: BAR.stitch.y + BAR.stitch.h + 9 }, { ...LABEL, fontSize: 9.5, fill: "#9aa2a9" }),
    box(BAR.undo, "Undo"),
    box(BAR.clear, "Clear"),
    box(BAR.demo, "Demo"),
  ];
}

/** Where each control takes a press: drawn every frame, invisible. */
export function toolbarHits(d: DrawTools): Drawing {
  const hit = { fill: "transparent" } as const;
  const r = (b: { x: number; y: number; w: number; h: number }, name: string): Drawing => d.rect(b.x, b.y, b.w, b.h, { ...hit, name });
  return [
    ["ribbon", "yarn", "slat", "cup", "rag"].map((m, n) => d.rect(BAR.matX(n), BAR.matY, BAR.matW, BAR.matH, { ...hit, name: `mat-${m}` })),
    COLORS.map((_, n) => d.circle(BAR.colX(n), BAR.colY, BAR.colR + 2, { ...hit, name: `col-${n}`, hitPad: 2 })),
    r(BAR.stitch, "stitch"),
    r(BAR.undo, "undo"),
    r(BAR.clear, "clear"),
    r(BAR.demo, "demo"),
  ];
}
