// Busy Town: three crowded scenes of one day in a small town, seen from a
// high window, with the same people turning up in each. Find the people and
// things listed along the bottom by clicking on them; click anyone else to
// hear what they are up to. The arrows (or the 1-3 and arrow keys) move
// between the scenes.
//
// Nobody is simulated: each scene's figures at frame f are a pure function
// of f (track-tea.ts), and the stories are tracks that meet. The scenes are
// in square-tea.ts, harbour-tea.ts and park-tea.ts; the recurring people
// and what links their stories are in cast-tea.ts.
import type { AcceptsDecl, DeepReadonly, Drawing, KeyMsg, Msg, PointerMsg, RootDrawing, UpdateTools, Vec2, DrawTools, ScheduledVoice as Voice } from "@ianb/dapple";
import { ok } from "./color-tea.js";
import { HARBOUR } from "./harbour-tea.js";
import { H, INK, W } from "./paint-tea.js";
import { HOME } from "./home-tea.js";
import { PARK } from "./park-tea.js";
import { HOUSE } from "./house-tea.js";
import type { Poke, Scene } from "./scene-tea.js";
import { SQUARE } from "./square-tea.js";
import { TICKS_PER_SECOND } from "@ianb/dapple/motion";
import { LENS, SKY_START, clampLook, eyepiece, onClose, skyHitAt } from "./sky-tea.js";
import type { Figure, Hit } from "./track-tea.js";


export const accepts = {
  time: "always",
  pointer: ["drag", "hover"],
  seed: true,
  keys: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "1", "2", "3", "4", "5"],
  hint: "Arrows or 1–5 change the scene",
} as const satisfies AcceptsDecl;


export const size = { width: W, height: H };

const SCENES: readonly Scene[] = [SQUARE, HARBOUR, PARK, HOME, HOUSE];

/** The strip along the bottom: the scene's name, what to find, and the arrows. */
const STRIP = 72;
const TOP = H - STRIP;
const TITLE_W = 190;
const NAV_W = 120;
const INTRO_FRAMES = 330;

interface Bubble {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly at: number;
}

export interface Model {
  readonly tick: number;
  /** Scene time: seconds × 60, so scenes written in 60 fps frames play at real speed at any tick rate. Sound uses the simulation `tick`. */
  readonly clock: number;
  readonly scene: number;
  /** When the current scene was opened. */
  readonly opened: number;
  /** Per scene, the frame each find was found at. */
  readonly found: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly bubble: Bubble | null;
  readonly miss: { readonly x: number; readonly y: number; readonly at: number } | null;
  readonly pointer: { readonly x: number; readonly y: number } | null;
  readonly voices: readonly Voice[];
  /** Looking through the telescope: since when, where at, and a drag in progress. */
  readonly scope: Scope | null;
  /** Per scene, what the viewer has poked, oldest first. */
  readonly pokes: Readonly<Record<string, readonly Poke[]>>;
}

interface Scope {
  readonly at: number;
  readonly look: Vec2;
  readonly drag: { readonly x: number; readonly y: number; readonly look: Vec2; readonly moved: boolean } | null;
  /** Arrow keys held down, and how fast the view is moving (px a frame). */
  readonly held: readonly string[];
  readonly vel: Vec2;
}

const PAN: Readonly<Record<string, Vec2>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Speeding up while a key is held, the top speed, and how quickly it coasts to a stop. */
const PAN_ACCEL = 0.45;
const PAN_MAX = 16;
const PAN_COAST = 0.86;

/** `n` pan steps of 1/60 s each: as many as the scene clock advanced, so panning keeps its speed at any tick rate. */
function panFor(sc: Scope, n: number): Scope {
  let out = sc;
  for (let i = 0; i < n; i++) out = panStep(out);
  return out;
}

/** One frame of arrow-key panning: speed up toward the held direction, coast when let go. */
function panStep(sc: Scope): Scope {
  const dir = sc.held.reduce<Vec2>((d, k) => [d[0] + (PAN[k]?.[0] ?? 0), d[1] + (PAN[k]?.[1] ?? 0)], [0, 0]);
  const axis = (v: number, d: number): number => (d === 0 ? (Math.abs(v * PAN_COAST) < 0.05 ? 0 : v * PAN_COAST) : Math.max(-PAN_MAX, Math.min(PAN_MAX, (Math.sign(v) === -d ? v * 0.7 : v) + d * PAN_ACCEL * (1 + Math.abs(v) / 6))));
  const vel: Vec2 = [axis(sc.vel[0], dir[0]), axis(sc.vel[1], dir[1])];
  if (vel[0] === 0 && vel[1] === 0) return sc.vel[0] === 0 && sc.vel[1] === 0 ? sc : { ...sc, vel };
  return { ...sc, vel, look: clampLook([sc.look[0] + vel[0], sc.look[1] + vel[1]]) };
}

export function init(): Model {
  return { tick: 0, clock: 0, scene: 0, opened: 0, found: {}, bubble: null, miss: null, pointer: null, voices: [], scope: null, pokes: {} };
}

const inLens = (x: number, y: number): boolean => Math.hypot(x - LENS.x, y - LENS.y) < LENS.r;

/** Keys while looking through the telescope; null leaves them to the scene. */
function scopeKey(m: Model, sc: Scope, msg: KeyMsg, u: UpdateTools<typeof accepts>): Model | null {
  if (msg.phase === "up") return PAN[msg.key] === undefined ? null : { ...m, scope: { ...sc, held: sc.held.filter((k) => k !== msg.key) } };
  if (msg.key === "Escape") return closeScope(m, u);
  if (PAN[msg.key] === undefined) return null;
  if (sc.held.includes(msg.key)) return m;
  u.handled("looked around");
  return { ...m, bubble: null, scope: { ...sc, held: [...sc.held, msg.key] } };
}

function closeScope(m: Model, u: UpdateTools<typeof accepts>): Model {
  u.handled("back down from the telescope");
  return { ...m, scope: null, bubble: null };
}

/** Pointer input while looking through the telescope; null leaves it to the scene. */
function scopePointer(m: Model, sc: Scope, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model | null {
  switch (msg.phase) {
    case "down":
      if (msg.y >= TOP) return null;
      if (onClose(msg.x, msg.y) || !inLens(msg.x, msg.y)) return closeScope(m, u);
      return { ...m, scope: { ...sc, vel: [0, 0], drag: { x: msg.x, y: msg.y, look: sc.look, moved: false } } };
    case "move": {
      const pointer = { x: msg.x, y: msg.y };
      const dr = sc.drag;
      if (dr === null) return { ...m, pointer };
      const moved = dr.moved || Math.hypot(msg.x - dr.x, msg.y - dr.y) > 5;
      return { ...m, pointer, bubble: moved ? null : m.bubble, scope: { ...sc, drag: { ...dr, moved }, look: clampLook([dr.look[0] - (msg.x - dr.x), dr.look[1] - (msg.y - dr.y)]) } };
    }
    case "leave":
      return { ...m, pointer: null, scope: { ...sc, drag: null, held: [] } };
    case "up": {
      const dr = sc.drag;
      const done = { ...m, scope: { ...sc, drag: null } };
      if (dr === null || dr.moved) return done;
      const hit = skyHitAt(m.clock, [sc.look[0] + msg.x - LENS.x, sc.look[1] + msg.y - LENS.y]);
      if (hit === null) {
        u.handled("looked at the sky");
        return { ...done, bubble: null };
      }
      u.handled(`saw: ${hit.says}`);
      return { ...done, bubble: { x: msg.x, y: msg.y - 10, text: hit.says, at: m.clock } };
    }
  }
}

/** Messages while looking through the telescope; null leaves them to the scene. */
function scopeUpdate(m: Model, sc: Scope, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model | null {
  switch (msg.type) {
    case "key":
      return scopeKey(m, sc, msg, u);
    case "pointer":
      return scopePointer(m, sc, msg, u);
    case "tick":
      return null;
  }
}

function sceneOf(m: DeepReadonly<Model>): Scene {
  return SCENES[m.scene] ?? SQUARE;
}

function pokesIn(m: DeepReadonly<Model>, s: Scene): readonly Poke[] {
  return m.pokes[s.id] ?? [];
}

function foundIn(m: DeepReadonly<Model>, s: Scene): Readonly<Record<string, number>> {
  return m.found[s.id] ?? {};
}

/** The best hit under (x, y): an unfound find first, then the nearest. */
function hitAt(figs: readonly Figure[], x: number, y: number, found: Readonly<Record<string, number>>): Hit | null {
  let best: Hit | null = null;
  let score = Infinity;
  for (const fig of figs) {
    const h = fig.hit;
    if (h === undefined) continue;
    const d = Math.hypot(x - h.x, y - h.y);
    if (d > h.r) continue;
    // A find not yet found wins over anyone standing near it.
    const s = d / h.r - (h.find !== undefined && found[h.find] === undefined ? 1 : 0);
    if (s < score) {
      score = s;
      best = h;
    }
  }
  return best;
}

type NavButton = "prev" | "next";
function navAt(x: number, y: number): NavButton | null {
  if (y < TOP + 14 || y > H - 14) return null;
  if (x > W - NAV_W + 8 && x < W - NAV_W + 52) return "prev";
  if (x > W - 56 && x < W - 12) return "next";
  return null;
}

function go(m: Model, scene: number): Model {
  const n = (scene + SCENES.length) % SCENES.length;
  return { ...m, scene: n, opened: m.clock, bubble: null, miss: null, scope: null };
}

function onKey(m: Model, k: string, u: UpdateTools<typeof accepts>): Model {
  if (k === "ArrowRight" || k === "ArrowLeft" || k === "1" || k === "2" || k === "3" || k === "4" || k === "5") {
    u.handled(`scene ${k}`);
    const next = k === "ArrowRight" ? m.scene + 1 : k === "ArrowLeft" ? m.scene - 1 : Number(k) - 1;
    return go(m, next);
  }
  return m;
}

function onPointer(m: Model, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "move":
      return { ...m, pointer: { x: msg.x, y: msg.y } };
    case "leave":
      return { ...m, pointer: null };
    case "up":
      return m;
    case "down": {
      const nav = navAt(msg.x, msg.y);
      if (nav !== null) {
        u.handled(nav === "next" ? "next scene" : "previous scene");
        return { ...go(m, m.scene + (nav === "next" ? 1 : -1)), voices: [...m.voices, { id: `page-${m.clock}`, at: m.tick + 1, kind: "sample", name: "pop", gain: 0.2 }] };
      }
      const scene = sceneOf(m);
      if (msg.y >= TOP) {
        // A portrait in the strip tells that one's story in this scene.
        const cell = (W - TITLE_W - NAV_W) / scene.finds.length;
        const i = Math.floor((msg.x - TITLE_W) / cell);
        const find = msg.x >= TITLE_W ? scene.finds[i] : undefined;
        if (find === undefined) return m;
        u.handled(`story of ${find.id}`);
        return { ...m, bubble: { x: TITLE_W + (i + 0.5) * cell, y: TOP + 6, text: find.story, at: m.clock } };
      }
      const found = foundIn(m, scene);
      const pokes = pokesIn(m, scene);
      const hit = hitAt(scene.figures(m.clock, pokes), msg.x, msg.y, found);
      if (hit === null) {
        u.handled("looked, nobody there");
        return { ...m, miss: { x: msg.x, y: msg.y, at: m.clock }, bubble: null };
      }
      if (hit.opens === "telescope") {
        u.handled("looked through the telescope");
        return { ...m, bubble: null, miss: null, scope: { at: m.clock, look: SKY_START, drag: null, held: [], vel: [0, 0] }, voices: [...m.voices, { id: `scope-${m.clock}`, at: m.tick + 1, kind: "sample", name: "pop", gain: 0.15 }] };
      }
      if (hit.poke !== undefined && (hit.find === undefined || found[hit.find] !== undefined)) {
        u.handled(`poked ${hit.poke}`);
        const kept = [...pokes.filter((p) => p.at > m.clock - 3000).slice(-30), { at: m.clock, kind: hit.poke }];
        return { ...m, bubble: null, miss: null, pokes: { ...m.pokes, [scene.id]: kept }, voices: [...m.voices, { id: `poke-${m.clock}`, at: m.tick + 1, kind: "sample", name: "pop", gain: 0.1 }] };
      }
      const said: Bubble = { x: hit.x, y: hit.y - hit.r * 0.9, text: hit.says, at: m.clock };
      if (hit.find === undefined || found[hit.find] !== undefined) {
        u.handled(`asked: ${hit.says}`);
        return { ...m, bubble: said };
      }
      u.handled(`found ${hit.find}`);
      const n = Object.keys(found).length;
      const all = n + 1 === scene.finds.length;
      const notes = all ? [0, 2, 4, 7, 9] : [n % 5, (n % 5) + 2];
      const voices: Voice[] = notes.map((d, i) => ({ id: `found-${scene.id}-${hit.find}-${i}`, at: m.tick + 1 + i * 6, kind: "note", instrument: "kalimba", note: u.scaleNote(d + 5), gain: 0.12 }));
      return { ...m, bubble: said, found: { ...m.found, [scene.id]: { ...found, [hit.find]: m.clock } }, voices: [...m.voices, ...voices] };
    }
  }
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const m = model;
  if (m.scope !== null) {
    const r = scopeUpdate(m, m.scope, msg, u);
    if (r !== null) return r;
  }
  switch (msg.type) {
    case "tick":
      return { ...m, tick: msg.tick, clock: msg.t * TICKS_PER_SECOND, scope: m.scope === null ? null : panFor(m.scope, Math.round(msg.t * TICKS_PER_SECOND - m.clock)), voices: m.voices.filter((v) => v.at > msg.tick - 300), bubble: m.bubble !== null && msg.t * TICKS_PER_SECOND - m.bubble.at > 260 ? null : m.bubble };
    case "pointer":
      return onPointer(m, msg, u);
    case "key":
      return msg.phase === "down" ? onKey(m, msg.key, u) : m;
  }
}

export function sound(model: DeepReadonly<Model>): readonly Voice[] {
  return model.voices;
}

export function summary(model: DeepReadonly<Model>): Record<string, unknown> {
  const s = sceneOf(model);
  return { scene: s.id, found: Object.keys(foundIn(model, s)), of: s.finds.length };
}

// ── drawing ──────────────────────────────────────────────────────────

const PAPER = ok([0.96, 0.03, 88]);
const BROWN = ok([0.32, 0.05, 55]);

/** The strip along the bottom, kept as a symbol: it changes only with the scene, the finds and the arrow under the pointer. */
function strip(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>, s: Scene): Drawing {
  const found = foundIn(model, s);
  const hover = model.pointer === null ? null : navAt(model.pointer.x, model.pointer.y);
  const kept = d.symbol({ key: "strip", deps: [model.scene, Object.keys(found), hover] }, () => stripBody(d, { scene: model.scene, s, found, hover }));
  return d.use(kept, 0, 0);
}

function stripBody(d: DrawTools<typeof accepts>, a: { scene: number; s: Scene; found: Readonly<Record<string, number>>; hover: NavButton | null }): Drawing {
  const { s, found, hover } = a;
  const n = s.finds.length;
  const cell = (W - TITLE_W - NAV_W) / n;
  return [
    d.rect(0, TOP - 3, W, 3, { fill: ok([0.25, 0.04, 260], 0.25) }),
    d.rect(0, TOP, W, STRIP, { fill: PAPER }),
    d.line(0, TOP, W, TOP, { stroke: ok([0.5, 0.06, 60]), strokeWidth: 1.5 }),
    d.text(`${a.scene + 1} · ${s.title}`, { x: 16, y: TOP + 14 }, { fontSize: 19, fill: BROWN, fontWeight: "bold", fontFamily: "Georgia, serif" }),
    d.text(`${s.time} · found ${Object.keys(found).length} of ${n}`, { x: 16, y: TOP + 42 }, { fontSize: 12, fill: ok([0.45, 0.05, 60]), fontFamily: "Georgia, serif", fontStyle: "italic" }),
    s.finds.map((f, i) => {
      const x = TITLE_W + i * cell;
      const done = found[f.id] !== undefined;
      const cy = TOP + STRIP / 2;
      return [
        d.line(x, TOP + 10, x, H - 10, { stroke: ok([0.6, 0.05, 70], 0.5), strokeWidth: 1 }),
        d.circle(x + 30, cy, 22, { fill: done ? ok([0.82, 0.1, 145]) : ok([0.9, 0.04, 85]), stroke: ok([0.5, 0.06, 60], 0.7), strokeWidth: 1 }),
        f.portrait(d, x + 30, cy + 18),
        done && [d.circle(x + 47, cy - 15, 7, { fill: ok([0.6, 0.16, 145]) }), d.curve([[x + 43.5, cy - 15], [x + 46.5, cy - 12], [x + 51, cy - 18.5]], false, { stroke: "white", strokeWidth: 1.8, strokeLinecap: "round" })],
        d.text(f.name, { x: x + 57, y: cy - 22, w: cell - 60, h: 18 }, { fontSize: 13, valign: "bottom", wrap: false, fit: true, fill: done ? ok([0.5, 0.1, 145]) : BROWN, fontWeight: "bold", fontFamily: "Georgia, serif" }),
        d.text(f.hint, { x: x + 57, y: cy - 2, w: cell - 60, h: 26 }, { fontSize: 10.5, lineHeight: 1.1, fit: true, fill: ok([0.45, 0.04, 60]), fontFamily: "Georgia, serif" }),
      ];
    }),
    // The arrows, and a dot for each scene.
    (["prev", "next"] as const).map((b) => {
      const x = b === "prev" ? W - NAV_W + 30 : W - 34;
      const cy = TOP + STRIP / 2 - 4;
      const direction = b === "prev" ? -1 : 1;
      return [
        d.circle(x, cy, 18, { fill: hover === b ? ok([0.85, 0.08, 85]) : ok([0.92, 0.04, 85]), stroke: ok([0.5, 0.06, 60]), strokeWidth: 1.2 }),
        d.polygon([[x + direction * 7, cy], [x - direction * 5, cy - 8], [x - direction * 5, cy + 8]], { fill: BROWN }),
      ];
    }),
    SCENES.map((_, i) => d.circle(W - NAV_W / 2 - 2 + (i - (SCENES.length - 1) / 2) * 12, H - 12, 3.5, { fill: i === a.scene ? BROWN : ok([0.75, 0.04, 70]) })),
  ];
}

function bubble(d: DrawTools<typeof accepts>, b: Bubble, frame: number): Drawing {
  const age = frame - b.at;
  const fade = Math.min(1, (260 - age) / 30);
  const pop = Math.min(1, age / 8);
  const fontSize = 13;
  const maxW = 220;
  const tw = Math.min(maxW, d.textWidth(b.text, { fontSize: fontSize, fontFamily: "Georgia, serif" }));
  const lines = Math.ceil(d.textWidth(b.text, { fontSize: fontSize, fontFamily: "Georgia, serif" }) / maxW + 0.15);
  const w = tw + 20;
  const h = lines * fontSize * 1.3 + 12;
  const x = Math.max(8, Math.min(W - w - 8, b.x - w / 2));
  const y = Math.max(8, b.y - h - 14);
  const tailX = Math.max(x + 12, Math.min(x + w - 12, b.x));
  return d.group({ opacity: fade, isolate: true }, d.group({ translate: [tailX, y + h], scale: 0.7 + 0.3 * pop }, d.group({ translate: [-tailX, -(y + h)] }, [
    d.roundRect(x + 2, y + 3, w, h, 9, { fill: ok([0.25, 0.04, 260], 0.2) }),
    d.polygon([[tailX - 7, y + h - 1], [tailX + 7, y + h - 1], [b.x, Math.min(b.y, y + h + 12)]], { fill: ok([0.99, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.roundRect(x, y, w, h, 9, { fill: ok([0.99, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 1 }),
    d.rect(tailX - 6, y + h - 2, 12, 3, { fill: ok([0.99, 0.01, 90]) }),
    d.text(b.text, { x: x + 10, y: y + 6, w: w - 20, h: h - 8 }, { fontSize: fontSize, fontFamily: "Georgia, serif", fill: BROWN, overlay: true }),
  ])));
}

/** The scene's opening line, in a banner across the top. */
function intro(d: DrawTools<typeof accepts>, s: Scene, age: number): Drawing {
  if (age > INTRO_FRAMES) return null;
  const a = Math.min(1, age / 20, (INTRO_FRAMES - age) / 40);
  const w = 640;
  const x = (W - w) / 2;
  const card = d.symbol({ key: "intro", deps: [s.id] }, () => [
    d.roundRect(x + 3, 22, w, 66, 10, { fill: ok([0.25, 0.04, 260], 0.25) }),
    d.roundRect(x, 18, w, 66, 10, { fill: PAPER, stroke: ok([0.5, 0.06, 60]), strokeWidth: 1.5 }),
    d.text(`${s.title}, ${s.time}`, { x: W / 2, y: 26 }, { fontSize: 18, align: "center", fill: BROWN, fontWeight: "bold", fontFamily: "Georgia, serif", overlay: true }),
    d.text(s.intro, { x: x + 20, y: 50, w: w - 40, h: 30 }, { fontSize: 13, align: "center", fill: ok([0.4, 0.05, 60]), fontFamily: "Georgia, serif", fontStyle: "italic", overlay: true }),
  ]);
  return d.use(card, 0, 0, { opacity: a });
}

/** A ring that follows each newly found thing for a few seconds; a ripple where a look found nobody. */
function marks(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>, s: Scene, figs: readonly Figure[]): Drawing {
  const found = foundIn(model, s);
  return [
    figs.map((fig) => {
      const id = fig.hit?.find;
      const when = id === undefined ? undefined : found[id];
      if (when === undefined || fig.hit === undefined) return null;
      const age = model.clock - when;
      if (age > 240) return null;
      const grow = Math.min(1, age / 15);
      return d.circle(fig.hit.x, fig.hit.y, fig.hit.r * (0.8 + 0.6 * grow), { stroke: ok([0.75, 0.18, 145], 1 - age / 240), strokeWidth: 3 });
    }),
    model.miss !== null && model.clock - model.miss.at < 40 && (() => {
      const u = (model.clock - (model.miss?.at ?? 0)) / 40;
      return d.circle(model.miss?.x ?? 0, model.miss?.y ?? 0, 5 + u * 14, { stroke: ok([0.4, 0.03, 260], 0.5 * (1 - u)), strokeWidth: 1.2 });
    })(),
  ];
}

/** Confetti when the last find in a scene is found, and a note pointing on. */
function celebrate(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>, s: Scene): Drawing {
  const found = foundIn(model, s);
  const times = Object.values(found);
  if (times.length < s.finds.length) return null;
  const at = Math.max(...times);
  const age = model.clock - at;
  const next = SCENES[(model.scene + 1) % SCENES.length] ?? SQUARE;
  const last = model.scene === SCENES.length - 1;
  const colors = [[0.62, 0.18, 25], [0.85, 0.14, 95], [0.55, 0.13, 255], [0.65, 0.14, 150], [0.7, 0.18, 340]] as const;
  return [
    age < 300 && Array.from({ length: 80 }, (_, i) => {
      const x = ((i * 157) % W) + Math.sin(age / 20 + i) * 20;
      const y = -20 + age * (2 + (i % 5) * 0.6) - (i % 7) * 30;
      if (y > TOP) return null;
      const spin = age / 6 + i;
      return d.group({ translate: [x, y], rotate: spin * (180 / Math.PI) }, d.rect(-3, -1.5, 6, 3 * Math.abs(Math.cos(spin)), { fill: ok(colors[i % colors.length] ?? [0.62, 0.18, 25]) }));
    }),
    d.group({ opacity: Math.min(1, age / 30), isolate: true }, [
      d.roundRect(W / 2 - 210, TOP - 50, 420, 40, 10, { fill: PAPER, stroke: ok([0.5, 0.06, 60]), strokeWidth: 1.5 }),
      d.text(last ? "You found everyone! What a day." : `You found everyone! On to ${next.title.toLowerCase()} →`, { x: W / 2, y: TOP - 30 }, { fontSize: 15, align: "center", valign: "middle", fill: BROWN, fontWeight: "bold", fontFamily: "Georgia, serif", overlay: true }),
    ]),
  ];
}


/** Whether a figure can show: one waiting off the canvas for its cue is not drawn. */
function onCanvas(f: Figure): boolean {
  const h = f.hit;
  return h === undefined || (h.x > -h.r * 3 && h.x < W + h.r * 3 && h.y > -h.r * 3 && h.y < H + h.r * 3);
}

export function draw(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>): RootDrawing {
  const s = sceneOf(model);
  const frame = model.clock;
  const pokes = pokesIn(model, s);
  const figs = s.figures(frame, pokes).toSorted((a, b) => a.y - b.y);
  const ptr = model.pointer;
  const sc = model.scope;
  if (ptr !== null) {
    if (sc !== null && ptr.y < TOP) {
      const overSky = inLens(ptr.x, ptr.y) && skyHitAt(frame, [sc.look[0] + ptr.x - LENS.x, sc.look[1] + ptr.y - LENS.y]) !== null;
      d.cursor(sc.drag?.moved === true ? "grabbing" : onClose(ptr.x, ptr.y) ? "pointer" : !inLens(ptr.x, ptr.y) ? "default" : overSky ? "pointer" : "grab");
    } else d.cursor(navAt(ptr.x, ptr.y) !== null || (ptr.y < TOP && hitAt(figs, ptr.x, ptr.y, {}) !== null) ? "pointer" : "default");
  }
  return [
    s.back(d, frame, pokes),
    figs.map((f) => onCanvas(f) && f.draw(d)),
    s.front?.(d, frame, pokes),
    marks(d, model, s, figs),
    celebrate(d, model, s),
    sc !== null && eyepiece(d, frame, sc.look, frame - sc.at, { w: W, h: TOP }),
    model.bubble !== null && bubble(d, model.bubble, frame),
    strip(d, model, s),
    sc === null && intro(d, s, frame - model.opened),
  ];
}
