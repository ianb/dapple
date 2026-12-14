// Fence weaving. Weave ribbon, yarn and slats through a chain-link fence hole
// by hole, push fence cups into holes like pixels, tie rags to the knuckles.
// Each strand segment lies in front of the mesh or behind it: the back layer
// draws first, then the mesh, then the front. A pass through a hole changes
// sides (running stitch) unless the stitch is set to wrap (or Shift is held).
// Holes fill up; long floats sag; ends knot and their tails move in the wind,
// which comes in gusts and dies away so the page goes idle.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, KeyMsg, Msg, PointerMsg, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import {
  CUP_R, color, cupArt, hasTail, knotsArt, lotArt, meshArt, meshShadowArt, strandShade, strandSide, tailsArt, toolbarArt, toolbarHits,
} from "./fence-art-tea.js";
import {
  CAP, COLOR_NAMES, DEMO, FENCE_H, H, MATS, OP_DT, W, at, gust, nextGust, holeAt, key, knuckleAt, occupancy, reach, same,
  type Item, type Mat, type Op, type Pt, type Side,
} from "./fence-geom-tea.js";

export const accepts = { time: "request", keys: ["Enter", "Shift", "z", "Backspace", "w"], hint: "Enter ties off · Z undoes · W changes stitch", pointer: ["drag", "hover"] } as const satisfies AcceptsDecl;

export const size = { width: W, height: H };

const FLASH = 0.7; // seconds a refusal shows
const SNAP = 14;
const MAT_NAMES: readonly Mat[] = ["ribbon", "yarn", "slat", "cup", "rag"]; // px from a hole's center for a drag to take it

export interface Model {
  readonly t: number;
  readonly alarm: number | null;
  readonly items: readonly Item[];
  readonly active: Item | null;
  readonly mat: Mat;
  readonly col: number;
  readonly whip: boolean;
  readonly shift: boolean;
  readonly hover: Pt | null; // the hole (or knuckle, for rags) under the pointer
  readonly down: boolean;
  readonly nextId: number;
  readonly demo: { readonly i: number; readonly next: number } | null; // next: -1 stamps on the next tick
  readonly flash: { readonly p: Pt; readonly at: number; readonly knuckle: boolean } | null;
  readonly stash: readonly Item[] | null; // what Clear removed, for Undo
}

export function init(): Model {
  return {
    t: 0, alarm: null, items: [], active: null, mat: "ribbon", col: 0, whip: false, shift: false, hover: null, down: false,
    nextId: 1, demo: { i: 0, next: -1 }, flash: null, stash: null,
  };
}

const isStrand = (mat: Mat): boolean => mat === "ribbon" || mat === "yarn" || mat === "slat";
const all = (m: Model): Item[] => (m.active === null ? [...m.items] : [...m.items, m.active]);
const used = (m: Model, p: Pt): number => occupancy(all(m)).get(key(p)) ?? 0;

function finish(m: Model): Model {
  const a = m.active;
  if (a === null) return m;
  const keep = a.mat === "cup" ? a.holes.length > 0 : a.holes.length > 1;
  return { ...m, active: null, items: keep ? [...m.items, a] : m.items, stash: keep ? null : m.stash };
}
const refuse = (m: Model, p: Pt, knuckle = false): Model => ({ ...m, flash: { p, at: -1, knuckle } });
const fresh = (m: Model, mat: Mat, p: Pt): Model => ({
  ...m, active: { id: m.nextId, mat, color: m.col, holes: [p], sides: [] }, nextId: m.nextId + 1, stash: null,
});

/** The side the next segment would lie on. */
function nextSide(a: Item, whip: boolean): Side {
  const last = a.sides[a.sides.length - 1];
  if (last === undefined) return "front"; // the strand came through from the back
  if (whip && a.mat !== "slat") return last;
  return last === "front" ? "back" : "front";
}
type Try = { ok: true; m: Model } | { ok: false; why: "far" | "full" };
function extend(m: Model, p: Pt, whip: boolean): Try {
  const a = m.active;
  if (a === null || !reach(a).some((q) => same(q, p))) return { ok: false, why: "far" };
  const units = MATS[a.mat].units;
  const side = nextSide(a, whip);
  const end = a.holes[a.holes.length - 1];
  const wraps = a.sides.length > 0 && side === a.sides[a.sides.length - 1];
  if (used(m, p) + units > CAP || (wraps && end !== undefined && used(m, end) + units > CAP)) return { ok: false, why: "full" };
  return { ok: true, m: { ...m, active: { ...a, holes: [...a.holes, p], sides: [...a.sides, side] } } };
}

/** A click on hole `p` with a strand material. */
function strandClick(m: Model, p: Pt, whip: boolean, u: UpdateTools<typeof accepts> | null): Model {
  const a = m.active;
  const units = MATS[m.mat].units;
  if (a !== null) {
    const end = a.holes[a.holes.length - 1];
    if (end !== undefined && same(end, p)) {
      u?.handled("tie-off");
      return finish(m);
    }
    const r = extend(m, p, whip);
    if (r.ok) {
      u?.handled("stitch");
      return r.m;
    }
    if (r.why === "full") {
      u?.handled("full");
      return refuse(m, p);
    }
    m = finish(m); // too far to reach: tie this one off and start again here
  }
  if (used(m, p) + units > CAP) {
    u?.handled("full");
    return refuse(m, p);
  }
  u?.handled("start");
  return fresh(m, m.mat, p);
}
function addCup(m: Model, p: Pt, quiet: boolean, u: UpdateTools<typeof accepts> | null): Model {
  if (used(m, p) > 0) {
    if (quiet) return m;
    u?.handled("full");
    return refuse(m, p);
  }
  u?.handled("cup");
  const a = m.active;
  if (a !== null && a.mat === "cup") return { ...m, active: { ...a, holes: [...a.holes, p] } };
  return fresh(finish(m), "cup", p);
}
function addRag(m: Model, p: Pt, u: UpdateTools<typeof accepts> | null): Model {
  if (m.items.some((it) => it.mat === "rag" && same(it.holes[0] ?? { i: -9, j: -9 }, p))) {
    u?.handled("full");
    return refuse(m, p, true);
  }
  u?.handled("rag");
  const done = finish(m);
  return { ...done, items: [...done.items, { id: done.nextId, mat: "rag", color: m.col, holes: [p], sides: [] }], nextId: done.nextId + 1, stash: null };
}

function undo(m: Model): Model {
  const a = m.active;
  if (a !== null) {
    if (a.holes.length > 1) return { ...m, active: { ...a, holes: a.holes.slice(0, -1), sides: a.sides.slice(0, a.mat === "cup" ? 0 : -1) } };
    return { ...m, active: null };
  }
  if (m.items.length > 0) return { ...m, items: m.items.slice(0, -1) };
  if (m.stash !== null) return { ...m, items: m.stash, stash: null };
  return m;
}
function clear(m: Model): Model {
  const done = finish(m);
  return done.items.length === 0 ? done : { ...done, items: [], stash: done.items };
}

function applyOp(m: Model, op: Op): Model {
  switch (op.k) {
    case "mat":
      return { ...finish(m), mat: op.mat };
    case "col":
      return { ...finish(m), col: op.c };
    case "hole":
      return strandClick(m, op.p, op.whip, null);
    case "end":
      return finish(m);
    case "cup":
      return addCup(m, op.p, true, null);
    case "rag":
      return addRag(m, op.p, null);
  }
}
const stopDemo = (m: Model): Model => (m.demo === null ? m : { ...finish(m), demo: null });

function hoverOf(m: Model, x: number, y: number): Pt | null {
  return m.mat === "rag" ? knuckleAt(x, y) : holeAt(x, y);
}
const sameHover = (a: Pt | null, b: Pt | null): boolean => (a === null ? b === null : b !== null && same(a, b));

function pressFence(m: Model, msg: { x: number; y: number; shift?: boolean }, u: UpdateTools<typeof accepts>): Model {
  if (m.mat === "rag") {
    const k = knuckleAt(msg.x, msg.y);
    return k === null ? m : addRag(m, k, u);
  }
  const p = holeAt(msg.x, msg.y);
  if (p === null) return m;
  if (m.mat === "cup") return { ...addCup(m, p, false, u), down: true };
  return { ...strandClick(m, p, m.whip !== (msg.shift ?? false), u), down: true };
}
function dragFence(m: Model, x: number, y: number, u: UpdateTools<typeof accepts>): Model {
  const p = holeAt(x, y);
  if (p === null) return m;
  const [hx, hy] = at(p);
  if (Math.hypot(x - hx, y - hy) > SNAP) return m;
  if (m.mat === "cup") return addCup(m, p, true, u);
  const a = m.active;
  const end = a?.holes[a.holes.length - 1];
  if (a === null || end === undefined || same(end, p) || !isStrand(a.mat)) return m;
  const r = extend(m, p, m.whip !== m.shift);
  if (!r.ok) return m;
  u.handled("stitch");
  return r.m;
}

function pressBar(m: Model, target: string, u: UpdateTools<typeof accepts>): Model {
  if (target.startsWith("mat-")) {
    u.handled(target);
    const mat = MAT_NAMES.find((k) => k === target.slice(4));
    return mat === undefined ? m : { ...finish(m), mat, hover: null };
  }
  if (target.startsWith("col-")) {
    u.handled(target);
    return { ...finish(m), col: Number(target.slice(4)) };
  }
  u.handled(target);
  switch (target) {
    case "stitch":
      return { ...m, whip: !m.whip };
    case "undo":
      return undo(m);
    case "clear":
      return clear(m);
    case "demo":
      return { ...clear(m), demo: { i: 0, next: -1 }, mat: "ribbon" };
    default:
      return m;
  }
}

export function wake(model: DeepReadonly<Model>): Wake {
  if (model.flash || model.demo?.next === -1) return "next";
  if (!model.demo && !model.items.some(hasTail)) return "never";
  return model.alarm === null ? "next" : { at: model.alarm };
}

function schedule(n: Model, msg: Extract<Msg<typeof accepts>, { type: "tick" }>): Model {
  const t = msg.t;
  const tails = n.items.some(hasTail);
  if (!t || n.flash || (tails && gust(t) > 0)) return { ...n, alarm: null };
  const rate = Math.round(msg.tick / t);
  const wind = tails ? Math.floor(nextGust(t) * rate) + 1 : Infinity;
  const op = n.demo ? Math.ceil(n.demo.next * rate) : Infinity;
  const alarm = Math.min(wind, op);
  return { ...n, alarm: Number.isFinite(alarm) ? Math.max(msg.tick + 1, alarm) : null };
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const m: Model = model;
  switch (msg.type) {
    case "key": return onKey(m, msg, u);
    case "tick": {
      const t = msg.t;
      let n = m;
      if (n.flash !== null && n.flash.at < 0) n = { ...n, flash: { ...n.flash, at: t } };
      if (n.demo !== null && n.demo.next < 0) n = { ...n, demo: { ...n.demo, next: t + 0.5 } };
      while (n.demo !== null && t >= n.demo.next) {
        const op = DEMO[n.demo.i];
        if (op === undefined) {
          n = { ...finish(n), demo: null };
          break;
        }
        n = { ...applyOp(n, op), demo: { i: n.demo.i + 1, next: n.demo.next + OP_DT[op.k] } };
      }
      const flashing = n.flash !== null && t - n.flash.at < FLASH;
      if (n.flash !== null && !flashing) n = { ...n, flash: null };
      const windy = n.items.some(hasTail) && (gust(t) > 0 || gust(n.t) > 0);
      if (flashing || windy) n = { ...n, t };
      return schedule(n, msg);
    }
    case "pointer": {
      const changed = onPointer(m, msg, u);
      // Starting a tail after a quiet interval samples the current wind.
      return changed.items !== m.items || changed.demo !== m.demo ? { ...changed, alarm: null } : changed;
    }
  }
}

function onPointer(m: Model, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "down": {
      const target = msg.target ?? "";
      const m2 = stopDemo(m);
      if (target !== "") return pressBar(m2, target, u);
      if (msg.y >= FENCE_H) return m2;
      return pressFence({ ...m2, shift: msg.shift ?? false }, msg, u);
    }
    case "move": {
      const hover = hoverOf(m, msg.x, msg.y);
      let n = sameHover(hover, m.hover) ? m : { ...m, hover };
      if (n.down) n = dragFence(n, msg.x, msg.y, u);
      return n;
    }
    case "up": {
      if (!m.down) return m;
      const n = { ...m, down: false };
      return n.active?.mat === "cup" ? finish(n) : n;
    }
    case "leave":
      return m.hover === null ? m : { ...m, hover: null };
  }
}

function onKey(m: Model, msg: KeyMsg, u: UpdateTools<typeof accepts>): Model {
  if (msg.phase === "up") return msg.key === "Shift" && m.shift ? { ...m, shift: false } : m;
  if (msg.key === "Shift") return m.shift ? m : { ...m, shift: true };
  if (msg.key === "Enter") {
    u.handled("tie-off");
    return finish(stopDemo(m));
  }
  if (msg.key === "z" || msg.key === "Backspace") {
    u.handled("undo");
    return undo(stopDemo(m));
  }
  if (msg.key === "w") {
    u.handled("stitch");
    return { ...m, whip: !m.whip };
  }
  return m;
}

export function summary(model: DeepReadonly<Model>): Record<string, unknown> {
  const a = model.active;
  return { items: model.items.length, active: a === null ? null : `${a.mat} ${a.holes.length} holes ${a.sides.join("/")}` };
}

// ── Draw ──
/** Finished items on one side, as a chain of symbols: each adds one item to the last. */
function chain(d: DrawTools, items: readonly Item[], n: number, side: Side, shadow: () => Drawing): Drawing {
  const it = items[n - 1];
  if (it === undefined) return null;
  const pic = d.symbol({ key: `${side}-${it.id}`, width: W, height: FENCE_H }, () => [chain(d, items, n - 1, side, shadow), itemArt(d, it, side, shadow)]);
  return d.use(pic, 0, 0);
}
const FRONT_SHADOW = { x: 3, y: 4, blur: 2.5, color: "rgba(12,16,24,0.5)" } as const;
function itemArt(d: DrawTools, it: DeepReadonly<Item>, side: Side, shadow: () => Drawing): Drawing {
  const item: Item = it;
  if (item.mat === "rag") return null;
  if (item.mat === "cup") return side === "front" ? d.group({ effects: { shadow: FRONT_SHADOW } }, item.holes.map((p) => cupArt(d, p, color(item.color)))) : null;
  if (side === "front") return d.group({ effects: { shadow: FRONT_SHADOW } }, [strandSide(d, item, "front"), d.mask(strandSide(d, item, "front"), strandShade(d, item, "front"))]);
  // Behind: shaded toward the holes, and in the mesh's shadow where the mesh lies across it.
  return [strandSide(d, item, "back"), d.mask(strandSide(d, item, "back"), [strandShade(d, item, "back"), shadow()])];
}

function preview(m: Model): { item: Item; ok: boolean } | null {
  const a = m.active;
  const h = m.hover;
  if (a === null || h === null || !isStrand(a.mat)) return null;
  const end = a.holes[a.holes.length - 1];
  if (end === undefined || same(end, h)) return null;
  const r = extend(m, h, m.whip !== m.shift);
  if (!r.ok) return null;
  const ext = r.m.active;
  if (ext === null) return null;
  return { item: { ...ext, holes: ext.holes.slice(-2), sides: ext.sides.slice(-1) }, ok: true };
}

function markers(d: DrawTools, m: Model): Drawing {
  const a = m.active;
  const out: Drawing[] = [];
  const occ = occupancy(all(m));
  const full = (p: Pt, extra: number): boolean => (occ.get(key(p)) ?? 0) + extra > CAP;
  const cross = (p: Pt, r: number): Drawing => {
    const [x, y] = at(p);
    return d.path([["M", x - r, y - r], ["L", x + r, y + r], ["M", x + r, y - r], ["L", x - r, y + r]], { stroke: "#e23b3b", strokeWidth: 2.2, strokeLinecap: "round" });
  };
  if (a !== null && isStrand(a.mat)) {
    for (const p of reach(a)) {
      const [x, y] = at(p);
      out.push(full(p, MATS[a.mat].units) ? cross(p, 3.5) : d.circle(x, y, 3.6, { fill: "rgba(255,255,255,0.9)", stroke: "rgba(20,24,30,0.7)", strokeWidth: 1.2 }));
    }
    const end = a.holes[a.holes.length - 1];
    if (end !== undefined) {
      const [x, y] = at(end);
      out.push(d.circle(x, y, 9, { stroke: "rgba(255,255,255,0.8)", strokeWidth: 1.5, strokeDasharray: [3, 3] }));
    }
  }
  const h = m.hover;
  if (h !== null) {
    const [x, y] = at(h);
    if (m.mat === "rag") {
      const taken = m.items.some((it) => it.mat === "rag" && it.holes[0] !== undefined && same(it.holes[0], h));
      out.push(d.circle(x, y, 7, { stroke: taken ? "#e23b3b" : "#ffffff", strokeWidth: 2 }));
    } else if (m.mat === "cup") {
      out.push((occ.get(key(h)) ?? 0) > 0 ? cross(h, 6) : cupArt(d, h, color(m.col), true));
    } else {
      const end = a?.holes[a.holes.length - 1];
      const startable = a === null || (end !== undefined && same(end, h)) || !reach(a).some((q) => same(q, h));
      const bad = startable ? full(h, MATS[m.mat].units) && !(end !== undefined && same(end, h)) : preview(m) === null;
      out.push(
        d.circle(x, y, 12.5, { stroke: "rgba(10,12,16,0.6)", strokeWidth: 4.5 }),
        d.circle(x, y, 12.5, { stroke: bad ? "#e23b3b" : color(m.col), strokeWidth: 2.5 }),
      );
    }
  }
  const f = m.flash;
  if (f !== null) {
    const age = f.at < 0 ? 0 : m.t - f.at;
    const k = Math.max(0, 1 - age / FLASH);
    const [x, y] = at(f.p);
    out.push(
      d.circle(x, y, (f.knuckle ? 8 : CUP_R) + age * 10, { stroke: `rgba(226,59,59,${k})`, strokeWidth: 3 }),
      d.text("full", { x, y: y - 24 }, { fontSize: 12, fill: `rgba(255,255,255,${k})`, align: "center", halo: `rgba(180,30,30,${k})`, overlay: true }),
    );
  }
  return out;
}

function hint(m: Model): string {
  const mat = MATS[m.mat];
  const col = COLOR_NAMES[m.col] ?? "";
  if (m.demo !== null) return "Weaving a demo piece. Click anywhere to take over.";
  const whip = m.whip !== m.shift;
  switch (m.mat) {
    case "cup":
      return `${col} cups: click or drag across holes to push a cup into each. A hole holds one cup.`;
    case "rag":
      return `${col} rag ties: click where two wires hook together to tie a strip there.`;
    case "slat":
      return m.active === null
        ? `${col} slat: click a hole, then click straight up, down or across. Slats are stiff: one direction only.`
        : "Keep clicking along the same line. Click the last hole again (or press Enter) to stop.";
    case "ribbon":
    case "yarn":
      return m.active === null
        ? `${col} ${m.mat}: click a hole to bring it through. A hole holds ${mat.holds}.`
        : `Click or drag to a dotted hole: ${whip ? "wrap stitch, stays on this side" : "goes to the other side"} (Shift: ${whip ? "running" : "wrap"}). Click the last hole again to knot it.`;
  }
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const m: Model = model;
  const lot = d.symbol({ key: "lot", width: W, height: FENCE_H }, () => lotArt(d));
  const mesh = d.symbol({ key: "mesh", width: W, height: FENCE_H }, () => meshArt(d));
  const meshShadow = (): Drawing => d.use(d.symbol({ key: "mesh-shadow", width: W, height: FENCE_H }, () => meshShadowArt(d)), 3.5, 4.5);
  const a = m.active;
  const activeSide = (side: Side): Drawing => {
    if (a === null) return null;
    const pic = d.symbol({ key: `active-${side}`, width: W, height: FENCE_H, deps: [a.id, a.mat, a.color, a.holes.map(key), [...a.sides]] }, () => itemArt(d, a, side, meshShadow));
    return d.use(pic, 0, 0);
  };
  const pv = preview(m);
  const pvSide = (side: Side): Drawing => (pv === null || pv.item.sides[0] !== side ? null : d.group({ opacity: 0.6 }, itemArt(d, pv.item, side, meshShadow)));
  const tailed = m.items.filter(hasTail);
  const g = tailed.length > 0 ? gust(m.t) : 0;
  const last = tailed[tailed.length - 1];
  const tails = g > 0 ? tailsArt(d, tailed, g, m.t) : d.use(d.symbol({ key: "tails-still", deps: [last?.id ?? 0, tailed.length] }, () => tailsArt(d, tailed, 0, 0)), 0, 0);
  const knots = d.use(d.symbol({ key: "knots", deps: [last?.id ?? 0, tailed.length] }, () => knotsArt(d, tailed)), 0, 0);
  const tip = hint(m);
  const hintPic = d.symbol({ key: "hint", deps: [tip] }, () => d.text(tip, { x: 12, y: FENCE_H + 86 }, { fontSize: 11.5, fill: "#c9cfd4", valign: "middle" }));
  const bar = d.symbol({ key: "toolbar", width: W, height: H, deps: [m.mat, m.col, m.whip !== m.shift] }, () => toolbarArt(d, m.mat, m.col, m.whip !== m.shift));
  return [
    d.use(lot, 0, 0),
    chain(d, m.items, m.items.length, "back", meshShadow),
    activeSide("back"),
    pvSide("back"),
    d.use(mesh, 0, 0),
    chain(d, m.items, m.items.length, "front", meshShadow),
    activeSide("front"),
    pvSide("front"),
    tails,
    knots,
    markers(d, m),
    d.use(bar, 0, 0),
    toolbarHits(d),
    d.use(hintPic, 0, 0),
  ];
}
