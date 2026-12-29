// The web beside the water: the creatures as small drawings, and an arrow for every feeding link the reader has
// seen happen. Also the what-if: take one creature out and follow the known arrows away from it.
import type { Drawing, DrawTools, Vec2 } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import type { Id } from "./art-tea.js";
import { ALL, CREATURES, GIVEN, LINKS, key } from "./lake-tea.js";
import { creatureSymbol } from "./scene-tea.js";

export const PAPER = "#eceee6";
export const INK = "#1f2a2e";
export const SOFT = "#66736f";
/** Kept for what takes a press on the canvas: the creature cards, and the web's creatures during a what-if. */
export const TOUCH = "#c2307a";
const MORE = "#2f7a4a";
const FEWER = "#9a4a22";
const SERIF = "Georgia, serif";

const NODE: Readonly<Record<Id, Vec2>> = {
  osprey: [590, 112], loon: [690, 112], heron: [786, 108], otter: [884, 112], angler: [980, 110],
  pike: [650, 202], walleye: [856, 202],
  gill: [576, 278], perch: [764, 278],
  minnow: [672, 352], cray: [884, 346],
  zoop: [600, 426], algae: [762, 428], mayfly: [938, 428],
};
/** Width of each drawing in the web. */
const WIDE: Readonly<Record<Id, number>> = {
  algae: 34, zoop: 36, mayfly: 40, cray: 42, minnow: 40, gill: 40, perch: 46, walleye: 52, pike: 58,
  loon: 46, osprey: 44, heron: 40, otter: 52, angler: 44,
};
const REACH = 38;

export interface WebView {
  /** Times each link has been seen, by its key. */
  readonly seen: Readonly<Record<string, number>>;
  /** Hunters from above that have shown themselves. */
  readonly shown: readonly Id[];
  readonly me: Id | null;
  readonly whatIf: boolean;
  readonly gone: Id | null;
  readonly hover: string | null;
}

const isShown = (w: WebView, id: Id): boolean => CREATURES[id].sign === undefined || w.shown.includes(id);

/** The links the reader may reason with: the ones seen, and the one printed. */
export function known(seen: Readonly<Record<string, number>>): readonly (readonly [Id, Id])[] {
  return [...LINKS.filter(([a, b]) => (seen[key(a, b)] ?? 0) > 0), ...GIVEN];
}

export const canRemove = (w: WebView, id: Id): boolean => isShown(w, id) && known(w.seen).some(([a, b]) => a === id || b === id);

export type Mark = "gone" | "more" | "fewer" | "both";
export interface Trace { readonly marks: Readonly<Partial<Record<Id, Mark>>>; readonly lines: readonly string[] }

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
function list(ids: readonly Id[]): string {
  const names = ids.map((id) => CREATURES[id].many);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`;
}

/**
 * Take one creature out and follow the arrows. Down the web the sign flips at each step: its food is eaten less,
 * so their food is eaten more, and so on. Up the web, whatever ate it has less to eat. This is reasoning along
 * the arrows, not a count of animals.
 */
export function trace(gone: Id, links: readonly (readonly [Id, Id])[]): Trace {
  const marks: Partial<Record<Id, Mark>> = { [gone]: "gone" };
  const lines: string[] = [];
  const foodOf = (id: Id): Id[] => links.filter(([a]) => a === id).map(([, b]) => b);
  const hungry = links.filter(([, b]) => b === gone).map(([a]) => a);
  let level = foodOf(gone);
  for (let depth = 1; depth <= 4 && level.length > 0; depth++) {
    const sign: Mark = depth % 2 === 1 ? "more" : "fewer";
    const fresh = level.filter((id) => marks[id] === undefined);
    for (const id of level) {
      const had = marks[id];
      if (had === undefined) marks[id] = sign;
      else if (had !== sign && had !== "gone") marks[id] = "both";
    }
    if (fresh.length > 0) {
      lines.push(depth === 1 ? `${cap(list(fresh))}: one hunter fewer, so more of them live.`
        : sign === "fewer" ? `Those eat more ${list(fresh)}: fewer of them.`
        : `With those thinned out, ${list(fresh)} are eaten less.`);
    }
    level = [...new Set(level.flatMap(foodOf))].filter((id) => id !== gone);
  }
  const torn = ALL.filter((id) => marks[id] === "both");
  if (torn.length > 0) lines.push(`${cap(list(torn))}: pulled both ways.`);
  const only = hungry.filter((id) => foodOf(id).length === 1);
  const some = hungry.filter((id) => foodOf(id).length > 1);
  for (const id of hungry) marks[id] = marks[id] === undefined ? "fewer" : marks[id];
  if (some.length > 0) lines.push(`${cap(list(some))} lose one of their foods.`);
  if (only.length > 0) lines.push(`${cap(list(only))} lose the only food you have seen them eat.`);
  if (lines.length === 0) lines.push("None of the arrows you have found lead on from here.");
  return { marks, lines };
}

/** An arrow from the eaten to the eater, bowed so that arrows between the same rows do not lie on each other. */
function arrow(d: DrawTools, pair: readonly [Id, Id], n: number, times: number): Drawing {
  const [eater, eaten] = pair;
  const [ax, ay] = NODE[eaten];
  const [bx, by] = NODE[eater];
  const len = Math.hypot(bx - ax, by - ay);
  // Bow the arrow to whichever side keeps it furthest from the creatures it is not about.
  const others = ALL.filter((id) => id !== eater && id !== eaten).map((id) => NODE[id]);
  const clear = (bend: number): number => {
    let least = 999;
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const x = ax + (bx - ax) * t - ((by - ay) / len) * bend * 2 * t * (1 - t);
      const y = ay + (by - ay) * t + ((bx - ax) / len) * bend * 2 * t * (1 - t);
      for (const [ox, oy] of others) least = Math.min(least, Math.hypot(x - ox, (y - oy - 4) * 1.3));
    }
    return Math.min(least, 44) - Math.abs(bend) * 0.06;
  };
  const jitter = 6 + hash(n, 42) * 8;
  const bends = [jitter, -jitter, 26 + jitter, -26 - jitter, 54 + jitter, -54 - jitter, 84, -84];
  const bow = bends.reduce((best, bend) => (clear(bend) > clear(best) + 0.5 ? bend : best), bends[0] ?? 10);
  const cx = (ax + bx) / 2 - ((by - ay) / len) * bow;
  const cy = (ay + by) / 2 + ((bx - ax) / len) * bow;
  // Stop at the edge of a box around each drawing and its label, which hangs below it.
  const reach = (ux: number, uy: number): number => Math.min(REACH / Math.max(0.01, Math.abs(ux)), (uy > 0 ? 42 : 26) / Math.max(0.01, Math.abs(uy)));
  const t0 = reach((bx - ax) / len, (by - ay) / len) / len;
  const t1 = 1 - (reach((ax - bx) / len, (ay - by) / len) + 4) / len;
  const pts: Vec2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = t0 + ((t1 - t0) * i) / 12;
    pts.push([(1 - t) * (1 - t) * ax + 2 * t * (1 - t) * cx + t * t * bx, (1 - t) * (1 - t) * ay + 2 * t * (1 - t) * cy + t * t * by]);
  }
  const tip = pts[12] ?? [bx, by];
  const back = pts[11] ?? [ax, ay];
  const turn = (Math.atan2(tip[1] - back[1], tip[0] - back[0]) * 180) / Math.PI;
  const inked = times >= 2;
  const color = inked ? INK : "#7c807b";
  return [
    times < 0 ? d.polyline(pts, { stroke: INK, strokeWidth: 1.6, strokeDasharray: [5, 4] })
      : inked ? d.polyline(pts, { stroke: INK, strokeWidth: 2.2, strokeLinejoin: "round" })
      : d.polyline(pts, { stroke: color, strokeWidth: 2.4, brush: "pencil", gesture: { wobble: 1.5, seed: n + 1 } }),
    d.group({ translate: [tip[0], tip[1]], rotate: turn }, d.polygon([[7, 0], [-4, -4.5], [-4, 4.5]], { fill: color })),
  ];
}

function arrows(d: DrawTools, seen: Readonly<Record<string, number>>): Drawing {
  return d.use(d.symbol({ key: "arrows", deps: [LINKS.map(([a, b]) => Math.min(2, seen[key(a, b)] ?? 0)).join("")] }, () => [
    GIVEN.map((pair, i) => arrow(d, pair, 100 + i, -1)),
    LINKS.map((pair, i) => { const times = seen[key(pair[0], pair[1])] ?? 0; return times > 0 && arrow(d, pair, i, times); }),
  ]), 0, 0);
}

function tri(d: DrawTools, at: Vec2, up: boolean): Drawing {
  const [x, y] = at;
  return d.polygon(up ? [[x, y - 6], [x + 6, y + 5], [x - 6, y + 5]] : [[x, y + 6], [x + 6, y - 5], [x - 6, y - 5]], { fill: up ? MORE : FEWER });
}

function node(d: DrawTools, w: WebView, id: Id, mark: Mark | undefined): Drawing {
  const [x, y] = NODE[id];
  if (!isShown(w, id)) return d.text("?", { x, y: y - 4 }, { fontSize: 24, fontFamily: SERIF, fill: "#a3aaa2", align: "center", valign: "middle" });
  return [
    d.group({ translate: [x, y - 4], scale: id === "heron" ? 0.4 : WIDE[id] / 100, opacity: mark === "gone" ? 0.25 : 1 }, d.use(creatureSymbol(d, id), 0, 0)),
    mark === "gone" && [d.line(x - 20, y - 22, x + 20, y + 14, { stroke: INK, strokeWidth: 2.5 }), d.line(x + 20, y - 22, x - 20, y + 14, { stroke: INK, strokeWidth: 2.5 })],
    (mark === "more" || mark === "both") && tri(d, [x + 38, y - 24], true),
    (mark === "fewer" || mark === "both") && tri(d, [x + 38, y - (mark === "both" ? 9 : 24)], false),
    d.text(CREATURES[id].label, { x, y: y + 27 }, { fontSize: 11, fontFamily: SERIF, fontWeight: w.me === id ? "bold" : "normal", fill: INK, align: "center", halo: PAPER }),
    w.me === id && d.text("you", { x: x - 32, y: y - 30 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "right" }),
  ];
}

/** During a what-if, a ring on each creature that can be taken out. These take the press. */
export function rings(d: DrawTools, w: WebView): Drawing {
  if (!w.whatIf) return null;
  return ALL.map((id) => {
    if (!canRemove(w, id)) return null;
    const [x, y] = NODE[id];
    const hot = w.hover === `node-${id}`;
    return d.circle(x, y - 4, 29, { name: `node-${id}`, fill: hot ? "rgba(194,48,122,0.16)" : "rgba(194,48,122,0.001)", stroke: TOUCH, strokeWidth: hot ? 3.5 : 1.8 });
  });
}

export function found(seen: Readonly<Record<string, number>>): { readonly once: number; readonly twice: number } {
  const counts = LINKS.map(([a, b]) => seen[key(a, b)] ?? 0);
  return { once: counts.filter((c) => c > 0).length, twice: counts.filter((c) => c > 1).length };
}

/** What the what-if's two triangles mean. */
export function triangleKey(d: DrawTools, x: number, y: number): Drawing {
  const words = { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" } as const;
  return [
    tri(d, [x + 6, y], true), d.text("more of them", { x: x + 16, y }, words),
    tri(d, [x + 104, y], false), d.text("fewer", { x: x + 114, y }, words),
    d.text("Follows your arrows only. It counts no animals.", { x: x + 160, y }, words),
  ];
}

export function web(d: DrawTools, w: WebView, t: Trace | null): Drawing {
  return [
    d.text("The web, as far as you know it", { x: 540, y: 14 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    // The key: three sample strokes, drawn as short plain lines.
    d.line(540, 52, 566, 52, { stroke: "#7c807b", strokeWidth: 2.4, brush: "pencil", gesture: { wobble: 1, seed: 3 } }),
    d.text("seen once", { x: 572, y: 52 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    d.line(646, 52, 672, 52, { stroke: INK, strokeWidth: 2.2 }),
    d.text("seen twice", { x: 678, y: 52 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    d.line(756, 52, 782, 52, { stroke: INK, strokeWidth: 1.6, strokeDasharray: [5, 4] }),
    d.text("given, not counted", { x: 788, y: 52 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    d.text("Arrows run from food to eater.", { x: 1024, y: 21 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    // The surface: the top row hunts from above it.
    d.curve([[540, 156], [620, 153], [700, 157], [790, 153], [880, 157], [960, 153], [1024, 156]], false, { stroke: "#a9c4c0", strokeWidth: 1.5 }),
    d.text(w.shown.length < 5 ? "Hunters from above the water. A ? is one you have not seen yet." : "Hunters from above the water.", { x: 540, y: 66 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    arrows(d, w.seen),
    ALL.map((id) => node(d, w, id, t?.marks[id])),
  ];
}
