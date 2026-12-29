// A lake that tips. Phosphorus washes into a lake; past a certain loading the mud starts feeding it back and the
// water goes green, and bringing the loading back to where it was does not bring the lake back. The model is
// Carpenter, Ludwig & Brock's (1999) and lives in lake-tea.ts. This file is the picture: the lake, the curve of
// places it can rest, and the record of the run. The headline, the clock, the sliders, the plots and the "what
// this assumes" card come from simkit-tea.ts, a small kit for writing simulations as dapple figures (README.md).
// The figure opens alive: the loading sweeps up and down by itself (the model's `ramp`), so the loop that is the
// finding draws itself; a drag on the loading slider takes it over.
// One color, the blue of the browser's own sliders, is kept for what takes a press or drag, and no words use it.
import type { AcceptsDecl, Drawing, DrawTools, Msg, ParamValues, UpdateTools, Vec2 } from "@ianb/dapple";
import { FLOWS, folds, holding, LAKE, PARAMS, regime, STORM, TURBID, type P, type World } from "./lake-tea.js";
import { CONTROL_ROW, flowRates, fmt, headline, hint, paramDecls, paramStrip, PAPER_LOOK, phasePlot, readouts, seedFrom, simControls, simCursor, simEdit, simInit, simParams, simUpdate, timePlot, trail, type PhaseCurve, type Sim, type StripAt } from "./simkit-tea.js";

export const size = { width: 960, height: 650 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press", "close"],
  params: paramDecls(PARAMS),
} as const satisfies AcceptsDecl;

type Model = Sim<World>;

const LEFT = { x: 24, w: 446 } as const;
const RIGHT = { x: 510, w: 430 } as const;
/** Where the sliders sit: `draw` and `update` share these, since the loading's slider is drawn on the canvas. */
const LOADING: StripAt = { ...LEFT, y: 388, only: ["loading"] };
const LOSS: StripAt = { x: 24, y: 440, w: 208, only: ["loss"] };
const STEEP: StripAt = { x: 262, y: 440, w: 208, only: ["steep"] };
const STRIPS = [LOADING, LOSS, STEEP] as const;
const CONTROLS_Y = 498;

export function init(u: UpdateTools<typeof accepts>): Model {
  return simInit(LAKE, u.params, seedFrom(u.random()));
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const sim = simUpdate(LAKE, m, msg, u, STRIPS);
  if (sim !== m || msg.type !== "html") return sim;
  if (msg.key === "storm") { u.handled("storm"); return simEdit(LAKE, m, u.params, (w) => { w.stocks.water += STORM; }); }
  if (msg.key === "sweep") { u.handled("sweep"); return simEdit(LAKE, m, u.params, (w) => { w.sweep = w.sweep === 0 ? 1 : 0; }); }
  return m;
}

export function summary(m: Model) {
  return { time: Math.round(m.t), loading: Math.round(Number(m.set.loading ?? PARAMS.loading.default) * 1000) / 1000, sweeping: m.world.sweep, phosphorus: Math.round(m.world.stocks.water * 100) / 100, lake: m.world.stocks.water >= TURBID ? "green" : "clear" };
}

const PAPER = PAPER_LOOK.paper;
const LOOK = PAPER_LOOK;
const RUN = "#17595c";
const GREEN = "#5d7a1f";
const MUD = "#6f5a44";
const X_TOP = 2.5;
/** The lake's picture is drawn in its own coordinates and set this far down, under the headline. */
const PICTURE_Y = 44;

/** The water's color: clear and pale when poor in phosphorus, green and dark when rich. */
function waterColor(x: number): string {
  const g = Math.min(1, x / 1.5);
  return `oklch(${(0.82 - 0.3 * g).toFixed(3)} ${(0.05 + 0.09 * g).toFixed(3)} ${(190 - 55 * g).toFixed(1)})`;
}

/** A flow drawn as an arrow whose width is its rate, with its name and rate beside it. */
function arrow(d: DrawTools, from: Vec2, to: Vec2, rate: number, label: { x: number; y: number; align: "left" | "right"; onMud?: boolean }): Drawing {
  const w = 1.5 + Math.min(22, rate * 34);
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dy);
  const [ux, uy] = [dx / len, dy / len];
  const head = 6 + w;
  const neck: Vec2 = [to[0] - ux * head, to[1] - uy * head];
  return [
    d.line(from[0], from[1], neck[0], neck[1], { stroke: LOOK.ink, strokeWidth: w, opacity: 0.8 }),
    d.polygon([to, [neck[0] - uy * (w / 2 + 4), neck[1] + ux * (w / 2 + 4)], [neck[0] + uy * (w / 2 + 4), neck[1] - ux * (w / 2 + 4)]], { fill: LOOK.ink, opacity: 0.8 }),
    d.text(fmt(rate, 0.001), { x: label.x, y: label.y + 15 }, { fontSize: 13, fontFamily: LOOK.font, fill: label.onMud === true ? PAPER : LOOK.ink, align: label.align }),
  ];
}

/** What never changes, recorded once: the land and mud, the words, the first instruction. */
function still(d: DrawTools): Drawing {
  const words = (text: string, x: number, y: number, o: { align?: "right"; fill?: string; size?: number } = {}): Drawing =>
    d.text(text, { x, y }, { fontSize: o.size ?? 12, fontFamily: LOOK.font, fontStyle: "italic", fill: o.fill ?? LOOK.soft, align: o.align ?? "left" });
  return [
    d.polygon([[24, 96], [96, 150], [470, 150], [470, 300], [24, 300]], { fill: MUD }),
    words("washed in from the land", 96, 78),
    words("sinks, or flows out", 168, 262, { align: "right", fill: "#d9cdbb" }),
    words("given back by the mud", 398, 262, { align: "right", fill: "#d9cdbb" }),
    words("a white disc shows how clear the water is", 470, 124, { size: 11, align: "right" }),
  ];
}

/** The lake in cross-section: land on the left, water in a basin of mud, a white disc hung in it to show how far one can see. */
function lake(d: DrawTools, m: Model, p: P): Drawing {
  const x = m.world.stocks.water;
  const rates = flowRates(FLOWS, m.world.stocks, p, m.t);
  const murk = Math.min(0.97, 0.12 + 0.6 * x);
  return [
    d.use(d.symbol({ key: "still" }, () => still(d)), 0, 0),
    d.path("M96 150 Q250 340 452 150 Z", { fill: waterColor(x) }),
    // The disc and its line, then the same water over it: the richer the water, the less of the disc shows.
    d.line(300, 138, 300, 196, { stroke: LOOK.ink, strokeWidth: 1 }),
    d.ellipse(300, 198, 13, 5, { fill: "#ffffff" }),
    d.rect(280, 152, 40, 56, { fill: waterColor(x), opacity: murk }),
    d.polygon([[284, 138], [316, 138], [310, 146], [290, 146]], { fill: LOOK.ink }),
    arrow(d, [36, 101], [102, 150], rates.loading ?? 0, { x: 96, y: 78, align: "left" }),
    arrow(d, [190, 172], [190, 248], rates.loss ?? 0, { x: 168, y: 262, align: "right", onMud: true }),
    arrow(d, [420, 262], [420, 176], rates.recycling ?? 0, { x: 398, y: 262, align: "right", onMud: true }),
  ];
}

/** The curve of resting places: for each loading, the phosphorus levels at which gains equal losses. Broken where the balance is unstable; each stretch named on the plot. */
function restCurves(p: Pick<P, "loss" | "steep">): PhaseCurve[] {
  const n = 240;
  const pts = Array.from({ length: n + 1 }, (_, i): Vec2 => [holding((i / n) * X_TOP, p), (i / n) * X_TOP]);
  const rising = (i: number): boolean => (pts[Math.min(n, i + 1)]?.[0] ?? 0) >= (pts[i]?.[0] ?? 0);
  const out: PhaseCurve[] = [];
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i < n && rising(i) === rising(start)) continue;
    const points = pts.slice(start, i + 1).filter(([a]) => a >= -0.01 && a <= 0.21);
    const mid = points[Math.floor(points.length / 2)];
    const green = (mid?.[1] ?? 0) >= TURBID;
    const name = !rising(start) ? "no rest here" : green ? "rests green" : "rests clear";
    // Each name sits on a stretch of its curve that the run's path leaves alone.
    // "rests clear" is lifted off its curve, clear of the cross and its "now", which travel along that stretch.
    const on = points[Math.floor(points.length * (!rising(start) ? 0.5 : green ? 0.75 : 0.2))];
    const where: Vec2 | undefined = on === undefined ? undefined : rising(start) && !green ? [0.002, on[1] + 0.5] : on;
    out.push({ points, color: LOOK.soft, width: rising(start) ? 2.5 : 1.5, dash: !rising(start), label: name, ...(where === undefined ? {} : { labelAt: where }) });
    start = i;
  }
  return out;
}

const VERDICT = {
  reversible: "This lake has one resting place for each loading: cut the loading and it follows.",
  hysteretic: "Over a range of loadings this lake has two resting places; which one it is in depends on its past.",
  irreversible: "Once this lake has tipped, no cut in loading brings it back: the mud alone keeps it green.",
} as const;

export function draw(d: DrawTools<typeof accepts>, m: Model, raw: ParamValues<typeof accepts.params>) {
  // The loading is the model's to move, so the parameters are read through the kit.
  const p = simParams(m, raw);
  const x = m.world.stocks.water;
  const f = folds(p);
  const edges = f.tip === undefined ? "" : ` It tips when more than ${fmt(f.tip.a, 0.001)} washes in${f.back !== undefined && f.back.a > 0 ? `, and clears only below ${fmt(f.back.a, 0.001)}.` : "."}`;
  const sweeping = m.world.sweep !== 0;
  d.cursor(simCursor(m) ?? "default");
  return [
    d.background(PAPER),
    headline(d, LAKE, { ...LEFT, y: 14 }),
    d.group({ translate: [0, PICTURE_Y] }, lake(d, m, p)),
    d.use(d.symbol({ key: "first", deps: [sweeping] }, () => hint(d, { x: 24, y: 362 }, sweeping ? "Drag this to take over: tip the lake, then try to bring it back." : "Drag this: tip the lake, then try to bring it back.")), 0, 0),
    paramStrip(d, PARAMS, p, LOADING, m),
    paramStrip(d, PARAMS, p, LOSS),
    paramStrip(d, PARAMS, p, STEEP),
    simControls(d, LAKE, m, p, { ...LEFT, y: CONTROLS_Y, card: { x: 725, y: 12, maxWidth: 440 }, actions: { label: "Try", items: [
      { key: "sweep", label: "let the loading rise and fall by itself", pressed: sweeping },
      { key: "storm", label: "send a storm" },
    ] } }),
    d.use(d.symbol({ key: "scaled" }, () => d.text("Amounts and rates are scaled, not in grams or years (see “What this assumes”). A storm stirs in 0.4 at once.", { ...LEFT, y: CONTROLS_Y + 3 * CONTROL_ROW + 4, h: 30 }, { fontSize: 11, fontFamily: LOOK.font, fontStyle: "italic", fill: LOOK.soft, lineHeight: 1.3 })), 0, 0),
    readouts(d, { ...RIGHT, y: 14 }, [
      { label: "the lake is", value: x >= TURBID ? "green" : "clear", color: x >= TURBID ? GREEN : RUN },
      { label: "phosphorus in the water", value: fmt(x, 0.01) },
      { label: `washed in${sweeping ? (m.world.sweep > 0 ? ", rising" : ", falling") : ""}`, value: fmt(p.loading, 0.001) },
    ]),
    phasePlot(d, { ...RIGHT, y: 84, h: 262 }, {
      title: "Where the lake can rest, and the path it has taken", look: LOOK, color: RUN,
      x: [0, 0.2], y: [0, X_TOP], xName: "phosphorus washed in", yName: "phosphorus in the water",
      curves: () => restCurves(p), curvesDeps: [p.loss, p.steep], trail: trail(m.series, "loading", "water"), now: [p.loading, x],
    }),
    d.use(d.symbol({ key: "verdict", deps: [p.loss, p.steep] }, () => d.text(`${VERDICT[regime(p)]}${edges}`, { ...RIGHT, y: 352, h: 56 }, { fontSize: 13, fontFamily: LOOK.font, fill: LOOK.ink, lineHeight: 1.35 })), 0, 0),
    timePlot(d, { ...RIGHT, y: 420, h: 216 }, LAKE, m.series, [{ key: "water", color: RUN, label: "in the water" }], { title: "Phosphorus in the water, over time", y: [0, X_TOP], window: 120, look: LOOK, labelRoom: 100 }),
  ];
}
