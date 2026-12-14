// Pendulum lab, for a learner of about 13–16.
//
//   - Settings (typed or chosen in the drawing, `d.control`): string length
//     (0.1–2.0 m), gravity (Earth, Moon, Mars, Jupiter), release angle
//     (1–30°) and a speed-up for long trials.
//   - "Time 10 swings" (or clicking the held bob) releases the pendulum; an
//     automatic stopwatch stops when the bob has come back to the release side
//     ten times. The period (time ÷ 10) goes into the results table and onto
//     the graph of period against length.
//   - "Theory curve" draws T = 2π√(L/g) for each place with trials; "Plot
//     against √L" straightens those curves into lines.
//   - Changing a setting puts the bob back in the hand; results stay until
//     "Clear results".
//
// The swing integrates the full pendulum equation (physics-tea.ts), so a 30°
// release measures about 1.7% slower than a 5° one, as a real pendulum does.
import type { Wake, AcceptsDecl, DeepReadonly, Drawing, Msg, PointerMsg, ParamValues, ParamsDecl, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";

import {
  axesFor,
  drawGraph,
  drawTable,
  GRAPH_CARD,
  pointAt,
  rowAt,
  TABLE_CARD,
  theoryPlanets,
  type Trial,
} from "./chart-tea.js";
import { card, FAINT, GOOD, INK, PAGE, say, sayWidth, SOFT } from "./look-tea.js";
import {
  advance,
  PLANETS,
  release,
  SWINGS_PER_TRIAL,
  type Swing,
} from "./physics-tea.js";
import { bobAt, drawBackdrop, drawPendulum, STAGE } from "./stage-tea.js";

const params = {
  length: {
    notify: true,
    type: "number",
    min: 0.1,
    max: 2,
    step: 0.01,
    default: 1,
    control: "field",
    label: "String length (m)",
    panel: false,
  },
  gravity: {
    notify: true,
    type: "select",
    options: PLANETS,
    default: "Earth",
    label: "Gravity",
    panel: false,
  },
  angle: {
    notify: true,
    type: "number",
    min: 1,
    max: 30,
    step: 1,
    default: 10,
    control: "field",
    label: "Release angle (°)",
    panel: false,
  },
  speed: {
    type: "select",
    options: ["1×", "4×", "16×"] as const,
    default: "1×",
    label: "Speed",
    panel: false,
  },
  theory: {
    type: "boolean",
    default: false,
    label: "Theory curve",
    panel: false,
  },
  sqrtAxis: {
    type: "boolean",
    default: false,
    label: "Plot against √L",
    panel: false,
  },
  time: { type: "button", label: "Time 10 swings", panel: false },
  clear: { type: "button", label: "Clear results", panel: false },
} as const satisfies ParamsDecl;

export const accepts = { time: "request", pointer: ["down", "hover"], params } as const satisfies AcceptsDecl;

export const size = { width: 960, height: 636 };

type Params = ParamValues<typeof params>;

type Mode =
  | { type: "held" }
  | { type: "timing"; swing: Swing }
  | { type: "free"; swing: Swing; total: number };

export interface Model {
  tick: number;
  mode: Mode;
  trials: readonly Trial[];
  nextN: number;
  pointer: { x: number; y: number } | null;
  /** The newest trial and the tick it landed on (drives a short highlight). */
  fresh: { n: number; tick: number } | null;
}

const SPEED: Record<Params["speed"], number> = { "1×": 1, "4×": 4, "16×": 16 };
const RESETS_SWING = new Set(["length", "gravity", "angle"]);

// ---------- update ----------

export function init(): Model {
  return { tick: 0, mode: { type: "held" }, trials: [], nextN: 1, pointer: null, fresh: null };
}

function start(model: DeepReadonly<Model>, u: UpdateTools<typeof accepts>): Model {
  const p = u.params;
  u.log(`release: ${p.gravity}, L=${p.length.toFixed(2)} m, ${p.angle}°`);
  return { ...model, mode: { type: "timing", swing: release({ length: p.length, planet: p.gravity, angle: p.angle }) } };
}

function onTick(model: DeepReadonly<Model>, a: { tick: number; u: UpdateTools<typeof accepts> }): Model {
  const base = { ...model, tick: a.tick };
  const mode = model.mode;
  const seconds = SPEED[a.u.params.speed] / 60;
  switch (mode.type) {
    case "held":
      // Nothing moves once the newest trial's banner (240 ticks) has faded.
      return model.fresh === null || model.tick - model.fresh.tick > 240 ? model : base;
    case "free":
      return { ...base, mode: { ...mode, swing: advance(mode.swing, seconds).swing } };
    case "timing": {
      const step = advance(mode.swing, seconds);
      if (step.finishedAt === null) return { ...base, mode: { type: "timing", swing: step.swing } };
      const s = step.swing;
      const total = Math.round(step.finishedAt * 100) / 100;
      const trial: Trial = { n: model.nextN, planet: s.planet, length: s.length, angle: s.angle, total, period: total / SWINGS_PER_TRIAL };
      a.u.log(`trial ${trial.n}: ${trial.planet} L=${trial.length.toFixed(2)} ${trial.angle}° → 10 swings ${total.toFixed(2)} s, T=${trial.period.toFixed(3)} s`);
      return {
        ...base,
        mode: { type: "free", swing: s, total },
        trials: [...base.trials, trial],
        nextN: model.nextN + 1,
        fresh: { n: trial.n, tick: a.tick },
      };
    }
  }
}

function onPress(model: DeepReadonly<Model>, a: { x: number; y: number; u: UpdateTools<typeof accepts> }): Model {
  if (model.mode.type !== "held") return model;
  const p = a.u.params;
  const bob = bobAt({ theta: (p.angle * Math.PI) / 180, length: p.length });
  if (Math.hypot(bob.x - a.x, bob.y - a.y) > 18) return model;
  a.u.handled("let-go");
  return start(model, a.u);
}

function onPointer(model: DeepReadonly<Model>, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "move":
      return { ...model, pointer: { x: msg.x, y: msg.y } };
    case "down":
      return onPress(model, { x: msg.x, y: msg.y, u });
    case "up":
    case "leave":
      return model;
  }
}

export function wake(model: DeepReadonly<Model>): Wake {
  return model.mode.type !== "held" || (model.fresh && model.tick - model.fresh.tick <= 240) ? "next" : "never";
}

export function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      return onTick(model, { tick: msg.tick, u });
    case "param":
      if (RESETS_SWING.has(msg.name) && model.mode.type !== "held") return { ...model, mode: { type: "held" } };
      return model;
    case "button":
      if (msg.name === "time") return start(model, u);
      if (msg.name === "clear") return { ...model, trials: [], nextN: 1, fresh: null };
      return model;
    case "pointer":
      return onPointer(model, msg, u);
  }
}

// ---------- draw ----------

const CONTROLS = { x: 20, y: 452, w: 428, h: 168 };

function drawStopwatch(d: DrawTools, a: { mode: DeepReadonly<Mode>; tick: number }): Drawing {
  const out: Drawing[] = [];
  const { mode } = a;
  const t = mode.type === "held" ? 0 : mode.type === "timing" ? mode.swing.t : mode.total;
  const swings = mode.type === "held" ? 0 : mode.type === "timing" ? mode.swing.swings : SWINGS_PER_TRIAL;
  const done = mode.type === "free";
  const running = mode.type === "timing";
  const x0 = CONTROLS.x + 16;
  // dial: one turn per 10 s
  const cx = x0 + 26;
  const cy = CONTROLS.y + 64;
  out.push(d.use(d.symbol({ key: "dial", deps: [done] }, () => drawDial(d, { cx, cy, done })), 0, 0));
  const hand = (t / 10) * Math.PI * 2 - Math.PI / 2;
  out.push(d.line(cx, cy, cx + 18 * Math.cos(hand), cy + 18 * Math.sin(hand), { stroke: "#c03a2b", strokeWidth: 2 }));
  out.push(d.circle(cx, cy, 2, { fill: "#c03a2b" }));
  // reading
  const fill = done ? GOOD : running ? INK : FAINT;
  out.push(say(d, `${t.toFixed(2)} s`, { x: x0 + 62, y: cy + 2 }, { fontSize: 24, bold: true, fill, valign: "middle" }));
  // ten swing pips
  for (let i = 0; i < SWINGS_PER_TRIAL; i += 1) {
    const filled = i < swings;
    out.push(d.circle(x0 + 6 + i * 15, CONTROLS.y + 106, 5, filled ? { fill: done ? GOOD : "#d9a43a" } : { stroke: FAINT, strokeWidth: 1.25 }));
  }
  const caption = done ? "10 swings: done" : running ? `swing ${Math.min(swings + 1, SWINGS_PER_TRIAL)} of 10` : "ready";
  out.push(say(d, caption, { x: x0, y: CONTROLS.y + 128 }, { fontSize: 12, fill: SOFT }));
  d.control("time", { x: x0, y: CONTROLS.y + 134, w: 150, h: 26, fontSize: 13, bold: true });
  return out;
}

function drawDial(d: DrawTools, dial: { cx: number; cy: number; done: boolean }): Drawing {
  const { cx, cy } = dial;
  const out: Drawing[] = [];
  out.push(d.circle(cx, cy - 27, 4, { fill: "#4b4f5a" }));
  out.push(d.circle(cx, cy, 25, { fill: "#ffffff", stroke: dial.done ? GOOD : INK, strokeWidth: 2.5 }));
  for (let i = 0; i < 10; i += 1) {
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    out.push(d.line(cx + 19 * Math.cos(ang), cy + 19 * Math.sin(ang), cx + 22 * Math.cos(ang), cy + 22 * Math.sin(ang), { stroke: SOFT, strokeWidth: 1 }));
  }
  return out;
}

const SETTINGS_X = CONTROLS.x + 196;
/** Gravity's buttons span the settings column under their label; the other settings sit in label-left rows below. */
const GRAVITY_TOP = CONTROLS.y + 32;
const SETTINGS_W = CONTROLS.x + CONTROLS.w - 16 - SETTINGS_X;
const SETTING_ROWS: readonly { name: "length" | "angle" | "speed"; label: string; unit: string; w: number }[] = [
  { name: "length", label: "String length", unit: "m", w: 80 },
  { name: "angle", label: "Release angle", unit: "°", w: 80 },
  { name: "speed", label: "Speed", unit: "", w: SETTINGS_W - 100 },
];
const rowTop = (i: number): number => CONTROLS.y + 68 + i * 31;

/** The page's fixed lettering and cards, kept in one symbol. */
function drawChrome(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(say(d, "Pendulum Lab", { x: 22, y: 38 }, { fontSize: 24, bold: true }));
  out.push(say(d, "How does the length of the string change the time for one swing?", { x: 196, y: 37 }, { fontSize: 14, fill: SOFT, italic: true }));
  out.push(card(d, CONTROLS));
  out.push(say(d, "Stopwatch", { x: CONTROLS.x + 16, y: CONTROLS.y + 24 }, { fontSize: 14, bold: true }));
  const lx = SETTINGS_X;
  out.push(d.line(lx - 12, CONTROLS.y + 14, lx - 12, CONTROLS.y + CONTROLS.h - 14, { stroke: "#ece5d6", strokeWidth: 1.5 }));
  out.push(say(d, "Gravity", { x: lx, y: GRAVITY_TOP - 10 }, { fontSize: 13, fill: INK, valign: "middle" }));
  for (const [i, r] of SETTING_ROWS.entries()) {
    const top = rowTop(i);
    out.push(say(d, r.label, { x: lx, y: top + 13 }, { fontSize: 13, fill: INK, valign: "middle" }));
    if (r.unit !== "") out.push(say(d, r.unit, { x: lx + 100 + r.w + 6, y: top + 13 }, { fontSize: 14, fill: SOFT, valign: "middle" }));
  }
  return out;
}

function drawSettings(d: DrawTools): void {
  d.control("gravity", { x: SETTINGS_X, y: GRAVITY_TOP, w: SETTINGS_W, h: 26, fontSize: 13 });
  for (const [i, r] of SETTING_ROWS.entries()) {
    d.control(r.name, { x: SETTINGS_X + 100, y: rowTop(i), w: r.w, h: 26, fontSize: r.name === "speed" ? 13 : 14 });
  }
}

/** The labels beside the graph's two checkboxes; drawn over the graph card, so kept apart from the page chrome. */
function drawGraphLabels(d: DrawTools): Drawing {
  return [
    say(d, "Theory curve", { x: GRAPH_CARD.x + 254, y: GRAPH_CARD.y + 23 }, { fontSize: 13, valign: "middle" }),
    say(d, "Plot against √L", { x: GRAPH_CARD.x + 368, y: GRAPH_CARD.y + 23 }, { fontSize: 13, valign: "middle" }),
  ];
}

function drawBanner(d: DrawTools, model: DeepReadonly<Model>): Drawing {
  const out: Drawing[] = [];
  const fresh = model.fresh;
  if (fresh === null || model.mode.type !== "free") return out;
  const age = model.tick - fresh.tick;
  const trial = model.trials.find((t) => t.n === fresh.n);
  if (trial === undefined || age > 240) return out;
  const w = 150;
  const x = STAGE.x + STAGE.w - w - 12;
  const y = STAGE.y + 40;
  out.push(d.group({ opacity: age > 200 ? (240 - age) / 40 : 1, isolate: true }, [
    d.roundRect(x, y, w, 50, 10, { fill: "rgba(255, 255, 255, 0.94)", stroke: GOOD, strokeWidth: 1.5 }),
    say(d, `10 swings in ${trial.total.toFixed(2)} s`, { x: x + w / 2, y: y + 17 }, { fontSize: 12, fill: GOOD, align: "center", valign: "middle" }),
    say(d, `T = ${trial.period.toFixed(3)} s`, { x: x + w / 2, y: y + 35 }, { fontSize: 17, bold: true, fill: GOOD, align: "center", valign: "middle" }),
  ]));
  return out;
}

function drawPlace(d: DrawTools, planet: Params["gravity"]): Drawing {
  const s = `${planet === "Jupiter" ? "Jupiter cloud tops" : planet}  ·  g = ${planetG(planet)} m/s²`;
  const w = sayWidth(d, s, { fontSize: 12, bold: true }) + 20;
  const x = STAGE.x + STAGE.w - w - 10;
  const y = STAGE.y + 10;
  return [
    d.roundRect(x, y, w, 22, 11, { fill: "rgba(32, 30, 40, 0.72)" }),
    say(d, s, { x: x + 10, y: y + 11 }, { fontSize: 12, bold: true, fill: "#ffffff", valign: "middle" }),
  ];
}

export function draw(d: DrawTools, model: DeepReadonly<Model>, p: Params): RootDrawing {
  const out: Drawing[] = [];
  out.push(d.background(PAGE));

  const mode = model.mode;
  const planet = mode.type === "held" ? p.gravity : mode.swing.planet;
  out.push(drawBackdrop(d, planet));
  const pose =
    mode.type === "held"
      ? { theta: (p.angle * Math.PI) / 180, omega: 0, length: p.length, angle: p.angle, held: true, dark: planet === "Moon" || planet === "Jupiter" }
      : { theta: mode.swing.theta, omega: mode.swing.omega, length: mode.swing.length, angle: mode.swing.angle, held: false, dark: planet === "Moon" || planet === "Jupiter" };
  out.push(drawPendulum(d, pose));
  out.push(d.use(d.symbol({ key: "place", deps: [planet] }, () => drawPlace(d, planet)), 0, 0));
  out.push(drawBanner(d, model));

  out.push(d.use(d.symbol({ key: "chrome" }, () => drawChrome(d)), 0, 0));
  out.push(drawStopwatch(d, { mode, tick: model.tick }));
  drawSettings(d);

  const axes = axesFor(model.trials, { sqrt: p.sqrtAxis, theory: p.theory, current: p.gravity });
  const ptr = model.pointer;
  const focus = ptr === null ? null : (pointAt(model.trials, { axes, x: ptr.x, y: ptr.y }) ?? rowAt(model.trials, ptr));
  const fresh = model.fresh === null ? null : { n: model.fresh.n, age: model.tick - model.fresh.tick };
  out.push(drawGraph(d, { trials: model.trials, axes, theory: p.theory ? theoryPlanets(model.trials, p.gravity) : null, focus, fresh }));
  d.control("theory", { x: GRAPH_CARD.x + 232, y: GRAPH_CARD.y + 12, w: 20, h: 22 });

  d.control("sqrtAxis", { x: GRAPH_CARD.x + 346, y: GRAPH_CARD.y + 12, w: 20, h: 22 });
  out.push(d.use(d.symbol({ key: "graph-labels" }, () => drawGraphLabels(d)), 0, 0));

  out.push(drawTable(d, { trials: model.trials, theory: p.theory, focus, fresh }));
  d.control("clear", { x: TABLE_CARD.x + TABLE_CARD.w - 116, y: TABLE_CARD.y + 12, w: 100, h: 26, fontSize: 12 });
  return out;
}

function planetG(planet: Params["gravity"]): string {
  const g = { Earth: 9.81, Moon: 1.62, Mars: 3.71, Jupiter: 24.79 } as const;
  return g[planet].toFixed(2);
}
