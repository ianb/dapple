// A bright picture-book map of Powderhorn Park, Minneapolis, built on real
// data. Click a building or a tree to learn about it; use the key to light up
// houses by the year they were built, special places, or kinds of trees.
import type { DeepReadonly, Drawing, GesturesDecl, Msg, ParamValues, PointerMsg, ParamsDecl, PathCommand, Picture, RootDrawing, Util, Vec2, View } from "@ianb/dapple";
import { LANDMARKS, MGM_BUILDING, TACO_COUNT } from "./street-data-tea.js";
import { BARN_BUILDING, SHOP_IDS } from "./street-sim-tea.js";
import type { Bus, Car, Person } from "./street-sim-logic-tea.js";
import { LINES, initBuses, initCars, initPeople, stepBuses, stepCars, stepPeople } from "./street-sim-logic-tea.js";
import { CLOSED_EDGES, CLOSED_NODES, T_END, UNITS, UNIT_SAY, busBlocked, parade, paradeSkip, unitCard, streetClosed, unitPositions } from "./street-parade-tea.js";
import { SPECIES_SAY, BIRDS, island, lakeLife, reeds } from "./street-birds-tea.js";
import { MURAL_IMAGES, WALLS, muralBands, muralById, muralMd, muralTiles, muralsOf, placeTiles } from "./street-murals-art-tea.js";
import { GFS_CARDS, gfs, gfsAt, gfsGround, gfsKeepClear } from "./street-gfs-tea.js";
import { shopNight, shopSignReqs, shopsAt, shopsLive, shopsStanding } from "./street-shops-tea.js";
import type { GfsFeature } from "./street-gfs-tea.js";
import { PIERS } from "./street-local-tea.js";
import { CLOSE as FAIR_CLOSE, SETUP as FAIR_SETUP, fairAt, fairLive, fairSettled, fairStaged, fairStatic } from "./street-fair-tea.js";
import { parkGames, parkKids, PARK_FEATURES, PARK_STANDING_EXTRAS, parkAt, parkGround, parkStanding } from "./street-park-tea.js";
import { headlights, nightPic, people, signalState, signals, STOP_SIGNS, stopSigns, vehicles } from "./street-live-tea.js";
import {
  BLDS, HAND, busStopAt, signBoxes, isMuralHouse, parkingLots, setSignInputs, streetNameLabels, LAKE_C, LAKE_ST, LINE, MAP, MAP_CLIP, ROUND, STREET_PX, TREES_P,
  EMPTY_LOT_PX, LAND_PX, PARKING_PX, canopy, furniture, ground, hills, inPoly, marketDecor, isHouse, moonPuppet, standing, streets, sunPuppet, toPx,
} from "./street-art-tea.js";
import type { Bld, StandingExtra, TreeP } from "./street-art-tea.js";

// The canvas is only the map: a fixed viewport the page scales to the window.
// (canvas-loop fixes the canvas size when the module loads, so the viewport is
// one landscape size and the page letterboxes it.)
export const VW = 1440;
export const VH = 900;
export const canvas = { width: VW, height: VH };
export const gestures: GesturesDecl = { use: ["wheel", "pinch"], hint: "Scroll to pan, pinch to zoom" };

// The page's key (pagejs/ui.js) drives these through the figure's setParam.
// The zoom buttons and the night, parade and fair buttons are v.buttons on the map.
// the mural photos (street-murals-tea.ts), for the mural tiles and cards
export const images = { ...MURAL_IMAGES };

export const params = {
  highlight: { type: "text", default: "none", label: "Highlight", panel: false },
  favorites: { type: "boolean", default: false, label: "Local favorites", panel: false },
  favorite: { type: "text", default: "", label: "Open a favorite", panel: false },
  view: { type: "text", default: "", label: "View (zoom, x, y in map px)", panel: false },
} as const satisfies ParamsDecl;
// a button's zoom eases from one camera to the next
interface Glide { readonly from: Cam; readonly to: Cam; readonly t0: number }
const GLIDE_T = 0.28;
export interface Cam { readonly z: number; readonly cx: number; readonly cy: number }
const VC: Vec2 = [VW / 2, VH / 2];
// zoom levels sit on the renderer's 2^(1/4) scale steps, so a kept picture
// is rastered at exactly its level (fit-all is the largest step that fits)
const ZFIT = Math.pow(2, Math.floor(Math.log2(Math.min(VW / MAP.w, VH / MAP.h)) * 4) / 4);
const ZLEVELS = [ZFIT, Math.SQRT1_2, 1, Math.SQRT2, 2, 2 * Math.SQRT2, 4, 4 * Math.SQRT2].filter((z, i, a) => i === 0 || z > (a[0] ?? 0) * 1.15);
function clampCam(c: Cam): Cam {
  const z = Math.max(ZFIT, Math.min(4 * Math.SQRT2, c.z));
  const hw = VW / 2 / z;
  const hh = VH / 2 / z;
  const cx = hw * 2 >= MAP.w ? MAP.x + MAP.w / 2 : Math.max(MAP.x + hw, Math.min(MAP.x + MAP.w - hw, c.cx));
  const cy = hh * 2 >= MAP.h ? MAP.y + MAP.h / 2 : Math.max(MAP.y + hh, Math.min(MAP.y + MAP.h - hh, c.cy));
  return { z, cx, cy };
}
// zoom by a factor about a viewport point, to any scale (pinch)
function zoomFree(c: Cam, k: number, x: number, y: number): Cam {
  const z = Math.max(ZFIT, Math.min(4 * Math.SQRT2, c.z * k));
  const p = toMap(x, y, c);
  return clampCam({ z, cx: p[0] - (x - VC[0]) / z, cy: p[1] - (y - VC[1]) / z });
}
// zoom by a factor about a viewport point, snapped to the nearest preset level (buttons)
function zoomCam(c: Cam, k: number, x: number, y: number): Cam {
  const want = c.z * k;
  let best = c.z;
  for (const z of ZLEVELS) if (Math.abs(Math.log(z / want)) < Math.abs(Math.log(best / want))) best = z;
  if (best === c.z && Math.abs(Math.log(k)) > 0.08) {
    const i = ZLEVELS.indexOf(c.z);
    best = ZLEVELS[Math.max(0, Math.min(ZLEVELS.length - 1, (i === -1 ? 2 : i) + (k > 1 ? 1 : -1)))] ?? c.z;
  }
  const p = toMap(x, y, c);
  return clampCam({ z: best, cx: p[0] - (x - VC[0]) / best, cy: p[1] - (y - VC[1]) / best });
}
const toMap = (x: number, y: number, c: Cam): Vec2 => [(x - VC[0]) / c.z + c.cx, (y - VC[1]) / c.z + c.cy];
const toScr = (x: number, y: number, c: Cam): Vec2 => [(x - c.cx) * c.z + VC[0], (y - c.cy) * c.z + VC[1]];

type HL = { readonly k: "none" } | { readonly k: "murals" } | { readonly k: "years"; readonly a: number; readonly b: number } | { readonly k: "houses" } | { readonly k: "special" } | { readonly k: "trees"; readonly g: number };
type Sel = { readonly k: "lot"; readonly i: number; readonly land: boolean } | { readonly k: "bld"; readonly i: number } | { readonly k: "tree"; readonly i: number } | { readonly k: "lm"; readonly i: number }
  | { readonly k: "bird"; readonly sp: string; readonly x: number; readonly y: number } | { readonly k: "gfs"; readonly f: GfsFeature; readonly x: number; readonly y: number }
  | { readonly k: "mural"; readonly id: string; readonly x: number; readonly y: number }
  | { readonly k: "lot0"; readonly x: number; readonly y: number } | { readonly k: "shop"; readonly title: string; readonly lines: readonly string[]; readonly x: number; readonly y: number } | { readonly k: "park"; readonly id: string; readonly x: number; readonly y: number }
  | { readonly k: "bus"; readonly i: number; readonly x: number; readonly y: number } | { readonly k: "unit"; readonly i: number; readonly x: number; readonly y: number } | null;
export interface Model {
  readonly t: number; readonly cars: readonly Car[]; readonly buses: readonly Bus[]; readonly people: readonly Person[];
  readonly night: boolean; readonly nightT: number; readonly nt: number; readonly paradeT0: number; readonly fairUp: number; readonly fairDown: number;
  readonly lm: boolean;
  readonly hl: HL; readonly drag: number | null; readonly sel: Sel; readonly barT: number;
  readonly hover: string | null; readonly hx: number; readonly hy: number;
  readonly moveT: number; readonly simDt: number; readonly glide: Glide | null;
  readonly cam: Cam; readonly press: { readonly x: number; readonly y: number; readonly cx: number; readonly cy: number; readonly moved: boolean } | null;
}

const N_CARS = 110;
const N_PEOPLE = 46;
const N_GW = 22; // riders on the Greenway trail
export function init(u: Util<typeof params>): Model {
  const rand = (): number => u.random();
  return { t: 0, cars: initCars(N_CARS, rand), buses: initBuses(), people: initPeople(N_PEOPLE, N_GW, rand), night: false, nightT: -100, nt: 0, paradeT0: PARADE_OFF, fairUp: -1, fairDown: -1, lm: false, hl: { k: "none" }, drag: null, sel: null, barT: -10, hover: null, hx: 0, hy: 0, press: null, moveT: -10, simDt: 0, glide: null,
    cam: clampCam({ z: Math.SQRT2, cx: LAKE_C[0], cy: LAKE_C[1] - 120 }) };
}

const BLD_BY_I = new Map(BLDS.map((b) => [b.i, b]));
const TREE_BY_I = new Map(TREES_P.map((t) => [t.i, t]));

// ── what is under the pointer ────────────────────────────────────────────────

function treeAt(x: number, y: number): TreeP | null {
  let best: TreeP | null = null;
  let bd = 1e9;
  for (const t of TREES_P) {
    const d = Math.hypot(t.x - x, t.y - t.r * 0.7 - y);
    if (d < t.r + 0.5 && d < bd) { bd = d; best = t; }
  }
  return best;
}
function bldAt(x: number, y: number): Bld | null {
  for (const b of BLDS) {
    if (x < b.box[0] - 1 || x > b.box[2] + 1 || y < b.box[1] - b.h - 1 || y > b.box[3] + 1) continue;
    if (inPoly([x, y], b.ring) || inPoly([x, y + b.h], b.ring)) return b;
  }
  return null;
}
const inMapArea = (x: number, y: number): boolean => x >= 0 && x <= VW && y >= 0 && y <= VH;

// ── the info card ────────────────────────────────────────────────────────────

const cap = (s: string): string => (s === "" ? s : s[0]?.toUpperCase() + s.slice(1));
function kindWord(b: Bld): string {
  const p = b.info?.p?.[0];
  switch (b.sp) {
    case "church": return "Church";
    case "school": return "School";
    case "rec": return "Recreation center";
    case "food": case "shop": case "arts": case "other": return cap(p?.t ?? "Shop");
    case "store": case "": case "label": case "ramp": case "midtown": return b.info?.k ?? (b.kind === 1 ? "Garage" : "Building");
  }
}
// ── local favorites ────────────────────────────────────────────────────────

const LM_COL: Record<string, string> = { taco: "#f28f3b", market: "#e63946", cafe: "#8a5a35", arts: "#7b61c9", shop: "#2ea3db", church: "#6b5a70", cute: "#ff5fa2" };
interface LmP { readonly i: number; readonly n: string; readonly c: string; readonly x: number; readonly y: number; mx: number; my: number; readonly b: readonly string[]; readonly l: readonly string[]; readonly src: string }
const LMS: LmP[] = LANDMARKS.map((l, i) => {
  const [x, y] = toPx(l.x / 2, l.y / 2);
  const b = l.bi >= 0 ? BLD_BY_I.get(l.bi) : undefined;
  // the marker floats above the roof at the place's own point
  const my = y - (b ? b.h : 2) - 9;
  return { i, n: l.n, c: l.c, x, y, mx: x, my, b: l.b, l: l.l, src: l.src };
});
// spread markers that would sit on top of each other (several stalls in one market)
for (let pass = 0; pass < 6; pass++) {
  for (const a of LMS) {
    for (const b of LMS) {
      if (a.i >= b.i) continue;
      const dx = b.mx - a.mx;
      const dy = b.my - a.my;
      const d = Math.hypot(dx, dy);
      if (d < 14) {
        const push = (14 - d) / 2;
        const ux = d > 0.01 ? dx / d : 1;
        const uy = d > 0.01 ? dy / d : 0;
        a.mx -= ux * push; a.my -= uy * push;
        b.mx += ux * push; b.my += uy * push;
      }
    }
  }
}
for (const l of LMS) l.my = Math.max(MAP.y + 9, l.my);
const lmAt = (x: number, y: number): LmP | null => LMS.find((l) => Math.hypot(l.mx - x, l.my - y) < 7.5) ?? null;
// at night most people go home: the streets are nearly empty late
const activeOf = (nt: number): number => Math.round((N_PEOPLE + N_GW) * (1 - 0.85 * nt));

interface Card { title: string; lines: string[] }
function busCard(i: number, m?: DeepReadonly<Model>): Card | null {
  const b = m?.buses[i];
  const l = LINES[b?.r ?? -1];
  if (!b || !l) return null;
  const next = l.stops.find((st, k) => k > b.lastStop && st.s > b.s - 1);
  return { title: l.ref === "B" || l.ref === "D" ? `${l.ref} Line bus` : `Route ${l.ref} bus`, lines: [...one(l.name), ...(next && next.n !== "" ? [`Next stop: ${next.n}`] : []), "A simulated bus on the real route"] };
}
function birdCard(who: string): Card | null {
  const sp = Object.entries(SPECIES_SAY).find(([k]) => k === who)?.[1];
  return sp ? { title: sp.name, lines: [...one(sp.line, 40), ...one(`Seen at Powderhorn: ${sp.src.replace(/\s*https?:\/\/\S+/g, "")}`, 40), "This one is drawn by the sketch."] } : null;
}
function parkCard(id: string): Card | null {
  const f = PARK_FEATURES.find((q) => q.id === id);
  return f ? { title: f.title, lines: f.lines.flatMap((l) => one(l, 40)) } : null;
}
function unitCardText(i: number): Card | null {
  if (!UNITS[i]) return null;
  const c = unitCard(i);
  return { title: c.title, lines: c.lines.flatMap((l) => one(l, 44)) };
}
function lotCard(land: boolean): Card {
  return land
    ? { title: "Commercial land", lines: ["No building on county records.", "Often a parking lot here, but the", "county record doesn't say."] }
    : { title: "Parking lot", lines: ["A surface lot mapped in OpenStreetMap."] };
}
function lmCard(i: number): Card | null {
  const l = LMS[i];
  if (!l) return null;
  return { title: l.n, lines: [...l.b.flatMap((t) => one(t)), ...l.l.flatMap((t) => one(t)), ...one(`Source: ${l.src}`)] };
}
const TREE_KINDS: Record<number, string> = { 9: "cottonwood (a poplar)", 1: "pine, spruce or other conifer", 2: "maple", 3: "oak", 4: "ash", 5: "elm", 6: "linden", 7: "flowering tree", 8: "other broadleaf" };
const treeSrcLine = (src: string): string =>
  src === "local" ? "A big one, between two back yards (local knowledge)" : src === "inventory" ? "From the park board's tree count (2016)" : src === "planting" ? "On the park board's spring 2022 planting list" : "Mapped in OpenStreetMap";
function treeCard(i: number): Card | null {
  const t = TREE_BY_I.get(i);
  if (!t) return null;
  return {
    title: t.sp === "" ? "A tree" : t.sp,
    lines: [
      ...(t.g > 0 ? [`Kind: ${TREE_KINDS[t.g] ?? "tree"}`] : []),
      ...(t.dbh > 0 ? [`Trunk ${t.dbh} inches across`] : []),
      ...(t.cond !== "" ? [`Condition: ${t.cond}`] : []),
      treeSrcLine(t.src),
      ...(t.moved >= 2 ? [`Drawn ${t.moved.toFixed(1)} m back from its mapped spot, off the road`] : []),
    ],
  };
}
function poiLines(p: NonNullable<NonNullable<Bld["info"]>["p"]>[number], k: number, n: number, title: string): string[] {
  const out: string[] = [];
  if (n > 1 || p.n !== title) out.push(`${k === 0 && n === 1 ? "" : "• "}${p.n}${p.t ? ` (${p.t})` : ""}`);
  if (p.cu) out.push(`  Food: ${p.cu}`);
  if (p.oh) out.push(`  Open: ${p.oh}`);
  if (p.w) out.push(p.w);
  return out;
}
function bldCard(i: number): Card | null {
  if (isMuralHouse(i)) return { title: "Mural-covered house", lines: ["A private home whose walls are covered in murals: masks and a rainbow eye on the gable, dripping jellyfish, a large portrait and a tiger, and striped siding at the back.", "It shares an outdoor patio, with tables and chairs, with Reverie next door.", "Source: local knowledge."] };
  if (i === BARN_BUILDING) return { title: "The Barn", lines: ["A red garage with a loft, called the barn"] };
  const b = BLD_BY_I.get(i);
  if (!b) return null;
  const pois = b.info?.p ?? [];
  const title = b.info?.n ?? pois[0]?.n ?? kindWord(b);
  const lines: string[] = [];
  if (title !== kindWord(b)) lines.push(kindWord(b));
  lines.push(b.kind === 1 ? "A garage" : b.year > 0 ? `Built in ${b.year}` : "Year built not recorded");
  if (b.info?.lv) lines.push(`${b.info.lv} floor${b.info.lv === 1 ? "" : "s"}`);
  if (b.note !== "") lines.push(...one(b.note.replace(/^Looked up from the address: (.*)$/, "Looked up from the address. Source: $1"), 40));
  const addr = pois[0]?.a ?? b.info?.a;
  if (addr) lines.push(addr);
  for (const [k, p] of pois.entries()) lines.push(...poiLines(p, k, pois.length, title));
  return { title, lines };
}
function cardText(sel: NonNullable<Sel>, m?: DeepReadonly<Model>): Card | null {
  switch (sel.k) {
    case "bus": return busCard(sel.i, m);
    case "bird": return birdCard(sel.sp);
    case "gfs": return GFS_CARDS[sel.f];
    case "shop": return { title: sel.title, lines: sel.lines.flatMap((l) => one(l, 40)) };
    case "park": return parkCard(sel.id);
    case "lot0": return { title: "Empty lot", lines: ["The house and garage were torn down;", "it's a dirt field now (local knowledge)."] };
    case "unit": return unitCardText(sel.i);
    case "lot": return lotCard(sel.land);
    case "lm": return lmCard(sel.i);
    case "tree": return treeCard(sel.i);
    case "mural": return null;
    case "bld": return bldCard(sel.i);
  }
}
// Card text as Markdown for v.popup: lines that run on (the next starts in
// lower case) join into one paragraph; others break the line. Web addresses
// become links.
const one = (t: string, _n?: number): string[] => [t];
function mdText(v: View, t: string): string {
  const mdEsc = (x: string): string => v.escapeMarkdown(x);
  let out = "";
  let last = 0;
  for (const mt of t.matchAll(/https?:\/\/[^\s)]+/g)) {
    const url = mt[0].replace(/[,.:;]$/, "");
    out += `${mdEsc(t.slice(last, mt.index))}[${mdEsc(url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}](${url})`;
    last = mt.index + url.length;
  }
  return out + mdEsc(t.slice(last));
}
function cardMd(v: View, sel: NonNullable<Sel>, m: DeepReadonly<Model>): string | null {
  if (sel.k === "mural") { const mu = muralById(sel.id); return mu ? muralMd(v, mu) : null; }
  const txt = cardText(sel, m);
  if (!txt) return null;
  let body = "";
  for (const [k, l] of txt.lines.entries()) {
    const t = l.trim();
    if (t === "") continue;
    body += k === 0 || body === "" ? mdText(v, t) : /^[(a-z]/.test(t) ? ` ${mdText(v, t)}` : `  \n${mdText(v, t)}`;
  }
  // a building's murals, after its own lines
  const murals = sel.k === "bld" ? muralsOf(sel.i) : [];
  const more = murals.map((mu) => `\n\n---\n\n${muralMd(v, mu, "####")}`).join("");
  return `### ${v.escapeMarkdown(txt.title)}\n\n${body}${more}`;
}
// where a card points, in map px
function cardAnchor(sel: NonNullable<Sel>): Vec2 {
  if (sel.k === "mural") return [sel.x, sel.y];
  if (sel.k === "bus" || sel.k === "unit" || sel.k === "bird" || sel.k === "gfs" || sel.k === "lot0" || sel.k === "park" || sel.k === "shop") return [sel.x, sel.y];
  if (sel.k === "lot") {
    const r = (sel.land ? LAND_PX : PARKING_PX)[sel.i] ?? [];
    return [r.reduce((a, p) => a + p[0], 0) / Math.max(1, r.length), r.reduce((a, p) => a + p[1], 0) / Math.max(1, r.length)];
  }
  if (sel.k === "lm") return [LMS[sel.i]?.mx ?? 0, LMS[sel.i]?.my ?? 0];
  if (sel.k === "tree") {
    const t = TREE_BY_I.get(sel.i);
    return [t?.x ?? 0, (t?.y ?? 0) - (t?.r ?? 0) * 0.7];
  }
  const b = BLD_BY_I.get(sel.i);
  return b ? [(b.box[0] + b.box[2]) / 2, (b.box[1] + b.box[3]) / 2 - b.h] : [0, 0];
}
const cardKey = (sel: NonNullable<Sel>): string => `card-${sel.k}-${"i" in sel ? sel.i : "f" in sel ? sel.f : "id" in sel ? sel.id : "title" in sel ? sel.title.length : "sp" in sel ? sel.sp : 0}`;

// ── update ───────────────────────────────────────────────────────────────────

const KIND_SAY = { walk: "Someone out for a walk", dog: "Someone walking a dog", bike: "Someone on a bike", family: "A grown-up and a child out walking" } as const;
interface Moving { s: string; x: number; y: number; bus: number; unit?: number; bird?: string }
function movingBird(m: DeepReadonly<Model>, id: string, i: number): Moving | null {
  const sp = id === "hawk" ? "hawk" : id.startsWith("crow") ? "crow" : BIRDS[i]?.sp;
  return sp ? { s: SPECIES_SAY[sp].name, x: m.hx, y: m.hy, bus: -1, bird: sp } : null;
}
function movingParade(m: DeepReadonly<Model>, tg: string, i: number): Moving | null {
  if (m.paradeT0 <= PARADE_OFF) return null;
  if (tg === "pu-sun") return { s: "The Sun, brought across the lake by a flotilla of red canoes", x: m.hx, y: m.hy, bus: -1 };
  const u = UNITS[i];
  const pos = unitPositions(m.t - m.paradeT0)[i];
  return u && pos ? { s: UNIT_SAY[u.kind], x: pos.x, y: pos.y - 12, bus: -1, unit: i } : null;
}
function movingBus(m: DeepReadonly<Model>, i: number): Moving | null {
  const b = m.buses[i];
  const l = LINES[b?.r ?? -1];
  return b && l ? { s: l.ref === "B" || l.ref === "D" ? `METRO ${l.ref} Line bus` : `Route ${l.ref} bus`, x: b.x, y: b.y - 6, bus: i } : null;
}
function movingCar(m: DeepReadonly<Model>, i: number): Moving | null {
  const c = m.cars.find((cc) => cc.id === i);
  return c ? { s: "A car (simulated)", x: c.x, y: c.y - 5, bus: -1 } : null;
}
function movingPed(m: DeepReadonly<Model>, i: number): Moving | null {
  const p = m.people[i];
  return p ? { s: p.gw ? "Someone riding the Greenway" : p.elder && p.kind === "walk" ? "An older neighbor out for a walk" : KIND_SAY[p.kind], x: p.x, y: p.y - 10, bus: -1 } : null;
}
function movingOne(m: DeepReadonly<Model>, tg: string): Moving | null {
  const [kind, id] = tg.split("-");
  const i = Number(id);
  if (kind === "bird") return movingBird(m, id ?? "", i);
  if (kind === "pu") return movingParade(m, tg, i);
  if (kind === "bus") return movingBus(m, i);
  if (kind === "car") return movingCar(m, i);
  if (kind === "ped") return movingPed(m, i);
  return null;
}
function movingAt(m: DeepReadonly<Model>, targets: readonly string[]): Moving | null {
  for (const tg of targets) {
    const found = movingOne(m, tg);
    if (found) return found;
  }
  return null;
}
function hoverText(x: number, y: number, lm: boolean, sx: number, sy: number): { s: string; x: number; y: number } | null {
  if (!inMapArea(sx, sy)) return null;
  if (lm) {
    const l = lmAt(x, y);
    if (l) return { s: l.n, x: l.mx, y: l.my - 7 };
  }
  const gf = gfsAt(x, y);
  if (gf) return { s: GFS_CARDS[gf].title, x, y: y - 8 };
  const pk = parkAt(x, y);
  if (pk) return { s: PARK_FEATURES.find((q) => q.id === pk)?.title ?? "", x, y: y - 8 };
  const t = treeAt(x, y);
  if (t) return { s: t.sp === "" ? "A tree" : t.sp, x: t.x, y: t.y - t.r * 1.7 };
  const b = bldAt(x, y);
  if (b) {
    if (b.i === BARN_BUILDING) return { s: "The Barn", x: (b.box[0] + b.box[2]) / 2, y: b.box[1] - 6 };
    const name = b.info?.n ?? b.info?.p?.[0]?.n;
    const s = name ?? (b.kind === 1 ? "Garage" : b.year > 0 ? `${kindWord(b)}, ${b.year}` : kindWord(b));
    return { s, x: (b.box[0] + b.box[2]) / 2, y: b.box[1] - b.h - 2 };
  }
  return null;
}

function clickAt(m: Model, x: number, y: number, targets: readonly string[], u: Util<typeof params>): Model {
  const cam = m.cam;
  const msg = { targets };
  // a mural tile (the murals highlight)
  const mt = targets.find((t) => t.startsWith("mural-"));
  if (mt) {
    const w = WALLS.find((q) => q.m.id === mt.slice(6));
    if (w) { u.handled("open-card"); return { ...m, sel: { k: "mural", id: w.m.id, x: (w.a[0] + w.c[0]) / 2, y: (w.a[1] + w.c[1]) / 2 }, hover: null }; }
  }
      if (m.lm) {
        const [lx, ly] = toMap(x, y, cam);
        const l = lmAt(lx, ly);
        if (l) { u.handled("open-card"); return { ...m, sel: { k: "lm", i: l.i }, hover: null }; }
      }
      if (inMapArea(x, y)) {
        const [qx, qy] = toMap(x, y, cam);
        const mv = movingAt(m, msg.targets);
        if (mv && mv.bird !== undefined) { u.handled("open-card"); return { ...m, sel: { k: "bird", sp: mv.bird, x: qx, y: qy }, hover: null }; }
        const gf = gfsAt(qx, qy);
        if (gf) { u.handled("open-card"); return { ...m, sel: { k: "gfs", f: gf, x: qx, y: qy }, hover: null }; }
        const fa = m.fairUp >= 0 ? fairAt(qx, qy) : null;
        if (fa) { u.handled("open-card"); return { ...m, sel: { k: "shop", title: fa.title, lines: [...fa.lines], x: qx, y: qy }, hover: null }; }
        const bs = busStopAt(qx, qy);
        if (bs) { u.handled("open-card"); return { ...m, sel: { k: "shop", title: bs.title, lines: [...bs.lines], x: bs.x, y: bs.y - 8 }, hover: null }; }
        const sh = shopsAt(qx, qy);
        if (sh) { u.handled("open-card"); return { ...m, sel: { k: "shop", title: sh.title, lines: [...sh.lines], x: qx, y: qy }, hover: null }; }
        const pk = parkAt(qx, qy);
        if (pk) { u.handled("open-card"); return { ...m, sel: { k: "park", id: pk, x: qx, y: qy }, hover: null }; }
        if (EMPTY_LOT_PX.length > 2 && inPoly([qx, qy], EMPTY_LOT_PX)) { u.handled("open-card"); return { ...m, sel: { k: "lot0", x: qx, y: qy }, hover: null }; }
        if (mv && mv.unit !== undefined) { u.handled("open-card"); return { ...m, sel: { k: "unit", i: mv.unit, x: mv.x, y: mv.y + 10 }, hover: null }; }
        if (mv && mv.bus >= 0) { u.handled("open-card"); return { ...m, sel: { k: "bus", i: mv.bus, x: mv.x, y: mv.y + 6 }, hover: null }; }
        const t = treeAt(qx, qy);
        if (t) { u.handled("open-card"); return { ...m, sel: { k: "tree", i: t.i }, hover: null }; }
        const b = bldAt(qx, qy);
        if (b) { u.handled("open-card"); return { ...m, sel: { k: "bld", i: b.i }, hover: null }; }
        const li = PARKING_PX.findIndex((r) => inPoly([qx, qy], r));
        if (li !== -1) { u.handled("open-card"); return { ...m, sel: { k: "lot", i: li, land: false }, hover: null }; }
        const ci = LAND_PX.findIndex((r) => inPoly([qx, qy], r));
        if (ci !== -1) { u.handled("open-card"); return { ...m, sel: { k: "lot", i: ci, land: true }, hover: null }; }
        return m.sel === null ? m : { ...m, sel: null };
      }
      return m;
}

// the parade's start time when none is running (a start may be skipped ahead to before 0)
const PARADE_OFF = -1e9;

// Commands from the page: "<seq> <op> args". The seq makes repeats distinct.
type Args = readonly string[];
const argNum = (a: Args, i: number): number => Number(a[i]) || 0;
function cmdFair(m: Model, a: Args): Model {
  // the fair can start only when it is down, and end only once it is open
  if (a[0] === "toggle") return command(m, `0 fair ${m.fairUp < 0 ? 1 : 0}`);
  if (argNum(a, 0) === 1 && m.fairUp < 0) return { ...m, fairUp: m.t, fairDown: -1 };
  if (argNum(a, 0) === 0 && m.fairUp >= 0 && m.fairDown < 0 && m.t - m.fairUp >= FAIR_SETUP) return { ...m, fairDown: m.t, sel: m.sel?.k === "shop" ? null : m.sel };
  return m;
}
function cmdFavsel(m: Model, a: Args): Model {
  const l = LMS[argNum(a, 0)];
  if (!l) return m;
  return { ...m, lm: true, sel: { k: "lm", i: l.i }, cam: clampCam({ z: Math.max(m.cam.z, 2), cx: l.mx, cy: l.my }) };
}
function cmdParade(m: Model, a: Args): Model {
  // "parade 0" stops, "parade 1" starts (if not already going), "parade" toggles
  if (a[0] === "0" || (a.length === 0 && m.paradeT0 > PARADE_OFF)) return { ...m, paradeT0: PARADE_OFF, sel: m.sel?.k === "unit" ? null : m.sel };
  if (m.paradeT0 > PARADE_OFF) return m;
  const [x0, y0] = toMap(0, 0, m.cam);
  const [x1, y1] = toMap(VW, VH, m.cam);
  return { ...m, paradeT0: m.t - paradeSkip({ x0, y0, x1, y1 }) };
}
function cmdHl(m: Model, a: Args): Model {
  const k = a[0];
  const n1 = argNum(a, 1);
  const hl: HL = k === "houses" ? { k: "houses" } : k === "special" ? { k: "special" } : k === "trees" ? { k: "trees", g: n1 }
    : k === "murals" ? { k: "murals" } : k === "years" ? { k: "years", a: Math.min(n1, argNum(a, 2)), b: Math.max(n1, argNum(a, 2)) } : { k: "none" };
  return { ...m, hl };
}
const COMMANDS: ReadonlyMap<string, (m: Model, a: Args) => Model> = new Map([
  ["zoom", (m, a) => ({ ...m, moveT: m.t, cam: zoomCam(m.cam, argNum(a, 0) || 1, a[1] === undefined ? VC[0] : argNum(a, 1), a[2] === undefined ? VC[1] : argNum(a, 2)), hover: null })],
  ["pan", (m, a) => ({ ...m, moveT: m.t, cam: clampCam({ z: m.cam.z, cx: m.cam.cx + argNum(a, 0) / m.cam.z, cy: m.cam.cy + argNum(a, 1) / m.cam.z }), hover: null })],
  ["fit", (m) => ({ ...m, cam: clampCam({ z: ZFIT, cx: 0, cy: 0 }) })],
  ["width", (m) => ({ ...m, cam: clampCam({ z: Math.SQRT2, cx: m.cam.cx, cy: m.cam.cy }) })],
  ["closer", (m) => ({ ...m, cam: zoomCam(m.cam, 1.45, VC[0], VC[1]) })],
  ["night", (m, a) => {
    const night = a[0] === "toggle" ? !m.night : argNum(a, 0) === 1;
    return night === m.night ? m : { ...m, night, nightT: m.t };
  }],
  ["fair", cmdFair],
  ["fav", (m, a) => ({ ...m, lm: argNum(a, 0) === 1, sel: argNum(a, 0) === 1 || m.sel?.k !== "lm" ? m.sel : null })],
  ["favsel", cmdFavsel],
  ["parade", cmdParade],
  ["hl", cmdHl],
]);
function command(m: Model, line: string): Model {
  const [, op, ...a] = line.trim().split(/\s+/);
  const run = op === undefined ? undefined : COMMANDS.get(op);
  return run ? run(m, a) : m;
}

function onPointer(m: Model, msg: PointerMsg, u: Util<typeof params>): Model {
  switch (msg.phase) {
    case "down":
      return { ...m, glide: null, press: { x: msg.x, y: msg.y, cx: m.cam.cx, cy: m.cam.cy, moved: false } };
    case "move": {
      const { x, y } = msg;
      if (m.press) {
        const moved = m.press.moved || Math.hypot(x - m.press.x, y - m.press.y) > 4;
        if (moved) {
          const cam = clampCam({ z: m.cam.z, cx: m.press.cx - (x - m.press.x) / m.cam.z, cy: m.press.cy - (y - m.press.y) / m.cam.z });
          return { ...m, cam, moveT: m.t, hover: null, press: { ...m.press, moved: true } };
        }
      }
      const mv = movingAt(m, msg.targets);
      const [qx, qy] = toMap(x, y, m.cam);
      const d = mv ? (mv.bird !== undefined ? { ...mv, x: qx, y: qy - 8 } : mv) : hoverText(qx, qy, m.lm, x, y);
      if (d === null) return m.hover === null ? m : { ...m, hover: null };
      return d.s === m.hover && d.x === m.hx && d.y === m.hy ? m : { ...m, hover: d.s, hx: d.x, hy: d.y };
    }
    case "up": {
      const pr = m.press;
      if (pr === null) return m;
      // a cancelled press (a pinch, a lost pointer) or a drag never clicks
      if (pr.moved || msg.cancelled === true) return { ...m, press: null };
      return clickAt({ ...m, press: null }, msg.x, msg.y, msg.targets, u);
    }
    case "leave":
      return m.hover === null && m.drag === null ? m : { ...m, hover: null, drag: null };
  }
}

type TickMsg = Extract<Msg, { type: "tick" }>;
type ParamMsg = Extract<Msg, { type: "param" }>;
type HtmlMsg = Extract<Msg, { type: "html" }>;
// a glide steps the camera toward its target
function glideStep(m: Model, t: number): Model {
  const g = m.glide;
  if (!g) return m;
  const k = Math.min(1, (t - g.t0) / GLIDE_T);
  const e = k * k * (3 - 2 * k);
  const cam = k >= 1 ? g.to : { z: g.from.z * Math.pow(g.to.z / g.from.z, e), cx: g.from.cx + (g.to.cx - g.from.cx) * e, cy: g.from.cy + (g.to.cy - g.from.cy) * e };
  return { ...m, cam, glide: k >= 1 ? null : g, moveT: t };
}
function onTick(m0: Model, msg: TickMsg, u: Util<typeof params>): Model {
  // While the camera moves, the creatures step at a third of the frame rate,
  // so the plate keeps moving every frame and the sim's spikes stay out of the way.
  const m = glideStep(m0, msg.t);
  const moving = msg.t - m.moveT < 0.35;
  const dt0 = Math.max(0, Math.min(0.1, msg.t - m.t)) + m.simDt;
  if (moving && msg.frame % 3 !== 0) return { ...m, t: msg.t, simDt: Math.min(0.2, dt0) };
  const dt = Math.min(0.2, dt0);
  const rand = (): number => u.random();
  const nt = m.night ? Math.min(1, m.nt + dt / 1.5) : Math.max(0, m.nt - dt / 1.5);
  const active = activeOf(nt);
  const pt = m.paradeT0 > PARADE_OFF ? msg.t - m.paradeT0 : -1;
  const shut = streetClosed(pt);
  const cars = stepCars(m.cars, m.buses, msg.t, dt, rand, shut ? CLOSED_EDGES : null, shut ? CLOSED_NODES : null);
  const buses = stepBuses(m.buses, m.cars, msg.t, dt, shut ? busBlocked : null);
  const paradeT0 = pt > T_END ? PARADE_OFF : m.paradeT0;
  const fairOver = m.fairDown >= 0 && msg.t - m.fairDown > FAIR_CLOSE;
  return { ...m, t: msg.t, fairUp: fairOver ? -1 : m.fairUp, fairDown: fairOver ? -1 : m.fairDown, simDt: 0, nt, cars, buses, paradeT0, sel: paradeT0 <= PARADE_OFF && m.sel?.k === "unit" ? null : m.sel, people: stepPeople(m.people, msg.t, dt, rand, active) };
}
function onParam(m: Model, msg: ParamMsg): Model {
  if (msg.name === "highlight" && typeof msg.value === "string") return command(m, `0 hl ${msg.value}`);
  if (msg.name === "favorites") return command(m, `0 fav ${msg.value === true ? 1 : 0}`);
  if (msg.name === "favorite" && typeof msg.value === "string" && msg.value !== "") return command(m, `0 favsel ${msg.value}`);
  if (msg.name === "view" && typeof msg.value === "string") {
    const [z, x, y] = msg.value.split(/\s+/).map(Number);
    if (z && x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) return { ...m, glide: null, cam: clampCam({ z, cx: x, cy: y }) };
  }
  return m;
}
function onHtml(m: Model, msg: HtmlMsg, u: Util<typeof params>): Model {
  if (msg.event === "close") { u.handled("close-card"); return { ...m, sel: null }; }
  if (msg.event !== "press") return m;
  u.handled(msg.key);
  const base = m.glide ? { ...m, cam: m.glide.to, glide: null } : m;
  const next = command(base, `0 ${PRESS[msg.key] ?? ""}`);
  const c0 = m.cam, c1 = next.cam;
  if (c1.z === c0.z && c1.cx === c0.cx && c1.cy === c0.cy) return next;
  return { ...next, cam: c0, glide: { from: c0, to: c1, t0: m.t }, moveT: m.t };
}

export function update(m: DeepReadonly<Model>, msg: Msg, u: Util<typeof params>): Model {
  switch (msg.type) {
    case "pointer":
      return onPointer(m, msg, u);
    case "wheel":
      // the wheel pans (a trackpad's two-finger scroll), never clicks
      if (msg.dx === 0 && msg.dy === 0) return m;
      u.handled("pan");
      return { ...m, glide: null, moveT: m.t, hover: null, press: null, cam: clampCam({ z: m.cam.z, cx: m.cam.cx + msg.dx / m.cam.z, cy: m.cam.cy + msg.dy / m.cam.z }) };
    case "pinch":
      // pinch zooms about its point; small steps add up until they pass a zoom level
      u.handled("zoom");
      // pinch zooms live about its point, between the fit and closest zooms
      return { ...m, glide: null, moveT: m.t, hover: null, press: null, cam: zoomFree(m.cam, msg.scale, msg.x, msg.y) };
    case "tick":
      return onTick(m, msg, u);
    case "key":
    case "trigger":
      return m;
    case "param":
      return onParam(m, msg);
    case "html":
      return onHtml(m, msg, u);
  }
}

export function activity(model: DeepReadonly<Model>): Record<string, unknown> {
  return { highlight: model.hl, card: model.sel, favorites: model.lm, night: model.night, parade: model.paradeT0 > PARADE_OFF ? Math.round(model.t - model.paradeT0) : null, bus0: [Math.round(model.buses[0]?.x ?? 0), Math.round(model.buses[0]?.y ?? 0)], people: model.people.slice(0, 12).map((p) => [Math.round(p.x), Math.round(p.y), p.kind, p.skin, p.look]) };
}

// ── lettering ────────────────────────────────────────────────────────────────

function streetNames(v: View): Drawing {
  return streetNameLabels().map((n) => v.at({ translate: n.p, rotate: n.a }, v.text(n.label, { x: 0, y: 0.4 }, { size: n.size, font: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true, halo: n.lake ? "#4f5266" : "#6c6f85" })));
}
// the sign layout's inputs from the shop, square and stop-sign modules
setSignInputs({
  reqs: () => shopSignReqs(),
  keepClear: () => [...gfsKeepClear(), ...STOP_SIGNS.map(([x, y]): [number, number, number, number] => [x - 2.6, y - 8.6, x + 2.6, y + 0.6])],
});

function folk(v: View): Drawing {
  const lake: Vec2 = [LAKE_C[0] - 20, LAKE_C[1] - 30];
  const duck = (x: number, y: number, flip: number): Drawing => v.at({ translate: [x, y], scale: [flip, 1] }, [
    v.ellipse(0, 0, 3.4, 2, { fill: "#fff", stroke: LINE, weight: 0.7 }),
    v.circle(2.6, -2, 1.5, { fill: "#3fb27f", stroke: LINE, weight: 0.6 }),
    v.polygon([[3.8, -2], [5.4, -1.6], [3.8, -1.2]], { fill: "#ffb000" }),
  ]);
  // the Sun and the Moon, giant puppets, out front of In the Heart of the Beast
  const hotb = LMS.find((l) => l.n.startsWith("In the Heart"));
  return [
    duck(lake[0], lake[1], 1), duck(lake[0] + 14, lake[1] + 9, -1), duck(lake[0] + 26, lake[1] + 2, 1),
    hotb && [
      v.at({ translate: [hotb.x - 9, LAKE_Y - 13.5], scale: 0.78 }, sunPuppet(v)),
      v.at({ translate: [hotb.x + 9, LAKE_Y - 13], scale: 0.78 }, moonPuppet(v)),
    ],
  ];
}

const LAKE_Y = (() => {
  const pts = STREET_PX.filter((st) => st.n === LAKE_ST).flatMap((st) => st.pts).filter((p) => p[0] > MAP.x && p[0] < MAP.x + MAP.w);
  return pts.reduce((a, p) => a + p[1], 0) / Math.max(1, pts.length);
})();
// The taco crawl: from each stop out to its Lake Street sidewalk, along it, and in to the next.
function tacoRoute(v: View): Drawing {
  const stops = LMS.slice(0, TACO_COUNT);
  const side = (p: LmP): number => (p.y < LAKE_Y ? LAKE_Y - 9 : LAKE_Y + 9);
  const cmds: PathCommand[] = [];
  for (const [k, p] of stops.entries()) {
    if (k === 0) cmds.push(["move", p.x, p.y]);
    const nx = stops[k + 1];
    if (!nx) continue;
    const sa = side(p);
    const sb = side(nx);
    cmds.push(["line", p.x, sa]);
    if (sa !== sb) {
      const mid = (p.x + nx.x) / 2;
      cmds.push(["line", mid, sa], ["line", mid, sb]);
    }
    cmds.push(["line", nx.x, sb], ["line", nx.x, nx.y]);
  }
  return [
    v.path(cmds, { stroke: "#ffffff", weight: 4.2, cap: "round", join: "round" }),
    v.path(cmds, { stroke: "#f28f3b", weight: 2.4, dash: [0.1, 4.4], cap: "round", join: "round" }),
  ];
}
function marker(v: View, l: LmP, k: number, on: boolean): Drawing {
  const c = LM_COL[l.c] ?? "#e63946";
  return [
    v.line(l.x, l.y - 2, l.mx, l.my + 5, { stroke: LINE, weight: 0.9 }),
    v.circle(l.x, l.y - 2, 1.4, { fill: LINE }),
    on && v.circle(l.mx, l.my, 10.5, { stroke: "#ffd23f", weight: 3, fill: "transparent" }),
    v.circle(l.mx + 0.8, l.my + 1, 7, { fill: "rgba(0,0,0,0.25)" }),
    v.circle(l.mx, l.my, 7, { fill: c, stroke: "#ffffff", weight: 1.6 }),
    v.circle(l.mx, l.my, 7.9, { stroke: LINE, weight: 0.8, fill: "transparent" }),
    v.text(String(k + 1), { x: l.mx, y: l.my + 0.6 }, { size: 8, font: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
  ];
}
function bubble(v: View, s: string, x: number, y: number): Drawing {
  const o = { size: 12, font: HAND, fill: LINE, align: "center" as const, valign: "middle" as const, overlay: true };
  const tw = v.textWidth(s, o);
  const bw = tw + 18;
  const bx = Math.min(VW - bw - 6, Math.max(6, x - bw / 2));
  // above the point, or below it when that would leave the map
  const below = y - 32 < 4;
  const by = below ? Math.min(VH - 30, y + 14) : y - 32;
  const tx = Math.max(bx + 12, Math.min(bx + bw - 12, x));
  return [
    below
      ? v.polygon([[tx - 5, by + 2], [tx + 5, by + 2], [tx, by - 7]], { fill: "#fffdf2", stroke: LINE, weight: 1.6, join: "round" })
      : v.polygon([[tx - 5, by + 22], [tx + 5, by + 22], [tx, Math.min(by + 30, y)]], { fill: "#fffdf2", stroke: LINE, weight: 1.6, join: "round" }),
    v.roundRect(bx, by, bw, 24, 12, { fill: "#fffdf2", stroke: LINE, weight: 1.6 }),
    below ? v.rect(tx - 4, by + 0.5, 8, 3.5, { fill: "#fffdf2" }) : v.rect(tx - 4, by + 20, 8, 3.5, { fill: "#fffdf2" }),
    v.text(s, { x: bx + bw / 2, y: by + 12.5 }, o),
  ];
}

const FADE = "rgba(240,238,226,0.8)";

// The outline of what stays bright: footprint, raised roof and walls of each
// building, the crown and trunk of each tree, all wound the same way.
const cw = (r: Vec2[]): Vec2[] => {
  let a = 0;
  for (const [i, p] of r.entries()) { const q = r[(i + 1) % r.length] ?? p; a += p[0] * q[1] - q[0] * p[1]; }
  return a >= 0 ? r : [...r].reverse();
};
const ringCmds = (r: Vec2[]): PathCommand[] => [...cw(r).map((p, i): PathCommand => [i === 0 ? "move" : "line", p[0], p[1]]), ["close"]];
function bldMask(b: Bld): PathCommand[] {
  const up = b.h + (b.sp !== "" ? 24 : 1.5);
  const out: PathCommand[] = [...ringCmds(b.ring), ...ringCmds(b.ring.map(([x, y]): Vec2 => [x, y - up]))];
  for (const [i, p] of b.ring.entries()) {
    const q = b.ring[(i + 1) % b.ring.length] ?? p;
    out.push(...ringCmds([p, q, [q[0], q[1] - up], [p[0], p[1] - up]]));
  }
  return out;
}
function treeMask(t: TreeP): PathCommand[] {
  const cy = t.y - t.r * 0.7;
  const rr = t.g === 1 ? t.r * 1.4 : t.r + 1.2;
  const ccy = t.g === 1 ? t.y - t.r * 1.2 : cy;
  return [...ringCmds(Array.from({ length: 12 }, (_, k): Vec2 => [t.x + Math.cos((k / 12) * Math.PI * 2) * rr, ccy + Math.sin((k / 12) * Math.PI * 2) * rr])),
    ...ringCmds([[t.x - 1.4, cy], [t.x + 1.4, cy], [t.x + 1.4, t.y + 1], [t.x - 1.4, t.y + 1]])];
}
function highlightMask(hl: HL): PathCommand[] {
  switch (hl.k) {
    case "none": return [];
    case "houses": return BLDS.filter(isHouse).flatMap(bldMask);
    case "murals": return [];
    case "special": return BLDS.filter((b) => b.sp !== "").flatMap(bldMask);
    case "years": return BLDS.filter((b) => b.year >= hl.a && b.year <= hl.b).flatMap(bldMask);
    case "trees": return TREES_P.filter((t) => hl.g === -1 || t.g === hl.g || (hl.g === 8 && t.g === 0)).flatMap(treeMask);
  }
}

// Piers into the lake (OSM man_made=pier): wooden planks.
function piers(v: View): Drawing {
  return PIERS.map((f) => {
    const pts = Array.from({ length: f.length >> 1 }, (_, k): Vec2 => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
    const cmds: PathCommand[] = pts.map((p, i) => [i === 0 ? "move" : "line", p[0], p[1]]);
    return [
      v.path(cmds, { stroke: LINE, weight: 3.6, cap: "butt", join: "miter" }),
      v.path(cmds, { stroke: "#c9a06b", weight: 2.6, cap: "butt", join: "miter" }),
      v.path(cmds, { stroke: "#8a6a45", weight: 2.6, dash: [0.3, 0.9] }),
    ];
  });
}

// Hooks for the round-9 additions (park, shops); filled in as they land.
function layerGround(_v: View): Drawing { return null; }
// animated extras, skipped when they are out of view
const FORGE_BOX = BLD_BY_I.get(SHOP_IDS.fireArts)?.box;
function layerLive(v: View, t: number, cam: Cam): Drawing {
  if (!FORGE_BOX) return null;
  const [x0, y0] = toScr(FORGE_BOX[0] - 10, FORGE_BOX[1] - 30, cam);
  const [x1, y1] = toScr(FORGE_BOX[2] + 10, FORGE_BOX[3] + 10, cam);
  return x1 < 0 || y1 < 0 || x0 > VW || y0 > VH ? null : shopsLive(v, t);
}
function layerNight(v: View, nt: number): Drawing {
  return v.place(v.picture({ key: "shop-night" }, () => shopNight(v)), 0, 0, { opacity: nt, blend: "screen" });
}

// The standing layer (buildings and trees) as kept tiles over the map: each
// tile records only the things that reach into it, clipped to its square, so a
// tile that scrolls into view rasters a few hundred nodes, not the whole map.
const TILE = 128;
const TCOLS = Math.ceil(MAP.w / TILE);
const TROWS = Math.ceil(MAP.h / TILE);
interface Tile { readonly i: number; readonly x: number; readonly y: number; readonly blds: Bld[]; readonly trees: TreeP[]; readonly extras: StandingExtra[] }
const TILES: Tile[] = (() => {
  const out: Tile[] = [];
  for (let r = 0; r < TROWS; r++) {
    for (let c = 0; c < TCOLS; c++) {
      const x = MAP.x + c * TILE;
      const y = MAP.y + r * TILE;
      const hit = (x0: number, y0: number, x1: number, y1: number): boolean => x1 >= x && x0 <= x + TILE && y1 >= y && y0 <= y + TILE;
      out.push({
        i: out.length, x, y,
        blds: BLDS.filter((b) => hit(b.box[0] - 30, b.box[1] - b.h - 60, b.box[2] + 30, b.box[3] + 6)),
        trees: TREES_P.filter((t) => hit(t.x - t.r * 1.6 - 4, t.y - t.r * 3.2 - 4, t.x + t.r * 1.6 + 4, t.y + t.r + 4)),
        extras: PARK_STANDING_EXTRAS.filter((e) => hit(...e.box)),
      });
    }
  }
  return out;
})();
function visibleTiles(cam: Cam): Tile[] {
  const [x0, y0] = toMap(0, 0, cam);
  const [x1, y1] = toMap(VW, VH, cam);
  return TILES.filter((t) => t.x + TILE >= x0 && t.x <= x1 && t.y + TILE >= y0 && t.y <= y1);
}
const tilePic = (v: View, t: Tile): Picture =>
  v.picture({ key: "standing-tile", deps: [t.i] }, () => v.clip([[t.x, t.y], [t.x + TILE, t.y], [t.x + TILE, t.y + TILE], [t.x, t.y + TILE]], standing(v, t.blds, t.trees, t.extras)));
function standingTiles(v: View, cam: Cam, opt: { tint?: string; multiply?: string } | undefined): Drawing {
  // every tile is recorded up front (asking for a kept version is free after the
  // first time), so a tile scrolling into view only rasters
  for (const t of TILES) tilePic(v, t);
  return visibleTiles(cam).map((t) => (opt ? v.place(tilePic(v, t), 0, 0, opt) : v.place(tilePic(v, t), 0, 0)));
}

const lerpHex = (a: readonly number[], b: readonly number[], t: number): string =>
  `#${a.map((x, i) => Math.round(x + ((b[i] ?? x) - x) * t).toString(16).padStart(2, "0")).join("")}`;
const nightMul = (nt: number): string | null => (nt <= 0.001 ? null : lerpHex([255, 255, 255], [64, 78, 150], nt));

// The buttons on the map: zoom in the top right; night, parade and fair in
// the top left, labelled by what they will do now.
function fairPhase(m: DeepReadonly<Model>): "off" | "setup" | "open" | "close" {
  if (m.fairUp < 0) return "off";
  if (m.fairDown >= 0) return "close";
  return m.t - m.fairUp < FAIR_SETUP ? "setup" : "open";
}
const PRESS: Record<string, string> = { "zoom-in": `zoom 1.45 ${VC[0]} ${VC[1]}`, "zoom-out": `zoom 0.69 ${VC[0]} ${VC[1]}`, fit: "fit", width: "width", closer: "closer", night: "night toggle", parade: "parade", fair: "fair toggle" };
function mapButtons(v: View, m: DeepReadonly<Model>): Drawing {
  const fp = fairPhase(m);
  const parading = m.paradeT0 > PARADE_OFF;
  return [
    v.buttons("zoom", { x: VW - 10, y: 10, corner: "top-right" }, [
      { key: "zoom-in", label: "+", disabled: m.cam.z >= 4 * Math.SQRT2 - 1e-6 },
      { key: "zoom-out", label: "−", disabled: m.cam.z <= ZFIT + 1e-6 },
      { key: "fit", label: "Fit all" },
      { key: "width", label: "Fit width" },
      { key: "closer", label: "Closer" },
    ]),
    v.buttons("events", { x: 10, y: 10, corner: "top-left" }, [
      { key: "night", label: "Night", pressed: m.night },
      { key: "parade", label: parading ? "Stop the parade" : "Start the MayDay Parade", pressed: parading },
      { key: "fair", label: fp === "off" ? "Start the Art Fair" : fp === "setup" ? "Setting up the fair…" : fp === "open" ? "End the Art Fair" : "Packing up…", pressed: fp !== "off", disabled: fp === "setup" || fp === "close" },
    ]),
  ];
}

type PlaceOpt = { multiply: string } | undefined;
const placeOpt = (v: View, pic: Picture, opt: PlaceOpt): Drawing => (opt ? v.place(pic, 0, 0, opt) : v.place(pic, 0, 0));
function fairLayer(v: View, model: DeepReadonly<Model>, opt: PlaceOpt, mul: string | null): Drawing {
  const e = model.t - model.fairUp;
  const c = model.fairDown >= 0 ? model.t - model.fairDown : -1;
  const eEnd = model.fairDown >= 0 ? model.fairDown - model.fairUp : Infinity;
  const still = v.picture({ key: "fair-static" }, () => fairStatic(v));
  return [
    fairSettled(e, c) ? placeOpt(v, still, opt) : fairStaged(v, e, c, mul),
    fairLive(v, e, c, eEnd, mul),
  ];
}
function paradeLayer(v: View, model: DeepReadonly<Model>): Drawing {
  const cam = model.cam;
  const [x0, y0] = toMap(0, 0, cam);
  const [x1, y1] = toMap(VW, VH, cam);
  return parade(v, model.t - model.paradeT0, { x0, y0, x1, y1 }, cam.z);
}
function muralTilesLayer(v: View, cam: Cam): Drawing {
  // the tiles keep off the buttons and the name signs in view
  const keep: [number, number, number, number][] = [[0, 0, 340, 36], [1190, 0, VW, 36]];
  for (const b of signBoxes()) {
    const [x0, y0] = toScr(b[0], b[1], cam), [x1, y1] = toScr(b[2], b[3], cam);
    if (x1 > 0 && x0 < VW && y1 > 0 && y0 < VH) keep.push([x0, y0, x1, y1]);
  }
  return muralTiles(v, placeTiles((x, y) => toScr(x, y, cam), VW, VH, keep));
}

function favoritesLayer(v: View, sel: DeepReadonly<Sel>): Drawing {
  const selLm = sel?.k === "lm" ? sel.i : -1;
  return [
    v.place(v.picture({ key: "favorites" }, () => [tacoRoute(v), LMS.map((l, k) => marker(v, l, k, false))]), 0, 0),
    selLm >= 0 && v.circle(LMS[selLm]?.mx ?? 0, LMS[selLm]?.my ?? 0, 10.5, { stroke: "#ffd23f", weight: 3, fill: "transparent" }),
  ];
}

export function draw(v: View, model: DeepReadonly<Model>, _p: ParamValues<typeof params>): RootDrawing {
  const cam = model.cam;
  const groundBody = (): Drawing => [ground(v, true), parkGround(v), reeds(v), piers(v), hills(v), canopy(v)];
  const mgm = LMS.find((l) => l.n === "Midtown Global Market");
  const mgmB = BLD_BY_I.get(MGM_BUILDING);
  const topBody = (): Drawing => [island(v), parkStanding(v), shopsStanding(v), gfs(v), furniture(v), stopSigns(v), folk(v), mgm && marketDecor(v, mgm.x, mgm.y - (mgmB?.h ?? 7.5) - 2)];
  const hl = model.hl;
  const mul = nightMul(model.nt);
  const opt = mul === null ? undefined : { multiply: mul };
  const maskPic = hl.k === "none" || hl.k === "murals" ? null : v.picture({ key: "hl-mask", deps: [JSON.stringify(hl)] }, () => v.path(highlightMask(hl), { fill: "#000" }));
  const overlay = model.lm ? favoritesLayer(v, model.sel) : null;
  const camTranslate: Vec2 = [VC[0] - cam.cx * cam.z, VC[1] - cam.cy * cam.z];
  const camT = { translate: camTranslate, scale: cam.z };
  const sel = model.sel;
  const cardMdText = sel ? cardMd(v, sel, model) : null;
  const anchor = sel ? cardAnchor(sel) : null;
  const [hsx, hsy] = toScr(model.hx, model.hy, cam);
  const active = activeOf(model.nt);
  return [
    v.rect(0, 0, VW, VH, { fill: model.nt > 0.5 ? "#1e2438" : "#ffe9b8" }),
    v.at(camT, [
      v.roundRect(MAP.x - 4, MAP.y - 4, MAP.w + 8, MAP.h + 8, 10, { fill: LINE }),
      // everything on the map stays inside its frame
      v.clip(MAP_CLIP, [
      placeOpt(v, v.picture({ key: "street-ground" }, () => v.clip(MAP_CLIP, [groundBody(), streets(v, parkingLots(v)), gfsGround(v), streetNames(v)])), opt),
      layerGround(v),
      vehicles(v, model.cars, streetClosed(model.paradeT0 > PARADE_OFF ? model.t - model.paradeT0 : -1) ? model.buses.filter((b) => !busBlocked(b.x, b.y)) : model.buses, mul),
      people(v, model.people, active, mul),
      lakeLife(v, model.t, mul, model.night, model.nightT),
      maskPic === null ? standingTiles(v, cam, opt) : [
        standingTiles(v, cam, mul === null ? { tint: FADE } : { tint: FADE, multiply: mul }),
        v.mask(v.place(maskPic, 0, 0), standingTiles(v, cam, opt)),
      ],
      placeOpt(v, v.picture({ key: "street-top" }, topBody), opt),
      v.place(v.picture({ key: "mural-bands" }, () => muralBands(v)), 0, 0, opt),
      parkKids(v, model.t, model.nt, mul),
      parkGames(v, model.t, model.nt),
      // Greenway riders over the buildings that stand beside the trench
      people(v, model.people, active, mul, true),
      model.fairUp >= 0 && fairLayer(v, model, opt, mul),
      layerLive(v, model.t, cam),
      model.paradeT0 > PARADE_OFF && paradeLayer(v, model),
      signals(v, signalState(model.t), model.nt > 0.3),
      model.nt > 0.001 && [v.place(nightPic(v), 0, 0, { opacity: model.nt, blend: "screen" }), layerNight(v, model.nt), headlights(v, model.cars, model.buses, model.nt)],
      ]),
      overlay,
      // the open card: a ring on its place and a Markdown popup that follows the camera
      sel && anchor && cardMdText !== null && [
        v.circle(anchor[0], anchor[1], 6 / cam.z, { stroke: "#e63946", weight: 2.4 / cam.z, fill: "transparent" }),
        v.popup(cardKey(sel), { x: anchor[0], y: anchor[1] - 6 / cam.z }, cardMdText, { side: "top", maxWidth: 300, close: true }),
      ],
    ]),
    hl.k === "murals" && muralTilesLayer(v, cam),
    mapButtons(v, model),
    model.hover !== null && bubble(v, model.hover, hsx, hsy),
  ];
}
