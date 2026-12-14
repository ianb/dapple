// George Floyd Square at 38th Street and Chicago Avenue, drawn in a quieter
// register than the rest of the map: the raised fist on its round planted
// island, the mural on the Unity Foods (Cup Foods) wall, the enclosed memorial
// garden at the east curb, the names painted down Chicago Avenue, The People's
// Way and its stripes, the corner places, and the Say Their Names Cemetery a
// block away. Positions are OpenStreetMap's unless a card says otherwise.
import type { Drawing, PathCommand, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { BLDS, LINE, MAP, PARKING_PX, ROUND, STREET_PX, inPoly, roadW, toPx } from "./street-art-tea.js";
import type { Bld } from "./street-art-tea.js";
import { figure } from "./street-live-tea.js";
import { GFS } from "./street-local-tea.js";

const pt = (f: readonly number[]): Vec2 => toPx((f[0] ?? 0) / 2, (f[1] ?? 0) / 2);
const ring = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
export const FIST: Vec2 = pt(GFS.fist);
const MURAL: Vec2 = pt(GFS.mural);
const CEMETERY = ring(GFS.cemetery);
const GARDEN = ring(GFS.garden);
const SQUARE = ring(GFS.square);
const PW = BLDS.find((b) => b.i === GFS.peoplesWay);
// The plywood fist stands in the intersection at 37th Street and Chicago Avenue
// (Meet Minneapolis). OSM has no node for it. 37th Street jogs there, and
// Chicago Avenue splits around a small island between the two legs: the fist
// goes on that island, at the middle of Chicago Avenue's points between the legs.
const CHICAGO = STREET_PX.filter((st) => st.n === "Chicago Avenue" || st.n === "George Perry Floyd Jr Place");
function island37(): Vec2 {
  const legs = STREET_PX.filter((st) => st.n === "East 37th Street").flatMap((st) => st.pts.filter((p) => Math.abs(p[0] - FIST[0]) < 12).map((p) => p[1]));
  if (legs.length === 0) return [FIST[0], FIST[1] - 180];
  const lo = Math.min(...legs);
  const hi = Math.max(...legs);
  const pts = CHICAGO.flatMap((st) => st.pts.filter((p) => p[1] > lo - 0.5 && p[1] < hi + 0.5 && Math.abs(p[0] - FIST[0]) < 12));
  if (pts.length === 0) return [FIST[0], (lo + hi) / 2];
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
}
export const FIST2: Vec2 = island37();
const centre = (r: readonly Vec2[]): Vec2 => [r.reduce((a, p) => a + p[0], 0) / Math.max(1, r.length), r.reduce((a, p) => a + p[1], 0) / Math.max(1, r.length)];

// Note: /_content/map/notes/George_Floyd_Square.doc.card
export type GfsFeature = "square" | "fist" | "fist2" | "mural" | "flowers" | "peoplesway" | "cemetery" | "names" | "unity" | "bigls" | "lot" | "bichota" | "listen" | "agape" | "fireArts";
export const GFS_CARDS: Record<GfsFeature, { title: string; lines: string[] }> = {
  square: { title: "George Floyd Square", lines: [
    "The intersection of 38th Street and Chicago Avenue,",
    "where George Floyd was killed by Minneapolis police",
    "on May 25, 2020. Neighbors made it a memorial.",
    "It reopened to traffic in 2021; a city rebuild of the",
    "intersection was scheduled to start in June 2026.",
    "Sources: City of Minneapolis 38th & Chicago; NPR (2025)."] },
  fist: { title: "Raised fist sculpture", lines: [
    "A raised fist at the center of the square, about 15 feet",
    "tall. Artist Jordan Powell-Karis made the first one in",
    "wood in 2020; a steel version replaced it that year.",
    "The city planned to move the fists during 2026 construction.",
    "Drawn on a round raised island ringed with flowers; OSM",
    "maps the round memorial area. The city's adopted plan",
    "calls for a raised traffic circle here.",
    "Sources: OpenStreetMap; City of Minneapolis (2026);",
    "Star Tribune; island details: local knowledge."] },
  fist2: { title: "Plywood raised fist", lines: [
    "The first fist, made of plywood in 2020, still stands",
    "in the intersection at 37th Street and Chicago Avenue,",
    "weathered, at the north end of the square. The steel",
    "fist at 38th was assembled with help from artists at",
    "the Chicago Avenue Fire Arts Center, a block south.",
    "Source: Meet Minneapolis, George Floyd Square guide."] },
  mural: { title: "George Floyd mural", lines: [
    "On the Cup Foods wall: George Floyd's face within a",
    "sunflower, with names of others killed by police.",
    "Painted in May 2020 by Xena Goldman, Cadex Herrera",
    "and Greta McLain, with Niko Alexander and Pablo Hernandez.",
    "Drawn here as a sunflower panel.",
    "Sources: OpenStreetMap; PBS NewsHour; Mpls.St.Paul Magazine."] },
  flowers: { title: "Memorial garden", lines: [
    "A long, low enclosed memorial in the street at the",
    "east curb, in front of Unity Foods, where George Floyd",
    "was killed: dense with flowers, candles, signs and art",
    "left by visitors. Drawn stylized.",
    "Sources: OpenStreetMap (George Floyd Memorial Garden);",
    "local knowledge."] },
  peoplesway: { title: "The People's Way", lines: [
    "The former Speedway gas station on the square, a",
    "gathering place since 2020. The city owns it and in",
    "2024 planned to transfer it to a community owner.",
    "Stripes of red, yellow and green are painted on the",
    "ground beside the building (local knowledge).",
    "Source: City of Minneapolis memorials fact sheet (2024)."] },
  cemetery: { title: "Say Their Names Cemetery", lines: [
    "A field of headstones a block from the square, each",
    "with the name of a Black American killed by police.",
    "Made in June 2020 on a city flood pond, and still there",
    "in 2025 sources.",
    "Sources: OpenStreetMap; City of Minneapolis (2024)."] },
  names: { title: "Names painted on the street", lines: [
    "Names of people killed by police are painted along the",
    "street here, like the Say Their Names cemetery",
    "(local knowledge). About 170 names, first painted in",
    "2020 and repainted since; drawn here as pastel blocks.",
    "Sources: Meet Minneapolis, Scenes from George Floyd",
    "Square (2025); Minnesota Monthly (2020)."] },
  unity: { title: "Unity Foods (formerly Cup Foods)", lines: [
    "The grocery on the northeast corner, at 3759 Chicago",
    "Avenue. It was Cup Foods until 2023; the mural is on",
    "its wall.",
    "Sources: OpenStreetMap (name and old name); Wikipedia,",
    "George Floyd Square; Meet Minneapolis (2025)."] },
  bigls: { title: "Big L's Soul Food", lines: [
    "A soul food restaurant at 805 East 38th Street, on the",
    "southeast corner. Its owner grew a food truck into it.",
    "OpenStreetMap still lists The Corner Cafe here.",
    "Source: Minnesota Spokesman-Recorder (2026)."] },
  lot: { title: "Paved lot", lines: [
    "A large paved lot on the southwest corner.",
    "Source: OpenStreetMap (parking area). Its address,",
    "3800 Chicago Avenue, is local knowledge and was not",
    "confirmed on the web."] },
  bichota: { title: "Bichota Coffee", lines: [
    "A coffee shop at 3740 Chicago Avenue, on the west side,",
    "in the former Blackeye Roasting Co. space.",
    "Sources: OpenStreetMap; Racket; Minnesota",
    "Spokesman-Recorder (2024)."] },
  listen: { title: "Listen 2 Us Studio", lines: [
    "An art gallery and media studio on the west side of",
    "Chicago Avenue, about half a block north of the memorial,",
    "near the Third Place Gallery. Its exact address is not on",
    "record here, so the label is placed by that description.",
    "Source: Meet Minneapolis, George Floyd Square (2025)."] },
  agape: { title: "Agape Movement", lines: [
    "The Minnesota Agape Movement, a community group formed",
    "after 2020 that works at the square. A directory lists it",
    "at 3741 Chicago Avenue, on the east side.",
    "Sources: Wikipedia, George Floyd Square; Star Tribune",
    "(2021); MPR News (2020)."] },
  fireArts: { title: "Chicago Avenue Fire Arts Center", lines: [
    "A fire arts studio at 3749 Chicago Avenue, in the 1915",
    "Nokomis Theater. Solar panels cover part of its roof.",
    "Sources: OpenStreetMap (building and solar panels);",
    "cafac.org."] },
};

// The corner places, found by the names src/tricks/lib/powderhorn-map/local.ts gives their buildings.
const PLACES: [GfsFeature, Bld][] = ([["unity", "Unity Foods"], ["bigls", "Big L's Soul Food"], ["bichota", "Bichota Coffee"], ["agape", "Agape Movement"], ["fireArts", "Chicago Avenue Fire Arts Center"]] as const)
  .flatMap(([f, n]): [GfsFeature, Bld][] => {
    const b = BLDS.find((q) => q.info?.n === n && Math.abs(q.box[0] - FIST[0]) < 80 && Math.abs(q.box[1] - FIST[1]) < 120);
    return b ? [[f, b]] : [];
  });
// The paved lot on the southwest corner: the parking area that holds a point
// 15 px west and 18 px south of the fist.
const LOT: Vec2[] = PARKING_PX.find((r) => inPoly([FIST[0] - 15, FIST[1] + 18], r)) ?? [];
// Listen 2 Us Studio: west side, about half a block north of the memorial.
const LISTEN: Vec2 = [FIST[0] - 24, FIST[1] - 86];

// Chicago Avenue's centre line at height y, near the square.
function chicagoX(y: number): number {
  for (const ch of CHICAGO) {
    for (let i = 0; i + 1 < ch.pts.length; i++) {
      const a = ch.pts[i] ?? FIST;
      const b = ch.pts[i + 1] ?? a;
      if (y < Math.min(a[1], b[1]) || y > Math.max(a[1], b[1]) || Math.abs(a[0] - FIST[0]) > 15) continue;
      return a[0] + ((b[0] - a[0]) * (y - a[1])) / ((b[1] - a[1]) || 1e-9);
    }
  }
  return FIST[0];
}
// The painted names: down the middle of Chicago Avenue from the island at 38th
// to just short of 37th Street.
const NAMES: { y0: number; y1: number; w: number } | null = FIST2[1] < FIST[1] - 40 ? { y0: FIST2[1] + 8, y1: FIST[1] - 7.5, w: 3.6 } : null;

const placeAt = (x: number, y: number): GfsFeature | null => {
  for (const [f, b] of PLACES) if (x >= b.box[0] && x <= b.box[2] && y >= b.box[1] - b.h - 12 && y <= b.box[3]) return f;
  return null;
};
const inCemetery = (p: Vec2): boolean => {
  if (CEMETERY.length <= 2) return false;
  if (inPoly(p, CEMETERY)) return true;
  return centre(CEMETERY)[0] < MAP.x + 4 && p[0] < MAP.x + 122 && Math.abs(p[1] - centre(CEMETERY)[1]) < 8;
};
const inPeoplesWay = (x: number, y: number): boolean => !!PW && x >= PW.box[0] && x <= PW.box[2] && y >= PW.box[1] - PW.h && y <= PW.box[3];
export function gfsAt(x: number, y: number): GfsFeature | null {
  const p: Vec2 = [x, y];
  if (Math.hypot(x - FIST[0], y - FIST[1] + 6) < 8) return "fist";
  if (Math.hypot(x - FIST2[0], y - FIST2[1] + 6) < 8) return "fist2";
  if (Math.hypot(x - MURAL[0], y - MURAL[1] + 4) < 9) return "mural";
  if (NAMES && y > NAMES.y0 && y < NAMES.y1 && Math.abs(x - chicagoX(y)) < NAMES.w / 2 + 0.4) return "names";
  if (Math.abs(x - LISTEN[0]) < 20 && Math.abs(y - LISTEN[1]) < 3.5) return "listen";
  if (LOT.length > 2 && inPoly(p, LOT)) return "lot";
  const place = placeAt(x, y);
  if (place !== null) return place;
  if (inCemetery(p)) return "cemetery";
  if (GARDEN.length > 2 && inPoly(p, GARDEN)) return "flowers";
  if (inPeoplesWay(x, y)) return "peoplesway";
  if (SQUARE.length > 2 && inPoly(p, SQUARE)) return "square";
  return null;
}

const QUIET = { stroke: "#4a3f45", strokeWidth: 0.6 };
// The raised fist on its plinth, its base at (0, 0).
function fist(d: DrawTools, p: Vec2, wood: string, knuckle: string): Drawing {
  return d.group({ translate: p }, [
    d.ellipse(1, 0.4, 4.4, 1.6, { fill: "rgba(40,30,30,0.25)" }),
    d.rect(-2.6, -3, 5.2, 3, { fill: "#5b4b45", ...QUIET }),
    d.rect(-1.2, -9.5, 2.4, 6.5, { fill: "#5c3b26", ...QUIET }),
    d.roundRect(-2.4, -14.5, 4.8, 5.5, 1.2, { fill: wood, ...QUIET }),
    [0, 1, 2, 3].map((j) => d.line(-1.8 + j * 1.2, -14.5, -1.8 + j * 1.2, -12.8, { stroke: knuckle, strokeWidth: 0.4 })),
  ]);
}

// The ground layer, after streets() and under the vehicles: Chicago Avenue
// north of 38th with the names painted down its middle in soft pastel blocks,
// green bike lanes at both curbs, and the red, yellow and green stripes on the
// ground beside The People's Way.
const PASTELS = ["#f6c9d6", "#c9e1f3", "#d9cdef", "#f6eed2"];
export function gfsGround(d: DrawTools): Drawing {
  const w = roadW({ c: 1, n: "" });
  const out: Drawing[] = [];
  if (NAMES) {
    const { y0, y1 } = NAMES;
    // bike lanes: a green strip inside each curb, with a white line; the east
    // one stops at the memorial garden in the curb lane
    const gy0 = GARDEN.length > 2 ? Math.min(...GARDEN.map((p) => p[1])) - 1 : y1;
    const gy1 = GARDEN.length > 2 ? Math.max(...GARDEN.map((p) => p[1])) + 1 : y1;
    const lane = (dx: number, a: number, b: number): Drawing[] => b - a < 1 ? [] : [
      d.path([["M", chicagoX(a) + dx, a], ["L", chicagoX(b) + dx, b]], { stroke: "#7cc48a", strokeWidth: 1.3, strokeLinecap: "butt" }),
      d.path([["M", chicagoX(a) + dx - Math.sign(dx) * 0.8, a], ["L", chicagoX(b) + dx - Math.sign(dx) * 0.8, b]], { stroke: "rgba(255,255,255,0.85)", strokeWidth: 0.22, strokeLinecap: "butt" }),
    ];
    const bl = w / 2 - 0.75;
    out.push(lane(-bl, y0 - 8, y1 + 2), lane(bl, y0 - 8, gy0), lane(bl, gy1, y1 + 2));
    // the names: pastel blocks, each with two rows of tiny letter-like marks
    const fills: PathCommand[][] = PASTELS.map(() => []);
    const marks: PathCommand[] = [];
    const NW = NAMES.w;
    for (let y = y0, k = 0; y < y1 - 1; k++) {
      const len = Math.min(y1 - y, 2.6 + hash(k, 41) * 2.2);
      const x = chicagoX(y + len / 2);
      const col = (k + Math.floor(hash(k, 42) * 3)) % PASTELS.length;
      fills[col]?.push(["M", x - NW / 2, y], ["L", x + NW / 2, y], ["L", x + NW / 2, y + len - 0.25], ["L", x - NW / 2, y + len - 0.25], ["Z"]);
      for (const cx of [x - 0.8, x + 0.8]) {
        for (let gy = y + 0.45, j = 0; gy < y + len - 0.75; gy += 0.55, j++) {
          const h = hash(k, j, cx > x ? 7 : 8);
          if (h < 0.14) continue; // a space between words
          const sx = cx + (hash(k, j, 9) - 0.5) * 0.25;
          // each glyph: one or two strokes across the row (the names read along the street)
          marks.push(["M", sx - 0.45, gy], ["L", sx + 0.45, gy + (h - 0.5) * 0.2]);
          if (h > 0.55) marks.push(["M", sx - 0.1 + (h - 0.7) * 0.6, gy - 0.18], ["L", sx - 0.1 + (h - 0.7) * 0.6, gy + 0.2]);
        }
      }
      y += len;
    }
    out.push(
      fills.map((f, kk) => f.length > 0 && d.path(f, { fill: PASTELS[kk] ?? "#f6eed2" })),
      d.path(marks, { stroke: "rgba(80,64,96,0.55)", strokeWidth: 0.16, strokeLinecap: "round" }),
    );
  }
  if (PW) {
    // red, yellow and green stripes on the ground beside The People's Way
    const x0 = PW.box[2] + 1.2;
    const y0 = PW.box[1] + 1.5;
    const y1 = PW.box[3] - 1.5;
    out.push(["#d7263d", "#f2c94c", "#2e9e5b"].map((col, k) => d.rect(x0 + k * 1.8, y0, 1.5, y1 - y0, { fill: col })));
  }
  return out;
}
const FLOWER_COLS = ["#c0392b", "#e7b416", "#8e44ad", "#f2f2f2", "#d35400", "#e84393"];
// The round raised island in the middle of 38th and Chicago (OSM's memorial
// area round the fist): a curb ring, soil, and rings of flowers.
function island(d: DrawTools): Drawing {
  const c = SQUARE.length > 2 ? centre(SQUARE) : FIST;
  const r = SQUARE.length > 2 ? Math.max(4, SQUARE.reduce((m, p) => m + Math.hypot(p[0] - c[0], p[1] - c[1]), 0) / SQUARE.length) : 5.5;
  const blooms: Drawing[] = [];
  for (const [rr, n, off] of [[r - 1.35, 22, 0], [r - 2.4, 14, 0.5], [r - 3.3, 8, 0.2]] as const) {
    for (let j = 0; j < n; j++) {
      const a = ((j + off) / n) * Math.PI * 2;
      const x = c[0] + Math.cos(a) * rr;
      const y = c[1] + Math.sin(a) * rr;
      blooms.push(d.circle(x + 0.25, y + 0.2, 0.55, { fill: "#4f8f3a" }), d.circle(x, y, 0.5, { fill: FLOWER_COLS[(j + n) % FLOWER_COLS.length] ?? "#fff" }));
    }
  }
  return [
    d.circle(c[0] + 0.5, c[1] + 1.1, r, { fill: "rgba(40,30,30,0.25)" }),
    d.circle(c[0], c[1] + 0.7, r, { fill: "#a8a196", ...QUIET }),
    d.circle(c[0], c[1], r, { fill: "#d8d2c4", ...QUIET }),
    d.circle(c[0], c[1], r - 0.75, { fill: "#6e5a3e" }),
    blooms,
  ];
}
// The memorial garden at the east curb in front of Unity Foods (OSM's George
// Floyd Memorial Garden): a long, low wooden enclosure dense with flowers,
// candles and little signs. Stylized.
function garden(d: DrawTools): Drawing {
  if (GARDEN.length < 3) return null;
  const xs = GARDEN.map((p) => p[0]);
  const ys = GARDEN.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys) - 0.5;
  const y1 = Math.max(...ys) + 0.5;
  const H0 = 0.8; // the enclosure's low wall
  const dots: PathCommand[][] = FLOWER_COLS.map(() => []);
  const leaves: PathCommand[] = [];
  let k = 0;
  for (let y = y0 + 0.5; y < y1 - H0 - 0.2; y += 0.5) {
    for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.55) {
      k++;
      const px = x + (hash(k, 31) - 0.5) * 0.4;
      const py = y + (hash(k, 32) - 0.5) * 0.4;
      const col = Math.floor(hash(k, 33) * FLOWER_COLS.length);
      leaves.push(["M", px + 0.15, py + 0.35], ["L", px + 0.45, py + 0.15]);
      dots[col]?.push(["M", px, py - 0.34], ["L", px + 0.3, py], ["L", px, py + 0.34], ["L", px - 0.3, py], ["Z"]);
    }
  }
  const extras = [0.2, 0.45, 0.7].map((t, j) => {
    const y = y0 + 0.6 + (y1 - y0 - 1.6) * t;
    const x = x0 + 0.7 + hash(j, 34) * (x1 - x0 - 1.6);
    return j === 1
      ? [d.rect(x - 0.3, y - 1.1, 0.6, 1.1, { fill: "#f4ead5" }), d.circle(x, y - 1.4, 0.28, { fill: "#ffcc4d" })]
      : [d.line(x, y, x, y - 1.8, { stroke: "#6b4430", strokeWidth: 0.2 }), d.rect(x - 0.7, y - 2.6, 1.4, 1, { fill: ["#f4ead5", "#e8d16a"][j % 2] ?? "#f4ead5", stroke: "#4a3f45", strokeWidth: 0.15 })];
  });
  return [
    d.rect(x0 + 0.5, y0 + 0.6, x1 - x0, y1 - y0, { fill: "rgba(40,30,30,0.22)" }),
    d.rect(x0, y0, x1 - x0, y1 - y0, { fill: "#5f7a3e", stroke: "#4a3f45", strokeWidth: 0.5 }),
    d.path(leaves, { stroke: "#3f7a32", strokeWidth: 0.3, strokeLinecap: "round" }),
    dots.map((path, j) => path.length > 0 && d.path(path, { fill: FLOWER_COLS[j] ?? "#fff" })),
    extras,
    // the low wooden wall, its front face toward the viewer
    d.rect(x0, y1 - H0, x1 - x0, H0, { fill: "#b88a5a", stroke: "#4a3f45", strokeWidth: 0.4 }),
    d.rect(x0, y0, x1 - x0, y1 - y0, { stroke: "#8a6440", strokeWidth: 0.6, fill: "transparent" }),
  ];
}
export function gfs(d: DrawTools): Drawing {
  const flowers: Drawing[] = [island(d), garden(d)];
  // headstones in rows
  const stones: Drawing[] = [];
  if (CEMETERY.length > 2) {
    const cx = CEMETERY.map((p) => p[0]);
    const cy = CEMETERY.map((p) => p[1]);
    for (let y = Math.min(...cy) + 2.5; y < Math.max(...cy); y += 3.2) {
      for (let x = Math.min(...cx) + 1.5; x < Math.max(...cx); x += 2.4) {
        if (!inPoly([x, y], CEMETERY)) continue;
        stones.push(d.roundRect(x - 0.8, y - 2.2, 1.6, 2.2, [0.8, 0.8, 0, 0], { fill: "#e8e4dc", stroke: "#8a8580", strokeWidth: 0.3 }));
      }
    }
  }
  const keepers = [[-8, 7], [7, 8], [-3, 11], [10, -2], [-10, -1]];
  return [
    flowers,
    stones,
    // the raised fists on their plinths: steel at 38th, the weathered plywood one at 37th
    fist(d, FIST, "#6b4430", "#4a2e1f"),
    [0, 1, 2, 3, 4, 5, 6, 7].map((j) => d.circle(FIST2[0] + Math.cos((j / 8) * Math.PI * 2) * 4.6, FIST2[1] + Math.sin((j / 8) * Math.PI * 2) * 2.4, 0.75, { fill: FLOWER_COLS[j % FLOWER_COLS.length] ?? "#fff" })),
    fist(d, FIST2, "#8a6a4e", "#5e4630"),
    // the store wall's mural is drawn as a band on its wall (street-murals-art-tea.ts)
    // a few people standing quietly at the memorial
    keepers.map(([dx, dy], j) => d.group({ translate: [FIST[0] + (dx ?? 0), FIST[1] + (dy ?? 0)] }, figure(d, { kind: "walk", col: j + 2, skin: [6, 4, 2, 5, 1][j] ?? 3, look: [0, 3, 1, 4, 5][j] ?? 0, elder: j === 2 }, 0, 1))),
  ];
}

export function gfsLabels(d: DrawTools): Drawing {
  const pc = PW ? centre(PW.ring) : FIST;
  const cc = centre(CEMETERY);
  return [
    d.text("George Floyd Square", { x: FIST[0], y: FIST[1] + 17 }, { fontSize: 8, fontFamily: ROUND, fill: "#ffffff", align: "center", valign: "middle", halo: "#4a3f45", overlay: true }),
    d.text("Listen 2 Us Studio", { x: LISTEN[0], y: LISTEN[1] }, { fontSize: 4.4, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle", halo: "#f4ead5", overlay: true }),
    LOT.length > 2 && d.text("Paved lot", { x: centre(LOT)[0] - 2, y: centre(LOT)[1] + 8 }, { fontSize: 4.4, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle", halo: "#f4ead5", overlay: true }),
    PW && d.text("The People's Way", { x: pc[0], y: PW.box[1] - PW.h - 4 }, { fontSize: 6, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle", halo: "#f4ead5", overlay: true }),
    CEMETERY.length > 2 && cc[0] < MAP.x + 4 && [
      d.roundRect(MAP.x + 2, cc[1] - 7, 118, 14, 7, { fill: "#f4ead5", stroke: "#4a3f45", strokeWidth: 0.8 }),
      d.text("< Say Their Names Cemetery", { x: MAP.x + 61, y: cc[1] + 0.5 }, { fontSize: 6.4, fontFamily: ROUND, fill: "#4a3f45", align: "center", valign: "middle", overlay: true }),
    ],
    CEMETERY.length > 2 && cc[0] >= MAP.x + 4 && d.text("Say Their Names", { x: cc[0], y: Math.max(...CEMETERY.map((p) => p[1])) + 5 }, { fontSize: 6, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle", halo: "#f4ead5", overlay: true }),
  ];
}

// Boxes the name signs keep clear of: the memorial circle and its fists, and
// the square's own quiet labels.
export function gfsKeepClear(): (readonly [number, number, number, number])[] {
  const pc = PW ? centre(PW.ring) : FIST;
  const lbl = (x: number, y: number, text: string, size: number): [number, number, number, number] => {
    const hw = (text.length * size * 0.6) / 2 + 2;
    return [x - hw, y - size * 0.8, x + hw, y + size * 0.8];
  };
  return [
    [FIST[0] - 16, FIST[1] - 22, FIST[0] + 16, FIST[1] + 14],
    [FIST2[0] - 8, FIST2[1] - 16, FIST2[0] + 8, FIST2[1] + 6],
    lbl(FIST[0], FIST[1] + 17, "George Floyd Square", 8),
    lbl(LISTEN[0], LISTEN[1], "Listen 2 Us Studio", 4.4),
    ...(LOT.length > 2 ? [lbl(centre(LOT)[0] - 2, centre(LOT)[1] + 8, "Paved lot", 4.4)] : []),
    ...(PW ? [lbl(pc[0], PW.box[1] - PW.h - 4, "The People's Way", 6)] : []),
  ];
}
