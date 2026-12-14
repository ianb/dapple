// Engraved plate of the Powderhorn Park neighborhood, Minneapolis, drawn from
// OpenStreetMap data (powderhorn-data-tea.ts): ink plate, then a watercolor
// wash laid over it slightly off register, then lettering, frame and cartouche.
import type { Drawing, PathCommand, Style, TextOptions, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import {
  BOUNDARY, BUILDINGS, CEMETERY, HACHURES, GARDENS, GREENWAY, GREENWAY_TRAIL, ISLET, LAKE, NEIGHBORS, PARKS, PATHS, PITCHES,
  PLAYGROUNDS, PONDS, ROUNDABOUTS, STREETS, TREES, WINDOW,
} from "./powderhorn-data-tea.js";

export const W = 920;
export const H = 1180;
// map neat line
export const X0 = 64;
export const Y0 = 64;
export const X1 = 856;
export const Y1 = 1116;
const MX = (X0 + X1) / 2;
const MY = (Y0 + Y1) / 2;
const S = 0.25; // px per half-metre (0.5 px per metre)
export const PX_PER_M = 0.5;

export const INK = "#2a1c14"; // iron-gall, browned
export const SEPIA = "#5b3e26";
const FAINT = "#7a5a3c";
export const PAPER_MID = "#efe3c6";
const CROWN = "#ece3c4";
const BLD_FILL = "#eadcbc";
export const CAPS = "Luminari, 'Trattatello', 'Big Caslon', Georgia, serif";
export const SERIF = "'Hoefler Text', 'Big Caslon', Baskerville, Georgia, serif";
export const RED = "#b3301f";

// ── geometry ─────────────────────────────────────────────────────────────────

const pt = (f: readonly number[], i: number): Vec2 => [MX + (f[i] ?? 0) * S, MY + (f[i + 1] ?? 0) * S];
export const ringOf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => pt(f, k * 2));
function decodeBld(enc: readonly number[]): Vec2[] {
  const out: Vec2[] = [];
  let x = enc[0] ?? 0;
  let y = enc[1] ?? 0;
  out.push([MX + x * S, MY + y * S]);
  for (let i = 2; i < enc.length; i += 2) {
    x += enc[i] ?? 0;
    y += enc[i + 1] ?? 0;
    out.push([MX + x * S, MY + y * S]);
  }
  return out;
}
const pathOf = (rings: readonly (readonly Vec2[])[], closed: boolean): PathCommand[] => {
  const cmds: PathCommand[] = [];
  for (const r of rings) {
    for (const [i, [x, y]] of r.entries()) cmds.push(i === 0 ? ["M", x, y] : ["L", x, y]);
    if (closed) cmds.push(["Z"]);
  }
  return cmds;
};
const signedArea = (r: readonly Vec2[]): number => {
  let a = 0;
  for (const [i, p] of r.entries()) {
    const q = r[(i + 1) % r.length] ?? p;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
const reversed = (r: readonly Vec2[]): Vec2[] => [...r].reverse();
const clockwise = (r: readonly Vec2[]): Vec2[] => (signedArea(r) >= 0 ? [...r] : reversed(r));

export const BOUND = ringOf(BOUNDARY);
export const LAKE_R = clockwise(ringOf(LAKE));
export const ISLET_R = clockwise(ringOf(ISLET));
const BLDS: Vec2[][] = BUILDINGS.map(decodeBld);
export interface Street { readonly c: number; readonly n: string; readonly pts: Vec2[] }
export const STREET_LINES: Street[] = STREETS.map((s) => ({ c: s.c, n: s.n, pts: ringOf(s.p) }));
const MAP_RECT: Vec2[] = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]];

export function inPoly(p: Vec2, r: readonly Vec2[]): boolean {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i] ?? p;
    const b = r[j] ?? p;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
export function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// ── paper ────────────────────────────────────────────────────────────────────

export function paper(v: View): Drawing {
  const fox = Array.from({ length: 22 }, (_, i) => ({ x: hash(i, 31) * W, y: hash(i, 32) * H, r: 5 + hash(i, 33) * 24 }));
  const laid: PathCommand[] = [];
  for (let y = 1; y < H; y += 2.2) laid.push(["M", 0, y], ["L", W, y]);
  const chain: PathCommand[] = [];
  for (let x = 18; x < W; x += 46) chain.push(["M", x, 0], ["L", x, H]);
  return v.group({ effects: { paper: 0.4 } }, [
    v.rect(0, 0, W, H, { fill: v.radialGradient(W * 0.47, H * 0.46, 820, [[0, "#f4ebd3"], [0.6, "#eee2c3"], [0.88, "#e2cfa6"], [1, "#cdb486"]]) }),
    v.path(laid, { stroke: "rgba(120,90,50,0.05)", strokeWidth: 0.6 }),
    v.path(chain, { stroke: "rgba(120,90,50,0.07)", strokeWidth: 1.1 }),
    fox.map((f) => v.circle(f.x, f.y, f.r, { fill: v.radialGradient(f.x, f.y, f.r, [[0, "rgba(150,100,50,0.14)"], [1, "rgba(150,100,50,0)"]]) })),
  ]);
}

// ── the ink plate ────────────────────────────────────────────────────────────

export const GAP = [11, 9, 6.4, 0] as const;
const G1 = GAP[1];
const R1 = 1.05;
const RULE = [1.25, 1.05, 0.7, 0.5];
const engr = (strokeWidth: number, seed: number, ink = INK, wobble = 0.25): Style =>
  ({ stroke: ink, strokeWidth, brush: "ink", gesture: { pressure: "even", wobble, seed } });

function streetsInk(v: View): Drawing {
  const by = [0, 1, 2].map((c) => STREET_LINES.filter((s) => s.c === c).map((s) => s.pts));
  const alleys = STREET_LINES.filter((s) => s.c === 3).map((s) => s.pts);
  const rb = ROUNDABOUTS.map(ringOf);
  return [
    v.path(pathOf(alleys, false), { stroke: FAINT, strokeWidth: 0.5, strokeDasharray: [3, 1.6] }),
    [2, 1, 0].map((c) => v.path(pathOf(by[c] ?? [], false), engr((GAP[c] ?? 0) + 2 * (RULE[c] ?? 0), 10 + c))),
    v.path(pathOf(rb, false), engr(G1 + 2 * R1, 14)),
    // the paper between the rules
    [2, 1, 0].map((c) => v.path(pathOf(by[c] ?? [], false), { stroke: "#000", strokeWidth: GAP[c] ?? 0, erase: true, strokeLinecap: "round", strokeLinejoin: "round" })),
    v.path(pathOf(rb, false), { stroke: "#000", strokeWidth: G1, erase: true, strokeLinecap: "round", strokeLinejoin: "round" }),
  ];
}

export function streetGapPath(v: View, shrink: number): Drawing {
  return [0, 1, 2].map((c) => v.path(pathOf(STREET_LINES.filter((s) => s.c === c).map((s) => s.pts), false),
    { stroke: "#000", strokeWidth: Math.max(0, (GAP[c] ?? 0) - shrink), erase: true, strokeLinecap: "round", strokeLinejoin: "round" }));
}

// Banks of the sunken greenway, hachured downward into the cut.
function greenwayInk(v: View): Drawing {
  const edges: Vec2[][] = GREENWAY.map((f) => clockwise(ringOf(f)));
  const trail = GREENWAY_TRAIL.map(ringOf);
  return [
    v.path(pathOf(edges, true), engr(0.8, 21)),
    v.path(pathOf(trail, false), { stroke: SEPIA, strokeWidth: 0.5, strokeDasharray: [4, 2] }),
  ];
}

function waterInk(v: View): Drawing {
  const hole: PathCommand[] = [...pathOf([LAKE_R], true), ...pathOf([reversed(ISLET_R)], true)];
  const inner = [1.7, 3.3, 5.0, 6.9, 9.0, 11.4, 14.1, 17.2, 20.8, 25];
  const outer = [1.5, 3.0, 4.7, 6.6];
  const ponds = PONDS.map(ringOf);
  return [
    v.clip(hole, [
      inner.map((d, k) => v.path(pathOf([v.offset(LAKE_R, -d)], true), engr(Math.max(0.32, 0.72 - k * 0.045), 30 + k, SEPIA, 0.15))),
      outer.map((d, k) => v.path(pathOf([v.offset(ISLET_R, d)], true), engr(Math.max(0.35, 0.65 - k * 0.08), 50 + k, SEPIA, 0.15))),
    ]),
    v.path(pathOf([LAKE_R], true), engr(1.35, 60)),
    v.path(pathOf([ISLET_R], true), engr(1.0, 61)),
    ponds.map((r, i) => [
      v.clip(r, [1.4, 2.8].map((d, k) => v.path(pathOf([v.offset(clockwise(r), -d)], true), engr(0.4, 70 + i * 4 + k, SEPIA, 0.1)))),
      v.path(pathOf([r], true), engr(0.9, 80 + i)),
    ]),
  ];
}

function groundsInk(v: View): Drawing {
  const parks = PARKS.map((p) => ringOf(p.ring));
  const pitches = PITCHES.map((p) => ringOf(p.ring));
  const plays = PLAYGROUNDS.map(ringOf);
  const gardens = GARDENS.map((g) => ringOf(g.ring));
  const cem = CEMETERY.map((c) => ringOf(c.ring));
  const paths = PATHS.map(ringOf);
  // the cemetery: small crosses in rows
  const crosses: PathCommand[] = [];
  for (const r of cem) {
    const xs = r.map((p) => p[0]);
    const ys = r.map((p) => p[1]);
    for (let y = Math.min(...ys) + 3; y < Math.max(...ys); y += 4.2) {
      for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += 3.6) {
        if (!inPoly([x, y], r) || hash(x, y, 3) < 0.25) continue;
        crosses.push(["M", x, y - 1.1], ["L", x, y + 1.1], ["M", x - 0.7, y - 0.4], ["L", x + 0.7, y - 0.4]);
      }
    }
  }
  // gardens: short rows
  const rows: PathCommand[] = [];
  for (const r of gardens) {
    const xs = r.map((p) => p[0]);
    const ys = r.map((p) => p[1]);
    for (let y = Math.min(...ys) + 1.2; y < Math.max(...ys); y += 1.6) {
      for (let x = Math.min(...xs); x < Math.max(...xs); x += 1.2) {
        if (inPoly([x, y], r) && inPoly([x + 1.2, y], r)) rows.push(["M", x, y], ["L", x + 1.2, y]);
      }
    }
  }
  // hachures down the real slopes (USGS 3DEP), heavier where steeper
  const hach: PathCommand[][] = [[], [], []];
  for (let k = 0; k < HACHURES.length; k += 5) {
    const w = HACHURES[k + 4] ?? 0;
    const a = pt(HACHURES, k);
    const b = pt(HACHURES, k + 2);
    (hach[w < 2 ? 0 : w < 5 ? 1 : 2] ?? []).push(["M", a[0], a[1]], ["L", b[0], b[1]]);
  }
  return [
    hach.map((h, i) => v.path(h, { stroke: INK, strokeWidth: [0.35, 0.55, 0.8][i] ?? 0.5, strokeLinecap: "round" })),
    v.path(pathOf(parks, true), { stroke: INK, strokeWidth: 0.9, strokeDasharray: [0.01, 1.9], strokeLinecap: "round" }),
    v.path(pathOf(cem, true), { stroke: INK, strokeWidth: 0.6 }),
    v.path(crosses, { stroke: INK, strokeWidth: 0.45 }),
    v.path(rows, { stroke: SEPIA, strokeWidth: 0.4 }),
    v.path(pathOf(gardens, true), { stroke: SEPIA, strokeWidth: 0.5 }),
    v.path(pathOf(pitches, true), { stroke: SEPIA, strokeWidth: 0.5 }),
    v.path(pathOf(plays, true), { stroke: SEPIA, strokeWidth: 0.45, strokeDasharray: [1.2, 1] }),
    v.path(pathOf(paths, false), { stroke: SEPIA, strokeWidth: 0.55, strokeDasharray: [2.2, 1.4] }),
  ];
}

// Buildings: hatched blocks, a heavier rule on the sides away from the light.
function buildingsInk(v: View): Drawing {
  const fills = pathOf(BLDS, true);
  const shadow: PathCommand[] = [];
  for (const r of BLDS) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i] ?? [0, 0];
      const b = r[(i + 1) % r.length] ?? a;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.4) continue;
      const nx = (b[1] - a[1]) / len;
      const ny = -(b[0] - a[0]) / len;
      if ((nx + ny) / Math.SQRT2 > 0.3) shadow.push(["M", a[0], a[1]], ["L", b[0], b[1]]);
    }
  }
  const hatch: PathCommand[] = [];
  for (let k = -H; k < W; k += 1.35) hatch.push(["M", X0 + k, Y0], ["L", X0 + k + (Y1 - Y0), Y1]);
  return [
    v.path(fills, { fill: BLD_FILL }),
    v.mask(v.path(fills, { fill: "#000" }), v.path(hatch, { stroke: INK, strokeWidth: 0.42 })),
    v.path(fills, { stroke: INK, strokeWidth: 0.45 }),
    v.path(shadow, { stroke: INK, strokeWidth: 1.0, strokeLinecap: "round" }),
  ];
}

// Trees: the park board's inventory (species and trunk diameter) and OSM's
// mapped trees. Crown width from trunk diameter: about 2 m + 0.38 m per inch.
export interface Tree { readonly x: number; readonly y: number; readonly g: number; readonly dbh: number; readonly r: number; readonly i: number }
export const CONIFER = 1;
export function crownMetres(dbh: number): number {
  return dbh <= 0 ? 7 : Math.min(17, 2 + 0.38 * dbh);
}
export const TREE_LIST: Tree[] = Array.from({ length: TREES.length / 4 }, (_, n) => {
  const k = n * 4;
  const [x, y] = pt(TREES, k);
  const dbh = TREES[k + 3] ?? 0;
  return { x, y, g: TREES[k + 2] ?? 0, dbh, r: crownMetres(dbh) / 2, i: n };
});

function treesInk(v: View): Drawing {
  const list = TREE_LIST.map((t) => ({ ...t, r: Math.max(1.3, t.r * PX_PER_M) }));
  list.sort((a, b) => a.y - b.y);
  const shadows: PathCommand[] = [];
  for (const t of list) {
    const cx = t.x + t.r * 0.7;
    const cy = t.y + t.r * 0.75;
    const n = 10;
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * Math.PI * 2;
      const c: Vec2 = [cx + Math.cos(a) * t.r * 1.05, cy + Math.sin(a) * t.r * 0.5];
      shadows.push(j === 0 ? ["M", ...c] : ["L", ...c]);
    }
    shadows.push(["Z"]);
  }
  return [
    v.path(shadows, { fill: "rgba(70,45,25,0.22)" }),
    list.map((t) => {
      const conifer = t.g === CONIFER;
      const nPts = conifer ? 14 : 8;
      const pts: Vec2[] = Array.from({ length: nPts }, (_, j) => {
        const a = (j / nPts) * Math.PI * 2 + hash(t.i, 9) * 0.8;
        const rr = conifer ? t.r * (j % 2 === 0 ? 1.05 : 0.55) : t.r * (0.86 + 0.24 * hash(t.i, j, 11));
        return [t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr];
      });
      if (conifer) {
        const spokes: PathCommand[] = [];
        for (let j = 0; j < nPts; j += 2) {
          const a = (j / nPts) * Math.PI * 2 + hash(t.i, 9) * 0.8;
          if (Math.cos(a - 0.8) < -0.1) continue;
          spokes.push(["M", t.x, t.y], ["L", t.x + Math.cos(a) * t.r * 0.95, t.y + Math.sin(a) * t.r * 0.95]);
        }
        return [
          v.path([...pts.map((p, j): PathCommand => (j === 0 ? ["M", p[0], p[1]] : ["L", p[0], p[1]])), ["Z"]], { fill: CROWN, stroke: INK, strokeWidth: 0.45, strokeLinejoin: "round" }),
          v.path(spokes, { stroke: INK, strokeWidth: 0.4 }),
        ];
      }
      const shade: PathCommand[] = [];
      for (let k = 0; k < 3; k++) {
        const rr = t.r * (0.78 - k * 0.2);
        const a0 = -0.35 + k * 0.25;
        const a1 = 2.0 - k * 0.3;
        for (let j = 0; j <= 6; j++) {
          const a = a0 + ((a1 - a0) * j) / 6;
          const c: Vec2 = [t.x + t.r * 0.05 + Math.cos(a) * rr, t.y + Math.sin(a) * rr];
          shade.push(j === 0 ? ["M", ...c] : ["L", ...c]);
        }
      }
      return [
        v.curve(pts, true, { fill: CROWN, stroke: INK, strokeWidth: 0.5 }),
        v.path(shade, { stroke: INK, strokeWidth: 0.4 }),
      ];
    }),
  ];
}

function boundaryInk(v: View): Drawing {
  const nb = NEIGHBORS.flatMap((n) => n.lines.map(ringOf));
  return [
    v.path(pathOf(nb, false), { stroke: SEPIA, strokeWidth: 0.8, strokeDasharray: [0.01, 2.6], strokeLinecap: "round" }),
    v.path(pathOf([BOUND], true), { stroke: INK, strokeWidth: 1.5, strokeDasharray: [8, 2.4, 1.3, 2.4], strokeLinecap: "butt" }),
  ];
}

export function inkPlate(v: View): Drawing {
  return v.clip(MAP_RECT, v.group({ effects: { paper: 0.25 } }, [
    groundsInk(v),
    greenwayInk(v),
    streetsInk(v),
    waterInk(v),
    buildingsInk(v),
    treesInk(v),
    boundaryInk(v),
  ]));
}

// ── the color, laid over the plate ─────────────────────────────────────────

const WASH = {
  land: "#f1dfb4",
  band: "#dc9a86",
  park: "#bfd49c",
  lake: "#98c4bd",
  greenway: "#bcd09a",
  garden: "#c7d58e",
  cemetery: "#c4c9a6",
};

function streetTreeSpots(parks: readonly (readonly Vec2[])[]): PathCommand[] {
  const out: PathCommand[] = [];
  for (const t of TREE_LIST) {
    const p: Vec2 = [t.x, t.y];
    if (parks.some((r) => inPoly(p, r))) continue;
    for (let j = 0; j <= 8; j++) {
      const a = (j / 8) * Math.PI * 2;
      out.push(j === 0 ? ["M", p[0] + Math.cos(a) * 4.2, p[1] + Math.sin(a) * 4.2] : ["L", p[0] + Math.cos(a) * 4.2, p[1] + Math.sin(a) * 4.2]);
    }
    out.push(["Z"]);
  }
  return out;
}

export function washes(v: View): Drawing {
  const parks = PARKS.map((p) => ringOf(p.ring));
  return v.clip(MAP_RECT, v.group({ blend: "multiply", effects: { wash: { granulate: 0.6, edges: 0.5, blotch: 0.22, bleed: 1.6 }, paper: 0.5 } },
    v.group({ translate: [1.2, 0.9] }, [
      v.polygon(BOUND, { fill: WASH.land }),
      v.clip(BOUND, v.polygon(BOUND, { stroke: WASH.band, strokeWidth: 20, fill: "transparent", strokeLinejoin: "round" })),
      parks.map((r) => v.polygon(r, { fill: WASH.park })),
      GARDENS.map((g) => v.polygon(ringOf(g.ring), { fill: WASH.garden })),
      CEMETERY.map((c) => v.polygon(ringOf(c.ring), { fill: WASH.cemetery })),
      GREENWAY.map((g) => v.polygon(ringOf(g), { fill: WASH.greenway })),
      v.path([...pathOf([LAKE_R], true), ...pathOf([reversed(ISLET_R)], true)], { fill: WASH.lake }),
      PONDS.map((p) => v.polygon(ringOf(p), { fill: WASH.lake })),
      v.path(streetTreeSpots(parks), { fill: WASH.park }),
      streetGapPath(v, 1.2),
    ])));
}

// ── lettering ────────────────────────────────────────────────────────────────

export const lettering = (size: number, o: Partial<TextOptions> = {}): TextOptions =>
  ({ fontSize: size, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center", valign: "middle", ...o });

export function textAt(v: View, s: string, x: number, y: number, angle: number, o: TextOptions): Drawing {
  return v.group({ translate: [x, y], rotate: angle * (180 / Math.PI) }, v.text(s, { x: 0, y: 0 }, o));
}

export { WINDOW };
