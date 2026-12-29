// Daisyworld. A planet grows two kinds of daisy: black ones that soak up sunlight and warm the ground, white ones
// that reflect it and cool the ground. Each grows best at 22.5 °C. Nothing in the model aims at a temperature, yet as
// the sun brightens the planet stays in the twenties while a bare planet would go from near freezing to over 60 °C.
// The model is Watson & Lovelock's (1983), in model-tea.ts. Drag the sun's brightness along the track under the top
// chart, or let it brighten slowly; remove a colour of daisy; change the paper's numbers. One colour, a blue, is kept
// for what can be dragged; everything else that takes a press is a real button or slider.
import { hash } from "@ianb/dapple/random";
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, ParamValues, UpdateTools, Vec2 } from "@ianb/dapple";

import { type Cover, type Point, type World, GROUND, SEED, planetTemp, settle, step, sweep, temps } from "./model-tea.js";

export const size = { width: 960, height: 580 };
export const accepts = {
  time: "always",
  pointer: ["drag", "hover"],
  html: ["press", "close"],
  params: {
    death: { type: "number", min: 0.05, max: 0.6, step: 0.01, default: 0.3, notify: true, panel: false, label: "Death rate" },
    share: { type: "number", min: 0, max: 40, step: 1, default: 20, notify: true, panel: false, label: "Patch warmth q′" },
    contrast: { type: "number", min: 0, max: 0.4, step: 0.05, default: 0.25, notify: true, panel: false, label: "Daisy albedo contrast" },
  },
} as const satisfies AcceptsDecl;

const PAPER = "#f3efe4";
const INK = "#22202a";
const SOFT = "#7d786b";
const RULE = "#cfc8b6";
const SKY = "#171c2b";
const SUNLIGHT = "#f4b63f";
const SOIL = "#8f8b7a";
const DARK = "#17151c";
const LIGHT = "#fbfaf5";
/** The learner's own path on the top chart. */
const PATH = "#cf5f26";
/** Kept for the one thing that is dragged: the sun's brightness. */
const TOUCH = "#1f6fb5";
const SERIF = "Georgia, serif";

const SUN_MIN = 0.5;
const SUN_MAX = 1.8;
const T_MIN = -25;
const T_MAX = 80;
/** Model time per step, steps per tick at each speed, and how fast the sun brightens when it is let go. */
const DT = 0.05;
const SPEEDS = [2, 8, 32] as const;
const RAMP = 0.002;
/** One sample of cover every two units of time; the lower chart shows WINDOW units. */
const PER_SAMPLE = 40;
const WINDOW = 400;

const SKYBOX = { x: 24, y: 70, w: 316, h: 250 };
const PLANET = { x: 222, y: 200, r: 96 };
const PLOT = { x: 430, y: 52, w: 500, h: 216 };
const TRACK = 304;
const COVERS = { x: 430, y: 392, w: 500, h: 96 };
/** The key sits in the top left of the top chart: dimmer than 1.0 and hotter than 50 °C, where no curve goes. */
const KEY = { x: PLOT.x + 12, y: PLOT.y + 5 };

interface Sample { readonly t: number; readonly black: number; readonly white: number }
interface Mark { readonly sun: number; readonly planet: number }

interface Model {
  readonly sun: number;
  readonly cover: Cover;
  /** Steps of DT taken since the start. */
  readonly steps: number;
  readonly playing: boolean;
  readonly ramp: boolean;
  readonly speed: number;
  readonly hasBlack: boolean;
  readonly hasWhite: boolean;
  readonly held: boolean;
  readonly over: boolean;
  /** The track has been dragged once, so its invitation can go. */
  readonly used: boolean;
  readonly card: boolean;
  readonly hist: readonly Sample[];
  readonly trail: readonly Mark[];
  /** Steady states with the sun stepped slowly up, and slowly down. */
  readonly up: readonly Point[];
  readonly down: readonly Point[];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const px = (sun: number): number => PLOT.x + ((sun - SUN_MIN) / (SUN_MAX - SUN_MIN)) * PLOT.w;
const py = (t: number): number => PLOT.y + ((T_MAX - clamp(t, T_MIN, T_MAX)) / (T_MAX - T_MIN)) * PLOT.h;

function worldOf(p: ParamValues<typeof accepts.params>, m: { readonly hasBlack: boolean; readonly hasWhite: boolean }): World {
  return { death: p.death, share: p.share, contrast: p.contrast, black: m.hasBlack, white: m.hasWhite };
}

function curves(w: World): { up: Point[]; down: Point[] } {
  return { up: sweep(w, SUN_MIN, SUN_MAX, 130), down: sweep(w, SUN_MAX, SUN_MIN, 130).toReversed() };
}

/** Add where the planet is now to the learner's path, if it has moved enough to show. */
function marked(m: Model, w: World): Model {
  const planet = temps(w, m.sun, m.cover).planet;
  const last = m.trail.at(-1);
  if (last !== undefined && Math.abs(last.sun - m.sun) < 0.004 && Math.abs(last.planet - planet) < 0.4) return m;
  return { ...m, trail: [...m.trail.slice(-599), { sun: m.sun, planet }] };
}

export function init(u: UpdateTools<typeof accepts>): Model {
  const w = worldOf(u.params, { hasBlack: true, hasWhite: true });
  const cover = settle(w, 1, { black: 0.3, white: 0.3 });
  const m: Model = {
    sun: 1, cover, steps: 0, playing: true, ramp: false, speed: 0, hasBlack: true, hasWhite: true,
    held: false, over: false, used: false, card: false, hist: [{ t: 0, ...cover }], trail: [], ...curves(w),
  };
  return marked(m, w);
}

/** Run the model forward a number of steps, the sun brightening as it goes if it has been let go. */
function advance(m: Model, w: World, count: number): Model {
  let { sun, cover, steps, ramp } = m;
  const hist = [...m.hist];
  for (let i = 0; i < count; i++) {
    if (ramp) {
      sun = Math.min(SUN_MAX, sun + RAMP * DT);
      ramp = sun < SUN_MAX;
    }
    cover = step(w, sun, cover, DT);
    steps += 1;
    if (steps % PER_SAMPLE === 0) hist.push({ t: steps * DT, ...cover });
  }
  return marked({ ...m, sun, cover, steps, ramp, hist: hist.slice(-(WINDOW / (PER_SAMPLE * DT) + 1)) }, w);
}

function press(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  const w = worldOf(u.params, m);
  switch (key) {
    case "play": u.handled(m.playing ? "pause" : "play"); return { ...m, playing: !m.playing };
    case "step": u.handled("step"); return advance({ ...m, playing: false }, w, 1 / DT);
    case "speed": u.handled("speed"); return { ...m, speed: (m.speed + 1) % SPEEDS.length };
    case "reset": u.handled("reset"); return { ...init(u), over: m.over, used: m.used, card: m.card, speed: m.speed };
    case "ramp": {
      u.handled(m.ramp ? "hold-sun" : "brighten");
      if (m.ramp) return { ...m, ramp: false };
      // From the top there is nowhere to brighten to: start the sun again from dim.
      return marked({ ...m, ramp: true, playing: true, sun: m.sun > SUN_MAX - 0.05 ? SUN_MIN : m.sun }, w);
    }
    case "black":
    case "white": {
      u.handled(`toggle-${key}`);
      const next = key === "black" ? { ...m, hasBlack: !m.hasBlack } : { ...m, hasWhite: !m.hasWhite };
      const world = worldOf(u.params, next);
      const cover = { black: next.hasBlack ? Math.max(SEED, m.cover.black) : 0, white: next.hasWhite ? Math.max(SEED, m.cover.white) : 0 };
      return marked({ ...next, cover, playing: true, ...curves(world) }, world);
    }
    case "assume": u.handled("assumptions"); return { ...m, card: !m.card };
    case "card": u.handled("close-card"); return { ...m, card: false };
    default: return m;
  }
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return m.playing ? advance(m, worldOf(u.params, m), SPEEDS[m.speed] ?? 1) : m;
    case "param":
      // The planet carries on under the new numbers, so let time run to show it.
      return { ...m, playing: true, ...curves(worldOf(u.params, m)) };
    case "html":
      return press(m, msg.key, u);
    case "pointer": {
      if (msg.phase === "leave") return m.over ? { ...m, over: false } : m;
      if (msg.phase === "up") return m.held ? { ...m, held: false } : m;
      const on = msg.targets.includes("track");
      if (msg.phase === "move" && !m.held) return on === m.over ? m : { ...m, over: on };
      if (msg.phase === "down" && !on) return m;
      if (msg.phase === "down") u.handled("set-sun");
      const sun = clamp(SUN_MIN + ((msg.x - PLOT.x) / PLOT.w) * (SUN_MAX - SUN_MIN), SUN_MIN, SUN_MAX);
      return marked({ ...m, sun, held: true, over: true, used: true, playing: true }, worldOf(u.params, m));
    }
  }
}

const round = (v: number, places: number): number => Math.round(v * 10 ** places) / 10 ** places;

export function summary(m: DeepReadonly<Model>) {
  const lifeless = planetTemp(m.sun, GROUND);
  const first = m.trail.at(-1);
  return {
    sunBrightness: round(m.sun, 3),
    planetC: round(first?.planet ?? lifeless, 1),
    withoutDaisiesC: round(lifeless, 1),
    blackShare: round(m.cover.black, 3),
    whiteShare: round(m.cover.white, 3),
    time: round(m.steps * DT, 1),
    sunBrightening: m.ramp,
  };
}

const say = (size_: number, fill = INK, italic = false) => ({ fontSize: size_, fontFamily: SERIF, fill, fontStyle: italic ? "italic" : "normal" }) as const;

/** A daisy seen from above: petals round a yellow eye. */
function flower(d: DrawTools, key: string, petal: string, edge: string) {
  return d.symbol({ key }, () => [
    [0, 60, 120, 180, 240, 300].map((a) => d.circle(3.1 * Math.cos((a * Math.PI) / 180), 3.1 * Math.sin((a * Math.PI) / 180), 2.3, { fill: petal, stroke: edge, strokeWidth: 0.4 })),
    d.circle(0, 0, 1.7, { fill: "#e3a81f" }),
  ]);
}

const SITES = 260;
/** Each site's fixed rank, a shuffle of 0 to 1: black takes the lowest ranks and white the highest. */
const RANKS: readonly number[] = (() => {
  const order = Array.from({ length: SITES }, (_, k) => k).toSorted((a, b) => hash(a, 5) - hash(b, 5));
  const ranks = Array.from({ length: SITES }, () => 0);
  for (const [place, k] of order.entries()) ranks[k] = (place + 0.5) / SITES;
  return ranks;
})();

/** The sky: a sun that swells as it brightens, and the planet with daisies on the shares of ground the model gives. */
function sky(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const sun: Vec2 = [SKYBOX.x + 56, SKYBOX.y + 54];
  const r = 6 + 14 * m.sun;
  const black = flower(d, "black-daisy", DARK, "#3a3742");
  const white = flower(d, "white-daisy", LIGHT, "#b9b5a6");
  const { x, y, r: pr } = PLANET;
  return [
    d.roundRect(SKYBOX.x, SKYBOX.y, SKYBOX.w, SKYBOX.h, 10, { fill: SKY }),
    d.clip([[SKYBOX.x, SKYBOX.y], [SKYBOX.x + SKYBOX.w, SKYBOX.y], [SKYBOX.x + SKYBOX.w, SKYBOX.y + SKYBOX.h], [SKYBOX.x, SKYBOX.y + SKYBOX.h]], [
      d.circle(sun[0], sun[1], r * 3.2, { fill: d.radialGradient(sun[0], sun[1], r * 3.2, [[0, "#f4b63f99"], [0.35, "#f4b63f44"], [1, "#f4b63f00"]]) }),
      d.circle(sun[0], sun[1], r, { fill: d.radialGradient(sun[0], sun[1], r, [[0, "#fff6d8"], [0.7, SUNLIGHT], [1, "#eba52e"]]) }),
    ]),
    d.circle(x, y, pr, { fill: SOIL }),
    Array.from({ length: SITES }, (_, k) => {
      const rank = RANKS[k] ?? 0;
      const kind = rank < m.cover.black ? black : rank > 1 - m.cover.white ? white : null;
      if (kind === null) return null;
      const rr = (pr - 6) * Math.sqrt((k + 0.5) / SITES);
      const a = k * 2.39996;
      return d.use(kind, x + rr * Math.cos(a), y + rr * Math.sin(a));
    }),
    // The side away from the sun is in shade.
    d.circle(x, y, pr, { fill: d.radialGradient(x - 40, y - 36, pr * 1.5, [[0, "#ffffff18"], [0.6, "#00000000"], [1, "#00000066"]]) }),
    d.text("sun's brightness", { x: SKYBOX.x + 14, y: SKYBOX.y + SKYBOX.h - 46 }, say(11, "#aab0c4", true)),
    d.text(m.sun.toFixed(2), { x: SKYBOX.x + 14, y: SKYBOX.y + SKYBOX.h - 32 }, say(20, "#f3efe4")),
  ];
}

function status(m: DeepReadonly<Model>, planet: number): string {
  if (!m.hasBlack && !m.hasWhite) return "No daisies at all: the planet simply follows the sun.";
  if (m.cover.black + m.cover.white < 0.03) {
    return planet < 22.5 ? "Too cold. Seeds wait in the ground, but nothing can grow yet." : "Too hot. The daisies have died back to seed.";
  }
  if (m.cover.black > m.cover.white) return "Black daisies soak up sunlight and run warm. They are heating the planet.";
  return "White daisies reflect sunlight and run cool. They are cooling the planet.";
}

function readouts(d: DrawTools, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>): Drawing {
  const planet = temps(worldOf(p, m), m.sun, m.cover).planet;
  return [
    d.text(`${planet.toFixed(1)} °C`, { x: 24, y: 341 }, say(25)),
    d.text(`${planetTemp(m.sun, GROUND).toFixed(1)} °C`, { x: 150, y: 341 }, say(25, SOFT)),
    d.use(d.symbol({ key: "status", width: size.width, height: size.height, deps: [status(m, planet)] }, () =>
      d.text(status(m, planet), { x: 24, y: 376, w: 316, h: 34 }, { ...say(12.5), lineHeight: 1.35 })), 0, 0),
  ];
}

function settings(d: DrawTools<typeof accepts>, p: ParamValues<typeof accepts.params>): Drawing {
  const rows = [
    { name: "death", text: `Death rate ${p.death.toFixed(2)}` },
    { name: "share", text: `Patch warmth q′ = ${p.share.toFixed(0)}` },
    { name: "contrast", text: `Albedo: black ${(GROUND - p.contrast).toFixed(2)}, white ${(GROUND + p.contrast).toFixed(2)}` },
  ] as const;
  for (const [i, row] of rows.entries()) d.control(row.name, { x: 236, y: 448 + i * 28, w: 104, h: 22 });
  return d.use(d.symbol({ key: "numbers", width: size.width, height: size.height, deps: [p.death, p.share, p.contrast] }, () =>
    rows.map((row, i) => d.text(row.text, { x: 24, y: 452 + i * 28 }, say(12.5)))), 0, 0);
}

/** What never changes on the top chart: axes, ticks, the bare planet's line and the key. */
function plotFrame(d: DrawTools): Drawing {
  const bare: Vec2[] = Array.from({ length: 66 }, (_, i): Vec2 => [px(SUN_MIN + i * 0.02), py(planetTemp(SUN_MIN + i * 0.02, GROUND))]);
  const key = (row: number, label: string, style: { stroke: string; strokeWidth: number; strokeDasharray?: readonly number[] }): Drawing => [
    d.line(KEY.x, KEY.y + 7 + row * 16, KEY.x + 26, KEY.y + 7 + row * 16, style),
    d.text(label, { x: KEY.x + 32, y: KEY.y + row * 16 }, say(11.5, SOFT, true)),
  ];
  return [
    d.text("Planet temperature against the sun's brightness", { x: PLOT.x, y: 18 }, say(15)),
    d.text("°C", { x: PLOT.x - 8, y: PLOT.y - 16 }, { ...say(11, SOFT), align: "right" }),
    [-20, 0, 20, 40, 60, 80].map((t) => [
      d.line(PLOT.x, py(t), PLOT.x + PLOT.w, py(t), { stroke: RULE, strokeWidth: t === 0 ? 1 : 0.5 }),
      d.text(`${t}`, { x: PLOT.x - 8, y: py(t) }, { ...say(11, SOFT), align: "right", valign: "middle" }),
    ]),
    d.line(PLOT.x, PLOT.y, PLOT.x, PLOT.y + PLOT.h, { stroke: SOFT, strokeWidth: 1 }),
    d.line(PLOT.x, PLOT.y + PLOT.h, PLOT.x + PLOT.w, PLOT.y + PLOT.h, { stroke: SOFT, strokeWidth: 1 }),
    Array.from({ length: 14 }, (_, i) => {
      const sun = SUN_MIN + i * 0.1;
      return [
        d.line(px(sun), PLOT.y + PLOT.h, px(sun), PLOT.y + PLOT.h + (i % 2 === 1 ? 5 : 3), { stroke: SOFT, strokeWidth: 1 }),
        i % 2 === 1 && d.text(sun.toFixed(1), { x: px(sun), y: PLOT.y + PLOT.h + 7 }, { ...say(11, SOFT), align: "center" }),
      ];
    }),
    d.line(PLOT.x, py(22.5), PLOT.x + PLOT.w, py(22.5), { stroke: "#5d8a4a", strokeWidth: 1, strokeDasharray: [1, 4] }),
    d.text("22.5 °C: daisies grow best", { x: PLOT.x + PLOT.w - 4, y: py(22.5) + 3 }, { ...say(11, "#5d8a4a", true), align: "right" }),
    d.polyline(bare, { stroke: SOFT, strokeWidth: 1.5, strokeDasharray: [2, 4] }),
    key(0, "with daisies, the sun stepped slowly brighter", { stroke: INK, strokeWidth: 2 }),
    key(1, "stepped slowly dimmer (where it differs)", { stroke: INK, strokeWidth: 1.2, strokeDasharray: [5, 3] }),
    key(2, "with no daisies", { stroke: SOFT, strokeWidth: 1.5, strokeDasharray: [2, 4] }),
    key(3, "where this planet has been", { stroke: PATH, strokeWidth: 2 }),
    d.text("the sun's brightness (1.0 is where it starts)", { x: PLOT.x, y: TRACK + 16 }, say(11.5, SOFT, true)),
  ];
}

/** The parts of the dimming curve that leave the brightening one, as separate runs. */
function departures(up: DeepReadonly<Point[]>, down: DeepReadonly<Point[]>): Vec2[][] {
  const runs: Vec2[][] = [];
  let run: Vec2[] = [];
  for (const [i, p] of down.entries()) {
    const differs = Math.abs(p.planet - (up[i]?.planet ?? p.planet)) > 0.3;
    if (differs) run.push([px(p.sun), py(p.planet)]);
    if (!differs && run.length > 0) { runs.push(run); run = []; }
  }
  if (run.length > 0) runs.push(run);
  return runs.filter((points) => points.length > 1);
}

function plot(d: DrawTools, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>): Drawing {
  const frame = d.symbol({ key: "plot-frame", width: size.width, height: size.height }, () => plotFrame(d));
  const steady = d.symbol({ key: "steady", width: size.width, height: size.height, deps: [p.death, p.share, p.contrast, m.hasBlack, m.hasWhite] }, () => [
    departures(m.up, m.down).map((points) => d.polyline(points, { stroke: INK, strokeWidth: 1.2, strokeDasharray: [5, 3] })),
    d.polyline(m.up.map((q): Vec2 => [px(q.sun), py(q.planet)]), { stroke: INK, strokeWidth: 2, strokeLinejoin: "round" }),
  ]);
  const now = m.trail.at(-1);
  const hot = m.over || m.held;
  const x = px(m.sun);
  return [
    d.use(frame, 0, 0),
    d.use(steady, 0, 0),
    m.trail.length > 1 && d.polyline(m.trail.map((q): Vec2 => [px(q.sun), py(q.planet)]), { stroke: PATH, strokeWidth: 2, strokeLinejoin: "round", opacity: 0.85 }),
    // The slider: a track under the chart, a knob with a grip, and a hairline up through the chart.
    d.line(x, PLOT.y, x, TRACK, { stroke: TOUCH, strokeWidth: hot ? 1.6 : 1, opacity: 0.7 }),
    // Where the planet is now: a tick, with no cross or ring that would pass for a handle.
    now !== undefined && d.line(x - 7, py(now.planet), x + 7, py(now.planet), { stroke: PATH, strokeWidth: 3 }),
    d.roundRect(PLOT.x - 4, TRACK - 4, PLOT.w + 8, 8, 4, { fill: "#d5e2ee", stroke: TOUCH, strokeWidth: 1 }),
    d.rect(PLOT.x - 14, TRACK - 16, PLOT.w + 28, 32, { fill: "transparent", name: "track" }),
    d.circle(x, TRACK, hot ? 12 : 10.5, { fill: TOUCH, stroke: PAPER, strokeWidth: 2 }),
    [-3, 0, 3].map((dx) => d.line(x + dx, TRACK - 4, x + dx, TRACK + 4, { stroke: PAPER, strokeWidth: 1 })),
    d.text(m.used ? "" : "← drag to dim or brighten the sun →", { x: clamp(x, PLOT.x + 110, PLOT.x + PLOT.w - 110), y: TRACK + 34 }, { ...say(13, TOUCH, true), align: "center", overlay: true }),
  ];
}

/** Cover over time, stacked: black from the bottom, white on top of it, bare ground above. */
function coverChart(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const t1 = m.steps * DT;
  const t0 = Math.max(0, t1 - WINDOW);
  const tx = (t: number): number => COVERS.x + (clamp(t - t0, 0, WINDOW) / WINDOW) * COVERS.w;
  const cy = (share: number): number => COVERS.y + COVERS.h * (1 - clamp(share, 0, 1));
  const samples = [...m.hist.filter((s) => s.t >= t0), { t: t1, ...m.cover }];
  const floor: Vec2[] = samples.map((s): Vec2 => [tx(s.t), cy(0)]);
  const mid: Vec2[] = samples.map((s): Vec2 => [tx(s.t), cy(s.black)]);
  const top: Vec2[] = samples.map((s): Vec2 => [tx(s.t), cy(s.black + s.white)]);
  const firstTick = Math.ceil(t0 / 100) * 100;
  return [
    d.rect(COVERS.x, COVERS.y, COVERS.w, COVERS.h, { fill: SOIL }),
    samples.length > 1 && d.polygon([...mid, ...top.toReversed()], { fill: LIGHT }),
    samples.length > 1 && d.polygon([...floor, ...mid.toReversed()], { fill: DARK }),
    Array.from({ length: 5 }, (_, i) => firstTick + i * 100).filter((t) => t <= t0 + WINDOW).map((t) => [
      d.line(tx(t), COVERS.y + COVERS.h, tx(t), COVERS.y + COVERS.h + 4, { stroke: SOFT, strokeWidth: 1 }),
      d.text(`${t}`, { x: tx(t), y: COVERS.y + COVERS.h + 6 }, { ...say(11, SOFT), align: "center" }),
    ]),
  ];
}

/** The words and ticks that never change, outside the top chart. */
function words(d: DrawTools): Drawing {
  const cy = (share: number): number => COVERS.y + COVERS.h * (1 - share);
  return [
    d.text("Daisyworld", { x: 24, y: 14 }, say(25)),
    d.text("Two kinds of daisy and a brightening sun.", { x: 24, y: 46 }, say(12.5, SOFT, true)),
    d.text("the planet", { x: 24, y: 327 }, say(11.5, SOFT, true)),
    d.text("the same planet with no daisies", { x: 150, y: 327 }, say(11.5, SOFT, true)),
    d.text("Albedo is the share of sunlight a surface reflects. q′ is how much warmer a patch runs for being darker.", { x: 24, y: 416, w: 316, h: 28 }, { ...say(10.5, SOFT, true), lineHeight: 1.2 }),
    d.text("The planet's surface, over time", { x: COVERS.x, y: COVERS.y - 28 }, say(15)),
    d.text("dark: black daisies · pale: white · gray: bare", { x: COVERS.x + COVERS.w, y: COVERS.y - 22 }, { ...say(11.5, SOFT, true), align: "right" }),
    d.text("time (a daisy lives about 3 of these units)", { x: COVERS.x + COVERS.w, y: COVERS.y + COVERS.h + 22 }, { ...say(11.5, SOFT, true), align: "right" }),
    [0, 50, 100].map((v) => [
      d.line(COVERS.x - 4, cy(v / 100), COVERS.x, cy(v / 100), { stroke: SOFT, strokeWidth: 1 }),
      d.text(`${v}%`, { x: COVERS.x - 8, y: cy(v / 100) }, { ...say(11, SOFT), align: "right", valign: "middle" }),
    ]),
  ];
}

const ASSUMES = [
  "### What the model assumes",
  "From Watson & Lovelock, *Biological homeostasis of the global environment: the parable of Daisyworld*, Tellus 35B (1983).",
  "- The planet is flat and evenly lit. It has no air, water, seasons or poles.",
  "- **Albedo** is the share of sunlight a surface reflects: bare ground 0.5, black daisies 0.25, white daisies 0.75. The planet's albedo *A* is the average over its surface.",
  "- The planet's temperature *T* is where it radiates what it absorbs: σ(*T* + 273)⁴ = *S L* (1 − *A*), with *S* = 917 W/m² and *L* the sun's brightness.",
  "- A patch is warmer than the planet when it is darker than average: *T*(patch) = *T* + *q′*(*A* − *A*(patch)), with *q′* = 20.",
  "- A daisy's growth rate is 1 − 0.003265 (22.5 − *T*(patch))², and zero below 5 °C or above 40 °C. Both colours are alike in this.",
  "- Each colour spreads into bare ground at that rate and dies at 0.3 per unit of time: d*a*/d*t* = *a* (bare × growth − 0.3).",
  "- A colour that has died out is reseeded at 1% of the surface when it could grow.",
  "- Nothing evolves, eats the daisies or cheats. The daisies do not know the planet's temperature, only their own.",
].join("\n");

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  d.cursor(m.held ? "grabbing" : m.over ? "grab" : "default");
  return [
    d.background(PAPER),
    d.use(d.symbol({ key: "words", width: size.width, height: size.height }, () => words(d)), 0, 0),
    sky(d, m),
    readouts(d, m, p),
    settings(d, p),
    plot(d, m, p),
    coverChart(d, m),
    d.buttons("run", { x: 24, y: 540 }, [
      { key: "play", label: m.playing ? "Pause" : "Play" },
      { key: "step", label: "Step" },
      { key: "reset", label: "Reset" },
      { key: "speed", label: `Speed ${(SPEEDS[m.speed] ?? 2) / 2}×` },
    ]),
    d.buttons("sun", { x: PLOT.x + PLOT.w, y: TRACK + 16, corner: "top-right" }, [{ key: "ramp", label: "Let the sun brighten slowly", pressed: m.ramp }]),
    d.buttons("kinds", { x: COVERS.x, y: 540 }, [
      { key: "black", label: "Grow black daisies", pressed: m.hasBlack },
      { key: "white", label: "Grow white daisies", pressed: m.hasWhite },
    ]),
    d.buttons("about", { x: PLOT.x + PLOT.w, y: 12, corner: "top-right" }, [{ key: "assume", label: "What the model assumes", pressed: m.card }]),
    m.card && d.popup("card", { x: PLOT.x + PLOT.w - 90, y: 42 }, ASSUMES, { side: "bottom", maxWidth: 460, close: true }),
  ];
}
