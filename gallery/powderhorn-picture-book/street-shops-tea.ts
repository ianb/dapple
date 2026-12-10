// Shop details along Lake Street and Chicago Avenue: the Southside clinic, the
// parking ramps, the Chicago Avenue Fire Arts Center, Taco Taxi and its Beetle,
// the food truck across from Lupita's, and quiet accents on the Abubakar
// As-Saddique Islamic Center. Building indices come from generated/street-sim.ts
// (SHOP_IDS, found by OSM id or address in src/tricks/lib/powderhorn-map/local.ts).
//
// street-art-tea.ts imports shopKind/shopFacade/shopDecor from here, and this
// file imports street-art-tea.ts back. So nothing at this module's top level
// may read a value from street-art-tea.ts: use them only inside functions.
import type { Drawing, PathCommand, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import type { Bld } from "./street-art-tea.js";
import { BLDS, MAP, MIDTOWN_SIGN, inPoly, midtownTower, partOf, signSpot, toPx } from "./street-art-tea.js";
import type { SignReq } from "./street-art-tea.js";
import { GFS } from "./street-local-tea.js";
import { SHOP_IDS, SHOP_PTS } from "./street-sim-tea.js";

const INK = "#3a2b3f"; // street-art-tea's LINE
const FONT = "'Arial Rounded MT Bold', 'Avenir Next', 'Trebuchet MS', sans-serif"; // street-art-tea's ROUND
const OUT = { stroke: INK, weight: 1.2, join: "round" as const, cap: "round" as const };
const CARS = ["#e63946", "#2ea3db", "#f6c445", "#3fb27f", "#ffffff", "#4a4e69", "#7b61c9"];

export type ShopKind = "clinic" | "fireArts" | "tacoTaxi" | "mosque" | "ramp" | "bahai";
export function shopKind(b: Bld): ShopKind | null {
  if (b.i === SHOP_IDS.clinic) return "clinic";
  if (b.i === SHOP_IDS.fireArts) return "fireArts";
  if (b.i === SHOP_IDS.tacoTaxi) return "tacoTaxi";
  if (b.i === SHOP_IDS.mosque) return "mosque";
  if (b.i === SHOP_IDS.bahai) return "bahai";
  if (b.sp === "ramp") return "ramp";
  return null;
}

// ── wall geometry ────────────────────────────────────────────────────────────

interface Wall { readonly a: Vec2; readonly c: Vec2; readonly len: number; readonly ux: number; readonly uy: number }
// The walls the view sees: edges facing south, as building() draws them.
function walls(b: Bld): Wall[] {
  const out: Wall[] = [];
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.5 || -(c[0] - a[0]) / len <= 0.15) continue;
    out.push({ a, c, len, ux: (c[0] - a[0]) / len, uy: (c[1] - a[1]) / len });
  }
  return out;
}
const longest = (ws: readonly Wall[]): Wall | undefined => ws.reduce<Wall | undefined>((m, w) => (m === undefined || w.len > m.len ? w : m), undefined);
// A point on a wall: s along it from a, z up from the ground.
const at = (w: Wall, s: number, z: number): Vec2 => [w.a[0] + w.ux * s, w.a[1] + w.uy * s - z];
const quad = (w: Wall, s0: number, s1: number, z0: number, z1: number): Vec2[] => [at(w, s0, z0), at(w, s1, z0), at(w, s1, z1), at(w, s0, z1)];
const quadCmds = (w: Wall, s0: number, s1: number, z0: number, z1: number): PathCommand[] => {
  const q = quad(w, s0, s1, z0, z1);
  return [["move", q[0]?.[0] ?? 0, q[0]?.[1] ?? 0], ...q.slice(1).map((p): PathCommand => ["line", p[0], p[1]]), ["close"]];
};
const lift = (r: readonly Vec2[], z: number): Vec2[] => r.map(([x, y]): Vec2 => [x, y - z]);
const shadow = (v: View, b: Bld): Drawing => v.polygon(b.ring.map(([x, y]): Vec2 => [x + 1.2, y + 1]), { fill: "rgba(40,60,30,0.22)" });
const wallsPath = (ws: readonly Wall[], z: number): PathCommand[] => ws.flatMap((w) => quadCmds(w, 0, w.len, 0, z));
const bldOf = (i: number): Bld | undefined => BLDS.find((b) => b.i === i);

// ── the drawings that replace building() ─────────────────────────────────────

export function shopFacade(v: View, b: Bld): Drawing {
  switch (shopKind(b)) {
    case "clinic": return clinic(v, b);
    case "fireArts": return fireArts(v, b);
    case "tacoTaxi": return tacoTaxi(v, b);
    case "ramp": return ramp(v, b);
    case "bahai": return georgian(v, b);
    case "mosque":
    case null:
      return null;
  }
}

// Southside Community Health Services' clinic at 10th Avenue: three storeys,
// pale grey panels below, a mosaic of orange tiles on top, a glass corner and a
// dark canopy marked SOUTHSIDE.
const CLINIC_H = 14;
const CLINIC_TOP = 9.4; // where the tiled storey starts
const TILES = ["#f28c28", "#f5a623", "#e8681c", "#ffb85c", "#d9541a", "#ffcf87"];
// Note: /_content/map/notes/Southside_Clinic.doc.card
function clinic(v: View, b: Bld): Drawing {
  const ws = walls(b);
  const main = longest(ws);
  if (!main) return null;
  const tiles: PathCommand[][] = TILES.map(() => []);
  const panelLines: PathCommand[] = [];
  const glass: PathCommand[] = [];
  const T = 1.05;
  for (const w of ws) {
    for (let s = 0; s + 0.2 < w.len; s += T) {
      for (let z = CLINIC_TOP; z + 0.2 < CLINIC_H - 0.5; z += T) {
        const k = Math.floor(hash(b.i, Math.round(s * 10), Math.round(z * 10)) * TILES.length);
        tiles[k]?.push(...quadCmds(w, s, Math.min(w.len, s + T), z, Math.min(CLINIC_H - 0.5, z + T)));
      }
    }
    for (let s = 3.2; s < w.len - 1; s += 3.2) panelLines.push(["move", ...at(w, s, 0.2)], ["line", ...at(w, s, CLINIC_TOP)]);
    panelLines.push(["move", ...at(w, 0, 4.7)], ["line", ...at(w, w.len, 4.7)]);
    // ribbon windows on the two lower floors
    if (w.len > 8) {
      glass.push(...quadCmds(w, 1.2, w.len - 1.2, 1.4, 3.9), ...quadCmds(w, 1.2, w.len - 1.2, 6.0, 8.4));
      for (let s = 2.5; s < w.len - 3; s += 4.4) glass.push(...quadCmds(w, s, s + 1.6, 10.6, 12.6));
    }
  }
  // the glass corner: the short wall at the corner and the west end of the main wall
  const corner = ws.filter((w) => w !== main);
  const cornerGlass = [...corner.map((w) => quad(w, 0, w.len, 0.2, CLINIC_H - 0.4)), quad(main, main.len - 6, main.len, 0.2, CLINIC_H - 0.4)];
  // the canopy over the entrance, near the corner
  const c0 = main.len - 21;
  const c1 = main.len - 8;
  const p0 = at(main, c0, 4.9);
  const p1 = at(main, c1, 4.9);
  const drop = 2.4;
  const canopy: Vec2[] = [p0, p1, [p1[0], p1[1] + drop], [p0[0], p0[1] + drop]];
  const roof = lift(b.ring, CLINIC_H);
  const rc: Vec2 = [roof.reduce((a, p) => a + p[0], 0) / roof.length, roof.reduce((a, p) => a + p[1], 0) / roof.length];
  return [
    shadow(v, b),
    v.path(wallsPath(ws, CLINIC_H), { fill: "#e3e6ea", ...OUT }),
    tiles.map((t, k) => t.length > 0 && v.path(t, { fill: TILES[k] ?? "#f28c28" })),
    v.path(panelLines, { stroke: "#c3c8cf", weight: 0.35 }),
    v.path(glass, { fill: "#4f6d86", stroke: "#2f3e4f", weight: 0.3 }),
    cornerGlass.map((q) => [
      v.polygon(q, { fill: "#a9dcec", stroke: "#2f3e4f", weight: 0.4 }),
      v.clip(q, [0, 1, 2].map((k) => v.line((q[0]?.[0] ?? 0) - 2 + k * 2.6, q[0]?.[1] ?? 0, (q[0]?.[0] ?? 0) + 1.5 + k * 2.6, (q[3]?.[1] ?? 0), { stroke: "rgba(255,255,255,0.7)", weight: 0.5 }))),
    ]),
    // a door under the canopy
    v.polygon(quad(main, c0 + 4.5, c0 + 8.5, 0, 3.9), { fill: "#8fc4d8", stroke: "#2f3e4f", weight: 0.35 }),
    v.polygon(canopy, { fill: "#23262e", stroke: INK, weight: 0.5 }),
    v.text("SOUTHSIDE", { x: (p0[0] + p1[0]) / 2, y: (p0[1] + p1[1]) / 2 + drop / 2 + 0.1 }, { size: 1.85, font: FONT, style: "bold", fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
    v.polygon(roof, { fill: "#c9ced6", ...OUT }),
    v.polygon(v.offset(roof, -1.1), { stroke: "rgba(255,255,255,0.65)", weight: 0.7, fill: "transparent" }),
    v.roundRect(rc[0] - 5, rc[1] - 3, 4.5, 3, 0.6, { fill: "#a4aab4", stroke: INK, weight: 0.4 }),
    v.roundRect(rc[0] + 2, rc[1] + 1, 3.4, 2.4, 0.6, { fill: "#a4aab4", stroke: INK, weight: 0.4 }),
  ];
}

// The Chicago Avenue Fire Arts Center: a dark brown brick front with a stepped
// parapet on Chicago Avenue, and a long white-painted brick wing marked
// HOTHOUSE with a mural of hexagons and flames.
const FRONT_W = 15;
const FRONT_H = 14;
const WING_H = 9;
const HEX_COLS = ["#e63946", "#ffd23f", "#2ea3db", "#3fb27f", "#7b61c9", "#ff8fc6", "#f28f3b"];
function fireFrontSplit(b: Bld): { main: Wall; xb: number; west: boolean } | null {
  const main = longest(walls(b));
  if (!main) return null;
  const west = main.c[0] < main.a[0]; // the wall runs east to west
  const front0 = west ? main.len - FRONT_W : 0;
  return { main, xb: at(main, west ? front0 : FRONT_W, 0)[0], west };
}
// The open door where the forge burns, in the wing next to the front.
function forgeDoor(b: Bld): { q: Vec2[]; c: Vec2 } | null {
  const f = fireFrontSplit(b);
  if (!f) return null;
  const s0 = f.west ? f.main.len - FRONT_W - 6.5 : FRONT_W + 2.5;
  const q = quad(f.main, s0, s0 + 4, 0, 3.6);
  return { q, c: at(f.main, s0 + 2, 1.8) };
}
// The solar panels on the roof (OSM's array over the wing), raised to height z.
function solar(v: View, z: number): Drawing {
  const r = Array.from({ length: GFS.solar.length >> 1 }, (_, k): Vec2 => toPx((GFS.solar[k * 2] ?? 0) / 2, (GFS.solar[k * 2 + 1] ?? 0) / 2 - z / 0.95));
  if (r.length < 3) return null;
  const xs = r.map((p) => p[0]);
  const ys = r.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) + 0.6, Math.max(...xs) - 0.6, Math.min(...ys) + 0.6, Math.max(...ys) - 0.6];
  const grid: PathCommand[] = [];
  for (let x = x0 + 1.6; x < x1 - 0.4; x += 1.6) grid.push(["move", x, y0], ["line", x, y1]);
  for (let y = y0 + (y1 - y0) / 3; y < y1 - 0.4; y += (y1 - y0) / 3) grid.push(["move", x0, y], ["line", x1, y]);
  return [
    v.rect(x0, y0, x1 - x0, y1 - y0, { fill: "#2c3e6b", stroke: "#1b2540", weight: 0.35 }),
    v.path(grid, { stroke: "rgba(170,195,235,0.7)", weight: 0.15 }),
    v.line(x0 + 0.3, y0 + 0.3, x1 - 0.3, y0 + 0.3, { stroke: "rgba(255,255,255,0.45)", weight: 0.25 }),
  ];
}
// Note: /_content/map/notes/Fire_Arts_Center.doc.card
function fireArts(v: View, b: Bld): Drawing {
  const f = fireFrontSplit(b);
  if (!f) return null;
  const { main, xb, west } = f;
  const fs0 = west ? main.len - FRONT_W : 0;
  const fs1 = west ? main.len : FRONT_W;
  const ws0 = west ? 0 : FRONT_W;
  const ws1 = west ? main.len - FRONT_W : main.len;
  const [x0, y0, x1, y1] = b.box;
  const frontBox: Vec2[] = west ? [[x0 - 3, y0 - 30], [xb, y0 - 30], [xb, y1 + 3], [x0 - 3, y1 + 3]] : [[xb, y0 - 30], [x1 + 3, y0 - 30], [x1 + 3, y1 + 3], [xb, y1 + 3]];
  const wingBox: Vec2[] = west ? [[xb, y0 - 30], [x1 + 3, y0 - 30], [x1 + 3, y1 + 3], [xb, y1 + 3]] : [[x0 - 3, y0 - 30], [xb, y0 - 30], [xb, y1 + 3], [x0 - 3, y1 + 3]];
  // brick coursing
  const brick: PathCommand[] = [];
  for (let z = 0.9; z < FRONT_H; z += 0.9) brick.push(["move", ...at(main, fs0, z)], ["line", ...at(main, fs1, z)]);
  const whiteBrick: PathCommand[] = [];
  for (let z = 0.8; z < WING_H; z += 0.8) whiteBrick.push(["move", ...at(main, ws0, z)], ["line", ...at(main, ws1, z)]);
  // the stepped parapet, rising above the front's roof
  const fm = (fs0 + fs1) / 2;
  const steps: [number, number][] = [[fs0, FRONT_H + 0.8], [fs0 + 3, FRONT_H + 0.8], [fs0 + 3, FRONT_H + 2], [fm - 2.4, FRONT_H + 2], [fm - 2.4, FRONT_H + 3.4], [fm + 2.4, FRONT_H + 3.4], [fm + 2.4, FRONT_H + 2], [fs1 - 3, FRONT_H + 2], [fs1 - 3, FRONT_H + 0.8], [fs1, FRONT_H + 0.8]];
  const parapet: Vec2[] = [at(main, fs0, FRONT_H - 0.2), ...steps.map(([s, z]) => at(main, s, z)), at(main, fs1, FRONT_H - 0.2)];
  // three tall panels
  const pw = 3.1;
  const gap = (FRONT_W - pw * 3) / 4;
  const panels = [0, 1, 2].map((k) => quad(main, fs0 + gap + k * (pw + gap), fs0 + gap + k * (pw + gap) + pw, 0.5, 9.2));
  const band = quad(main, fs0 + 0.6, fs1 - 0.6, 9.7, 13.1);
  const bc = at(main, fm, 11.4);
  // the mural on the wing: hexagons and flames
  const mural: Drawing[] = [];
  const door = forgeDoor(b);
  for (let s = ws0 + 1.6, k = 0; s < ws1 - 1; s += 2.3, k++) {
    if (door && Math.abs(at(main, s, 0)[0] - door.c[0]) < 3.2) continue;
    const z = 2 + (k % 3) * 1.9 + hash(b.i, k, 7) * 0.4;
    const [cx, cy] = at(main, s, z);
    if (k % 3 === 2) {
      // a flame: a teardrop, red outside and yellow within
      mural.push(
        v.curve([[cx, cy - 1.9], [cx + 0.9, cy - 0.3], [cx + 0.6, cy + 0.8], [cx - 0.6, cy + 0.8], [cx - 0.9, cy - 0.3]], true, { fill: "#e8461c" }),
        v.curve([[cx, cy - 0.8], [cx + 0.45, cy + 0.1], [cx, cy + 0.65], [cx - 0.45, cy + 0.1]], true, { fill: "#ffd23f" }),
      );
    } else {
      const r = 1.05;
      mural.push(v.polygon(Array.from({ length: 6 }, (_, j): Vec2 => [cx + Math.cos((j / 6) * Math.PI * 2) * r, cy + Math.sin((j / 6) * Math.PI * 2) * r]), { fill: HEX_COLS[(k * 3 + Math.floor(hash(b.i, k, 8) * 4)) % HEX_COLS.length] ?? "#2ea3db", stroke: INK, weight: 0.25 }));
    }
  }
  const hm = at(main, (ws0 + ws1) / 2, WING_H - 1.3);
  return [
    shadow(v, b),
    // the wing: white-painted brick, a lower roof
    v.clip(wingBox, [
      v.polygon(quad(main, ws0, ws1, 0, WING_H), { fill: "#f6f3ec", ...OUT }),
      v.path(whiteBrick, { stroke: "#e0dbcf", weight: 0.25 }),
      mural,
      v.polygon(lift(b.ring, WING_H), { fill: "#b9b3a6", ...OUT }),
      solar(v, WING_H),
    ]),
    v.text("HOTHOUSE", { x: hm[0], y: hm[1] }, { size: 2.1, font: FONT, style: "bold", fill: "#2b2140", align: "center", valign: "middle", overlay: true }),
    door && v.polygon(door.q, { fill: "#2a1a14", stroke: INK, weight: 0.4 }),
    // the brick front
    v.clip(frontBox, [
      v.polygon(quad(main, fs0, fs1, 0, FRONT_H), { fill: "#5a3628", ...OUT }),
      v.polygon(lift(b.ring, FRONT_H), { fill: "#7a5240", ...OUT }),
      solar(v, FRONT_H),
    ]),
    v.path(brick, { stroke: "#704634", weight: 0.25 }),
    v.polygon(parapet, { fill: "#5a3628", stroke: INK, weight: 0.6, join: "round" }),
    v.path(steps.map(([s, z], k): PathCommand => (k === 0 ? ["move", ...at(main, s, z - 0.45)] : ["line", ...at(main, s, z - 0.45)])), { stroke: "#d8b27a", weight: 0.35 }),
    [fs0 + 1.5, fm, fs1 - 1.5].map((s) => {
      const [dx, dy] = at(main, s, FRONT_H + (s === fm ? 2.4 : 1.2) - 0.2);
      return v.polygon([[dx, dy - 0.5], [dx + 0.5, dy], [dx, dy + 0.5], [dx - 0.5, dy]], { fill: "#e9c88f" });
    }),
    panels.map((q) => v.polygon(q, { fill: "#3a241b", stroke: "#a77b58", weight: 0.35 })),
    v.polygon(band, { fill: "#efe0c2", stroke: INK, weight: 0.35 }),
    v.text("CHICAGO AVENUE", { x: bc[0], y: bc[1] - 0.68 }, { size: 1.15, font: FONT, style: "bold", fill: "#4a2a1c", align: "center", valign: "middle", overlay: true }),
    v.text("FIRE ARTS CENTER", { x: bc[0], y: bc[1] + 0.68 }, { size: 1.15, font: FONT, style: "bold", fill: "#4a2a1c", align: "center", valign: "middle", overlay: true }),
  ];
}

// Taco Taxi: a narrow one-storey storefront with a tall yellow front, the name
// in red and green outlined in white, a green Beetle painted under it and a
// cream awning. The front stands at the Lake Street edge of the footprint.
const TT_H = 5;
const TT_FRONT = 17.5;
function tacoFront(b: Bld): Wall | null {
  // the edge nearest Lake Street: the north side, the top of the footprint
  let best: Wall | null = null;
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 3) continue;
    const w: Wall = c[0] >= a[0] ? { a, c, len, ux: (c[0] - a[0]) / len, uy: (c[1] - a[1]) / len } : { a: c, c: a, len, ux: (a[0] - c[0]) / len, uy: (a[1] - c[1]) / len };
    if (Math.abs(w.uy) < 0.5 && (best === null || (a[1] + c[1]) / 2 < (best.a[1] + best.c[1]) / 2)) best = w;
  }
  return best;
}
// A VW Beetle in profile, facing right, its wheels on y = 0, 7 px long.
function beetle(v: View, body: string, trim: string): Drawing {
  const shell: Vec2[] = [[-3.5, -0.9], [-3.4, -1.9], [-2.6, -2.8], [-1.4, -3.7], [0.4, -3.8], [1.6, -3.2], [2.6, -2.1], [3.5, -1.6], [3.6, -0.9]];
  return [
    v.curve(shell, true, { fill: body, stroke: trim, weight: 0.35 }),
    v.polygon([[-1.3, -3.35], [0.3, -3.4], [1.4, -2.3], [-1.9, -2.3]], { fill: "#cfeefa", stroke: trim, weight: 0.25 }),
    v.line(-0.2, -3.4, -0.2, -2.3, { stroke: body, weight: 0.3 }),
    [-2.1, 2.2].map((x) => v.circle(x, -0.55, 0.85, { fill: "#2b2b2b", stroke: trim, weight: 0.2 })),
    [-2.1, 2.2].map((x) => v.circle(x, -0.55, 0.32, { fill: "#d8d8d8" })),
  ];
}
// The body, in building(): one storey, a flat roof.
// Note: /_content/map/notes/Taco_Taxi.doc.card
function tacoTaxi(v: View, b: Bld): Drawing {
  const ws = walls(b);
  return [
    shadow(v, b),
    ws.length > 0 && v.path(wallsPath(ws, TT_H), { fill: "#f2e6cf", ...OUT }),
    v.polygon(lift(b.ring, TT_H), { fill: "#d7c6a8", ...OUT }),
  ];
}
// The front, in the top picture so the neighbours' signs do not cover it: the
// yellow front stands on the roof's Lake Street edge, the awning hangs below it.
function tacoFrontArt(v: View): Drawing {
  const b = bldOf(SHOP_IDS.tacoTaxi);
  const f = b ? tacoFront(b) : null;
  if (!f) return null;
  const letters = (text: string, z: number, fill: string): Drawing => {
    const [x, y] = at(f, f.len / 2, z);
    return v.text(text, { x, y }, { size: 3.6, font: FONT, style: "bold", fill, align: "center", valign: "middle", halo: "rgba(255,255,255,0.9)", overlay: true });
  };
  const awn: Drawing[] = [];
  const n = Math.max(3, Math.round(f.len / 1.6));
  for (let k = 0; k < n; k++) {
    const s0 = (k / n) * f.len;
    const s1 = ((k + 1) / n) * f.len;
    const p = at(f, s0, TT_H);
    const q = at(f, s1, TT_H);
    const col = k % 2 === 0 ? "#fbf1d6" : "#efdfb4";
    awn.push(v.polygon([p, q, [q[0], q[1] + 1.7], [p[0], p[1] + 1.7]], { fill: col, stroke: INK, weight: 0.3 }));
    awn.push(v.arc((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 1.7, (s1 - s0) / 2, 0, Math.PI, { fill: col, stroke: INK, weight: 0.3 }));
  }
  const mural = at(f, f.len / 2, TT_H + 0.9);
  return [
    v.polygon(quad(f, -0.2, f.len + 0.2, TT_H, TT_FRONT), { fill: "#ffe100", ...OUT }),
    v.at({ translate: mural, scale: 0.62 }, beetle(v, "#1f9a3e", "#145a26")),
    letters("TAXI", TT_H + 6.6, "#1a9e3a"),
    letters("TACO", TT_H + 9.9, "#e2231a"),
    awn,
  ];
}

// Parking ramps, seen from the front like the other buildings: tall concrete
// walls with an open slot on each of four levels, car fronts peeking out of the
// dark gaps, a stair and elevator tower at one end carrying the P sign, and a
// plain concrete roof.
const LEVELS = 5;
const RAMP_H = 20;
const TOWER_W = 6;
const TOWER_H = RAMP_H + 5;
const SLOT0 = 1.5; // the solid band at the bottom of each level
const SLOT_TOP = 0.35; // the slab edge at the top of each level
// The stair tower stands at the west end of the longest front wall.
function rampTower(b: Bld): { w: Wall; s0: number; s1: number } | null {
  const w = longest(walls(b));
  if (!w || w.len < TOWER_W + 6) return null;
  const s0 = w.ux > 0 ? 1.2 : w.len - 1.2 - TOWER_W;
  return { w, s0, s1: s0 + TOWER_W };
}
// The openings on every level, between piers: [wall, s0, s1, z0, z1].
function rampSlots(b: Bld): [Wall, number, number, number, number][] {
  const L = RAMP_H / LEVELS;
  const out: [Wall, number, number, number, number][] = [];
  for (const w of walls(b)) {
    const n = Math.max(1, Math.round(w.len / 5.5));
    const bay = w.len / n;
    for (let k = 0; k < LEVELS; k++) {
      for (let j = 0; j < n; j++) {
        const s0 = j * bay + (j === 0 ? 0.9 : 0.4);
        const s1 = (j + 1) * bay - (j === n - 1 ? 0.9 : 0.4);
        if (s1 - s0 > 0.8) out.push([w, s0, s1, k * L + SLOT0, (k + 1) * L - SLOT_TOP]);
      }
    }
  }
  return out;
}
function ramp(v: View, b: Bld): Drawing {
  const ws = walls(b);
  const stripe = b.info?.n === "Purple Ramp" ? "#7b61c9" : "#2e86de";
  const L = RAMP_H / LEVELS;
  const slots = rampSlots(b);
  const gaps: PathCommand[] = [];
  const lips: PathCommand[] = [];
  const bodies: PathCommand[][] = CARS.map(() => []);
  const glass: PathCommand[] = [];
  const lamps: Drawing[] = [];
  for (const [n, [w, s0, s1, z0, z1]] of slots.entries()) {
    gaps.push(...quadCmds(w, s0, s1, z0, z1));
    lips.push(["move", ...at(w, s0, z0)], ["line", ...at(w, s1, z0)]);
    // car fronts parked nose-out, sitting on the deck
    for (let s = s0 + 0.3; s + 2.4 < s1; s += 2.8) {
      const hh = hash(b.i, n, Math.round(s * 10));
      if (hh > 0.62) continue;
      const col = Math.floor(hash(b.i, n, Math.round(s * 10) + 5) * CARS.length);
      bodies[col]?.push(...quadCmds(w, s, s + 2.4, z0 + 0.05, z0 + 1.05));
      glass.push(...quadCmds(w, s + 0.4, s + 2.0, z0 + 1.05, Math.min(z1 - 0.1, z0 + 1.65)));
      const p = at(w, s + 0.45, z0 + 0.6);
      const q = at(w, s + 1.95, z0 + 0.6);
      lamps.push(v.circle(p[0], p[1], 0.2, { fill: "#fff6c8" }), v.circle(q[0], q[1], 0.2, { fill: "#fff6c8" }));
    }
  }
  const stripes: PathCommand[] = ws.flatMap((w) => Array.from({ length: LEVELS }, (_, k): PathCommand[] => [["move", ...at(w, 0, k * L + SLOT0 * 0.45)], ["line", ...at(w, w.len, k * L + SLOT0 * 0.45)]]).flat());
  const roof = lift(b.ring, RAMP_H);
  const t = rampTower(b);
  return [
    shadow(v, b),
    ws.length > 0 && v.path(wallsPath(ws, RAMP_H), { fill: "#d9d6cf", ...OUT }),
    v.path(stripes, { stroke: stripe, weight: 0.3 }),
    gaps.length > 0 && v.path(gaps, { fill: "#30343f" }),
    bodies.map((c, k) => c.length > 0 && v.path(c, { fill: CARS[k] ?? "#fff", stroke: "#1d1f26", weight: 0.2 })),
    glass.length > 0 && v.path(glass, { fill: "#7d93a8", stroke: "#1d1f26", weight: 0.15 }),
    lamps,
    lips.length > 0 && v.path(lips, { stroke: "#9a9890", weight: 0.3 }),
    // the plain concrete roof inside a parapet rim, and a stair hut at the back corner
    v.polygon(roof, { fill: "#d2cfc7", ...OUT }),
    v.polygon(v.offset(roof, -1.6), { fill: "#c2bfb7", stroke: "rgba(90,88,80,0.35)", weight: 0.4, join: "round" }),
    roofPoles(v, roof),
    backHut(v, roof),
    t && rampTowerArt(v, t),
  ];
}
function rampTowerArt(v: View, t: { w: Wall; s0: number; s1: number }): Drawing {
  const { w, s0, s1 } = t;
  const a = at(w, s0, TOWER_H);
  const c = at(w, s1, TOWER_H);
  const D = 4; // the tower's depth, back into the roof
  return [
    v.polygon([a, c, [c[0], c[1] - D], [a[0], a[1] - D]], { fill: "#b9b5ab", ...OUT }),
    v.polygon(quad(w, s0, s1, 0, TOWER_H), { fill: "#cfcabf", ...OUT }),
    // the elevator's glass shaft and the stair windows
    v.polygon(quad(w, s0 + 0.8, s0 + 2.3, 0.4, TOWER_H - 5.6), { fill: "#8fc3d4", stroke: "#2f3e4f", weight: 0.3 }),
    v.line(...at(w, s0 + 1.55, 0.4), ...at(w, s0 + 1.55, TOWER_H - 5.6), { stroke: "rgba(255,255,255,0.6)", weight: 0.25 }),
    Array.from({ length: LEVELS }, (_, k) => v.polygon(quad(w, s0 + 3, s1 - 0.7, k * (RAMP_H / LEVELS) + 1.4, k * (RAMP_H / LEVELS) + 2.6), { fill: "#5d6f80", stroke: "#2f3e4f", weight: 0.25 })),
    v.polygon(quad(w, s0 + 0.7, s0 + 2.4, 0, 2.4), { fill: "#5d6f80", stroke: INK, weight: 0.3 }),
  ];
}
// Light poles standing on the roof deck, about 28 px apart.
function roofPoles(v: View, roof: readonly Vec2[]): Drawing {
  const xs = roof.map((p) => p[0]);
  const ys = roof.map((p) => p[1]);
  const out: Drawing[] = [];
  for (let y = Math.min(...ys) + 14; y < Math.max(...ys) - 8; y += 28) {
    for (let x = Math.min(...xs) + 14; x < Math.max(...xs) - 8; x += 28) {
      if (!inPoly([x, y], v.offset(roof, -4))) continue;
      out.push(
        v.ellipse(x + 1.2, y + 0.3, 1.4, 0.5, { fill: "rgba(40,40,40,0.18)" }),
        v.line(x, y, x, y - 6, { stroke: "#6d7280", weight: 0.5 }),
        v.line(x - 1.2, y - 6, x + 1.2, y - 6, { stroke: "#6d7280", weight: 0.5, cap: "round" }),
        v.circle(x - 1.2, y - 5.8, 0.4, { fill: "#f2f0e6", stroke: INK, weight: 0.15 }),
        v.circle(x + 1.2, y - 5.8, 0.4, { fill: "#f2f0e6", stroke: INK, weight: 0.15 }),
      );
    }
  }
  return out;
}
// A second stair hut on the roof, at the back (north-east) corner.
function backHut(v: View, roof: readonly Vec2[]): Drawing {
  const c = roof.reduce((m, p) => (p[0] - p[1] > m[0] - m[1] ? p : m), roof[0] ?? [0, 0]);
  const x = c[0] - 9;
  const y = c[1] + 9;
  return [
    v.rect(x + 0.8, y + 0.6, 6, 1.4, { fill: "rgba(40,40,40,0.2)" }),
    v.rect(x, y - 4, 6, 4.5, { fill: "#cfcabf", stroke: INK, weight: 0.6 }),
    v.polygon([[x, y - 4], [x + 6, y - 4], [x + 6, y - 7], [x, y - 7]], { fill: "#b9b5ab", stroke: INK, weight: 0.6 }),
    v.rect(x + 2.2, y - 2.6, 1.6, 3.1, { fill: "#5d6f80", stroke: INK, weight: 0.3 }),
  ];
}
// The P sign standing on top of the stair tower.
function rampSign(v: View, b: Bld): Drawing {
  const t = rampTower(b);
  if (!t) return null;
  const [x, y] = at(t.w, (t.s0 + t.s1) / 2, TOWER_H);
  const S = 7;
  return [
    v.line(x, y - 2, x, y - 3.5, { stroke: INK, weight: 0.8 }),
    v.roundRect(x - S / 2, y - 3.5 - S, S, S, 1.4, { fill: "#2e86de", stroke: "#ffffff", weight: 0.7 }),
    v.roundRect(x - S / 2, y - 3.5 - S, S, S, 1.4, { stroke: INK, weight: 0.35, fill: "transparent" }),
    v.text("P", { x, y: y - 3.5 - S / 2 + 0.3 }, { size: 5.6, font: FONT, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}

// The Baha'i Center of Minneapolis: a two-storey red-brick Georgian colonial
// front with a white two-storey portico of four round columns under a
// pediment that holds a small green nine-pointed star, arched windows below,
// a white central door, a tall chimney at one side, steps and low shrubs.
const GEO_H = 10;
const BRICK = "#b4533c";
const TRIM = "#f6f3ec";
function nineStar(v: View, x: number, y: number, r: number, fill: string): Drawing {
  return v.polygon(Array.from({ length: 18 }, (_, k): Vec2 => {
    const a = (k / 18) * Math.PI * 2 - Math.PI / 2;
    const rr = k % 2 === 0 ? r : r * 0.55;
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
  }), { fill, stroke: "#1f5f3a", weight: 0.12 });
}
function georgian(v: View, b: Bld): Drawing {
  // The footprint is irregular; the house is drawn on its bounding box, a
  // plain block with one front wall on the south side.
  const [bx0, by0, bx1, by1] = b.box;
  const ring: Vec2[] = [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]];
  const main: Wall = { a: [bx1, by1], c: [bx0, by1], len: bx1 - bx0, ux: -1, uy: 0 };
  const ws = [main];
  const m = main.len / 2;
  const F = 2; // how far the portico stands out from the wall
  const fwd = (s: number, z: number, f = F): Vec2 => {
    const [x, y] = at(main, s, z);
    return [x, y + f];
  };
  const fq = (s0: number, s1: number, z0: number, z1: number, f = F): Vec2[] => [fwd(s0, z0, f), fwd(s1, z0, f), fwd(s1, z1, f), fwd(s0, z1, f)];
  const courses: PathCommand[] = [];
  for (const w of ws) for (let z = 0.8; z < GEO_H - 0.7; z += 0.8) courses.push(["move", ...at(w, 0, z)], ["line", ...at(w, w.len, z)]);
  const sides = [7, 10.5].flatMap((d) => [m - d, m + d]).filter((s) => s > 1.4 && s < main.len - 1.4);
  const arch = (s: number): Vec2[] => [
    at(main, s - 0.8, 1), at(main, s + 0.8, 1),
    ...Array.from({ length: 7 }, (_, k): Vec2 => {
      const a = (k / 6) * Math.PI;
      return at(main, s + Math.cos(a) * 0.8, 3.4 + Math.sin(a) * 0.8);
    }),
  ];
  // a hipped roof: each eave edge rises to a shrunken ridge
  const eave = lift(ring, GEO_H);
  const rc: Vec2 = [eave.reduce((s, p) => s + p[0], 0) / eave.length, eave.reduce((s, p) => s + p[1], 0) / eave.length];
  const ridge = eave.map(([x, y]): Vec2 => [rc[0] + (x - rc[0]) * 0.55, rc[1] + (y - rc[1]) * 0.12 - 3]);
  const faces = eave.map((p, i) => {
    const q = eave[(i + 1) % eave.length] ?? p;
    const south = q[0] < p[0]; // a clockwise ring runs east to west along its south side
    return v.polygon([p, q, ridge[(i + 1) % ridge.length] ?? q, ridge[i] ?? p], { fill: south ? "#6b7380" : "#56606c", stroke: INK, weight: 0.4, join: "round" });
  });
  const cols = [m - 3.9, m - 1.3, m + 1.3, m + 3.9];
  const chim = main.ux > 0 ? 1 : main.len - 2.6;
  const shrubs = [5.6, 8.6, 11.6].flatMap((d) => [m - d, m + d]).filter((s) => s > 0.8 && s < main.len - 0.8);
  return [
    v.polygon(ring.map(([x, y]): Vec2 => [x + 1.2, y + 1]), { fill: "rgba(40,60,30,0.22)" }),
    v.path(wallsPath(ws, GEO_H), { fill: BRICK, ...OUT }),
    v.path(courses, { stroke: "#9c4431", weight: 0.2 }),
    ws.map((w) => v.polygon(quad(w, 0, w.len, GEO_H - 0.8, GEO_H), { fill: TRIM, stroke: INK, weight: 0.3 })),
    // arched windows below, sash windows above (behind the portico too)
    sides.map((s) => v.polygon(arch(s), { fill: "#3d5566", stroke: TRIM, weight: 0.45, join: "round" })),
    [...sides, m - 2.6, m + 2.6].map((s) => [
      v.polygon(quad(main, s - 0.8, s + 0.8, 5.6, 8.1), { fill: "#3d5566", stroke: TRIM, weight: 0.45 }),
      v.line(...at(main, s - 0.8, 6.85), ...at(main, s + 0.8, 6.85), { stroke: TRIM, weight: 0.25 }),
    ]),
    // the white door with a fanlight
    v.polygon(quad(main, m - 1, m + 1, 0, 3.2), { fill: "#fbfaf6", stroke: INK, weight: 0.35 }),
    v.arc(...at(main, m, 3.2), 1, Math.PI, Math.PI * 2, { fill: "#cfe3ea", stroke: INK, weight: 0.3 }),
    v.line(...at(main, m, 0.2), ...at(main, m, 3.1), { stroke: "#d9d4c8", weight: 0.25 }),
    faces,
    v.polygon(ridge, { fill: "#6b7380", stroke: INK, weight: 0.4, join: "round" }),
    // the chimney at the side
    v.polygon(quad(main, chim, chim + 1.6, GEO_H - 1, GEO_H + 7), { fill: "#a84a35", stroke: INK, weight: 0.5 }),
    v.polygon(quad(main, chim - 0.25, chim + 1.85, GEO_H + 7, GEO_H + 7.7), { fill: TRIM, stroke: INK, weight: 0.35 }),
    // the portico: floor, columns, entablature and pediment
    v.polygon([at(main, m - 4.7, 0.6), at(main, m + 4.7, 0.6), fwd(m + 4.7, 0.6), fwd(m - 4.7, 0.6)], { fill: "#ece8df", stroke: INK, weight: 0.3 }),
    v.polygon(fq(m - 4.7, m + 4.7, 0, 0.6), { fill: "#d8d3c8", stroke: INK, weight: 0.3 }),
    cols.map((s) => [
      v.polygon(fq(s - 0.45, s + 0.45, 0.6, 7.6), { fill: "#ffffff", stroke: INK, weight: 0.3 }),
      v.polygon(fq(s + 0.1, s + 0.45, 0.6, 7.6), { fill: "#e3ddd2" }),
      v.polygon(fq(s - 0.65, s + 0.65, 7.2, 7.6), { fill: "#ffffff", stroke: INK, weight: 0.25 }),
    ]),
    v.polygon(fq(m - 4.8, m + 4.8, 7.6, 8.6), { fill: TRIM, stroke: INK, weight: 0.35 }),
    v.polygon([fwd(m - 5.1, 8.6), fwd(m + 5.1, 8.6), fwd(m, 11.4)], { fill: TRIM, stroke: INK, weight: 0.4, join: "round" }),
    v.polygon([fwd(m - 3.8, 8.95), fwd(m + 3.8, 8.95), fwd(m, 10.85)], { fill: "#ebe6db" }),
    nineStar(v, ...fwd(m, 9.65), 0.62, "#2e9e5b"),
    // steps down to the walk, and low shrubs along the front
    [0, 1, 2].map((k) => {
      const hw = 2.2 + k * 0.45;
      const [x0, y] = fwd(m - hw, 0, F + 0.55 * (k + 1));
      const [x1] = fwd(m + hw, 0, F + 0.55 * (k + 1));
      return v.polygon([[x0, y - (0.6 - k * 0.2)], [x1, y - (0.6 - k * 0.2)], [x1, y], [x0, y]], { fill: k % 2 === 0 ? "#d8d3c8" : "#e8e4dc", stroke: INK, weight: 0.25 });
    }),
    shrubs.map((s) => {
      const [x, y] = fwd(s, 0, 0.9);
      return v.ellipse(x, y - 0.5, 1.15, 0.85, { fill: "#4f9e3a", stroke: INK, weight: 0.3 });
    }),
  ];
}

// ── decorations that replace specialDecor() ──────────────────────────────────

// a name sign, placed by the map-wide sign layout (signSpot in street-art-tea.ts)
function sign(vv: View, x: number, y: number, text: string, bg: string, fg: string, bulbs: boolean): Drawing {
  const part = partOf(vv);
  if (part?.part === "still") return null; // sized by its text: drawn on the canvas (Note: /_content/map/notes/Flat_Map.doc.card)
  const v = part?.full ?? vv;
  const spot = signSpot(text, x, y);
  if (spot === null) return null;
  const o = { size: 5.2, font: FONT, fill: fg, align: "center" as const, valign: "middle" as const, overlay: true };
  const w = Math.max(14, v.textWidth(text, o) + 5);
  const k = spot.s;
  return [
    v.line(spot.x - w * 0.3 * k, spot.y, x - w * 0.3 * k, y + 3, { stroke: INK, weight: 0.8 * k }),
    v.line(spot.x + w * 0.3 * k, spot.y, x + w * 0.3 * k, y + 3, { stroke: INK, weight: 0.8 * k }),
    v.at({ translate: [spot.x, spot.y], scale: k }, [
      v.roundRect(-w / 2, -7.5, w, 8, 2, { fill: bg, stroke: INK, weight: 0.9 }),
      bulbs && Array.from({ length: Math.floor(w / 3) }, (_, j) => v.circle(-w / 2 + 1.5 + j * 3, -7.5, 0.6, { fill: "#ffe14d" })),
      v.text(text, { x: 0, y: -3.4 }, o),
    ]),
  ];
}
// the anchors of the signs shopDecor draws, for the sign layout
const fireSignAt = (b: Bld): Vec2 | null => {
  const f = fireFrontSplit(b);
  if (!f) return null;
  const [x, y] = at(f.main, f.west ? f.main.len - FRONT_W / 2 : FRONT_W / 2, FRONT_H + 6);
  return [x, y - 1];
};
const MOSQUE_NAME = "Abubakar As-Saddique";
// Note: /_content/map/notes/Islamic_Center.doc.card
const mosqueSignAt = (b: Bld): Vec2 => [(b.box[0] + b.box[2]) / 2, b.ring.reduce((m, p) => (p[1] < m[1] ? p : m), b.ring[0] ?? [0, 0])[1] - b.h - 2];
// Note: /_content/map/notes/Bahai_Center.doc.card
const bahaiSignAt = (b: Bld): Vec2 => [Math.max((b.box[0] + b.box[2]) / 2, MAP.x + 24), b.ring.reduce((m, p) => (p[1] < m[1] ? p : m), b.ring[0] ?? [0, 0])[1] - GEO_H - 4.5];
export function shopSignReqs(): SignReq[] {
  const out: SignReq[] = [];
  for (const b of BLDS) {
    const k = shopKind(b);
    const p = k === "fireArts" ? fireSignAt(b) : k === "mosque" ? mosqueSignAt(b) : k === "bahai" ? bahaiSignAt(b) : null;
    if (p) out.push({ x: p[0], y: p[1], text: k === "fireArts" ? "Fire Arts Center" : k === "mosque" ? MOSQUE_NAME : "Bahá'í Center", prio: 7 });
  }
  return out;
}
// A crescent, horns up, centred at (0, 0), radius r.
function crescent(v: View, r: number, fill: string): Drawing {
  const outer = Array.from({ length: 15 }, (_, k): Vec2 => {
    const a = Math.PI * 0.12 + (k / 14) * Math.PI * 0.76;
    return [-Math.cos(a) * r, Math.sin(a) * r];
  });
  const inner = Array.from({ length: 15 }, (_, k): Vec2 => {
    const a = Math.PI * 0.12 + ((14 - k) / 14) * Math.PI * 0.76;
    return [-Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.6 - r * 0.12];
  });
  return v.polygon([...outer, ...inner], { fill, stroke: "#8a6414", weight: 0.2, join: "round" });
}

export function shopDecor(v: View, b: Bld): Drawing {
  switch (shopKind(b)) {
    case "clinic":
    case "tacoTaxi":
      return null; // their names are on the building
    case "fireArts": {
      const p = fireSignAt(b);
      return p ? sign(v, p[0], p[1], "Fire Arts Center", "#2b2140", "#ffe14d", true) : null;
    }
    case "mosque": {
      // warm gold trim along the top of the walls, and a slim minaret with a crescent finial
      const ws = walls(b);
      const gold = "#d9a93a";
      const trim: PathCommand[] = ws.flatMap((w): PathCommand[] => [["move", ...at(w, 0, b.h - 0.9)], ["line", ...at(w, w.len, b.h - 0.9)]]);
      const corner = b.ring.reduce((m, p) => (p[0] - p[1] * 0.3 < m[0] - m[1] * 0.3 ? p : m), b.ring[0] ?? [0, 0]);
      const mx = corner[0] + 3;
      const base = corner[1] - b.h;
      const mh = 15;
      const name = MOSQUE_NAME;
      return [
        v.path(trim, { stroke: gold, weight: 0.7 }),
        v.polygon(lift(b.ring, b.h).map(([x, y]): Vec2 => [x, y]), { stroke: "rgba(236,196,90,0.85)", weight: 0.6, fill: "transparent", join: "round" }),
        v.rect(mx - 1.2, base - mh, 2.4, mh + 1.5, { fill: "#f5ecda", stroke: INK, weight: 0.6 }),
        [0.35, 0.7].map((t) => v.rect(mx - 1.4, base - mh * t - 0.4, 2.8, 0.8, { fill: gold, stroke: INK, weight: 0.3 })),
        v.rect(mx - 0.35, base - mh * 0.5 - 2, 0.7, 1.4, { fill: "#6b4f2a" }),
        v.polygon([[mx - 1.1, base - mh], [mx, base - mh - 2.6], [mx + 1.1, base - mh]], { fill: gold, stroke: INK, weight: 0.4, join: "round" }),
        v.line(mx, base - mh - 2.6, mx, base - mh - 3.6, { stroke: "#8a6414", weight: 0.35 }),
        v.at({ translate: [mx, base - mh - 4.4] }, crescent(v, 1.25, "#f2c14e")),
        sign(v, ...mosqueSignAt(b), name, "#fff3cf", INK, false),
      ];
    }
    case "ramp":
      return rampSign(v, b);
    case "bahai": {
      // a plain name sign: no steeple, no cross
      return sign(v, ...bahaiSignAt(b), "Bahá'í Center", "#fffbe8", INK, false);
    }
    case null:
      return null;
  }
}

// ── standing things: the food truck and Taco Taxi's Beetle ───────────────────

export interface ShopCard { readonly title: string; readonly lines: readonly string[] }
export const FOOD_TRUCK: ShopCard = {
  title: "Food truck",
  lines: [
    "Parked on the north side of Lake Street, on the lot",
    "across from Lupita's Nail Salon, near Eclipse Beauty.",
    "Always there in this map; its name is not on record here.",
    "Source: local knowledge; shop positions from OpenStreetMap.",
  ],
};
export const QUE_CHULA: ShopCard = {
  title: "Que Chula Es Puebla",
  lines: [
    "A taco truck, always parked on the lot east of Adam Travel",
    "on Lake Street.",
    "Sources: local knowledge; OpenStreetMap (taco truck).",
  ],
};
export const TACO_BEETLE: ShopCard = {
  title: "Taco Taxi's Beetle",
  lines: [
    "A yellow VW Beetle dressed as a taxi, with a checkered",
    "stripe and a roof light, at the curb in front of Taco Taxi.",
    "Taco Taxi: a taqueria at 1511 E Lake St since 2005.",
    "Sources: local knowledge; OpenStreetMap; Taco Taxi listings.",
  ],
};

const pt = (f: readonly number[]): Vec2 => toPx((f[0] ?? 0) / 2, (f[1] ?? 0) / 2);
// The truck stands on the south edge of the lot across Lake Street from Lupita's
// (its wheels at y), facing west; the Beetle at the south curb in front of Taco Taxi.
// Note: /_content/map/notes/Food_Truck.doc.card
export function foodTruckPos(): Vec2 {
  const [x] = pt(SHOP_PTS.lupita);
  return [x + 11, 491.2];
}
// The taco truck on the lot east of Adam Travel, at OpenStreetMap's point for
// Que Chula Es Puebla, wheels on the lot's south part, facing east.
const QUE_CHULA_POS: Vec2 = [418.5, 497];
interface TruckLook { readonly body: string; readonly cab: string; readonly stripe: string; readonly flip: number }
const TRUCKS: { readonly at: () => Vec2; readonly card: ShopCard; readonly look: TruckLook }[] = [
  { at: () => foodTruckPos(), card: FOOD_TRUCK, look: { body: "#2ec4b6", cab: "#ff5d8f", stripe: "#ff5d8f", flip: 1 } },
  { at: () => QUE_CHULA_POS, card: QUE_CHULA, look: { body: "#f6c445", cab: "#e63946", stripe: "#3fb27f", flip: -1 } },
];
export function beetlePos(): Vec2 {
  const tt = bldOf(SHOP_IDS.tacoTaxi);
  const [x] = tt ? [tt.box[2] - 1] : pt(SHOP_PTS.tacoTaxi);
  return [x + 3, 518.2];
}
const TRUCK_W = 14;
const TRUCK_H = 7.5;

function foodTruck(v: View, x0: number, y: number, look: TruckLook): Drawing {
  // drawn facing west about x = 0, then flipped for a truck facing east
  return v.at({ translate: [x0, 0], scale: [look.flip, 1] }, truckBody(v, 0, y, look));
}
function truckBody(v: View, x: number, y: number, look: TruckLook): Drawing {
  const l = x - TRUCK_W / 2;
  const r = x + TRUCK_W / 2;
  const top = y - TRUCK_H;
  const lights = ["#ff5d8f", "#ffd23f", "#4dd0e1", "#8bc34a", "#ff9800"];
  return [
    v.ellipse(x + 1, y + 0.3, TRUCK_W * 0.6, 1.4, { fill: "rgba(30,40,30,0.3)" }),
    // body, the cab at the west end
    v.roundRect(l + 3.2, top, TRUCK_W - 3.2, TRUCK_H - 0.8, 1.2, { fill: look.body, stroke: INK, weight: 0.6 }),
    v.path([["move", l + 3.4, y - 0.8], ["line", l, y - 0.8], ["line", l, top + 3.6], ["line", l + 1.2, top + 2], ["line", l + 3.4, top + 2], ["close"]], { fill: look.cab, stroke: INK, weight: 0.6, join: "round" }),
    v.polygon([[l + 0.5, top + 3.6], [l + 1.4, top + 2.5], [l + 2.9, top + 2.5], [l + 2.9, top + 3.8]], { fill: "#cfeefa", stroke: INK, weight: 0.3 }),
    // a magenta stripe and painted stars
    v.rect(l + 3.2, y - 2.6, TRUCK_W - 3.2, 0.9, { fill: look.stripe }),
    [0, 1, 2].map((k) => v.circle(l + 5 + k * 3.6, y - 1.5, 0.35, { fill: "#ffd23f" })),
    // the serving window with a striped awning
    v.rect(l + 5.2, top + 1.8, 6.4, 2.6, { fill: "#fff6d8", stroke: INK, weight: 0.35 }),
    [0, 1, 2, 3].map((k) => v.polygon([[l + 5 + k * 1.7, top + 1.6], [l + 6.7 + k * 1.7, top + 1.6], [l + 7 + k * 1.7, top + 2.6], [l + 5.3 + k * 1.7, top + 2.6]], { fill: k % 2 === 0 ? "#e63946" : "#ffffff", stroke: INK, weight: 0.2 })),
    v.rect(l + 5.2, top + 4.4, 6.4, 0.5, { fill: "#c58b4a", stroke: INK, weight: 0.2 }),
    // a menu board
    v.rect(r - 2.2, top + 1.8, 1.6, 2.4, { fill: "#2b2140", stroke: INK, weight: 0.2 }),
    [0, 1, 2].map((k) => v.line(r - 2, top + 2.3 + k * 0.6, r - 0.8, top + 2.3 + k * 0.6, { stroke: "#ffffff", weight: 0.15 })),
    // string lights along the roof
    v.path([["move", l + 3.2, top + 0.2], ["line", r, top + 0.2]], { stroke: "#4a3f45", weight: 0.2 }),
    Array.from({ length: 6 }, (_, k) => v.circle(l + 4 + k * 1.9, top + 0.5, 0.35, { fill: lights[k % lights.length] ?? "#ffd23f" })),
    [l + 2.4, r - 2.6].map((wx) => [v.circle(wx, y - 0.5, 1, { fill: "#2b2b2b", stroke: INK, weight: 0.3 }), v.circle(wx, y - 0.5, 0.4, { fill: "#d8d8d8" })]),
  ];
}

function taxiBeetle(v: View): Drawing {
  const [x, y] = beetlePos();
  const checks: Drawing[] = [];
  for (let k = 0; k < 12; k++) {
    for (let row = 0; row < 2; row++) {
      if ((k + row) % 2 === 0) checks.push(v.rect(-3.1 + k * 0.52, -1.75 + row * 0.42, 0.52, 0.42, { fill: "#1b1b1b" }));
    }
  }
  return v.at({ translate: [x, y] }, [
    v.ellipse(0.6, 0.15, 4.2, 0.9, { fill: "rgba(30,40,30,0.3)" }),
    beetle(v, "#ffd400", INK),
    v.rect(-3.1, -1.75, 6.24, 0.84, { fill: "#ffffff" }),
    checks,
    v.roundRect(-1.1, -4.6, 2, 0.85, 0.3, { fill: "#fff7b0", stroke: INK, weight: 0.25 }),
  ]);
}

// Static: add to the top picture (over buildings, with the GFS and furniture).
export function shopsStanding(v: View): Drawing {
  return [TRUCKS.map((t) => foodTruck(v, t.at()[0], t.at()[1], t.look)), tacoFrontArt(v), taxiBeetle(v)];
}

// The card under (x, y): the food truck or the Beetle; null elsewhere.
export function shopsAt(x: number, y: number): ShopCard | null {
  for (const t of TRUCKS) {
    const [tx, ty] = t.at();
    if (Math.abs(x - tx) < TRUCK_W / 2 + 1 && y > ty - TRUCK_H - 1 && y < ty + 1.5) return t.card;
  }
  const [bx, by] = beetlePos();
  if (Math.abs(x - bx) < 4.5 && y > by - 5.5 && y < by + 1.5) return TACO_BEETLE;
  return null;
}

// ── animation and night ──────────────────────────────────────────────────────

// The forge at the Fire Arts Center: a flickering glow in the open door and a
// few sparks. Per frame, a handful of shapes.
export function shopsLive(v: View, t: number): Drawing {
  const b = bldOf(SHOP_IDS.fireArts);
  const door = b ? forgeDoor(b) : null;
  if (!door) return null;
  const [cx, cy] = door.c;
  const fl = 0.55 + 0.25 * Math.sin(t * 9.1) + 0.15 * Math.sin(t * 23.7 + 1.3);
  return [
    v.polygon(door.q, { fill: `rgba(255,${Math.round(120 + 50 * fl)},40,${(0.55 + 0.35 * fl).toFixed(3)})` }),
    v.ellipse(cx, cy + 0.6, 1.3, 0.8, { fill: `rgba(255,241,168,${(0.6 + 0.4 * Math.min(1, fl)).toFixed(3)})` }),
    [0, 1, 2, 3].map((k) => {
      const u = (t * (0.9 + k * 0.17) + k * 0.29) % 1;
      const sx = cx + (hash(k, 71) - 0.5) * 3 + Math.sin(u * 6 + k) * 0.8;
      const sy = cy + 0.5 - u * 5.5;
      return v.circle(sx, sy, 0.32 * (1 - u) + 0.12, { fill: u < 0.5 ? `rgba(255,243,176,${(1 - u * 0.8).toFixed(3)})` : `rgba(255,154,60,${(1 - u * 0.8).toFixed(3)})` });
    }),
  ];
}

const glow = (v: View, x: number, y: number, r: number, rgb: string, a: number): Drawing =>
  v.circle(x, y, r, { fill: v.radialGradient(x, y, r, [[0, `rgba(${rgb},${a})`], [0.45, `rgba(${rgb},${(a * 0.4).toFixed(3)})`], [1, `rgba(${rgb},0)`]]) });

// The Midtown sign's green letters glow, and two spotlights on the roof shine
// up on the flag.
function midtownNight(v: View): Drawing {
  const b = BLDS.find((x) => x.sp === "midtown");
  if (!b) return null;
  const { mx, topY } = midtownTower(b);
  const o = { size: MIDTOWN_SIGN.size, font: MIDTOWN_SIGN.font, align: "center" as const, valign: "baseline" as const, overlay: true };
  const w = v.textWidth(MIDTOWN_SIGN.text, o);
  const cy = topY - 2 - MIDTOWN_SIGN.size * 0.35;
  const fx = mx + 2; // the flag: pole top at (fx, fy), 8 x 4.4 px
  const fy = topY - 12;
  const beam = (sx: number, sy: number): Drawing => v.polygon([[sx - 0.4, sy], [fx - 0.5, fy - 1.2], [fx + 8.6, fy + 5.2], [sx + 0.4, sy]], {
    fill: v.linearGradient(sx, sy, fx + 4, fy + 2, [[0, "rgba(255,246,214,0.6)"], [1, "rgba(255,246,214,0.12)"]]),
  });
  return [
    Array.from({ length: 5 }, (_, k) => glow(v, mx - 2 - w / 2 + (w * (k + 0.5)) / 5, cy, 7.5, "70,255,140", 0.5)),
    v.text(MIDTOWN_SIGN.text, { x: mx - 2, y: topY - 2 }, { ...o, fill: "rgba(120,255,170,0.95)" }),
    beam(mx - 4, topY + 0.8),
    beam(mx + 12, topY + 0.8),
    glow(v, fx + 4, fy + 2.2, 8, "255,248,225", 0.7),
    [mx - 4, mx + 12].map((x) => v.circle(x, topY + 0.8, 0.6, { fill: "#fff8d8" })),
  ];
}

// Night accents, for the screen-blended night picture (canvas px).
// Note: /_content/map/notes/Midtown_Global_Market.doc.card, /_content/map/notes/Midtown_Exchange.doc.card, /_content/map/notes/Southside_Clinic.doc.card
export function shopNight(v: View): Drawing {
  const out: Drawing[] = [];
  const cl = bldOf(SHOP_IDS.clinic);
  const clw = cl ? longest(walls(cl)) : undefined;
  if (cl && clw) {
    // vaporwave: pink at the glass corner, purple over the tiles, cyan under the canopy
    const corner = at(clw, clw.len - 2, 7);
    const tilesMid = at(clw, clw.len * 0.45, 11.5);
    const can = at(clw, clw.len - 14.5, 3.2);
    out.push(
      glow(v, corner[0], corner[1], 22, "255,80,200", 0.75),
      glow(v, tilesMid[0], tilesMid[1], 30, "150,80,255", 0.55),
      glow(v, can[0], can[1] + 3, 16, "60,235,255", 0.8),
      v.path([["move", ...at(clw, clw.len - 21, 4.6)], ["line", ...at(clw, clw.len - 8, 4.6)]], { stroke: "rgba(120,245,255,0.95)", weight: 0.6 }),
      v.path([["move", ...at(clw, 0, CLINIC_H - 0.4)], ["line", ...at(clw, clw.len, CLINIC_H - 0.4)]], { stroke: "rgba(255,110,220,0.9)", weight: 0.5 }),
    );
  }
  // the ramps' open levels, lit from inside
  for (const b of BLDS) {
    if (b.sp !== "ramp") continue;
    const slots = rampSlots(b);
    out.push(v.path(slots.flatMap(([w, s0, s1, z0, z1]) => quadCmds(w, s0, s1, z0, z1)), { fill: "rgba(255,236,190,0.32)" }));
    const t = rampTower(b);
    if (t) out.push(v.polygon(quad(t.w, t.s0 + 0.8, t.s0 + 2.3, 0.4, TOWER_H - 5.6), { fill: "rgba(170,230,255,0.6)" }));
  }
  out.push(midtownNight(v));
  const mr = bldOf(SHOP_IDS.midtownRamp);
  if (mr) {
    // the Midtown Exchange ramp: cold white floodlight
    const roof = lift(mr.ring, RAMP_H);
    const cx = (mr.box[0] + mr.box[2]) / 2;
    const cy = (mr.box[1] + mr.box[3]) / 2 - RAMP_H;
    const rr = Math.max(mr.box[2] - mr.box[0], mr.box[3] - mr.box[1]) * 0.85;
    out.push(glow(v, cx, cy, rr, "225,238,255", 0.85), v.polygon(roof, { fill: "rgba(210,228,255,0.35)" }));
    const xs = roof.map((p) => p[0]);
    const ys = roof.map((p) => p[1]);
    for (let k = 0; k < 6; k++) {
      const lx = Math.min(...xs) + ((k % 2) + 0.5) * ((Math.max(...xs) - Math.min(...xs)) / 2);
      const ly = Math.min(...ys) + (Math.floor(k / 2) + 0.5) * ((Math.max(...ys) - Math.min(...ys)) / 3);
      out.push(glow(v, lx, ly, 14, "235,244,255", 0.7), v.circle(lx, ly, 0.9, { fill: "#ffffff" }));
    }
  }
  const fa = bldOf(SHOP_IDS.fireArts);
  const door = fa ? forgeDoor(fa) : null;
  if (door) out.push(glow(v, door.c[0], door.c[1], 16, "255,140,40", 0.8));
  for (const t of TRUCKS) { const [tx, ty] = t.at(); out.push(glow(v, tx + t.look.flip, ty - TRUCK_H, 9, "255,210,120", 0.55)); }
  const [bx, by] = beetlePos();
  out.push(glow(v, bx - 0.1, by - 4.2, 4, "255,240,140", 0.8));
  const tt = bldOf(SHOP_IDS.tacoTaxi);
  if (tt) out.push(glow(v, (tt.box[0] + tt.box[2]) / 2, tt.box[1] - 10, 11, "255,225,60", 0.45));
  return out;
}
