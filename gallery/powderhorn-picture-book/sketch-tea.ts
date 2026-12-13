// A bright picture-book map of Powderhorn Park, Minneapolis, built on real
// data. Click a building or a tree to learn about it; use the key to light up
// houses by the year they were built, special places, or kinds of trees.
import type { DeepReadonly, Drawing, GesturesDecl, Msg, ParamValues, PointerMsg, ParamsDecl, PathCommand, Picture, RootDrawing, Util, Vec2, View } from "@ianb/dapple";
import { regions, type Region } from "@ianb/dapple/regions";
import type { Rect } from "@ianb/dapple/geometry";
import { LANDMARKS, MGM_BUILDING, TACO_COUNT } from "./street-data-tea.js";
import { BARN_BUILDING, SHOP_IDS } from "./street-sim-tea.js";
import type { Bus, Car, Person } from "./street-sim-logic-tea.js";
import { LINES, initBuses, initCars, initPeople, stepBuses, stepCars, stepPeople } from "./street-sim-logic-tea.js";
import { EVENTS } from "./street-event-list-tea.js";
import { clockOf, inSeason, mergeTraffic } from "./street-events-tea.js";
import type { EventClock, EventRun, EventTraffic, EventView, MapEvent } from "./street-events-tea.js";
import { SPECIES_SAY, BIRDS, island, lakeLife, reeds } from "./street-birds-tea.js";
import { MURAL_IMAGES, WALLS, muralBands, muralById, muralMd, muralTiles, muralsOf, placeTiles } from "./street-murals-art-tea.js";
import { GFS_CARDS, gfs, gfsAt, gfsGround, gfsKeepClear, gfsLabels } from "./street-gfs-tea.js";
import { shopNight, shopSignReqs, shopsAt, shopsLive, shopsStanding } from "./street-shops-tea.js";
import type { GfsFeature } from "./street-gfs-tea.js";
import { PIERS } from "./street-local-tea.js";
import { parkGames, parkKids, PARK_FEATURES, PARK_STANDING_EXTRAS, parkAt, parkGround, parkStanding } from "./street-park-tea.js";
import { DINO_CARD, DINO_SAY, dinoAt, dinoLive } from "./street-dino-tea.js";
import { SEASON_NAMES, SUMMER, WINTER, nextSeason, seasonOf, seasonOfMonth } from "./street-season-tea.js";
import type { Season } from "./street-season-tea.js";
import { headlights, nightLights, people, signalState, signals, STOP_SIGNS, stopSigns, vehicles } from "./street-live-tea.js";
import {
  BLDS, HAND, busStopAt, signLayout, isMuralHouse, parkingLots, setSignInputs, streetNameLabels, LAKE_C, LAKE_ST, LINE, MAP, MAP_CLIP, ROUND, STREET_PX, TREES_P,
  EMPTY_LOT_PX, LAND_PX, PARKING_PX, boxOf, canopy, furniture, ground, hills, inPoly, marketDecor, meets, isHouse, moonPuppet, houseInk, roofDecor, roofSign, tree, streets, sunPuppet, toPx,
} from "./street-art-tea.js";
import type { Bld, Box, TreeP } from "./street-art-tea.js";
import { dockDetails, mapleDetails, MAPLE } from "./park-stories-tea.js";
import { muralDetails } from "./patio-tea.js";
import { plainBld } from "./street-front-tea.js";
import { CANVAS_H, CANVAS_W, KEY_BOX, KEY_TOGGLES, keyHit, keyPanel, yearAt } from "./street-key-tea.js";

// The canvas is the map: a fixed 1440 x 900 drawing the page scales to its
// column. A host that crops the canvas (the box's full screen did) tells the
// sketch, with the `viewport` param, which top-left part of the canvas is on
// screen: the camera centres in it and the buttons and the key keep to its
// corners and bottom. The gallery page does the same: it fills its stage
// with the map (piece.json "fill", site/piece-page.ts).
// Note: /_content/map/notes/Map_Interaction.doc.card
export const VW = CANVAS_W;
export const VH = CANVAS_H;
export const canvas = { width: VW, height: VH };
// Note: /_content/map/notes/Map_Interaction.doc.card
export const gestures: GesturesDecl = { use: ["wheel", "pinch"], hint: "Scroll to pan, pinch to zoom" };

// Everything around the map is on it: zoom (top right), night, the season
// and the events (top left; street-event-list-tea.ts lists them), the key and
// the favourites (bottom left, as v.buttons; the key panel is drawn by
// street-key-tea.ts). The params are the embed's and the tests' hooks. The
// box's version also had a full-screen button, honored by its mount factory;
// a gallery page mounts the module directly, so the button is gone.
// the mural photos (street-murals-tea.ts), for the mural tiles and cards.
// The overview pictures (overview/, bbx trick map-overview) are no longer shown:
// zoomed all the way out, the still picture below covers the map the same way.
// Note: /_content/map/notes/Flat_Map.doc.card
export const images = { ...MURAL_IMAGES };

export const params = {
  patio: { type: "trigger", label: "Visit the mural patio" },
  maple: { type: "trigger", label: "Visit the silver maple" },
  dock: { type: "trigger", label: "Visit the dock" },
  highlight: { type: "text", default: "none", label: "Highlight", panel: false },
  favourites: { type: "boolean", default: false, label: "Local favorites", panel: false },
  favourite: { type: "text", default: "", label: "Open a favorite", panel: false },
  view: { type: "text", default: "", label: "View (zoom, x, y in map px)", panel: false },
  // Note: /_content/map/notes/Seasons.doc.card
  // the season to open in: summer on the gallery page; empty opens in
  // today's (u.today: the viewer's local date, or a headless run's --date)
  season: { type: "text", default: "summer", label: "Season (spring, summer, fall or winter)", panel: false },
  // Note: /_content/map/notes/Map_Interaction.doc.card
  // the part of the canvas on screen, "<width> <height>" from its top-left corner (set by a host that crops the canvas; empty is all of it)
  viewport: { type: "text", default: "", label: "Viewport (set by the page)", panel: false },
} as const satisfies ParamsDecl;
// a button's zoom eases from one camera to the next
interface Glide { readonly from: Cam; readonly to: Cam; readonly t0: number }
const GLIDE_T = 0.28;
// The viewport: the part of the canvas on screen, from its top-left corner
// (all of it but in full screen). The camera carries it.
// Note: /_content/map/notes/Map_Interaction.doc.card
export interface Vp { readonly vw: number; readonly vh: number }
export interface Cam extends Vp { readonly z: number; readonly cx: number; readonly cy: number }
const VP0: Vp = { vw: VW, vh: VH };
const vcOf = (vp: Vp): Vec2 => [vp.vw / 2, vp.vh / 2];
// the viewport param: "<w> <h>", each within the canvas; anything else is the whole canvas
function vpOf(s: string): Vp {
  const [w, h] = s.trim().split(/\s+/).map(Number);
  return w !== undefined && h !== undefined && w >= 200 && h >= 200 ? { vw: Math.min(VW, Math.round(w)), vh: Math.min(VH, Math.round(h)) } : VP0;
}
// zoom levels sit on the renderer's 2^(1/4) scale steps, so a kept picture
// is rastered at exactly its level (fit-all is the largest step that fits)
const zfitOf = (vp: Vp): number => Math.pow(2, Math.floor(Math.log2(Math.min(vp.vw / MAP.w, vp.vh / MAP.h)) * 4) / 4);
const STREET_ZOOM = 4 * Math.SQRT2;
const MAX_ZOOM = 32 * Math.SQRT2;
const zlevelsOf = (vp: Vp): number[] => [zfitOf(vp), Math.SQRT1_2, 1, Math.SQRT2, 2, 2 * Math.SQRT2, 4, STREET_ZOOM, 8, 8 * Math.SQRT2, 16, 16 * Math.SQRT2, 32, MAX_ZOOM].filter((z, i, a) => i === 0 || z > (a[0] ?? 0) * 1.15);
function clampCam(c: { readonly z: number; readonly cx: number; readonly cy: number }, vp: Vp): Cam {
  const z = Math.max(zfitOf(vp), Math.min(MAX_ZOOM, c.z));
  const hw = vp.vw / 2 / z;
  const hh = vp.vh / 2 / z;
  const cx = hw * 2 >= MAP.w ? MAP.x + MAP.w / 2 : Math.max(MAP.x + hw, Math.min(MAP.x + MAP.w - hw, c.cx));
  const cy = hh * 2 >= MAP.h ? MAP.y + MAP.h / 2 : Math.max(MAP.y + hh, Math.min(MAP.y + MAP.h - hh, c.cy));
  return { z, cx, cy, vw: vp.vw, vh: vp.vh };
}
// the renderer's scale step nearest z: 2^(k/4)
const stepOf = (z: number): number => Math.pow(2, Math.round(Math.log2(z) * 4) / 4);
const PINCH_END = 0.25;
// zoom by a factor about a viewport point, to any scale (pinch)
const zoomFree = (c: Cam, k: number, x: number, y: number): Cam => zoomAbout(c, c.z * k, x, y);
// zoom to a scale about a viewport point
function zoomAbout(c: Cam, zz: number, x: number, y: number): Cam {
  const z = Math.max(zfitOf(c), Math.min(MAX_ZOOM, zz));
  const p = toMap(x, y, c);
  const vc = vcOf(c);
  return clampCam({ z, cx: p[0] - (x - vc[0]) / z, cy: p[1] - (y - vc[1]) / z }, c);
}
// zoom by a factor about a viewport point, snapped to the nearest preset level (buttons)
function zoomCam(c: Cam, k: number, x: number, y: number): Cam {
  const want = c.z * k;
  let best = c.z;
  const levels = zlevelsOf(c);
  for (const z of levels) if (Math.abs(Math.log(z / want)) < Math.abs(Math.log(best / want))) best = z;
  if (best === c.z && Math.abs(Math.log(k)) > 0.08) {
    const i = levels.indexOf(c.z);
    best = levels[Math.max(0, Math.min(levels.length - 1, (i === -1 ? 2 : i) + (k > 1 ? 1 : -1)))] ?? c.z;
  }
  const p = toMap(x, y, c);
  const vc = vcOf(c);
  return clampCam({ z: best, cx: p[0] - (x - vc[0]) / best, cy: p[1] - (y - vc[1]) / best }, c);
}
const toMap = (x: number, y: number, c: Cam): Vec2 => [(x - c.vw / 2) / c.z + c.cx, (y - c.vh / 2) / c.z + c.cy];
const toScr = (x: number, y: number, c: Cam): Vec2 => [(x - c.cx) * c.z + c.vw / 2, (y - c.cy) * c.z + c.vh / 2];
// The key panel is drawn for the whole canvas and placed at the bottom of the
// viewport, shrunk to its width when it is narrower: s its scale, dy its shift.
const keyFit = (vp: Vp): { s: number; dy: number } => { const s = Math.min(1, vp.vw / VW); return { s, dy: vp.vh - VH * s }; };
const toKey = (x: number, y: number, vp: Vp): Vec2 => { const f = keyFit(vp); return [x / f.s, (y - f.dy) / f.s]; };

type HL = { readonly k: "none" } | { readonly k: "murals" } | { readonly k: "years"; readonly a: number; readonly b: number } | { readonly k: "houses" } | { readonly k: "special" } | { readonly k: "trees"; readonly g: number };
type Sel = { readonly k: "lot"; readonly i: number; readonly land: boolean } | { readonly k: "bld"; readonly i: number } | { readonly k: "tree"; readonly i: number } | { readonly k: "lm"; readonly i: number }
  | { readonly k: "bird"; readonly sp: string; readonly x: number; readonly y: number } | { readonly k: "gfs"; readonly f: GfsFeature; readonly x: number; readonly y: number }
  | { readonly k: "mural"; readonly id: string; readonly x: number; readonly y: number }
  | { readonly k: "lot0"; readonly x: number; readonly y: number } | { readonly k: "shop"; readonly title: string; readonly lines: readonly string[]; readonly x: number; readonly y: number } | { readonly k: "park"; readonly id: string; readonly x: number; readonly y: number }
  | { readonly k: "bus"; readonly i: number; readonly x: number; readonly y: number }
  // an event's card: a moving thing's (i, the event's card index) or a fixed thing's (its title and lines)
  | { readonly k: "event"; readonly id: string; readonly i?: number; readonly title?: string; readonly lines?: readonly string[]; readonly x: number; readonly y: number } | null;
export interface Model {
  readonly t: number; readonly cars: readonly Car[]; readonly buses: readonly Bus[]; readonly people: readonly Person[];
  readonly night: boolean; readonly nightT: number; readonly nt: number;
  // the running events, by id (street-events-tea.ts)
  readonly events: Readonly<Record<string, EventRun>>;
  // lm: the favourites shown; key: the key panel open. drag: the year a drag
  // on the key's year bar started at (null when none), dragEnd its other end;
  // barT: when the bar was last pressed (two presses within 0.4 s clear).
  readonly lm: boolean; readonly key: boolean;
  readonly hl: HL; readonly drag: number | null; readonly dragEnd: number; readonly sel: Sel; readonly barT: number;
  readonly hover: string | null; readonly hx: number; readonly hy: number;
  readonly moveT: number; readonly simDt: number; readonly glide: Glide | null; readonly season: Season;
  readonly cam: Cam; readonly press: { readonly x: number; readonly y: number; readonly cx: number; readonly cy: number; readonly moved: boolean } | null;
  // the last pinch: where and when, so the zoom settles on a scale step once it ends
  readonly pinch: { readonly x: number; readonly y: number; readonly t: number } | null;
}

const N_CARS = 110;
const N_PEOPLE = 46;
const N_GW = 22; // riders on the Greenway trail
export function init(u: Util<typeof params>): Model {
  const rand = (): number => u.random();
  return { t: 0, cars: initCars(N_CARS, rand), buses: initBuses(), people: initPeople(N_PEOPLE, N_GW, rand), night: false, nightT: -100, nt: 0, events: {}, lm: false, key: false, hl: { k: "none" }, drag: null, dragEnd: 0, sel: null, barT: -10, hover: null, hx: 0, hy: 0, press: null, pinch: null, moveT: -10, simDt: 0, glide: null,
    // Note: /_content/map/notes/Seasons.doc.card
    season: u.params.season === "" ? seasonOfMonth(Number(u.today.slice(5, 7)) - 1) : seasonOf(u.params.season),
    cam: clampCam({ z: Math.SQRT2, cx: LAKE_C[0], cy: LAKE_C[1] - 120 }, vpOf(u.params.viewport)) };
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
const inMapArea = (x: number, y: number, vp: Vp): boolean => x >= 0 && x <= vp.vw && y >= 0 && y <= vp.vh;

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
// ── local favourites ────────────────────────────────────────────────────────

const LM_COL: Record<string, string> = { taco: "#f28f3b", market: "#e63946", cafe: "#8a5a35", arts: "#7b61c9", shop: "#2ea3db", church: "#6b5a70", cute: "#ff5fa2" };
// mx, my: the marker, moved apart from its neighbors once while the module loads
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
// The numbered pins are controls. Keep their street-scale size and hit radius.
const pinScale = (z: number): number => Math.min(1, STREET_ZOOM / z);
const lmAt = (x: number, y: number, z: number): LmP | null => LMS.find((l) => Math.hypot(l.mx - x, l.my - y) < 7.5 * pinScale(z)) ?? null;
// at night most people go home: the streets are nearly empty late
// fewer people out in winter (Note: /_content/map/notes/Seasons.doc.card)
const activeOf = (nt: number, season: Season = SUMMER): number => Math.round((N_PEOPLE + N_GW) * (1 - 0.85 * nt) * (season === WINTER ? 0.45 : 1));

type CardText = { title: string; lines: string[] } | null;
type SelOf<K extends NonNullable<Sel>["k"]> = Extract<NonNullable<Sel>, { k: K }>;
const SAY_BY_SP = new Map(Object.entries(SPECIES_SAY));
function busCard(sel: SelOf<"bus">, m?: DeepReadonly<Model>): CardText {
  const b = m?.buses[sel.i];
  const l = LINES[b?.r ?? -1];
  if (!b || !l) return null;
  const next = l.stops.find((st, i) => i > b.lastStop && st.s > b.s - 1);
  return { title: l.ref === "B" || l.ref === "D" ? `${l.ref} Line bus` : `Route ${l.ref} bus`, lines: [...one(l.name), ...(next && next.n !== "" ? [`Next stop: ${next.n}`] : []), "A simulated bus on the real route"] };
}
function birdCard(sel: SelOf<"bird">): CardText {
  const sp = SAY_BY_SP.get(sel.sp);
  return sp ? { title: sp.name, lines: [...one(sp.line, 40), ...one(`Seen at Powderhorn: ${sp.src.replace(/\s*https?:\/\/\S+/g, "")}`, 40), "This one is drawn by the sketch."] } : null;
}
function parkCard(sel: SelOf<"park">): CardText {
  const f = PARK_FEATURES.find((q) => q.id === sel.id);
  return f ? { title: f.title, lines: f.lines.flatMap((l) => one(l, 40)) } : null;
}
function eventCard(sel: SelOf<"event">): CardText {
  const ev = EVENTS.find((e) => e.id === sel.id);
  const c = sel.i !== undefined ? ev?.card?.(sel.i) ?? null : sel.title !== undefined ? { title: sel.title, lines: sel.lines ?? [] } : null;
  return c ? { title: c.title, lines: c.lines.flatMap((l) => one(l, 44)) } : null;
}
function lotCard(sel: SelOf<"lot">): CardText {
  return sel.land
    ? { title: "Commercial land", lines: ["No building on county records.", "Often a parking lot here, but the", "county record doesn't say."] }
    : { title: "Parking lot", lines: ["A surface lot mapped in OpenStreetMap."] };
}
function lmCard(sel: SelOf<"lm">): CardText {
  const l = LMS[sel.i];
  if (!l) return null;
  return { title: l.n, lines: [...l.b.flatMap((t) => one(t)), ...l.l.flatMap((t) => one(t)), ...one(`Source: ${l.src}`)] };
}
const TREE_KINDS: Record<number, string> = { 10: "willow", 9: "cottonwood (a poplar)", 1: "pine, spruce or other conifer", 2: "maple", 3: "oak", 4: "ash", 5: "elm", 6: "linden", 7: "flowering tree", 8: "other broadleaf" };
const treeSource = (t: TreeP): string =>
  t.note !== undefined ? t.note : t.src === "local" ? "A big one, between two back yards (local knowledge)" : t.src === "inventory" ? "From the park board's tree count (2016)" : t.src === "planting" ? "On the park board's spring 2022 planting list" : "Mapped in OpenStreetMap";
function treeCard(sel: SelOf<"tree">): CardText {
  const t = TREE_BY_I.get(sel.i);
  if (!t) return null;
  return {
    title: t.sp === "" ? "A tree" : t.sp,
    lines: [
      ...(t.g > 0 ? [`Kind: ${TREE_KINDS[t.g] ?? "tree"}`] : []),
      ...(t.dbh > 0 ? [`Trunk ${t.dbh} inches across`] : []),
      ...(t.cond !== "" ? [`Condition: ${t.cond}`] : []),
      treeSource(t),
      ...(t.moved >= 2 ? [`Drawn ${t.moved.toFixed(1)} m back from its mapped spot, off the road`] : []),
    ],
  };
}
type Poi = NonNullable<NonNullable<Bld["info"]>["p"]>[number];
function poiLines(lines: string[], pois: readonly Poi[], title: string): void {
  for (const [k, p] of pois.entries()) {
    if (pois.length > 1 || p.n !== title) lines.push(`${k === 0 && pois.length === 1 ? "" : "• "}${p.n}${p.t ? ` (${p.t})` : ""}`);
    if (p.cu) lines.push(`  Food: ${p.cu}`);
    if (p.oh) lines.push(`  Open: ${p.oh}`);
    if (p.w) lines.push(p.w);
  }
}
function bldCard(i: number): CardText {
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
  poiLines(lines, pois, title);
  return { title, lines };
}
function cardText(sel: NonNullable<Sel>, m?: DeepReadonly<Model>): CardText {
  switch (sel.k) {
    case "bus": return busCard(sel, m);
    case "bird": return birdCard(sel);
    case "gfs": return GFS_CARDS[sel.f];
    case "shop": return { title: sel.title, lines: sel.lines.flatMap((l) => one(l, 40)) };
    case "park": return parkCard(sel);
    case "lot0": return { title: "Empty lot", lines: ["The house and garage were torn down;", "it's a dirt field now (local knowledge)."] };
    case "event": return eventCard(sel);
    case "lot": return lotCard(sel);
    case "lm": return lmCard(sel);
    case "tree": return treeCard(sel);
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
  if (sel.k === "bus" || sel.k === "event" || sel.k === "bird" || sel.k === "gfs" || sel.k === "lot0" || sel.k === "park" || sel.k === "shop") return [sel.x, sel.y];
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
// the running events with their clocks at time t
const runningAt = (events: DeepReadonly<Model>["events"], t: number): { ev: MapEvent; c: EventClock }[] =>
  EVENTS.flatMap((ev) => { const r = events[ev.id]; return r ? [{ ev, c: clockOf(r, t) }] : []; });
const trafficOf = (running: readonly { ev: MapEvent; c: EventClock }[]): EventTraffic | null =>
  mergeTraffic(running.flatMap(({ ev, c }) => { const tr = ev.traffic?.(c) ?? null; return tr ? [tr] : []; }));
// the part of the map on screen, grown by `m` map px
const viewBox = (cam: Cam, m: number): Box => {
  const [x0, y0] = toMap(0, 0, cam);
  const [x1, y1] = toMap(cam.vw, cam.vh, cam);
  return [x0 - m, y0 - m, x1 + m, y1 + m];
};
const LIVE_MARGIN = 40;
const viewOf = (cam: Cam): EventView => {
  const [x0, y0] = toMap(0, 0, cam);
  const [x1, y1] = toMap(cam.vw, cam.vh, cam);
  return { x0, y0, x1, y1 };
};
interface MovingThing { s: string; x: number; y: number; bus: number; ev?: { id: string; i: number }; bird?: string; dino?: boolean }
function birdMoving(m: DeepReadonly<Model>, id: string | undefined, i: number): MovingThing | null {
  const key = id ?? "";
  const sp = key === "hawk" ? "hawk" : key.startsWith("crow") ? "crow" : BIRDS[i]?.sp;
  return sp ? { s: SPECIES_SAY[sp].name, x: m.hx, y: m.hy, bus: -1, bird: sp } : null;
}
function eventMoving(m: DeepReadonly<Model>, tg: string, running: readonly { ev: MapEvent; c: EventClock }[]): MovingThing | null {
  for (const { ev, c } of running) {
    const h = ev.hover?.(tg, c, m.hx, m.hy) ?? null;
    if (h) return h.card === null ? { s: h.say, x: h.x, y: h.y, bus: -1 } : { s: h.say, x: h.x, y: h.y, bus: -1, ev: { id: ev.id, i: h.card } };
  }
  return null;
}
// a bus, a car or a person under the pointer
function trafficMoving(m: DeepReadonly<Model>, kind: string | undefined, i: number): MovingThing | null {
  if (kind === "bus") {
    const b = m.buses[i];
    const l = LINES[b?.r ?? -1];
    if (b && l) return { s: l.ref === "B" || l.ref === "D" ? `METRO ${l.ref} Line bus` : `Route ${l.ref} bus`, x: b.x, y: b.y - 6, bus: i };
  }
  if (kind === "car") {
    const c = m.cars.find((cc) => cc.id === i);
    if (c) return { s: "A car (simulated)", x: c.x, y: c.y - 5, bus: -1 };
  }
  if (kind === "ped") {
    const p = m.people[i];
    if (p) return { s: p.gw ? "Someone riding the Greenway" : p.elder && p.kind === "walk" ? "An older neighbor out for a walk" : KIND_SAY[p.kind], x: p.x, y: p.y - 10, bus: -1 };
  }
  return null;
}
function movingAt(m: DeepReadonly<Model>, targets: readonly string[]): MovingThing | null {
  const running = runningAt(m.events, m.t);
  for (const tg of targets) {
    const [kind, id] = tg.split("-");
    const i = Number(id);
    const bird = kind === "bird" ? birdMoving(m, id, i) : null;
    if (bird) return bird;
    const evm = eventMoving(m, tg, running);
    if (evm) return evm;
    // Note: /_content/map/notes/MayDay_Parade.doc.card
    if (kind === "dino") {
      const d = dinoAt(m.t);
      if (d) return { s: DINO_SAY, x: d.p[0], y: d.p[1] - 18, bus: -1, dino: true };
    }
    const tr = trafficMoving(m, kind, i);
    if (tr) return tr;
  }
  return null;
}
function hoverText(x: number, y: number, lm: boolean, sx: number, sy: number, vp: Cam): { s: string; x: number; y: number } | null {
  if (!inMapArea(sx, sy, vp)) return null;
  if (lm) {
    const l = lmAt(x, y, vp.z);
    if (l) return { s: l.n, x: l.mx, y: l.my - 7 * pinScale(vp.z) };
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

// What a click on the map at (qx, qy) opens: the moving thing under it (mv),
// or the fixed thing there, in this order; undefined for nothing.
function clickSelFront(m: Model, qx: number, qy: number, mv: MovingThing | null): Sel | undefined {
  if (mv && mv.bird !== undefined) return { k: "bird", sp: mv.bird, x: qx, y: qy };
  if (mv?.dino === true) return { k: "shop", title: DINO_CARD.title, lines: [...DINO_CARD.lines], x: mv.x, y: mv.y + 4 };
  const gf = gfsAt(qx, qy);
  if (gf) return { k: "gfs", f: gf, x: qx, y: qy };
  // a fixed thing of a running event
  for (const { ev, c } of runningAt(m.events, m.t)) {
    const fa = ev.at?.(qx, qy, c) ?? null;
    if (fa) return { k: "event", id: ev.id, title: fa.title, lines: [...fa.lines], x: qx, y: qy };
  }
  const bs = busStopAt(qx, qy);
  if (bs) return { k: "shop", title: bs.title, lines: [...bs.lines], x: bs.x, y: bs.y - 8 };
  const sh = shopsAt(qx, qy);
  if (sh) return { k: "shop", title: sh.title, lines: [...sh.lines], x: qx, y: qy };
  const pk = parkAt(qx, qy);
  if (pk) return { k: "park", id: pk, x: qx, y: qy };
  if (EMPTY_LOT_PX.length > 2 && inPoly([qx, qy], EMPTY_LOT_PX)) return { k: "lot0", x: qx, y: qy };
  return undefined;
}
function clickSelBack(qx: number, qy: number, mv: MovingThing | null): Sel | undefined {
  if (mv && mv.ev !== undefined) return { k: "event", id: mv.ev.id, i: mv.ev.i, x: mv.x, y: mv.y + 10 };
  if (mv && mv.bus >= 0) return { k: "bus", i: mv.bus, x: mv.x, y: mv.y + 6 };
  const t = treeAt(qx, qy);
  if (t) return { k: "tree", i: t.i };
  const b = bldAt(qx, qy);
  if (b) return { k: "bld", i: b.i };
  const li = PARKING_PX.findIndex((r) => inPoly([qx, qy], r));
  if (li !== -1) return { k: "lot", i: li, land: false };
  const ci = LAND_PX.findIndex((r) => inPoly([qx, qy], r));
  if (ci !== -1) return { k: "lot", i: ci, land: true };
  return undefined;
}
// a card opens: its place is chosen, and the hover bubble goes
const openCard = (m: Model, sel: Sel, u: Util<typeof params>): Model => { u.handled("open-card"); return { ...m, sel, hover: null }; };
function clickAt(m: Model, x: number, y: number, targets: readonly string[], u: Util<typeof params>): Model {
  const cam = m.cam;
  // a mural tile (the murals highlight)
  const mt = targets.find((t) => t.startsWith("mural-"));
  const w = mt === undefined ? undefined : WALLS.find((q) => q.m.id === mt.slice(6));
  if (w) return openCard(m, { k: "mural", id: w.m.id, x: (w.a[0] + w.c[0]) / 2, y: (w.a[1] + w.c[1]) / 2 }, u);
  if (m.lm) {
    const [lx, ly] = toMap(x, y, cam);
    const l = lmAt(lx, ly, cam.z);
    if (l) return openCard(m, { k: "lm", i: l.i }, u);
  }
  if (!inMapArea(x, y, cam)) return m;
  const [qx, qy] = toMap(x, y, cam);
  const mv = movingAt(m, targets);
  const sel = clickSelFront(m, qx, qy, mv) ?? clickSelBack(qx, qy, mv);
  if (sel !== undefined) return openCard(m, sel, u);
  return m.sel === null ? m : { ...m, sel: null };
}

// An event's button: start it when it is not running (skipped ahead for the
// view), else its onStop says whether the press ends it, winds it down or does
// nothing. Its card closes when it ends or winds down.
const dropCard = (sel: Sel, id: string): Sel => (sel?.k === "event" && sel.id === id ? null : sel);
function endEvent(m: Model, id: string): Model {
  const events = Object.fromEntries(Object.entries(m.events).filter(([k]) => k !== id));
  return { ...m, events, sel: dropCard(m.sel, id) };
}
// Note: /_content/map/notes/Seasons.doc.card
// A new season ends the running events that do not happen in it.
function withSeason(m: Model, season: Season): Model {
  let next: Model = { ...m, season };
  for (const ev of EVENTS) if (next.events[ev.id] && !inSeason(ev, season)) next = endEvent(next, ev.id);
  return next;
}
function pressEvent(m: Model, ev: MapEvent): Model {
  const r = m.events[ev.id];
  if (!r && !inSeason(ev, m.season)) return m; // out of its season it cannot start
  if (!r) return { ...m, events: { ...m.events, [ev.id]: { t0: m.t - ev.startSkip(viewOf(m.cam)), stop: -1 } } };
  switch (ev.onStop(clockOf(r, m.t))) {
    case "end": return endEvent(m, ev.id);
    case "wind-down": return { ...m, events: { ...m.events, [ev.id]: { ...r, stop: m.t } }, sel: dropCard(m.sel, ev.id) };
    case "ignore": return m;
  }
}

// Commands from the page: "<seq> <op> args". The seq makes repeats distinct.
const hlOf = (k: string | undefined, n: (i: number) => number): HL =>
  k === "houses" ? { k: "houses" } : k === "special" ? { k: "special" } : k === "trees" ? { k: "trees", g: n(1) }
    : k === "murals" ? { k: "murals" } : k === "years" ? { k: "years", a: Math.min(n(1), n(2)), b: Math.max(n(1), n(2)) } : { k: "none" };
const onOff = (a0: string | undefined, now: boolean, n0: number): boolean => (a0 === "toggle" ? !now : n0 === 1);
function favSel(m: Model, i: number): Model {
  const l = LMS[i];
  if (!l) return m;
  return { ...m, lm: true, key: false, sel: { k: "lm", i: l.i }, cam: clampCam({ z: Math.max(m.cam.z, 2), cx: l.mx, cy: l.my }, m.cam) };
}
// the favourites list and the key share the map's bottom: one at a time
function panelCommand(m: Model, op: "fav" | "key", a0: string | undefined, n0: number): Model {
  if (op === "fav") {
    const lm = onOff(a0, m.lm, n0);
    return { ...m, lm, key: lm ? false : m.key, sel: lm || m.sel?.k !== "lm" ? m.sel : null };
  }
  const key = onOff(a0, m.key, n0);
  return key ? { ...command(m, "0 fav 0"), key, drag: null } : { ...m, key, drag: null };
}
function command(m: Model, line: string): Model {
  const [, op, ...a] = line.trim().split(/\s+/);
  const n = (i: number): number => Number(a[i]) || 0;
  switch (op) {
    case "zoom": return { ...m, moveT: m.t, cam: zoomCam(m.cam, n(0) || 1, a[1] === undefined ? m.cam.vw / 2 : n(1), a[2] === undefined ? m.cam.vh / 2 : n(2)), hover: null };
    case "pan": return { ...m, moveT: m.t, cam: clampCam({ z: m.cam.z, cx: m.cam.cx + n(0) / m.cam.z, cy: m.cam.cy + n(1) / m.cam.z }, m.cam), hover: null };
    case "fit": return { ...m, cam: clampCam({ z: zfitOf(m.cam), cx: 0, cy: 0 }, m.cam) };
    case "width": return { ...m, cam: clampCam({ z: Math.SQRT2, cx: m.cam.cx, cy: m.cam.cy }, m.cam) };
    case "closer": return { ...m, cam: zoomCam(m.cam, 1.45, m.cam.vw / 2, m.cam.vh / 2) };
    case "night": {
      const night = onOff(a[0], m.night, n(0));
      return night === m.night ? m : { ...m, night, nightT: m.t };
    }
    case "fav": case "key": return panelCommand(m, op, a[0], n(0));
    case "favsel": return favSel(m, n(0));
    case "hl": return { ...m, hl: hlOf(a[0], n) };
    case undefined: default: return m;
  }
}

// A press on the open key: the year bar (drag a span, a click picks the
// decade, a second press within 0.4 s clears), a tree chip, or the panel's
// background, which only keeps the press off the map.
function keyDown(m: Model, sx: number, sy: number, u: Util<typeof params>): Model | null {
  const [x, y] = toKey(sx, sy, m.cam);
  const hit = m.key ? keyHit(x, y, (s, o) => u.textWidth(s, o)) : null;
  if (hit === null) return null;
  if (hit.k === "bar") {
    if (m.t - m.barT < 0.4) { u.handled("hl-clear"); return { ...m, hl: { k: "none" }, drag: null, barT: -10, press: null }; }
    const year = yearAt(x);
    u.handled("year-drag");
    return { ...m, drag: year, dragEnd: year, barT: m.t, press: null, hover: null };
  }
  if (hit.k === "tree") {
    const g = hit.g;
    u.handled("hl-trees");
    return { ...m, hl: m.hl.k === "trees" && m.hl.g === g ? { k: "none" } : { k: "trees", g }, press: null, hover: null };
  }
  return { ...m, press: null, hover: null };
}
const overKey = (m: DeepReadonly<Model>, sx: number, sy: number): boolean => {
  const [x, y] = toKey(sx, sy, m.cam);
  return m.key && x >= KEY_BOX.x && x <= KEY_BOX.x + KEY_BOX.w && y >= KEY_BOX.y && y <= KEY_BOX.y + KEY_BOX.h;
};

type PointerAt = Extract<PointerMsg, { phase: "move" }>;
type PointerUp = Extract<PointerMsg, { phase: "up" }>;
function pointerMove(m: Model, msg: PointerAt): Model {
  const { x, y } = msg;
  if (m.drag !== null) {
    const e = yearAt(toKey(x, y, m.cam)[0]);
    return e === m.dragEnd ? m : { ...m, dragEnd: e };
  }
  if (overKey(m, x, y)) return m.hover === null ? m : { ...m, hover: null };
  if (m.press) {
    const moved = m.press.moved || Math.hypot(x - m.press.x, y - m.press.y) > 4;
    if (moved) {
      const cam = clampCam({ z: m.cam.z, cx: m.press.cx - (x - m.press.x) / m.cam.z, cy: m.press.cy - (y - m.press.y) / m.cam.z }, m.cam);
      return { ...m, cam, moveT: m.t, hover: null, press: { ...m.press, moved: true } };
    }
  }
  const mv = movingAt(m, msg.targets);
  const [qx, qy] = toMap(x, y, m.cam);
  const d = mv ? (mv.bird !== undefined ? { ...mv, x: qx, y: qy - 8 } : mv) : hoverText(qx, qy, m.lm, x, y, m.cam);
  if (d === null) return m.hover === null ? m : { ...m, hover: null };
  return d.s === m.hover && d.x === m.hx && d.y === m.hy ? m : { ...m, hover: d.s, hx: d.x, hy: d.y };
}
function pointerUp(m: Model, msg: PointerUp, u: Util<typeof params>): Model {
  if (m.drag !== null) {
    // a click (no drag) picks its decade
    let a = m.drag;
    let b = yearAt(toKey(msg.x, msg.y, m.cam)[0]);
    if (a === b) { a = Math.floor(a / 10) * 10; b = a + 9; }
    u.handled("hl-years");
    return { ...m, drag: null, hl: { k: "years", a: Math.min(a, b), b: Math.max(a, b) } };
  }
  const pr = m.press;
  if (pr === null) return m;
  // a cancelled press (a pinch, a lost pointer) or a drag never clicks
  if (pr.moved || msg.cancelled === true) return { ...m, press: null };
  return clickAt({ ...m, press: null }, msg.x, msg.y, msg.targets, u);
}
function onPointer(m: Model, msg: PointerMsg, u: Util<typeof params>): Model {
  switch (msg.phase) {
    case "down":
      return keyDown(m, msg.x, msg.y, u) ?? { ...m, glide: null, press: { x: msg.x, y: msg.y, cx: m.cam.cx, cy: m.cam.cy, moved: false } };
    case "move": return pointerMove(m, msg);
    case "up": return pointerUp(m, msg, u);
    case "leave":
      return m.hover === null && m.drag === null ? m : { ...m, hover: null, drag: null };
  }
}

type TickMsg = Extract<Msg, { type: "tick" }>;
type ParamMsg = Extract<Msg, { type: "param" }>;
type HtmlMsg = Extract<Msg, { type: "html" }>;
// A pinch that has ended (no pinch for PINCH_END s) eases to the nearest of
// the renderer's 2^(1/4) scale steps about its point, so the map comes to
// rest at a scale its kept pictures are drawn at exactly.
// Note: /_content/map/notes/Performance.doc.card
// A pan that cuts the ease short leaves the pinch to settle again after it.
function pinchSettle(m: Model, t: number): Model {
  if (!m.pinch || m.glide || t - m.pinch.t <= PINCH_END) return m;
  const to = zoomAbout(m.cam, stepOf(m.cam.z), m.pinch.x, m.pinch.y);
  return to.z === m.cam.z ? { ...m, pinch: null } : { ...m, glide: { from: m.cam, to, t0: t }, moveT: t };
}
// a glide steps the camera toward its target
function glideStep(m: Model, t: number): Model {
  const g = m.glide;
  if (!g) return m;
  const k = Math.min(1, (t - g.t0) / GLIDE_T);
  const e = k * k * (3 - 2 * k);
  const cam = k >= 1 ? g.to : { ...g.to, z: g.from.z * Math.pow(g.to.z / g.from.z, e), cx: g.from.cx + (g.to.cx - g.from.cx) * e, cy: g.from.cy + (g.to.cy - g.from.cy) * e };
  return { ...m, cam, glide: k >= 1 ? null : g, moveT: t };
}
function onTick(m0: Model, msg: TickMsg, u: Util<typeof params>): Model {
  // While the camera moves, the creatures step at a third of the frame rate,
  // so the plate keeps moving every frame and the sim's spikes stay out of the way.
  const m = glideStep(pinchSettle(m0, msg.t), msg.t);
  const moving = msg.t - m.moveT < 0.35;
  const dt0 = Math.max(0, Math.min(0.1, msg.t - m.t)) + m.simDt;
  if (moving && msg.frame % 3 !== 0) return { ...m, t: msg.t, simDt: Math.min(0.2, dt0) };
  const dt = Math.min(0.2, dt0);
  const rand = (): number => u.random();
  const nt = m.night ? Math.min(1, m.nt + dt / 1.5) : Math.max(0, m.nt - dt / 1.5);
  const active = activeOf(nt, m.season);
  // the events' road closures, then the events that are over end
  const running = runningAt(m.events, msg.t);
  const shut = trafficOf(running);
  const cars = stepCars(m.cars, m.buses, msg.t, dt, rand, shut ? shut.edges : null, shut ? shut.nodes : null);
  const buses = stepBuses(m.buses, m.cars, msg.t, dt, shut ? shut.busBlocked : null);
  const ended = running.reduce((b, { ev, c }) => (ev.over(c) ? endEvent(b, ev.id) : b), m);
  return { ...ended, t: msg.t, simDt: 0, nt, cars, buses, people: stepPeople(m.people, msg.t, dt, rand, active) };
}
function viewParam(m: Model, value: string): Model {
  const [z, x, y] = value.split(/\s+/).map(Number);
  if (z && x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) return { ...m, glide: null, pinch: null, cam: clampCam({ z, cx: x, cy: y }, m.cam) };
  return m;
}
// the page's viewport (full screen): the same middle of the map stays in the middle
function viewportParam(m: Model, value: string): Model {
  const vp = vpOf(value);
  const c = m.glide ? m.glide.to : m.cam;
  return vp.vw === c.vw && vp.vh === c.vh ? m : { ...m, glide: null, hover: null, press: null, cam: clampCam(c, vp) };
}
function onParam(m: Model, msg: ParamMsg): Model {
  if (msg.name === "highlight" && typeof msg.value === "string") return command(m, `0 hl ${msg.value}`);
  if (msg.name === "favourites") return command(m, `0 fav ${msg.value === true ? 1 : 0}`);
  if (msg.name === "favourite" && typeof msg.value === "string" && msg.value !== "") return command(m, `0 favsel ${msg.value}`);
  if (msg.name === "season" && typeof msg.value === "string") return msg.value === "" ? m : withSeason(m, seasonOf(msg.value));
  if (msg.name === "view" && typeof msg.value === "string") return viewParam(m, msg.value);
  if (msg.name === "viewport" && typeof msg.value === "string") return viewportParam(m, msg.value);
  return m;
}
function onPress(m: Model, key: string, u: Util<typeof params>): Model {
  u.handled(key);
  // Note: /_content/map/notes/Seasons.doc.card
  if (key === "season") return withSeason(m, nextSeason(m.season));
  if (key.startsWith("hl-")) {
    const k = key.slice(3);
    return command(m, `0 hl ${k === "clear" || m.hl.k === k ? "none" : k}`);
  }
  const ev = EVENTS.find((e) => e.id === key);
  return glideTo(m, (b) => (ev ? pressEvent(b, ev) : command(b, `0 ${PRESS[key] ?? ""}`)));
}
function onHtml(m: Model, msg: HtmlMsg, u: Util<typeof params>): Model {
  if (msg.event === "close" && msg.key === "fav-list") { u.handled("favourites-off"); return command(m, "0 fav 0"); }
  if (msg.event === "close") { u.handled("close-card"); return { ...m, sel: null }; }
  // a favourite in the list: "#msg:fav-<i>"
  if (msg.event === "link" && msg.key === "fav-list" && msg.msg?.startsWith("fav-") === true) { u.handled("favourite"); return glideTo(m, (b) => command(b, `0 favsel ${msg.msg?.slice(4) ?? ""}`)); }
  if (msg.event !== "press") return m;
  return onPress(m, msg.key, u);
}

export function update(model: DeepReadonly<Model>, msg: Msg, u: Util<typeof params>): Model {
  const m: Model = model;
  switch (msg.type) {
    case "pointer":
      return onPointer(m, msg, u);
    case "wheel": {
      if (msg.dx === 0 && msg.dy === 0) return m;
      u.handled("pan");
      const cam = clampCam({ z: m.cam.z, cx: m.cam.cx + msg.dx / m.cam.z, cy: m.cam.cy + msg.dy / m.cam.z }, m.cam);
      // The tail of a scroll can arrive after pointer-down. Move the drag
      // origin by the actual pan, and never count a scroll as a click.
      const press = m.press && { ...m.press, moved: true, cx: m.press.cx + (cam.cx - m.cam.cx), cy: m.press.cy + (cam.cy - m.cam.cy) };
      return { ...m, glide: null, moveT: m.t, hover: null, press, cam };
    }
    case "pinch": {
      // pinch zooms about its point; small steps add up until they pass a zoom level
      u.handled("zoom");
      // pinch zooms live about its point, between the fit and closest zooms
      return { ...m, glide: null, moveT: m.t, hover: null, press: null, pinch: { x: msg.x, y: msg.y, t: m.t }, cam: zoomFree(m.cam, msg.scale, msg.x, msg.y) };
    }
    case "tick":
      return onTick(m, msg, u);
    case "key":
      return m;
    case "trigger": {
      if (msg.name !== "patio" && msg.name !== "maple" && msg.name !== "dock") return m;
      u.handled(msg.name);
      const [cx, cy] = msg.name === "maple" ? [MAPLE.x, MAPLE.y - MAPLE.r * .7] : msg.name === "dock" ? DOCK : [782, 1455];
      return { ...m, glide: null, pinch: null, hover: null, press: null, sel: null, cam: clampCam({ z: MAX_ZOOM, cx, cy }, m.cam) };
    }
    case "param":
      return onParam(m, msg);
    case "html":
      return onHtml(m, msg, u);
  }
}

// A change that moves the camera eases there (GLIDE_T) from where it is now.
function glideTo(m: Model, f: (m: Model) => Model): Model {
  const base = m.glide ? { ...m, cam: m.glide.to, glide: null } : m;
  const next = f(base);
  const c0 = m.cam, c1 = next.cam;
  if (c1.z === c0.z && c1.cx === c0.cx && c1.cy === c0.cy) return next;
  return { ...next, cam: c0, glide: { from: c0, to: c1, t0: m.t }, moveT: m.t };
}

export function activity(model: DeepReadonly<Model>): Record<string, unknown> {
  // one entry per event that reports one, by its id, in the events' order
  const events: Record<string, unknown> = {};
  for (const ev of EVENTS) {
    const r = model.events[ev.id];
    if (ev.activity) events[ev.id] = ev.activity(r ? clockOf(r, model.t) : null);
  }
  return { highlight: model.hl, card: model.sel, favourites: model.lm, key: model.key, night: model.night, season: SEASON_NAMES[model.season], ...events, bus0: [Math.round(model.buses[0]?.x ?? 0), Math.round(model.buses[0]?.y ?? 0)], people: model.people.slice(0, 12).map((p) => [Math.round(p.x), Math.round(p.y), p.kind, p.skin, p.look]) };
}

// ── lettering ────────────────────────────────────────────────────────────────

// `box`: only the names that reach into it (a ground tile)
function streetNames(v: View, box?: Box): Drawing {
  return streetNameLabels().filter((n) => meets([n.p[0], n.p[1], n.p[0], n.p[1]], box, n.label.length * n.size * 0.35 + n.size)).map((n) => v.at({ translate: n.p, rotate: n.a }, v.text(n.label, { x: 0, y: 0.4 }, { size: n.size, font: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true, halo: n.lake ? "#4f5266" : "#6c6f85" })));
}
// the sign layout's inputs from the shop, square and stop-sign modules
setSignInputs({
  reqs: () => shopSignReqs(),
  keepClear: () => [...gfsKeepClear(), ...STOP_SIGNS.map(([x, y]): [number, number, number, number] => [x - 2.6, y - 8.6, x + 2.6, y + 0.6])],
});

// the ducks on the lake and the puppets on Lake Street; `box`: only those that reach into it
function folk(v: View, box?: Box): Drawing {
  const lake: Vec2 = [LAKE_C[0] - 20, LAKE_C[1] - 30];
  const duck = (x: number, y: number, flip: number): Drawing => v.at({ translate: [x, y], scale: [flip, 1] }, [
    v.ellipse(0, 0, 3.4, 2, { fill: "#fff", stroke: LINE, weight: 0.7 }),
    v.circle(2.6, -2, 1.5, { fill: "#3fb27f", stroke: LINE, weight: 0.6 }),
    v.polygon([[3.8, -2], [5.4, -1.6], [3.8, -1.2]], { fill: "#ffb000" }),
  ]);
  // the Sun and the Moon, giant puppets, out front of In the Heart of the Beast
  const hotb = LMS.find((l) => l.n.startsWith("In the Heart"));
  return [
    meets([lake[0], lake[1], lake[0] + 26, lake[1] + 9], box, 8) && [duck(lake[0], lake[1], 1), duck(lake[0] + 14, lake[1] + 9, -1), duck(lake[0] + 26, lake[1] + 2, 1)],
    hotb && meets([hotb.x - 9, LAKE_Y - 13.5, hotb.x + 9, LAKE_Y - 13], box, 30) && [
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
const stops = LMS.slice(0, TACO_COUNT);
const routeBox = boxOf(stops.flatMap(({ x, y }): Vec2[] => [[x, y], [x, LAKE_Y - 9], [x, LAKE_Y + 9]]));
function tacoRoute(v: View, scale: number): Drawing {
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
    v.path(cmds, { stroke: "#ffffff", weight: 4.2 * scale, cap: "round", join: "round" }),
    v.path(cmds, { stroke: "#f28f3b", weight: 2.4 * scale, dash: [0.1 * scale, 4.4 * scale], cap: "round", join: "round" }),
  ];
}
function marker(v: View, l: LmP, scale: number, view?: Box): Drawing {
  const pin = meets([l.mx, l.my, l.mx, l.my], view, 9 * scale);
  const foot = meets([l.x, l.y - 2, l.x, l.y - 2], view, 1.4 * scale);
  if (!pin && !foot && !meets(boxOf([[l.x, l.y - 2], [l.mx, l.my]]), view, scale)) return null;
  const c = LM_COL[l.c] ?? "#e63946";
  return [
    v.line(l.x, l.y - 2, l.mx, l.my + 5 * scale, { stroke: LINE, weight: 0.9 * scale }),
    foot && v.circle(l.x, l.y - 2, 1.4 * scale, { fill: LINE }),
    pin && v.at({ translate: [l.mx, l.my], scale }, [
      v.circle(0.8, 1, 7, { fill: "rgba(0,0,0,0.25)" }),
      v.circle(0, 0, 7, { fill: c, stroke: "#ffffff", weight: 1.6 }),
      v.circle(0, 0, 7.9, { stroke: LINE, weight: 0.8, fill: "transparent" }),
      v.text(String(l.i + 1), { x: 0, y: 0.6 }, { size: 8, font: ROUND, fill: "#ffffff", align: "center", valign: "middle", overlay: true }),
    ]),
  ];
}
function bubble(v: View, s: string, x: number, y: number, vp: Vp): Drawing {
  const o = { size: 12, font: HAND, fill: LINE, align: "center" as const, valign: "middle" as const, overlay: true };
  const tw = v.textWidth(s, o);
  const bw = tw + 18;
  const bx = Math.min(vp.vw - bw - 6, Math.max(6, x - bw / 2));
  // above the point, or below it when that would leave the map
  const below = y - 32 < 4;
  const by = below ? Math.min(vp.vh - 30, y + 14) : y - 32;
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
// below this zoom the map is calm: the fit-all zoom (2^-1.25) and anything that close
const CALM_Z = 0.6;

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
    case "trees": return TREES_P.filter((t) => hl.g === -1 || t.g === hl.g || (hl.g === 8 && (t.g === 0 || t.g === 10))).flatMap(treeMask);
  }
}

// Piers into the lake (OSM man_made=pier): wooden planks.
function piers(v: View, box?: Box): Drawing {
  return PIERS.map((f) => {
    if (!meets(boxOf(Array.from({ length: f.length >> 1 }, (_, k): Vec2 => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2))), box, 4)) return null;
    const pts = Array.from({ length: f.length >> 1 }, (_, k): Vec2 => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2));
    const cmds: PathCommand[] = pts.map((p, i) => [i === 0 ? "move" : "line", p[0], p[1]]);
    return [
      v.path(cmds, { stroke: LINE, weight: 3.6, cap: "butt", join: "miter" }),
      v.path(cmds, { stroke: "#c9a06b", weight: 2.6, cap: "butt", join: "miter" }),
      v.path(cmds, { stroke: "#8a6a45", weight: 2.6, dash: [0.3, 0.9] }),
    ];
  });
}

// animated extras, skipped when they are out of view
const FORGE_BOX = BLD_BY_I.get(SHOP_IDS.fireArts)?.box;
function layerLive(v: View, t: number, cam: Cam): Drawing {
  if (!FORGE_BOX) return null;
  const [x0, y0] = toScr(FORGE_BOX[0] - 10, FORGE_BOX[1] - 30, cam);
  const [x1, y1] = toScr(FORGE_BOX[2] + 10, FORGE_BOX[3] + 10, cam);
  return x1 < 0 || y1 < 0 || x0 > cam.vw || y0 > cam.vh ? null : shopsLive(v, t);
}

// ── still art in paint order ─────────────────────────────────────────────────
// Map data gives two corners. The regions helper takes a position and size.
const rect = ([x, y, right, bottom]: Box, pad = 0): Rect => ({ x: x - pad, y: y - pad, w: right - x + 2 * pad, h: bottom - y + 2 * pad });
const PARK_BOX: Box = [205, 825, 735, 1415];
const park = rect(PARK_BOX);
const square = rect([-110, 1805, 150, 2050]);
// The source polygons, roads and relief extend past MAP_CLIP. Include
// their full recorded extent, even though the outer frame cuts them off.
const all = rect([-450, -160, 1600, 2400]);

// Only the seasonal layers take a season dependency. The camera, night
// tint and highlights change placements, never the recorded art.
const DOCK = toPx(PIERS[0]![0]! / 2, PIERS[0]![1]! / 2); // junction of the two runs
const land = regions<[Season]>({ key: "land" }, [
  { key: "ground", box: all, draw: (v, s) => ground(v, true, s) },
  { key: "park", box: park, draw: parkGround },
  { key: "shore", box: park, draw: (v, s) => [reeds(v, s), piers(v)], width: 10, details: dockDetails(DOCK) },
  { key: "hills", box: all, draw: hills },
  { key: "canopy", box: all, draw: (v, s) => canopy(v, s) },
]);
const roads = regions({ key: "roads" }, [
  { key: "streets", box: all, draw: (v) => streets(v, parkingLots(v)) },
  { key: "square", box: square, draw: (v) => gfsGround(v) },
]);
const lettering = regions({ key: "lettering" }, [
  { key: "names", box: all, draw: (v) => streetNames(v) },
]);

// Sort at the foot of each subject. Steeples, flags and signs stand above
// everything around them in a second pass, still behind the top layer.
const houseBox = (b: Bld): Rect => plainBld(b)
  ? rect([b.box[0], b.box[1] - b.h, b.box[2], b.box[3]], 6)
  : rect([b.box[0] - 30, b.box[1] - b.h - 60, b.box[2] + 30, b.box[3] + 8]);
// Front windows are 1.8 units across all over town. At 12 px give
// just the nearby blocks a second recording. Both sort by the same feet.
type Subject = Region<[Season]> & { y: number };
function standingLayer(close: boolean) {
  const subjects: Subject[] = [
    ...PARK_STANDING_EXTRAS.map((e, i) => ({ key: `park-${i}`, y: e.y, box: rect(e.box, 1), draw: e.d })),
    ...BLDS.map((b): Subject => ({
      key: `house-${b.i}`, y: b.box[3], box: houseBox(b), draw: (v, s) => houseInk(v, b, s, close),
      ...(isMuralHouse(b.i) ? { width: b.box[2] - b.box[0], details: muralDetails(b) } : {}),
    })),
    ...TREES_P.map((t): Subject => ({
      key: `tree-${t.i}`, y: t.y, box: rect([t.x - t.r * 1.6, t.y - t.r * 3.2, t.x + t.r * 1.6, t.y + t.r], 4),
      draw: (v, s) => tree(v, t, s),
      ...(close && t === MAPLE ? { width: t.r * 2, details: mapleDetails(t) } : {}),
    })),
  ];
  return regions<[Season]>(close ? { key: "nearby", maxSpan: 48 } : { key: "standing", maxSpan: 164 },
    subjects.toSorted((a, b) => a.y - b.y));
}
const standing = standingLayer(false);
const nearby = standingLayer(true);
// At street scale a roof and its board share a recording. Up close, place
// each board just after its roof so it can fade without changing paint order.
const roofline = BLDS.filter((b) => b.sp !== "").toSorted((a, b) => a.box[3] - b.box[3]).map((b) => {
  // Allow for lettering on signs that the layout shifted sideways.
  const box: Box = [b.box[0] - 65, b.box[1] - b.h - 60, b.box[2] + 65, b.box[3] + 8];
  return { b, box };
});
const roofs = regions({ key: "roofs", maxSpan: 164 }, roofline.map(({ b, box }): Region => ({
  key: `roof-${b.i}`, box: rect(box),
  draw: (v) => {
    const sign = signLayout().byBuilding.get(b.i);
    return [roofDecor(v, b), sign && roofSign(v, b, sign)];
  },
})));
const labelOpacity = (z: number): number => z < CALM_Z ? 0 : Math.max(0, Math.min(1, (2 * STREET_ZOOM - z) / STREET_ZOOM));

const MGM = BLD_BY_I.get(MGM_BUILDING);
const market = LMS.find((l) => l.n === "Midtown Global Market");
const parkTop = regions<[Season]>({ key: "park-top" }, [
  { key: "island", box: park, draw: island },
  { key: "structures", box: park, draw: parkStanding },
]);
const above = regions({ key: "above" }, [
  { key: "shops", box: rect([400, 475, 780, 528]), draw: (v) => shopsStanding(v) },
  { key: "square", box: square, draw: (v) => gfs(v) },
]);
// Keep the square's labels below the street furniture and the market board
// above it, with the wall paintings still in front of both.
const squareNames = regions({ key: "square-names" }, [
  { key: "square", box: square, draw: gfsLabels },
]);
const fixtures = regions({ key: "fixtures" }, [
  { key: "fixtures", box: all, draw: (v) => [furniture(v), stopSigns(v), folk(v)] },
]);
const marketName = regions({ key: "market-name" }, [
  { key: "market", box: rect([100, 430, 280, 480]), draw: (v) => market && marketDecor(v, market.x, market.y - (MGM?.h ?? 7.5) - 2) },
]);
const murals = regions({ key: "murals" }, [
  { key: "bands", box: all, draw: (v) => muralBands(v) },
]);
const lights = regions({ key: "night" }, [
  { key: "lamps", box: all, draw: (v) => [nightLights(v), shopNight(v)] },
]);

const lerpHex = (a: readonly number[], b: readonly number[], t: number): string =>
  `#${a.map((x, i) => Math.round(x + ((b[i] ?? x) - x) * t).toString(16).padStart(2, "0")).join("")}`;
const nightMul = (nt: number): string | null => (nt <= 0.001 ? null : lerpHex([255, 255, 255], [64, 78, 150], nt));

// The buttons on the map: zoom in the top right; night and the events in
// the top left, each event's labelled by what it will do now.
const PRESS: Record<string, string> = { "zoom-in": "zoom 1.45", "zoom-out": "zoom 0.69", fit: "fit", width: "width", closer: "closer", night: "night toggle", key: "key toggle", favs: "fav toggle" };
export function mapButtons(v: View, m: DeepReadonly<Model>): Drawing {
  const hl = m.hl.k;
  // the corners of the viewport (the screen's part of the canvas in full screen)
  const { vw, vh } = m.cam;
  const kf = keyFit(m.cam);
  return [
    v.buttons("zoom", { x: vw - 10, y: 10, corner: "top-right" }, [
      { key: "zoom-in", label: "+", disabled: m.cam.z >= MAX_ZOOM - 1e-6 },
      { key: "zoom-out", label: "−", disabled: m.cam.z <= zfitOf(m.cam) + 1e-6 },
      { key: "fit", label: "Fit all" },
      { key: "width", label: "Fit width" },
      { key: "closer", label: "Closer" },
    ]),
    v.buttons("panels", { x: 10, y: vh - 10, corner: "bottom-left" }, [
      { key: "key", label: "Key", pressed: m.key },
      { key: "favs", label: "Local favorites", pressed: m.lm },
    ]),
    m.key && v.buttons("highlights", { x: KEY_TOGGLES[0] * kf.s, y: kf.dy + KEY_TOGGLES[1] * kf.s }, [
      { key: "hl-murals", label: "Murals", pressed: hl === "murals" },
      { key: "hl-houses", label: "Houses", pressed: hl === "houses" },
      { key: "hl-special", label: "Churches, schools & shops", pressed: hl === "special" },
      { key: "hl-clear", label: "× Show everything", disabled: hl === "none" },
    ]),
    v.buttons("events", { x: 10, y: 10, corner: "top-left" }, [
      { key: "night", label: "Night", pressed: m.night },
      // Note: /_content/map/notes/Seasons.doc.card
      // one button that steps through the seasons, labelled with the one shown
      // and that it is the season, so it reads as a control (Note: /_content/map/notes/Map_Interaction.doc.card)
      { key: "season", label: `Season: ${SEASON_NAMES[m.season]} ▸` },
      ...EVENTS.filter((ev) => inSeason(ev, m.season)).map((ev) => { const r = m.events[ev.id]; return { key: ev.id, ...ev.button(r ? clockOf(r, m.t) : null) }; }),
    ]),
  ];
}

// The favourites list: a card under the top-left buttons, each place a
// #msg: link that opens its card.
// Note: /_content/map/notes/Local_Favourites.doc.card
function favouritesMd(v: View): string {
  return LMS.map((l, i) => {
    const head = i === 0 ? "**A taco crawl, west to east**\n\n" : i === TACO_COUNT ? "\n**Local favorites**\n\n" : "";
    return `${head}${i + 1}. [${v.escapeMarkdown(l.n)}](#msg:fav-${i})\n`;
  }).join("");
}
const FAVS_W = 280;

// The open key, at the bottom of the viewport and no wider than it.
// Note: /_content/map/notes/Map_Interaction.doc.card
export function keyLayer(v: View, model: DeepReadonly<Model>): Drawing {
  const hl = model.hl;
  const kf = keyFit(model.cam);
  return v.at({ translate: [0, kf.dy], scale: kf.s }, keyPanel(v, model.drag !== null ? [model.drag, model.dragEnd] : hl.k === "years" ? [hl.a, hl.b] : null, hl.k === "trees" ? hl.g : null));
}

// the favourites' markers and taco route over the map, and a ring on the chosen one
function favOverlay(v: View, model: DeepReadonly<Model>): Drawing {
  if (!model.lm) return null;
  const scale = pinScale(model.cam.z);
  const sel = model.sel?.k === "lm" ? LMS[model.sel.i] : undefined;
  // During a pinch draw just the nearby pins instead of keeping a new
  // picture for each fractional zoom.
  const pins = (s: number, view?: Box): Drawing => [
    meets(routeBox, view, 2.1 * s) && tacoRoute(v, s),
    LMS.map((l) => marker(v, l, s, view)),
  ];
  return [
    scale === 1 ? v.place(v.picture({ key: "favourites" }, () => pins(1)), 0, 0) : pins(scale, viewBox(model.cam, 0)),
    sel && v.circle(sel.mx, sel.my, 10.5 * scale, { stroke: "#ffd23f", weight: 3 * scale, fill: "transparent" }),
  ];
}
// the open card: a ring on its place and a Markdown popup that follows the camera
function cardLayer(v: View, model: DeepReadonly<Model>, cam: Cam): Drawing {
  const sel = model.sel;
  const cardMdText = sel ? cardMd(v, sel, model) : null;
  const anchor = sel ? cardAnchor(sel) : null;
  return sel && anchor && cardMdText !== null && [
    v.circle(anchor[0], anchor[1], 6 / cam.z, { stroke: "#e63946", weight: 2.4 / cam.z, fill: "transparent" }),
    v.popup(cardKey(sel), { x: anchor[0], y: anchor[1] - 6 / cam.z }, cardMdText, { side: "top", maxWidth: 300, close: true }),
  ];
}
// the murals highlight's photo tiles, on the screen
function muralTileLayer(v: View, model: DeepReadonly<Model>, cam: Cam): Drawing {
  // the tiles keep off the buttons, the key, the favourites and the name signs in view
  const kf = keyFit(cam);
  const { vw, vh } = cam;
  const keep: [number, number, number, number][] = [[0, 0, 470, 36], [vw - 380, 0, vw, 36], [0, vh - 40, 240, vh]];
  if (model.key) keep.push([KEY_BOX.x * kf.s, kf.dy + KEY_BOX.y * kf.s, (KEY_BOX.x + KEY_BOX.w) * kf.s, kf.dy + (KEY_BOX.y + KEY_BOX.h) * kf.s]);
  if (model.lm) keep.push([0, 36, FAVS_W + 20, vh]);
  for (const b of labelOpacity(cam.z) > 0 ? signLayout().boxes : []) {
    const [x0, y0] = toScr(b[0], b[1], cam), [x1, y1] = toScr(b[2], b[3], cam);
    if (x1 > 0 && x0 < vw && y1 > 0 && y0 < vh) keep.push([x0, y0, x1, y1]);
  }
  return muralTiles(v, placeTiles((x, y) => toScr(x, y, cam), vw, vh, keep));
}
// What of the moving things is in view (with a margin). Zoomed all the way
// out the map is calm, like a printed map: no people, birds, games or signal
// lights, and half the cars.
// Note: /_content/map/notes/Performance.doc.card
interface InView {
  readonly view: Box; readonly calm: boolean; readonly cars: readonly DeepReadonly<Car>[]; readonly buses: readonly DeepReadonly<Bus>[];
  readonly folkSeen: readonly DeepReadonly<Person>[]; readonly dino: boolean;
}
function onScreen(model: DeepReadonly<Model>, cam: Cam): InView {
  const view = viewBox(cam, LIVE_MARGIN);
  const calm = cam.z < CALM_Z;
  const seen = (x: number, y: number): boolean => x >= view[0] && x <= view[2] && y >= view[1] && y <= view[3];
  const dinoP = dinoAt(model.t)?.p;
  return {
    view, calm,
    cars: model.cars.filter((c) => seen(c.x, c.y) && (!calm || c.id % 2 === 0)),
    buses: model.buses.filter((b) => seen(b.x, b.y)),
    folkSeen: model.people.filter((q) => seen(q.x, q.y)),
    dino: dinoP !== undefined && seen(dinoP[0], dinoP[1]),
  };
}
// Everything on the map inside its frame: the ground, the moving things, the
// buildings and trees, the top layer, the events and the night's lights.
function mapLayer(v: View, model: DeepReadonly<Model>, maskPic: Picture | null, mul: string | null): Drawing {
  const cam = model.cam;
  const season = model.season;
  const visible = viewBox(cam, 0);
  const camera = { view: rect(visible), scale: cam.z, place: mul === null ? undefined : { multiply: mul } };
  const opacity = labelOpacity(cam.z);
  const labels = opacity === 0 ? null : opacity === 1 ? camera : { ...camera, place: { ...camera.place, opacity } };
  const { view, calm, cars, buses, folkSeen, dino } = onScreen(model, cam);
  const subjects = cam.z * 1.8 >= 12 ? nearby : standing;
  const buildings = (fade: boolean): Drawing => {
    const c = fade ? { ...camera, place: { ...camera.place, tint: FADE } } : camera;
    const base = subjects(v, c, season);
    if (calm) return base;
    if (opacity === 1) return [base, roofs(v, c)];
    return [base, roofline.map(({ b, box }) => {
      if (!meets(box, visible)) return null;
      const sign = opacity > 0 && signLayout().byBuilding.get(b.i);
      return [
        v.place(v.picture({ key: "roof", deps: [b.i] }, () => roofDecor(v, b)), 0, 0, c.place),
        sign && v.place(v.picture({ key: "roof-sign", deps: [b.i] }, () => roofSign(v, b, sign)), 0, 0, { ...c.place, opacity }),
      ];
    })];
  };
  const active = activeOf(model.nt, model.season);
  const running = runningAt(model.events, model.t);
  const shut = trafficOf(running);
  const evCtx = { view: viewOf(cam), z: cam.z, mul, calm };
  const eventLayer = (layer: MapEvent["layer"]): Drawing => running.filter(({ ev }) => ev.layer === layer).map(({ ev, c }) => ev.draw(v, c, evCtx));
  return [
    land(v, camera, season), roads(v, camera),
    labels && lettering(v, labels),
    vehicles(v, cars, shut ? buses.filter((b) => !shut.busBlocked(b.x, b.y)) : buses, mul),
    // the Battletrain's dino vehicle out for a drive, now and then (not while an event runs)
    running.length === 0 && !calm && dino && dinoLive(v, model.t, model.nt, mul),
    !calm && people(v, folkSeen, active, mul),
    !calm && lakeLife(v, model.t, mul, model.night, model.nightT, season, view),
    maskPic === null ? buildings(false) : [
      buildings(true),
      v.mask(v.place(maskPic, 0, 0), buildings(false)),
    ],
    // the top layer: the park's structures, bus stops, signs and the mural bands
    // (on the canvas: cars pass behind them, and they stand on the buildings in front)
    parkTop(v, camera, season), above(v, camera), labels && squareNames(v, labels),
    fixtures(v, camera), labels && marketName(v, labels), murals(v, camera),
    !calm && meets(PARK_BOX, view) && parkKids(v, model.t, model.nt, mul, season),
    !calm && meets(PARK_BOX, view) && parkGames(v, model.t, model.nt, season),
    // Greenway riders over the buildings that stand beside the trench
    !calm && people(v, folkSeen, active, mul, true),
    // the events (street-event-list-tea.ts), under and over the animated shop extras
    eventLayer("under-live"),
    layerLive(v, model.t, cam),
    eventLayer("over-live"),
    !calm && signals(v, signalState(model.t), model.nt > 0.3, view),
    // the night's lights, only while it is (or is turning) night
    model.nt > 0.001 && [lights(v, { ...camera, place: { opacity: model.nt, blend: "screen" } }), headlights(v, cars, buses, model.nt)],
  ];
}

export function draw(v: View, model: DeepReadonly<Model>, _p: ParamValues<typeof params>): RootDrawing {
  const cam = model.cam;
  const hl = model.hl;
  const mul = nightMul(model.nt);
  const maskPic = hl.k === "none" || hl.k === "murals" ? null : v.picture({ key: "hl-mask", deps: [JSON.stringify(hl)] }, () => v.path(highlightMask(hl), { fill: "#000" }));
  const camShift: Vec2 = [cam.vw / 2 - cam.cx * cam.z, cam.vh / 2 - cam.cy * cam.z];
  const camT = { translate: camShift, scale: cam.z };
  const [hsx, hsy] = toScr(model.hx, model.hy, cam);
  const bg = model.nt > 0.5 ? "#1e2438" : "#ffe9b8";
  const rest: Drawing[] = [
    v.at(camT, [
      // the map's frame: a ring, so it covers nothing of the picture under the canvas
      v.roundRect(MAP.x - 2, MAP.y - 2, MAP.w + 4, MAP.h + 4, 8, { stroke: LINE, weight: 4, fill: "transparent" }),
      // everything on the map stays inside its frame
      v.clip(MAP_CLIP, mapLayer(v, model, maskPic, mul)),
      favOverlay(v, model),
      cardLayer(v, model, cam),
    ]),
    hl.k === "murals" && muralTileLayer(v, model, cam),
    model.key && keyLayer(v, model),
    model.lm && v.popup("fav-list", { x: 12, y: 42 }, favouritesMd(v), { side: "bottom", maxWidth: FAVS_W, close: true }),
    mapButtons(v, model),
    model.hover !== null && bubble(v, model.hover, hsx, hsy, cam),
  ];
  return [v.rect(0, 0, VW, VH, { fill: bg }), ...rest];
}
