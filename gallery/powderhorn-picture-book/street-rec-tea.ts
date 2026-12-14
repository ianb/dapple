// The Powderhorn Recreation Center (OSM way 49861385) in the map's slight
// oblique: a big hipped roof of grey shingles over the east wing, a flat-roofed
// gym to the south-west, and lower flat wings to the north-west and round the
// south entry court. OSM has one footprint and no building:part ways; the split
// into wings follows the footprint's steps and the boxholder's aerial.
// No imports from street-art-tea.ts (it imports this file): it passes toPx in.
import type { Drawing, PathCommand, Vec2, DrawTools } from "@ianb/dapple";

type ToPx = (mx: number, my: number) => Vec2;
const LINE = "#3a2b3f";

// Wings in metres east / south of (44.9415 N, 93.2550 W), from the footprint's corners.
const HIP_M = { x0: 26.7, x1: 43.9, y0: -2.4, y1: 35.3 };
const NW_M: readonly Vec2[] = [[9.8, 4.2], [26.8, 3.9], [26.7, 20.6], [2.6, 20.6], [2.5, 12.2], [9.9, 12.1]];
const LINK_M: readonly Vec2[] = [[20.2, 20.6], [26.7, 20.6], [26.7, 35.3], [40.7, 35.3], [40.5, 39.4], [27.8, 39.4], [27.7, 36.9], [25.3, 36.8], [25.1, 26.8], [20.2, 26.6]];
const GYM_M: readonly Vec2[] = [[-4.1, 20.7], [20.2, 20.6], [20.4, 44.9], [-3.8, 45.2]];

// Note: /_content/map/notes/Recreation_Center.doc.card
// Heights in px (the map's oblique raises a roof straight up the page).
const HIP_EAVE = 5;
const HIP_RISE = 5.5; // ridge above the eaves
const HIP_END = 1.3;
const NW_H = 4.2;
const LINK_H = 3.6;
const GYM_H = 8;

const SHINGLE = { s: "#b4b9c3", w: "#cdd1d8", n: "#a3a9b4", e: "#7c8290" }; // south, west, north, east roof planes
const FLAT_ROOF = "#d6d3cb";
const GYM_ROOF = "#cfd3d6";

const area = (r: readonly Vec2[]): number => r.reduce((a, p, i) => {
  const q = r[(i + 1) % r.length] ?? p;
  return a + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;
const cw = (r: Vec2[]): Vec2[] => (area(r) >= 0 ? r : [...r].reverse());
const up = (r: readonly Vec2[], h: number): Vec2[] => r.map(([x, y]): Vec2 => [x, y - h]);
const poly = (r: readonly Vec2[]): PathCommand[] => [...r.map(([x, y], i): PathCommand => [i === 0 ? "M" : "L", x, y]), ["Z"]];
const OUT = { stroke: LINE, strokeWidth: 1.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

// A flat-roofed wing: south walls with a row of windows, the roof raised by h.
function flatWing(d: DrawTools, ring: Vec2[], h: number, roofCol: string, wallCol: string, win: number): Drawing {
  const walls: PathCommand[] = [];
  const windows: PathCommand[] = [];
  for (const [i, a] of ring.entries()) {
    const c = ring[(i + 1) % ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.5 || -(c[0] - a[0]) / len <= 0.15) continue;
    walls.push(...poly([a, c, [c[0], c[1] - h], [a[0], a[1] - h]]));
    if (len < 5 || win <= 0) continue;
    const n = Math.max(1, Math.floor(len / win));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const cx = a[0] + (c[0] - a[0]) * t;
      const cy = a[1] + (c[1] - a[1]) * t - h * 0.6;
      windows.push(...poly([[cx - 1.3, cy - 0.9], [cx + 1.3, cy - 0.9], [cx + 1.3, cy + 0.9], [cx - 1.3, cy + 0.9]]));
    }
  }
  const roof = up(ring, h);
  return [
    walls.length > 0 && d.path(walls, { fill: wallCol, ...OUT }),
    windows.length > 0 && d.path(windows, { fill: "#fffbe8", stroke: LINE, strokeWidth: 0.45 }),
    d.polygon(roof, { fill: roofCol, ...OUT }),
    // a parapet line just inside the roof edge
    d.polygon(d.offset(roof, -1), { stroke: "rgba(255,255,255,0.65)", strokeWidth: 0.6, strokeLinejoin: "round" }),
  ];
}

// The hipped east wing: four shingled planes meeting a long north-south ridge.
function hipWing(d: DrawTools, at: ToPx, wallCol: string): Drawing {
  const [x0, y0] = at(HIP_M.x0, HIP_M.y0);
  const [x1, y1] = at(HIP_M.x1, HIP_M.y1);
  const hw = (x1 - x0) / 2;
  const cx = (x0 + x1) / 2;
  const e = HIP_EAVE;
  const z = (inset: number): number => e + (HIP_RISE * inset) / hw; // roof height d px in from the eave
  const P = (x: number, y: number, h: number): Vec2 => [x, y - h];
  const nw = P(x0, y0, e);
  const ne = P(x1, y0, e);
  const se = P(x1, y1, e);
  const sw = P(x0, y1, e);
  // The hip ends are drawn steeper than the sides (ridge ends HIP_END * hw in
  // from the ends) so the north hip, foreshortened in this view, still shows.
  const k = HIP_END;
  const rn = P(cx, y0 + hw * k, e + HIP_RISE);
  const rs = P(cx, y1 - hw * k, e + HIP_RISE);
  // shingle courses: contours of equal height on each plane
  const courses: PathCommand[] = [];
  const shade: PathCommand[] = [];
  for (let inset = 1; inset < hw - 0.3; inset += 1) {
    const h = z(inset);
    courses.push(["M", x0 + inset, y0 + inset * k - h], ["L", x0 + inset, y1 - inset * k - h]); // west
    courses.push(["M", x1 - inset, y0 + inset * k - h], ["L", x1 - inset, y1 - inset * k - h]); // east
    courses.push(["M", x0 + inset, y1 - inset * k - h], ["L", x1 - inset, y1 - inset * k - h]); // south
    shade.push(["M", x0 + inset, y0 + inset * k - h], ["L", x1 - inset, y0 + inset * k - h]); // north
  }
  return [
    // the south wall under the eaves, with windows
    d.polygon([[x0, y1], [x1, y1], [x1, y1 - e], [x0, y1 - e]], { fill: wallCol, ...OUT }),
    [0.2, 0.4, 0.6, 0.8].map((t) => d.rect(x0 + (x1 - x0) * t - 1.2, y1 - e * 0.62, 2.4, 1.8, { fill: "#fffbe8", stroke: LINE, strokeWidth: 0.45 })),
    // eave shadow on the wall
    d.line(x0 + 0.5, y1 - e + 0.7, x1 - 0.5, y1 - e + 0.7, { stroke: "rgba(40,30,50,0.25)", strokeWidth: 1 }),
    d.polygon([nw, ne, rn], { fill: SHINGLE.n }),
    d.polygon([nw, rn, rs, sw], { fill: SHINGLE.w }),
    d.polygon([ne, se, rs, rn], { fill: SHINGLE.e }),
    d.polygon([sw, rs, se], { fill: SHINGLE.s }),
    d.path(courses, { stroke: "rgba(70,74,88,0.42)", strokeWidth: 0.3, strokeDasharray: [1.5, 0.35] }),
    d.path(shade, { stroke: "rgba(70,74,88,0.35)", strokeWidth: 0.3, strokeDasharray: [1.5, 0.35] }),
    // hips and ridge: dark lines with a light cap
    d.path([["M", nw[0], nw[1]], ["L", rn[0], rn[1]], ["L", ne[0], ne[1]], ["M", sw[0], sw[1]], ["L", rs[0], rs[1]], ["L", se[0], se[1]], ["M", rn[0], rn[1]], ["L", rs[0], rs[1]]], { stroke: "#5d6272", strokeWidth: 0.9, strokeLinecap: "round", strokeLinejoin: "round" }),
    d.path([["M", sw[0] + 0.3, sw[1] - 0.4], ["L", rs[0], rs[1] - 0.5], ["L", rn[0], rn[1] - 0.5]], { stroke: "rgba(255,255,255,0.6)", strokeWidth: 0.45, strokeLinecap: "round", strokeLinejoin: "round" }),
    d.polygon([nw, ne, se, sw], { stroke: LINE, strokeWidth: 1.1, strokeLinejoin: "round" }),
  ];
}

export function recCenter(d: DrawTools, at: ToPx, ring: readonly Vec2[], wallCol: string): Drawing {
  const px = (r: readonly Vec2[]): Vec2[] => cw(r.map(([x, y]) => at(x, y)));
  return [
    d.polygon(ring.map(([x, y]): Vec2 => [x + 1.4, y + 1.2]), { fill: "rgba(40,60,30,0.22)" }),
    flatWing(d, px(NW_M), NW_H, FLAT_ROOF, wallCol, 5),
    hipWing(d, at, wallCol),
    flatWing(d, px(LINK_M), LINK_H, FLAT_ROOF, wallCol, 0),
    flatWing(d, px(GYM_M), GYM_H, GYM_ROOF, wallCol, 4.5),
  ];
}

// Where the decor goes: the gym's raised roof outline (for bunting) and a sign
// spot above the gym's south front.
export function recAnchors(at: ToPx): { gymRoof: Vec2[]; sign: Vec2 } {
  const gym = up(cw(GYM_M.map(([x, y]) => at(x, y))), GYM_H);
  const [sx, sy] = at(1, 8);
  return { gymRoof: gym, sign: [sx, sy - 3] };
}
