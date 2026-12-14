// The Powderhorn Art Sled Rally, played from a start time (a winter event).
// A track of hay bales runs down the open slope between the two north-south
// paths by the 33rd Street (West) playground. The sleds parade up to the
// start, then go down one after another while an emcee calls them and the
// crowd watches from both sides; after its run each sled is pulled into the
// field at the bottom and stays parked there, its riders milling round it. One
// sled comes apart near the bottom, three are the 2026 rally's ICE OUT protest
// sleds, and once all are down there is a (made-up) awards moment. Everything is a closed-form function of the seconds since
// the start. Its wording, timings, track and sleds are in event.json; this
// module is a map event (the contract is in street-events-tea.ts and
// events/AGENTS.md).
// Note: /_content/map/notes/Art_Sled_Rally.doc.card
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { PLAYGROUNDS_M } from "./street-park-data-tea.js";
import { LINE, ROUND, toPx } from "./street-art-tea.js";
import type { EventCard, EventDrawCtx, MapEvent } from "./street-events-tea.js";
import { SNOW, seasonOf } from "./street-season-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";
import { EVENT_JSON } from "./street-rally-data-tea.js";

type SledKind = "narwhal" | "cake" | "ship" | "die" | "snake" | "ball" | "deicer" | "heart" | "chicken";
interface Sled { readonly kind: SledKind; readonly name: string; readonly riders: number; readonly falls?: boolean; readonly ice?: boolean; readonly based: string; readonly src: string }
export interface RallyData {
  // notes kept beside the data (_note, _track, ...)
  readonly [note: `_${string}`]: string;
  readonly id: string;
  readonly order: number;
  readonly module: string;
  readonly seasons: readonly string[];
  readonly labels: { readonly start: string; readonly stop: string; readonly ending: string };
  readonly track: { readonly top: readonly [number, number]; readonly bottom: readonly [number, number]; readonly halfWidth: number };
  readonly parking: readonly (readonly [number, number])[];
  readonly seconds: { readonly parade: number; readonly gap: number; readonly awards: number; readonly leave: number };
  readonly sleds: readonly Sled[];
  readonly announce: string;
  readonly cards: { readonly title: string; readonly lines: readonly string[]; readonly awards: string };
}
const DATA: RallyData = EVENT_JSON;
const SLEDS = DATA.sleds;
const SEC = DATA.seconds;

// ── the track ────────────────────────────────────────────────────────────────

const WEST: Vec2 = (() => {
  const f = PLAYGROUNDS_M.find((p) => p.id === 123246242)?.ring ?? [];
  const pts = Array.from({ length: f.length >> 1 }, (_, k) => toPx(f[k * 2] ?? 0, f[k * 2 + 1] ?? 0));
  return [pts.reduce((a, p) => a + p[0], 0) / Math.max(1, pts.length), pts.reduce((a, p) => a + p[1], 0) / Math.max(1, pts.length)];
})();
const TOP: Vec2 = [WEST[0] + DATA.track.top[0], WEST[1] + DATA.track.top[1]];
const BOT: Vec2 = [WEST[0] + DATA.track.bottom[0], WEST[1] + DATA.track.bottom[1]];
const LEN = Math.hypot(BOT[0] - TOP[0], BOT[1] - TOP[1]);
const D: Vec2 = [(BOT[0] - TOP[0]) / LEN, (BOT[1] - TOP[1]) / LEN];
const N: Vec2 = [-D[1], D[0]]; // across the track, toward its south side
const HW = DATA.track.halfWidth;
/** a point u along the track (0 top, 1 bottom) and w px across it (+ south) */
const T = (u: number, w: number): Vec2 => [TOP[0] + D[0] * LEN * u + N[0] * w, TOP[1] + D[1] * LEN * u + N[1] * w];
const lerp2 = (a: Vec2, b: Vec2, k: number): Vec2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

// hay bales along both sides, and a curved wall of them past the bottom
const BALES: Vec2[] = (() => {
  const out: Vec2[] = [];
  for (let s = -0.02; s <= 1.1; s += 2.8 / LEN) for (const side of [-1, 1]) out.push(T(s, side * (HW + 1.2)));
  for (let k = -3; k <= 3; k++) out.push(T(1.24 - (Math.abs(k) === 3 ? 0.04 : 0), k * 2.6));
  return out.toSorted((a, b) => a[1] - b[1]);
})();
function bale(d: DrawTools, [x, y]: Vec2): Drawing {
  return [
    d.roundRect(x - 1.4, y - 1.5, 2.8, 1.6, 0.4, { fill: "#e3c46a", stroke: "#9c7a2e", strokeWidth: 0.3 }),
    d.line(x - 1.2, y - 0.8, x + 1.2, y - 0.8, { stroke: "rgba(156,122,46,0.7)", strokeWidth: 0.2 }),
    d.roundRect(x - 1.3, y - 1.7, 2.6, 0.5, 0.25, { fill: SNOW }),
  ];
}
function trackGround(d: DrawTools): Drawing {
  const a = T(-0.04, -HW), b = T(1.2, -HW), c = T(-0.04, HW), corner = T(1.2, HW);
  return [
    // packed, polished snow down the middle with sled grooves
    d.polygon([a, b, corner, c], { fill: "#dfe9f1" }),
    [-1.6, 0, 1.6].map((w) => { const p = T(0, w), q = T(1.2, w); return d.line(p[0], p[1], q[0], q[1], { stroke: "rgba(150,175,200,0.5)", strokeWidth: 0.3 }); }),
    // the start: a little ramp and a flag
    d.polygon([T(-0.06, -HW), T(-0.06, HW), T(0.02, HW), T(0.02, -HW)], { fill: "#c9d6e1" }),
  ];
}
function startFlag(d: DrawTools): Drawing {
  const p = T(0, -HW - 2.6);
  return [d.line(p[0], p[1], p[0], p[1] - 7, { stroke: "#5d6478", strokeWidth: 0.4 }), d.polygon([[p[0], p[1] - 7], [p[0] + 3.4, p[1] - 6], [p[0], p[1] - 5]], { fill: "#e63946", stroke: LINE, strokeWidth: 0.2 })];
}

// ── the sleds ────────────────────────────────────────────────────────────────
// Each drawn facing downhill (+x), its runners at (0, 0), about 8 px long.

const rider = (d: DrawTools, x: number, y: number, k: number, s = 0.7): Drawing => d.group({ translate: [x, y] }, figure(d, { kind: "walk", col: (k * 3 + 1) % 7, skin: (k * 5 + 2) % 7, look: (k + 2) % 6, elder: false }, 0, s));
/** lettering painted on a sled, kept the right way round when the sled is drawn flipped (facing back up the
 * hill); overlay, because sleds pass over and park beside each other and their lettering goes with them */
const word = (d: DrawTools, text: string, x: number, y: number, size: number, fill: string, flip: boolean, halo?: string): Drawing =>
  d.group({ translate: [x, y], scale: [flip ? -1 : 1, 1] }, d.text(text, { x: 0, y: 0 }, { fontSize: size, fontFamily: ROUND, fontWeight: "bold", fill, align: "center", valign: "middle", overlay: true, ...(halo === undefined ? {} : { halo }) }));

function sledArt(d: DrawTools, kind: SledKind, f: number, broken: number, spin: number, flip: boolean, loud: boolean): Drawing {
  switch (kind) {
    case "narwhal": return [
      rider(d, -1.6, -1.2, 1), rider(d, 0.6, -1.2, 2),
      d.path("M-4.6 -1.6 Q-4 -4.6 0 -4.4 Q3.8 -4.2 4.4 -1.6 Q0 0.2 -4.6 -1.6 Z", { fill: "#7d93b0", stroke: LINE, strokeWidth: 0.35 }),
      d.path("M-3.6 -1.4 Q0 -0.2 3.6 -1.6", { stroke: "#e9eef5", strokeWidth: 0.7 }),
      d.path("M-4.6 -2.2 L-6.2 -3.6 L-6 -1.2 Z", { fill: "#7d93b0", stroke: LINE, strokeWidth: 0.3 }),
      d.line(4.2, -3.2, 8.2, -4.4, { stroke: "#f4ecd6", strokeWidth: 0.6, strokeLinecap: "round" }),
      d.circle(2.8, -3, 0.3, { fill: LINE }),
    ];
    case "cake": return [
      rider(d, 0.6, -6.4, 3, 0.6),
      d.rect(-3.8, -2.6, 7.6, 2.4, { fill: "#ffb3c8", stroke: LINE, strokeWidth: 0.35 }),
      d.rect(-2.8, -4.6, 5.6, 2, { fill: "#fff3f8", stroke: LINE, strokeWidth: 0.35 }),
      d.rect(-1.8, -6.4, 3.6, 1.8, { fill: "#ffb3c8", stroke: LINE, strokeWidth: 0.35 }),
      [-2.4, 0, 2.4].map((x) => d.circle(x, -2.6, 0.35, { fill: "#ffffff" })),
      [-1.2, 0, 1.2].map((x, k) => [d.line(x, -6.4, x, -7.6, { stroke: ["#2ea3db", "#f6c445", "#3fb27f"][k] ?? "#2ea3db", strokeWidth: 0.35 }), d.circle(x, -7.9, 0.3 + (f % 2) * 0.08, { fill: "#ffb020" })]),
    ];
    case "ship": {
      // the hull splits in two when it comes apart
      const g = broken * 3;
      return [
        d.group({ translate: [-g, broken * 1.2], rotate: (-broken * 0.35) * (180 / Math.PI) }, [
          d.polygon([[-4.6, -2.6], [0, -2.6], [0, -0.2], [-3.8, -0.2]], { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }),
          d.rect(-3.6, -4, 3.4, 1.4, { fill: "#f4f1e8", stroke: LINE, strokeWidth: 0.25 }),
          [-3, -1.2].map((x) => [d.rect(x - 0.45, -6.2, 0.9, 2.2, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.2 }), d.rect(x - 0.45, -6.2, 0.9, 0.6, { fill: "#1e1e24" })]),
        ]),
        d.group({ translate: [g, -broken * 0.6], rotate: (broken * 0.3) * (180 / Math.PI) }, [
          d.polygon([[0, -2.6], [5, -2.6], [3.8, -0.2], [0, -0.2]], { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.3 }),
          d.rect(0.2, -4, 3, 1.4, { fill: "#f4f1e8", stroke: LINE, strokeWidth: 0.25 }),
          [0.8, 2.6].map((x) => [d.rect(x - 0.45, -6.2, 0.9, 2.2, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.2 }), d.rect(x - 0.45, -6.2, 0.9, 0.6, { fill: "#1e1e24" })]),
        ]),
        d.line(-4.4, -1.6, 4.6, -1.6, { stroke: "#c8102e", strokeWidth: 0.4 * (1 - broken) }),
        // two oil barons in top hats, tumbling out when it breaks
        [-1.6, 1.4].map((x, k) => d.group({ translate: [x + (k === 0 ? -g * 1.4 : g * 1.6), -2.4 + broken * 2.4], rotate: (broken * (k === 0 ? -1.2 : 1.3)) * (180 / Math.PI) }, [
          figure(d, { kind: "walk", col: 6, skin: (k * 4 + 1) % 7, look: 0, elder: false }, 0, 0.65),
          d.rect(-0.8, -6.6, 1.6, 1.2, { fill: "#1e1e24" }), d.rect(-1.2, -5.5, 2.4, 0.3, { fill: "#1e1e24" }),
        ])),
      ];
    }
    case "die": {
      // a tumbling icosahedron: a hexagon outline with its triangle faces
      const hex = Array.from({ length: 6 }, (_, k): Vec2 => { const a = spin + (k / 6) * Math.PI * 2; return [Math.cos(a) * 4, -4 + Math.sin(a) * 4]; });
      const inner = [0, 2, 4].map((k): Vec2 => { const a = spin + (k / 6) * Math.PI * 2 + Math.PI / 6; return [Math.cos(a) * 2.1, -4 + Math.sin(a) * 2.1]; });
      return [
        d.polygon(hex, { fill: "#f6c445", stroke: LINE, strokeWidth: 0.4, strokeLinejoin: "round" }),
        d.polygon(inner, { fill: "#ffd96b", stroke: LINE, strokeWidth: 0.3, strokeLinejoin: "round" }),
        hex.map((p, k) => { const q = inner[Math.floor(k / 2) % 3] ?? p; return d.line(p[0], p[1], q[0], q[1], { stroke: LINE, strokeWidth: 0.25 }); }),
        d.text("20", { x: 0, y: -4 }, { fontSize: 1.3, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle" }),
      ];
    }
    case "snake": {
      // linked round sleds with a snake's head in front
      const segs = [-9, -6, -3, 0];
      return [
        segs.map((x, k) => [
          rider(d, x, -1.6, 4 + k, 0.6),
          d.ellipse(x, -1.2, 1.7, 1, { fill: k % 2 ? "#3fb27f" : "#8fd14f", stroke: LINE, strokeWidth: 0.3 }),
          k > 0 && d.line(x - 1.5, -1.2, x - 1.5 - 1.3, -1.2, { stroke: "#2b2d3a", strokeWidth: 0.3 }),
        ]),
        d.ellipse(3.2, -1.8, 2, 1.4, { fill: "#3fb27f", stroke: LINE, strokeWidth: 0.35 }),
        d.circle(3.8, -2.4, 0.3, { fill: LINE }),
        d.path("M5.1 -1.6 L6.4 -1.5 L6.8 -1.9 M6.4 -1.5 L6.8 -1.1", { stroke: "#e63946", strokeWidth: 0.25 }),
      ];
    }
    case "ball": return [
      d.circle(0, -3.6, 3.6, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.4 }),
      [0, 1, 2].map((k) => { const a = spin + k * 0.7; return d.circle(Math.cos(a) * 1.6, -3.6 + Math.sin(a) * 1.6, 0.45, { fill: "#6b6f7c" }); }),
      d.circle(-1.2, -4.8, 0.8, { fill: "rgba(255,255,255,0.25)" }),
    ];
    // The 2026 rally's ICE OUT sleds, each simplified from one sled seen in a
    // photo or a description (event.json says which); generic shapes in the
    // map's style, bright like the rest: protest with joy.
    // Note: /_content/map/notes/Art_Sled_Rally.doc.card
    case "deicer": return [
      // a giant jug of de-icer on a ski, its label "DE-ICER / ICE OUT" over a little loon
      d.path("M-4.6 -0.3 L3.8 -0.3 Q5 -0.3 5 -1.5", { stroke: "#5d6478", strokeWidth: 0.5, strokeLinecap: "round" }),
      [-2.4, 2.4].map((x) => d.line(x, -0.3, x, -1.2, { stroke: "#5d6478", strokeWidth: 0.4 })),
      d.polygon([[-3.8, -10], [-1.7, -12.2], [1.7, -12.2], [3.8, -10]], { fill: "#a9dcef", stroke: LINE, strokeWidth: 0.3, strokeLinejoin: "round" }),
      d.rect(-1.3, -13.5, 2.6, 1.4, { fill: "#f4f7fb", stroke: LINE, strokeWidth: 0.25 }),
      d.roundRect(-3.8, -10.6, 7.6, 9.6, 1.4, { fill: "#7cc8e6", stroke: LINE, strokeWidth: 0.35 }),
      d.line(-3.1, -9.6, -3.1, -2, { stroke: "rgba(255,255,255,0.55)", strokeWidth: 0.5 }),
      d.rect(-3.3, -9.2, 6.6, 6.8, { fill: "#fbf8ef", stroke: LINE, strokeWidth: 0.2 }),
      word(d, "DE-ICER", 0, -7.9, 1.3, "#2a6fb0", flip),
      word(d, "ICE OUT", 0, -6.2, 1.4, "#8a3fb5", flip),
      d.line(-3, -3.4, 3, -3.4, { stroke: "#7cc8e6", strokeWidth: 0.5 }),
      d.ellipse(-0.4, -4, 1.6, 0.6, { fill: "#1e1e24" }),
      d.circle(1.2, -4.6, 0.5, { fill: "#1e1e24" }),
      d.line(1.6, -4.6, 2.4, -4.4, { stroke: "#1e1e24", strokeWidth: 0.25 }),
      [-1.2, -0.4, 0.4].map((x) => d.circle(x, -4.1, 0.13, { fill: "#ffffff" })),
    ];
    case "heart": {
      // a big pink heart, LOVE on it and MELTS on its pale blue point, with
      // icy letters spelling ICE sliding along behind it
      const ice = flip ? ["E", "C", "I"] : ["I", "C", "E"];
      return [
        rider(d, -4.2, -0.6, 7, 0.6),
        ice.map((ch, k) => d.group({ translate: [-10 + k * 2.2, -0.9 - (k % 2) * 0.3], rotate: ((k - 1) * 0.25 + (f ? 0.06 : -0.06)) * (180 / Math.PI) }, word(d, ch, 0, 0, 2, "#bfe4f6", flip, "#4f86b5"))),
        d.path("M0.5 -0.4 Q-4.6 -4.4 -4.1 -7.8 Q-3.5 -10.8 -0.8 -10.4 Q0.2 -10.2 0.5 -8.8 Q0.8 -10.2 1.8 -10.4 Q4.5 -10.8 5.1 -7.8 Q5.6 -4.4 0.5 -0.4 Z", { fill: "#f48fb1", stroke: LINE, strokeWidth: 0.35, strokeLinejoin: "round" }),
        d.path("M-3.1 -4.3 L4.1 -4.3 Q2.6 -2 0.5 -0.4 Q-1.6 -2 -3.1 -4.3 Z", { fill: "#cfe8f7", stroke: LINE, strokeWidth: 0.25, strokeLinejoin: "round" }),
        word(d, "LOVE", 0.5, -7.2, 2.2, "#2b2140", flip),
        word(d, "MELTS", 0.5, -3.2, 1, "#2b2140", flip),
      ];
    }
    case "chicken": return [
      // a white hen on a red toboggan, an orange whistle round her neck (it
      // toots on the way down), her rider holding up ICE OUT MSP
      d.line(-4.7, -9, -4.7, -3, { stroke: "#8a6a3a", strokeWidth: 0.35 }),
      rider(d, -4.6, -1.2, 6, 0.65),
      d.roundRect(-8.4, -12.4, 7.4, 4.2, 0.4, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.3 }),
      word(d, "ICE OUT", -4.7, -11, 1.6, "#c8102e", flip),
      word(d, "MSP", -4.7, -9.2, 1.2, "#2b2140", flip),
      d.path("M-5 -0.2 L3.6 -0.2 Q5 -0.2 5 -1.6", { stroke: "#a50d24", strokeWidth: 0.6, strokeLinecap: "round" }),
      d.rect(-5, -1.4, 8.6, 1.2, { fill: "#e63946", stroke: LINE, strokeWidth: 0.25 }),
      d.polygon([[-2.4, -5.2], [-4, -7.6], [-1.8, -6.8]], { fill: "#fbf7ee", stroke: LINE, strokeWidth: 0.3, strokeLinejoin: "round" }),
      d.ellipse(0.6, -4.2, 3.4, 2.6, { fill: "#fbf7ee", stroke: LINE, strokeWidth: 0.35 }),
      d.ellipse(0, -4, 1.8, 1.1, { fill: "#ece4d2", stroke: LINE, strokeWidth: 0.25 }),
      [[2.9, -9.2], [3.6, -9.4], [4.3, -9.1]].map(([x, y]) => d.circle(x ?? 0, y ?? 0, 0.55, { fill: "#e63946" })),
      d.circle(3.5, -7.6, 1.5, { fill: "#fbf7ee", stroke: LINE, strokeWidth: 0.3 }),
      d.ellipse(4.6, -6.4, 0.35, 0.6, { fill: "#e63946" }),
      d.polygon([[4.8, -7.9], [6.1, -7.5], [4.8, -7.1]], { fill: "#f6a531", stroke: LINE, strokeWidth: 0.15 }),
      d.circle(3.9, -8, 0.25, { fill: LINE }),
      d.path("M2.4 -6.6 Q2.8 -5.2 3.8 -5.3", { stroke: LINE, strokeWidth: 0.15 }),
      d.roundRect(3.7, -5.7, 1.7, 0.8, 0.35, { fill: "#f6a531", stroke: LINE, strokeWidth: 0.2 }),
      loud && [-0.5, 0, 0.5].map((a) => { const r0 = 0.6, r1 = 1.5 + f * 0.6; return d.line(5.6 + Math.cos(a) * r0, -5.3 + Math.sin(a) * r0, 5.6 + Math.cos(a) * r1, -5.3 + Math.sin(a) * r1, { stroke: "#f6a531", strokeWidth: 0.3, strokeLinecap: "round" }); }),
    ];
  }
}

// ── the timeline ─────────────────────────────────────────────────────────────

const GAP = SEC.gap;
const RUNS = SLEDS.length * GAP; // the runs, one sled after another
const DESCENT = 2.6;
const RUNOUT = 1.4;
const PULL = 2.2; // off the track into the field
// Note: /_content/map/notes/Art_Sled_Rally.doc.card
// After its run each sled is pulled off the bottom of the track into the
// field and stays parked there for the rest of the rally, its riders milling
// round it; the sleds collect in the field at the bottom, each in its own spot
// (event.json's parking, clear of the lake shore now there are nine). The
// awards come once the last one is parked, there among the sleds.
const AWARD0 = (SLEDS.length - 1) * GAP + DESCENT + RUNOUT + PULL + 1;
/** where each sled waits its turn: rows of three up-slope of the start, so nine fit on the slope */
const queueAt = (j: number): Vec2 => T(-0.12 - Math.floor(j / 3) * 0.14, ((j % 3) - 1) * 5);
/** where each sled parks after its run: its spot in the field at the bottom */
const parkAt = (j: number): Vec2 => { const o = DATA.parking[j] ?? [12 + j * 6, -5 - (j % 2) * 12]; return [BOT[0] + o[0], BOT[1] + o[1]]; };
/** the parade's start: the east path, north of the track's bottom */
const PARADE0: Vec2 = T(1.3, -HW - 10);
interface SledAt { readonly p: Vec2; readonly flip: boolean; readonly moving: boolean; readonly broken: number; readonly spin: number; readonly running: boolean; readonly parked: boolean }
function sledAt(j: number, s: number, stopAt: number): SledAt {
  const q = queueAt(j);
  // the parade up the north side to the start
  if (s < SEC.parade) {
    const k = clamp01((s - j * 1.4) / (SEC.parade - SLEDS.length * 1.4));
    return { p: lerp2(PARADE0, q, k), flip: true, moving: k > 0 && k < 1, broken: 0, spin: 0, running: false, parked: false };
  }
  const tt = Math.min(s, stopAt) - SEC.parade - j * GAP;
  const falls = SLEDS[j]?.falls === true;
  if (tt < 0) return { p: q, flip: false, moving: false, broken: 0, spin: 0, running: false, parked: false };
  if (tt < DESCENT) {
    const k = (tt / DESCENT) ** 1.7;
    const wob = Math.sin(tt * 5 + j) * 0.8 * k;
    return { p: T(k, wob), flip: false, moving: true, broken: falls ? clamp01((k - 0.72) / 0.2) : 0, spin: tt * 6, running: true, parked: false };
  }
  if (tt < DESCENT + RUNOUT) {
    const k = (tt - DESCENT) / RUNOUT;
    return { p: T(1 + 0.16 * (1 - (1 - k) ** 2), 0), flip: false, moving: true, broken: falls ? 1 : 0, spin: DESCENT * 6 + k * 3, running: true, parked: false };
  }
  // pulled off into the field, then parked there
  const k = clamp01((tt - DESCENT - RUNOUT) / PULL);
  const e = k * k * (3 - 2 * k);
  return { p: lerp2(T(1.16, 0), parkAt(j), e), flip: false, moving: k < 1, broken: falls ? 1 : 0, spin: 0, running: false, parked: k >= 1 };
}
// who is running now, for the emcee: -1 the parade, -3 between, -2 the awards, -4 after
function current(s: number): number {
  if (s < SEC.parade) return -1;
  const u = s - SEC.parade;
  return u >= AWARD0 + SEC.awards ? -4 : u >= AWARD0 ? -2 : u >= RUNS ? -3 : Math.floor(u / GAP);
}

// the crowd: along both sides outside the bales, and a cluster at the bottom
interface Fan { readonly home: Vec2; readonly from: Vec2; readonly look: Look; readonly k: number }
const FANS: Fan[] = Array.from({ length: 28 }, (_, k) => {
  const side = k % 2 === 0 ? -1 : 1;
  const bottom = k >= 22;
  const u = bottom ? 1.5 + hash(k, 301) * 0.1 : 0.08 + (Math.floor(k / 2) / 11) * 0.9;
  const w = bottom ? (k - 24.5) * 3 : side * (HW + 4.5 + hash(k, 303) * 4);
  const home = T(u, w);
  const a = hash(k, 304) * Math.PI * 2;
  return { home, from: [home[0] + Math.cos(a) * 40, home[1] + Math.sin(a) * 40], look: { kind: "walk", col: (k * 3) % 7, skin: Math.floor(hash(k, 305) * 7), look: Math.floor(hash(k, 306) * 6), elder: hash(k, 307) < 0.12 }, k };
});

function speech(d: DrawTools, em: Vec2, text: string, z: number): Drawing {
  const fs = 2;
  const w = text.length * fs * 0.56 + 2;
  // Keep the whole announcement together at a maximum of 12 px type.
  return d.group({ translate: [em[0], em[1] - 9], scale: Math.min(1, 12 / (fs * z)) }, [
    d.roundRect(-w / 2, -3.2, w, 3, 1.2, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.25 }),
    d.polygon([[-0.6, -0.3], [0.6, -0.3], [0, 0.8]], { fill: "#ffffff" }),
    d.text(text, { x: 0, y: -1.7 }, { fontSize: fs, fontFamily: ROUND, fill: LINE, align: "center", valign: "middle" }),
  ]);
}

// Only what is in view (with a margin) is drawn: the track and its bales are
// one kept picture placed only when the track is in view, and each sled,
// visitor and pin only when it is. Zoomed all the way out the map is calm: no
// crowd, emcee or sled crews, just the track and the sleds.
// Note: /_content/map/notes/Performance.doc.card
const MARGIN = 40;
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
const inBox = (b: Box, x: number, y: number): boolean => x > b.x0 - MARGIN && x < b.x1 + MARGIN && y > b.y0 - MARGIN && y < b.y1 + MARGIN;
// the box of the track, its bales and start flag
const TRACK_BOX: Box = (() => {
  const pts = [...BALES, T(-0.1, -HW - 4), T(-0.1, HW + 4), T(1.3, -HW - 4), T(1.3, HW + 4), T(0, -HW - 2.6)];
  return { x0: Math.min(...pts.map((p) => p[0])) - 4, y0: Math.min(...pts.map((p) => p[1])) - 10, x1: Math.max(...pts.map((p) => p[0])) + 4, y1: Math.max(...pts.map((p) => p[1])) + 2 };
})();
const meetsBox = (a: Box, b: Box): boolean => a.x1 > b.x0 - MARGIN && a.x0 < b.x1 + MARGIN && a.y1 > b.y0 - MARGIN && a.y0 < b.y1 + MARGIN;

interface RallyClock { readonly s: number; readonly stopS: number; readonly stopAt: number }
interface Item { readonly y: number; readonly d: Drawing }

// one fan of the crowd: arriving, cheering at a sled passing, or going home
function fanItem(d: DrawTools, fan: Fan, c: RallyClock, box: Box): Item | null {
  const { s, stopS, stopAt } = c;
  const arrive = clamp01((s - fan.k * 0.2) / 7);
  const k = stopS >= 0 ? 1 - clamp01((stopS - fan.k * 0.15) / (SEC.leave * 0.7)) : arrive;
  if (k <= 0) return null;
  const e = k * k * (3 - 2 * k);
  const p = lerp2(fan.from, fan.home, e);
  if (!inBox(box, p[0], p[1])) return null;
  const walking = k < 1;
  const cheer = !walking && current(s) >= 0 && Math.abs(fan.home[0] - sledAt(Math.max(0, current(s)), s, stopAt).p[0]) < 8;
  return { y: p[1], d: d.group({ translate: p, scale: 0.8 }, [figure(d, fan.look, walking ? Math.floor(s * 4 + fan.k) % 2 : cheer ? Math.floor(s * 3) % 2 : 0, 1), cheer && d.line(1.4, -5.4, 2.6, -7.6, { stroke: LINE, strokeWidth: 0.4, strokeLinecap: "round" })]) };
}
function crowdItems(d: DrawTools, c: RallyClock, box: Box, calm: boolean): Item[] {
  if (calm) return [];
  return FANS.flatMap((fan) => {
    const it = fanItem(d, fan, c, box);
    return it ? [it] : [];
  });
}
// a sled's helper: pulling it off the track, then milling round it once it is parked
function sledCrew(d: DrawTools, j: number, at: SledAt, s: number, calm: boolean): Drawing {
  const look = (r: number): Look => ({ kind: "walk", col: (j * 2 + 3 + r) % 7, skin: (j * 3 + r) % 7, look: (j + r) % 6, elder: false });
  if (calm) return null;
  if (at.moving && !at.running) return [d.line(0, -1, 3.2, -2, { stroke: LINE, strokeWidth: 0.25 }), d.group({ translate: [3.6, 0] }, figure(d, look(0), Math.floor(s * 4 + j) % 2, 0.95))];
  if (at.parked) return [0, 1].map((r) => { const a = s * (0.3 + r * 0.15) + j * 2 + r * 3; return d.group({ translate: [Math.cos(a) * 4.5, 1.5 + Math.sin(a) * 1.6] }, figure(d, look(r), Math.floor(s * 2 + r) % 2, 0.9)); });
  return null;
}
// a sled and, when it has one, its crew
function sledItems(d: DrawTools, j: number, sl: Sled, c: RallyClock, box: Box, calm: boolean): Item[] {
  const { s, stopAt } = c;
  const at = sledAt(j, s, stopAt);
  if (!inBox(box, at.p[0], at.p[1])) return [];
  const fl = Math.floor(s * 6) % 2, loud = sl.kind === "chicken" && at.running, br = Math.round(at.broken * 4) / 4, sp = sl.kind === "die" || sl.kind === "ball" ? Math.round(at.spin * 2) / 2 : 0;
  const hauler = sledCrew(d, j, at, s, calm);
  const main: Item = { y: at.p[1], d: d.place(d.picture({ key: "rally-sled", deps: [j, br, at.flip, sp, fl, loud] }, () => { const art = sledArt(d, sl.kind, fl, br, sp, at.flip, loud); return d.group({ scale: [at.flip ? -1.3 : 1.3, 1.3] }, art); }), Math.round(at.p[0] * 2) / 2, Math.round(at.p[1] * 2) / 2, { name: `rs-${j}`, hitPad: 2 }) };
  return hauler ? [main, { y: at.p[1] + 0.1, d: d.group({ translate: at.p }, hauler) }] : [main];
}
// the bowling ball's pins at the bottom: knocked down when the ball arrives
function pinItems(d: DrawTools, c: RallyClock, box: Box): Item[] {
  const bi = SLEDS.findIndex((sl) => sl.kind === "ball");
  const ball = bi !== -1 ? sledAt(bi, c.s, c.stopAt) : null;
  const down = ball !== null && ball.running && ball.p[0] > T(1.08, 0)[0];
  const items: Item[] = [];
  for (const [k, w] of [-1.6, 0, 1.6].entries()) {
    const p = T(1.2, w);
    if (inBox(box, p[0], p[1])) items.push({ y: p[1], d: d.group({ translate: p, rotate: (down ? (k - 1 || 1) * 1.3 : 0) * (180 / Math.PI) }, [d.ellipse(0, -1.6, 0.6, 1.6, { fill: "#ffffff", stroke: LINE, strokeWidth: 0.25 }), d.rect(-0.55, -2.4, 1.1, 0.3, { fill: "#e63946" })]) });
  }
  return items;
}
// what the emcee calls: the sled on its run, or the awards
function emceeSay(c: RallyClock, cur: number): string | null {
  const { s, stopS } = c;
  return stopS >= 0 ? null : cur >= 0 && (s - SEC.parade) - cur * GAP < 2.2 ? `${DATA.announce}${SLEDS[cur]?.name ?? ""}!` : cur === -2 ? DATA.cards.awards : null;
}
function confetti(d: DrawTools, s: number): Drawing {
  return Array.from({ length: 18 }, (_, k) => { const a = hash(k, 311) * Math.PI * 2, r = ((s * (4 + hash(k, 312) * 6)) % 14); const p = T(1.3, 0); return d.circle(p[0] + Math.cos(a) * r, p[1] - 6 + Math.sin(a) * r * 0.6, 0.45, { fill: ["#e63946", "#f6c445", "#2ea3db", "#3fb27f"][k % 4] ?? "#fff" }); });
}
function ribbonPost(d: DrawTools): Drawing {
  const p = T(1.3, 0);
  return [d.line(p[0], p[1], p[0], p[1] - 8, { stroke: "#5d6478", strokeWidth: 0.3 }), d.circle(p[0], p[1] - 8.6, 1.2, { fill: "#2e6db4", stroke: LINE, strokeWidth: 0.25 }), d.polygon([[p[0] - 0.6, p[1] - 7.6], [p[0] - 1, p[1] - 5.6], [p[0], p[1] - 6.4], [p[0] + 1, p[1] - 5.6], [p[0] + 0.6, p[1] - 7.6]], { fill: "#2e6db4" })];
}

function rally(d: DrawTools, c: RallyClock, { mul, view: box, calm, z }: EventDrawCtx): Drawing {
  const { s, stopS } = c;
  const fade = 1 - clamp01((stopS - SEC.leave * 0.6) / (SEC.leave * 0.4));
  const setup = clamp01(s / 4);
  const trackSeen = meetsBox(TRACK_BOX, box);
  const still = trackSeen ? d.picture({ key: "rally-static" }, () => [trackGround(d), BALES.map((b) => bale(d, b)), startFlag(d)]) : null;
  const items: Item[] = [
    ...crowdItems(d, c, box, calm), // the crowd
    ...SLEDS.flatMap((sl, j) => sledItems(d, j, sl, c, box, calm)), // the sleds, and their riders
    ...pinItems(d, c, box),
  ];
  // the emcee at the start, with a megaphone, calling each sled; at awards, holding up a ribbon
  const em = T(-0.06, HW + 3.4);
  const cur = current(s);
  const emSeen = !calm && inBox(box, em[0], em[1]);
  if (emSeen) items.push({ y: em[1], d: d.group({ translate: em }, [figure(d, { kind: "walk", col: 4, skin: 2, look: 4, elder: false }, 0, 1), d.polygon([[1.2, -5.8], [3.4, -6.8], [3.4, -4.6]], { fill: "#e63946", stroke: LINE, strokeWidth: 0.25 })]) });
  const sorted = items.toSorted((a, b) => a.y - b.y);
  const say = emceeSay(c, cur);
  const awards = cur === -2 && stopS < 0 && inBox(box, T(1.3, 0)[0], T(1.3, 0)[1]);
  return d.group({ opacity: fade * (0.3 + 0.7 * setup), isolate: true }, [
    still && (mul === null ? d.place(still, 0, 0) : d.place(still, 0, 0, { multiply: mul })),
    sorted.map((it) => it.d),
    awards && confetti(d, s),
    awards && ribbonPost(d),
    say !== null && emSeen && speech(d, em, say, z),
  ]);
}

// ── cards ────────────────────────────────────────────────────────────────────

const TRACK_CARD: EventCard = { title: DATA.cards.title, lines: DATA.cards.lines };
function sledCard(j: number): EventCard | null {
  const sl = SLEDS[j];
  if (!sl) return null;
  return { title: `${sl.name}, an art sled`, lines: [`Drawn by the sketch, simplified from ${sl.based}.`, `Source: ${sl.src}`, ...(sl.falls === true ? ["This one comes apart near the bottom, as some sleds do."] : []), DATA.cards.lines[0] ?? ""] };
}

// ── the event ────────────────────────────────────────────────────────────────

const L = DATA.labels;
const event: MapEvent = {
  id: DATA.id,
  // Note: /_content/map/notes/Seasons.doc.card
  seasons: DATA.seasons.map(seasonOf),
  layer: "over-live",
  startSkip: () => 0,
  button: (c) => ({ label: c === null ? L.start : c.stopS >= 0 ? L.ending : L.stop, pressed: c !== null, disabled: c !== null && c.stopS >= 0 }),
  onStop: (c) => (c.stopS < 0 ? "wind-down" : "ignore"),
  over: (c) => c.stopS > SEC.leave,
  draw: rally,
  hover: (target, c) => {
    const [kind, id] = target.split("-");
    if (kind !== "rs") return null;
    const j = Number(id);
    const sl = SLEDS[j];
    if (!sl) return null;
    const at = sledAt(j, c.s, c.stopAt);
    return { say: sl.name, x: at.p[0], y: at.p[1] - 9, card: j };
  },
  card: sledCard,
  at: (x, y) => {
    // the track and its bales
    const rx = x - TOP[0], ry = y - TOP[1];
    const u = (rx * D[0] + ry * D[1]) / LEN, w = rx * N[0] + ry * N[1];
    return u > -0.08 && u < 1.28 && Math.abs(w) < HW + 2.5 ? TRACK_CARD : null;
  },
  summary: (c) => (c ? { s: Math.round(c.s), sled: current(c.s) } : null),
};
export default event;
