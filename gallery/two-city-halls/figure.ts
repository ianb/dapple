// Same demand, two city halls. Two cities get the same outside world: the same jobs boom, the same jump in loan
// rates, the same recession, from one seed. They differ only in how city hall handles a proposal to build. Each
// proposal is a small building-in-waiting that moves through the stages of approval at speeds taken from a measured
// comparison of Texas and California (RAND, 2025). When it reaches its permit the developer does one sum again, rent
// against cost; if rents or rates have moved so that it no longer pays, the proposal is dropped. The sum is always on
// screen between the cities, and pressing any proposal shows its own. The mayor places nothing: the reader can only
// change a rule, one at a time, and watch the same 25 years again.
// Second pass: each city also keeps a second trace beside its rent, the bill its growth leaves to other taxpayers;
// some proposals are drawn in a flood plain, and a flood the reader places shows which were built there; and the
// reader sets four weights and one belief, by which each city is marked. No city is marked until a weight is set.
// One color, a blue, is kept for what takes a press or a drag: the proposals, the rule switches, the four grips
// on the world strip, and the "back" button. The run controls are real buttons and the five sliders real sliders.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, ParamValues, UpdateTools, Vec2, Voice, Wake } from "@ianb/dapple";
import {
  BOOM_TO, CAREFUL, type CityRun, expectedWait, FLOOD_DAMAGE, HOMES_AT_START, luck, makeWorld, MONTHS, pencil, placeOf, type Project,
  QUICK, RENT_AT_BALANCE, type RuleKey, RULES, type RuleSet, runCity, SPIKE_HOLD, SPIKE_RISE, SPREAD, STAGE, STREET_FEET, type Sum, waitRisk,
  type World,
} from "./sim-tea.js";

export const size = { width: 960, height: 670 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["drag", "hover"],
  html: ["press"],
  // The reader's own values and one belief. They sit over the canvas as sliders; none has a right answer. The
  // weights start at 0, so no city is marked until the reader has said what counts.
  params: {
    wRent: { type: "number", min: 0, max: 4, step: 1, default: 0, notify: true, panel: false, label: "Weight: cheap rent" },
    wPaid: { type: "number", min: 0, max: 4, step: 1, default: 0, notify: true, panel: false, label: "Weight: growth pays its own way" },
    wSay: { type: "number", min: 0, max: 4, step: 1, default: 0, notify: true, panel: false, label: "Weight: neighbors have a say" },
    wHarm: { type: "number", min: 0, max: 4, step: 1, default: 0, notify: true, panel: false, label: "Weight: harms avoided" },
    catches: { type: "number", min: 0, max: 100, step: 5, default: 50, notify: true, panel: false, label: "How often a hearing catches a flood-plain proposal (%)" },
  },
} as const satisfies AcceptsDecl;
type Params = ParamValues<typeof accepts.params>;

const PAPER = "#f6f2e9";
const INK = "#25232b";
const SOFT = "#7d786c";
const RULE = "#d8d1c0";
const FAINT = "#e9e3d5";
/** Kept for what takes a press or a drag. */
const TOUCH = "#2a6db5";
const TOUCH_PALE = "#dbe7f5";
/** For the title of something that is not there yet. */
const QUIET = "#b3ad9f";
const CITY = ["#b5562f", "#3f7a5e"] as const;
const NAMES = ["Alder", "Birch"] as const;
const BAD = "#a3392b";
const LOAN = "#8a6a2f";
const STREET_INK = "#5b574f";
const SERIF = "Georgia, serif";

const STRIP = { x: 150, w: 740, jobsTop: 70, jobsBottom: 102, rateTop: 106, rateBottom: 128, axis: 139 };
const PANEL_X = [16, 614] as const;
const PANEL_W = 330;
const SKY = { event: 179, ground: 273 };
const ROAD = { y: 278, w: 190 };
const LANES = { names: 287, top: 311, bottom: 386, w: 55, pitch: 13, rows: 6 };
const DROPPED_Y = 402;
/** Two charts side by side under each city, the same size: rent on the left, the bill on the right. */
const CHART = { head: 413, top: 433, bottom: 467, w: 150, x: [0, 180], lo: 1300 } as const;
const SUM = { x: 356, w: 248, a: 544, b: 604, top: 220, pitch: 15 };
const VALUES = { title: 450, top: 470, pitch: 30, slider: 476, sliderW: 92 };
const BOOK = { top: 494, pitch: 19, label: 96, seg: 115, h: 16 };
const SCORE_Y = 611;
const NOTE_Y = 629;
/** Ticks for one month at 1×: 25 years in two and a half minutes. */
const TICKS_A_MONTH = 30;
const BOOM_MAX = 0.6;
/** The height of the flood's grip, between the jobs chart and the loan chart. */
const STORM_Y = 104;
const JOBS_LO = 22000;
const JOBS_HI = 50000;

type Drag = "none" | "time" | "boom" | "spike" | "storm";
/** One finished project in the skyline: a block of floors `h` tall, resting `y` above the ground on its plot. */
interface Lot { readonly x: number; readonly w: number; readonly y: number; readonly h: number; readonly tone: number; readonly wet: boolean }
interface Picked { readonly city: number; readonly serial: number }
interface Chime { readonly month: number; readonly a: number; readonly b: number }

interface Model {
  readonly seed: number;
  /** The extra share of jobs the boom brings, and the year the loan rate starts to climb. */
  readonly boom: number;
  readonly spikeYear: number;
  /** The year the flood comes, and the reader's belief (0 to 1) about how often a hearing catches a flood-plain proposal. */
  readonly stormYear: number;
  readonly catches: number;
  readonly world: World;
  readonly rules: readonly [RuleSet, RuleSet];
  readonly runs: readonly [CityRun, CityRun];
  /** Where each built project stands in its skyline, by serial. */
  readonly lots: readonly [readonly (Lot | null)[], readonly (Lot | null)[]];
  /** Rent by month in the run before the last change, to compare against. */
  readonly ghost: readonly [readonly number[] | null, readonly number[] | null];
  /** The street bill by month in that run. */
  readonly ghostBill: readonly [readonly number[] | null, readonly number[] | null];
  /** Counts the runs, so a symbol or a sound of one run is not taken for another's. */
  readonly run: number;
  readonly month: number;
  readonly playing: boolean;
  readonly speed: number;
  readonly started: boolean;
  readonly sound: boolean;
  readonly drag: Drag;
  /** The name of the touchable thing under the pointer, or "". */
  readonly over: string;
  readonly picked: Picked | null;
  /** The rule last changed, whose note shows when no rule is under the pointer. */
  readonly noted: RuleKey | null;
  readonly used: { readonly time: boolean; readonly boom: boolean; readonly spike: boolean; readonly storm: boolean };
  /** The reader's weights, 0 to 4, in the order of WEIGHTS. */
  readonly weights: readonly number[];
  readonly chime: Chime | null;
  /** The tick of the last chime: at high speed not every month sounds. */
  readonly chimedAt: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const SLOTS = 42;
/** The skyline's building plots, left to right: [x, width] of each, uneven so the row does not read as a chart. */
const PLOTS: readonly Vec2[] = (() => {
  const widths = Array.from({ length: SLOTS }, (_, i) => 5 + luck(5, 9, i) * 5);
  const scale = (PANEL_W - 10) / widths.reduce((sum, w) => sum + w, 0);
  let x = 5;
  return widths.map((w): Vec2 => { const plot: Vec2 = [x, w * scale - 1]; x += w * scale; return plot; });
})();
const PX_A_HOME = 0.09;
const TALLEST = 80;

/** Where each finished building goes: on top of what its plot already holds. Proposal n aims at the same plot in
 *  both cities, nearer the middle more often; a plot that is full sends it one plot outward. */
function skyline(run: DeepReadonly<CityRun>, seed: number): (Lot | null)[] {
  const lots: (Lot | null)[] = run.projects.map(() => null);
  const height = Array.from({ length: SLOTS }, () => 0);
  const built = run.projects.filter((p) => p.fate === "built").toSorted((p, q) => p.doneAt - q.doneAt || p.serial - q.serial);
  for (const p of built) {
    const h = p.homes * PX_A_HOME;
    // A building inside the city aims near the middle; one at the edge aims at either end.
    const [u1, u2] = [luck(seed, 21, p.serial), luck(seed, 22, p.serial)];
    const aim = p.edge ? (u1 < 0.5 ? u2 * 0.3 : 1 - u2 * 0.3) : 0.2 + ((u1 + u2) / 2) * 0.6;
    let slot = clamp(Math.floor(aim * SLOTS), 0, SLOTS - 1);
    const outward = slot < SLOTS / 2 ? -1 : 1;
    while ((height[slot] ?? 0) + h > TALLEST && slot + outward >= 0 && slot + outward < SLOTS) slot += outward;
    const [x, w] = PLOTS[slot] ?? [0, 5];
    lots[p.serial] = { x, w, y: height[slot] ?? 0, h, tone: luck(seed, 23, slot), wet: p.flaw && !p.caught && p.doneAt <= run.stormAt };
    height[slot] = (height[slot] ?? 0) + h;
  }
  return lots;
}

/** What a run is computed from. */
interface Setup {
  readonly seed: number; readonly boom: number; readonly spikeYear: number; readonly stormYear: number; readonly catches: number;
  readonly rules: readonly [RuleSet, RuleSet];
}
const setupOf = (m: Setup): Setup => ({ seed: m.seed, boom: m.boom, spikeYear: m.spikeYear, stormYear: m.stormYear, catches: m.catches, rules: m.rules });

function build(s: Setup): Setup & Pick<Model, "world" | "runs" | "lots"> {
  const world = makeWorld(s.seed, s.boom, s.spikeYear, s.stormYear);
  const runs = [runCity(world, s.rules[0], s.catches), runCity(world, s.rules[1], s.catches)] as const;
  return { ...s, world, runs, lots: [skyline(runs[0], s.seed), skyline(runs[1], s.seed)] };
}

const WEIGHTS = ["wRent", "wPaid", "wSay", "wHarm"] as const;
const weightsOf = (p: Params): number[] => WEIGHTS.map((name) => p[name]);

export function init(u: UpdateTools<typeof accepts>): Model {
  return {
    ...build({ seed: Math.floor(u.random() * 1e6), boom: 0.3, spikeYear: 8, stormYear: 19, catches: u.params.catches / 100, rules: [QUICK, CAREFUL] }),
    ghost: [null, null], ghostBill: [null, null], run: 0, month: 0, playing: false, speed: 1, started: false, sound: true,
    drag: "none", over: "", picked: null, noted: null, used: { time: false, boom: false, spike: false, storm: false }, chime: null, chimedAt: -100,
    weights: weightsOf(u.params),
  };
}

/** The same world again with new rules or a new world: the old rents stay as a ghost. */
function again(m: Model, next: ReturnType<typeof build>, rewind: boolean): Model {
  return {
    ...m, ...next, ghost: [m.runs[0].rent, m.runs[1].rent], ghostBill: [m.runs[0].unpaid, m.runs[1].unpaid], run: m.run + 1, picked: null, chime: null,
    month: rewind ? 0 : m.month, playing: rewind ? true : m.playing, started: rewind ? true : m.started,
  };
}

const RULE_KEYS: readonly string[] = RULES;
const isRule = (key: string): key is RuleKey => RULE_KEYS.includes(key);

function setRule(m: Model, city: number, key: RuleKey, careful: boolean): Model {
  const mine = { ...(city === 0 ? m.rules[0] : m.rules[1]), [key]: careful };
  const rules = city === 0 ? [mine, m.rules[1]] as const : [m.rules[0], mine] as const;
  return { ...again(m, build({ ...setupOf(m), rules }), true), noted: key };
}

const monthAt = (x: number): number => clamp(((x - STRIP.x) / STRIP.w) * MONTHS, 0, MONTHS);
const xAt = (month: number): number => STRIP.x + (month / MONTHS) * STRIP.w;
const jobsY = (jobs: number): number => STRIP.jobsBottom - ((jobs - JOBS_LO) / (JOBS_HI - JOBS_LO)) * (STRIP.jobsBottom - STRIP.jobsTop);
const rateY = (rate: number): number => STRIP.rateBottom - ((rate - 3) / 5) * (STRIP.rateBottom - STRIP.rateTop);
const spikeMid = (spikeYear: number): number => spikeYear * 12 + SPIKE_RISE + SPIKE_HOLD / 2;

function dragTo(m: Model, x: number, y: number): Model {
  if (m.drag === "time") return { ...m, month: monthAt(x), chime: null };
  if (m.drag === "boom") {
    // The grip sits on the jobs line where the boom ends: read the boom back from its height.
    const jobs = JOBS_LO + ((STRIP.jobsBottom - y) / (STRIP.jobsBottom - STRIP.jobsTop)) * (JOBS_HI - JOBS_LO);
    const boom = clamp(Math.round((jobs / (HOMES_AT_START * 1.2 * 1.008 ** (BOOM_TO / 12)) - 1) * 50) / 50, 0, BOOM_MAX);
    return boom === m.boom ? m : { ...m, ...build({ ...setupOf(m), boom }), run: m.run + 1, picked: null, chime: null };
  }
  if (m.drag === "storm") {
    const stormYear = clamp(Math.round(monthAt(x) / 6) / 2, 1, 24);
    return stormYear === m.stormYear ? m : { ...m, ...build({ ...setupOf(m), stormYear }), run: m.run + 1, picked: null, chime: null };
  }
  const spikeYear = clamp(Math.round(((monthAt(x) - SPIKE_RISE - SPIKE_HOLD / 2) / 12) * 4) / 4, 1, 21);
  return spikeYear === m.spikeYear ? m : { ...m, ...build({ ...setupOf(m), spikeYear }), run: m.run + 1, picked: null, chime: null };
}

const TOUCHABLE = ["tok-", "rule-", "h-", "axis", "back"];
const touchable = (targets: readonly string[]): string => targets.find((t) => TOUCHABLE.some((s) => t.startsWith(s))) ?? "";

function press(m: Model, name: string, x: number, u: UpdateTools<typeof accepts>): Model {
  const [kind, a, b, c] = name.split("-");
  if (kind === "tok") {
    u.handled("see-sum");
    return { ...m, picked: { city: Number(a), serial: Number(b) } };
  }
  if (kind === "rule" && b !== undefined && isRule(b)) {
    const city = Number(a);
    const careful = c === "1";
    if ((city === 0 ? m.rules[0] : m.rules[1])[b] === careful) { u.handled("read-rule"); return { ...m, noted: b }; }
    u.handled("change-rule");
    return setRule(m, city, b, careful);
  }
  if (name === "h-boom" || name === "h-spike" || name === "h-storm") {
    u.handled("grab-world");
    const drag = name === "h-boom" ? "boom" : name === "h-spike" ? "spike" : "storm";
    return { ...m, drag, run: m.run + 1, ghost: [m.runs[0].rent, m.runs[1].rent], ghostBill: [m.runs[0].unpaid, m.runs[1].unpaid], used: { ...m.used, [drag]: true } };
  }
  if (name === "h-time" || name === "axis") {
    u.handled("scrub");
    return { ...m, drag: "time", playing: false, started: true, month: monthAt(x), chime: null, used: { ...m.used, time: true } };
  }
  if (name === "back") { u.handled("back-to-today"); return { ...m, picked: null }; }
  return m.picked === null ? m : { ...m, picked: null };
}

function pressButton(m: Model, key: string, u: UpdateTools<typeof accepts>): Model {
  u.handled(key);
  switch (key) {
    case "run":
      if (m.playing) return { ...m, playing: false };
      return { ...m, playing: true, started: true, month: m.month >= MONTHS ? 0 : m.month };
    case "step": return { ...m, playing: false, started: true, month: Math.min(MONTHS, Math.floor(m.month + 1e-6) + 1), chime: null };
    case "over": return { ...m, playing: false, month: 0, picked: null, chime: null };
    case "s1": return { ...m, speed: 1 };
    case "s4": return { ...m, speed: 4 };
    case "s16": return { ...m, speed: 16 };
    case "sound": return { ...m, sound: !m.sound };
    case "world": return { ...again(m, build({ ...setupOf(m), seed: Math.floor(u.random() * 1e6) }), true), ghost: [null, null], ghostBill: [null, null] };
    case "rules": return { ...again(m, build({ ...setupOf(m), rules: [QUICK, CAREFUL] }), true), noted: null };
    default: return m;
  }
}

const opened = (run: DeepReadonly<CityRun>, after: number, upTo: number): number =>
  run.projects.filter((p) => p.fate === "built" && p.doneAt > after && p.doneAt <= upTo).length;

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick": {
      if (!m.playing) return m;
      const month = Math.min(MONTHS, m.month + m.speed / TICKS_A_MONTH);
      const [from, to] = [Math.floor(m.month), Math.floor(month)];
      const [a, b] = to > from ? [opened(m.runs[0], from, to), opened(m.runs[1], from, to)] : [0, 0];
      const ring = a + b > 0 && msg.tick - m.chimedAt >= 8;
      return { ...m, month, playing: month < MONTHS, chime: ring ? { month: to, a, b } : m.chime, chimedAt: ring ? msg.tick : m.chimedAt };
    }
    case "html": return pressButton(m, msg.key, u);
    case "param": {
      u.handled(msg.name);
      // A weight changes only the score; the belief about hearings changes what a hall with hearings builds, so the
      // years are worked out again. The playhead stays where it is.
      if (msg.name !== "catches") return { ...m, weights: weightsOf(u.params) };
      return { ...m, ...build({ ...setupOf(m), catches: u.params.catches / 100 }), run: m.run + 1, picked: null, chime: null };
    }
    case "pointer": {
      if (msg.phase === "leave") return m.over === "" ? m : { ...m, over: "" };
      if (msg.phase === "up") { u.handled("let-go"); return m.drag === "none" ? m : { ...m, drag: "none" }; }
      if (msg.phase === "move") {
        if (m.drag !== "none") return dragTo(m, msg.x, msg.y);
        const over = touchable(msg.targets);
        return over === m.over ? m : { ...m, over };
      }
      return press(m, touchable(msg.targets), msg.x, u);
    }
  }
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.playing ? "next" : "never";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  if (!m.sound || m.chime === null) return [];
  const { month, a, b } = m.chime;
  const out: Voice[] = [];
  // Alder's finished buildings tick high, Birch's low.
  if (a > 0) out.push({ id: `a-${m.run}-${month}`, at: "now", kind: "sample", name: "tick", variant: month, rate: 1.15, gain: 0.22 });
  if (b > 0) out.push({ id: `b-${m.run}-${month}`, at: "now", kind: "sample", name: "tick", variant: month + 1, rate: 0.8, gain: 0.22 });
  return out;
}

const at = (xs: readonly number[], month: number): number => xs[clamp(Math.floor(month), 0, MONTHS)] ?? 0;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const when = (month: number): string => `${(MONTH_NAMES[Math.floor(month) % 12] ?? "").slice(0, 3)} year ${Math.floor(month / 12)}`;

function tally(run: DeepReadonly<CityRun>, month: number) {
  const whole = clamp(Math.floor(month), 0, MONTHS);
  const permitted = at(run.permitted, month);
  const [wet, moved, fees] = [at(run.wetHomes, month), at(run.moved, month), at(run.fees, month)];
  // What the new streets and mains have cost so far, if money is put by to rebuild them on time.
  const cost = at(run.streetBill, month);
  return {
    rent: Math.round(at(run.rent, month)), homes: at(run.homes, month), short: Math.round(at(run.short, month)),
    proposed: run.projects.filter((p) => p.applied <= month).length,
    dropped: run.projects.filter((p) => p.fate === "dropped" && p.permitAt <= month).length,
    meanRent: run.rent.slice(0, whole + 1).reduce((sum, r) => sum + r, 0) / (whole + 1),
    housedShare: housed(run, whole),
    unpaid: at(run.unpaid, month), fees, paidShare: cost > 0 ? Math.min(1, fees / cost) : null,
    heardShare: permitted > 0 ? at(run.heard, month) / permitted : null,
    wet, moved, keptOut: wet + moved > 0 ? moved / (wet + moved) : null,
    miles: (at(run.edgeHomes, month) * STREET_FEET) / 5280,
    flooded: month >= run.stormAt ? run.flooded : null,
  };
}
type Tally = ReturnType<typeof tally>;

/** Of the households the jobs have added, month by month so far, the share that had a home to move into. Rent in
 *  this model follows from nothing else. */
function housed(run: DeepReadonly<CityRun>, upTo: number): number | null {
  let [came, shut] = [0, 0];
  for (let t = 0; t <= upTo; t++) { came += run.newcomers[t] ?? 0; shut += Math.min(run.short[t] ?? 0, run.newcomers[t] ?? 0); }
  return came > 0 ? 1 - shut / came : null;
}

/** Each of the four things a reader may care about, as a mark from 0 to 10; null while there is nothing to mark.
 *  All four are plain shares of the city's growth, so none has a scale somebody had to choose. */
function marks(t: Tally): (number | null)[] {
  const share = (v: number | null): number | null => (v === null ? null : v * 10);
  return [share(t.housedShare), share(t.paidShare), share(t.heardShare), share(t.keptOut)];
}

/** The four marks averaged by the reader's weights; null when every weight that could count is 0. */
function score(t: Tally, weights: readonly number[]): number | null {
  let [total, weight] = [0, 0];
  for (const [i, mark] of marks(t).entries()) {
    if (mark === null) continue;
    total += mark * (weights[i] ?? 0);
    weight += weights[i] ?? 0;
  }
  return weight > 0 ? total / weight : null;
}

export function summary(m: DeepReadonly<Model>) {
  const city = (i: number) => {
    const run = m.runs[i] ?? m.runs[0];
    const t = tally(run, m.month);
    return { rules: run.rules, ...t, scoreOutOfTen: score(t, m.weights) };
  };
  return {
    seed: m.seed, date: when(m.month), boomPercent: Math.round(m.boom * 100), ratesClimbInYear: m.spikeYear, floodInYear: m.stormYear,
    hearingCatchesPercent: Math.round(m.catches * 100),
    weights: { cheapRent: m.weights[0], growthPaysItsWay: m.weights[1], neighborsHaveASay: m.weights[2], harmsAvoided: m.weights[3] },
    alder: city(0), birch: city(1),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing

const money = (v: number): string => {
  const whole = Math.round(v).toString();
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
};
const count = (v: number): string => money(v).slice(1);
const millions = (v: number): string => (v < 1e6 ? money(v) : `$${(v / 1e6).toFixed(v < 1e7 ? 1 : 0)} million`);
const small = { fontSize: 11, fontFamily: SERIF, fill: SOFT } as const;
const note = { ...small, fontStyle: "italic" } as const;

/** The outside world: jobs above, the loan rate below, 25 years across. It does not change with the playhead. */
function strip(d: DrawTools, w: DeepReadonly<World>): Drawing {
  const jobs = w.jobs.map((j, t): Vec2 => [xAt(t), jobsY(j)]);
  const rate = w.rate.map((r, t): Vec2 => [xAt(t), rateY(r)]);
  const [r0, r1] = w.recession;
  return [
    d.rect(xAt(r0), STRIP.jobsTop - 8, xAt(r1) - xAt(r0), STRIP.rateBottom - STRIP.jobsTop + 12, { fill: FAINT }),
    d.text("recession", { x: (xAt(r0) + xAt(r1)) / 2, y: STRIP.jobsTop - 7 }, { ...note, fontSize: 10, align: "center" }),
    d.line(STRIP.x, STRIP.rateBottom + 4, STRIP.x + STRIP.w, STRIP.rateBottom + 4, { stroke: RULE, strokeWidth: 1 }),
    d.polyline(jobs, { stroke: INK, strokeWidth: 1.6 }),
    d.polyline(rate, { stroke: LOAN, strokeWidth: 1.6 }),
    [0, 5, 10, 15, 20, 25].map((year) => [
      d.line(xAt(year * 12), STRIP.axis - 4, xAt(year * 12), STRIP.axis + 4, { stroke: SOFT, strokeWidth: 1 }),
      d.text(year === 0 ? "year 0" : `${year}`, { x: xAt(year * 12), y: STRIP.axis + 8 }, { ...small, fontSize: 10, align: "center" }),
    ]),
  ];
}

/** A round grip with three short lines in it, the same for all three things that drag. */
function grip(d: DrawTools, x: number, y: number, name: string, hot: boolean, upDown: boolean): Drawing {
  return d.group({ translate: [x, y], name, hitPad: 10 }, [
    d.circle(0, 0, hot ? 8.5 : 7, { fill: hot ? TOUCH : PAPER, stroke: TOUCH, strokeWidth: 2 }),
    [-2.5, 0, 2.5].map((o) => upDown
      ? d.line(-3, o, 3, o, { stroke: hot ? PAPER : TOUCH, strokeWidth: 1 })
      : d.line(o, -3, o, 3, { stroke: hot ? PAPER : TOUCH, strokeWidth: 1 })),
  ]);
}

function worldLayer(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const world = d.symbol({ key: "world", deps: [m.seed, m.boom, m.spikeYear] }, () => strip(d, m.world));
  const now = xAt(m.month);
  const boomAt: Vec2 = [xAt(BOOM_TO), jobsY(m.world.jobs[BOOM_TO] ?? 0)];
  const mid = spikeMid(m.spikeYear);
  const spikeAt: Vec2 = [xAt(mid), rateY(m.world.rate[Math.round(mid)] ?? 5)];
  const hot = (name: string, drag: Drag): boolean => m.over === name || m.drag === drag;
  const stormX = xAt(m.world.storm);
  return [
    d.text(`Year ${Math.floor(m.month / 12)}`, { x: 18, y: 66 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text(MONTH_NAMES[Math.floor(m.month) % 12] ?? "", { x: 19, y: 97 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    d.use(world, 0, 0),
    // What has not happened yet is veiled.
    d.rect(now, STRIP.jobsTop - 9, STRIP.x + STRIP.w - now + 1, STRIP.rateBottom - STRIP.jobsTop + 12, { fill: PAPER, opacity: 0.55 }),
    d.text(`${count(at(m.world.jobs, m.month))} jobs`, { x: STRIP.x + STRIP.w + 8, y: jobsY(at(m.world.jobs, MONTHS)) - 7 }, { ...small, fill: INK }),
    d.text(`loans ${at(m.world.rate, m.month).toFixed(1)}%`, { x: STRIP.x + STRIP.w + 8, y: STRIP.rateTop + 5 }, { ...small, fill: LOAN }),
    // The time slider: a track, a line up through the strip, and a grip.
    d.line(STRIP.x, STRIP.axis, STRIP.x + STRIP.w, STRIP.axis, { stroke: TOUCH, strokeWidth: m.over === "axis" ? 4 : 2.5, name: "axis", hitPad: 7 }),
    d.line(now, STRIP.jobsTop - 9, now, STRIP.axis, { stroke: TOUCH, strokeWidth: 1.2 }),
    grip(d, now, STRIP.axis, "h-time", hot("h-time", "time"), false),
    !m.used.time && d.text("drag: change the date", { x: STRIP.x + 28, y: STRIP.axis + 7 }, { ...note, fill: TOUCH }),
    // The three grips that change the world wait for the first run, so the opening has less to take in.
    m.started && [
    grip(d, boomAt[0], boomAt[1], "h-boom", hot("h-boom", "boom"), true),
    m.used.boom
      ? d.text(`boom +${Math.round(m.boom * 100)}%`, { x: boomAt[0] + 12, y: boomAt[1] - 14 }, { ...small, fill: INK, halo: PAPER })
      : d.text("drag: size of the jobs boom", { x: boomAt[0] + 12, y: boomAt[1] - 16 }, { ...note, fill: TOUCH, halo: PAPER }),
    grip(d, spikeAt[0], spikeAt[1], "h-spike", hot("h-spike", "spike"), false),
    !m.used.spike && d.text("drag: when loan rates jump", { x: spikeAt[0] - 13, y: spikeAt[1] - 8 }, { ...note, fill: TOUCH, halo: PAPER, align: "right" }),
    // The flood: a dashed line through both charts, with its grip between them. It starts under the word "recession".
    d.line(stormX, STRIP.jobsTop + 6, stormX, STRIP.rateBottom + 4, { stroke: TOUCH, strokeWidth: 1.2, strokeDasharray: [3, 3] }),
    grip(d, stormX, STORM_Y, "h-storm", hot("h-storm", "storm"), false),
    m.used.storm
      ? d.text(`flood, year ${m.stormYear}`, { x: stormX + 12, y: STORM_Y - 6 }, { ...small, fill: INK, halo: PAPER })
      : d.text("drag: the year of the flood", { x: stormX - 13, y: STORM_Y - 6 }, { ...note, fill: TOUCH, halo: PAPER, align: "right" }),
    ],
  ];
}

const tone = (city: number, t: number): string => `color-mix(in oklch, ${CITY[city] ?? INK} ${Math.round(62 + t * 38)}%, ${PAPER})`;

/** The city as it stood before the run: low and the same for both. */
function oldTown(d: DrawTools): Drawing {
  return Array.from({ length: 46 }, (_, i) => {
    const w = 6 + luck(5, 1, i) * 6;
    const h = 5 + luck(5, 2, i) * 9 + (Math.abs(i - 23) < 6 ? 5 : 0);
    return d.rect(4 + i * 7 + luck(5, 3, i) * 2, -h, w, h, { fill: i % 3 === 0 ? "#cfc7b4" : "#dad3c2" });
  });
}

function building(d: DrawTools, city: number, lot: DeepReadonly<Lot>, grown: number, flooded = false): Drawing {
  const top = lot.y + lot.h * grown;
  return [
    // After the flood, a building that stood in the flood plain keeps a dark red foot.
    d.rect(lot.x, -top, lot.w, lot.h * grown, { fill: tone(city, lot.tone) }),
    d.line(lot.x, -top, lot.x + lot.w, -top, { stroke: PAPER, strokeWidth: 0.6, opacity: 0.7 }),
    flooded && lot.wet && d.rect(lot.x - 0.5, -lot.y - 4, lot.w + 1, 4, { fill: BAD }),
  ];
}

/** Months a new building takes to rise into the skyline. */
const RISE = 5;

function skylineLayer(d: DrawTools, m: DeepReadonly<Model>, city: number): Drawing {
  const run = m.runs[city] ?? m.runs[0];
  const lots = m.lots[city] ?? m.lots[0];
  const done = run.projects.filter((p) => p.fate === "built" && p.doneAt <= m.month).toSorted((p, q) => p.doneAt - q.doneAt || p.serial - q.serial);
  const settled = done.filter((p) => m.month - p.doneAt >= RISE);
  const rising = done.filter((p) => m.month - p.doneAt < RISE);
  const town = d.symbol({ key: "old-town" }, () => oldTown(d));
  const after = m.month >= run.stormAt;
  const stood = d.symbol({ key: `settled-${city}`, deps: [m.run, settled.length, after] }, () => [
    d.rect(0, -1, 1, 1, { fill: PAPER }),
    settled.map((p) => { const lot = lots[p.serial]; return lot ? building(d, city, lot, 1, after) : null; }),
  ]);
  const x = PANEL_X[city] ?? 0;
  const t = tally(run, m.month);
  // The new street: a strip that lengthens as homes open at the edge, 20 miles to its full width.
  const road = Math.min(ROAD.w, (t.miles / 20) * ROAD.w);
  return [
    t.flooded === null
      ? d.text(`${count(t.wet)} homes now stand in the flood plain`, { x, y: SKY.event }, small)
      : d.text(`Flood, year ${m.stormYear}: ${count(t.flooded)} homes under water, ${millions(t.flooded * FLOOD_DAMAGE)} of damage`, { x, y: SKY.event }, { ...small, fill: BAD }),
    d.group({ translate: [x, SKY.ground] }, [
      d.use(stood, 0, 0),
      rising.map((p) => { const lot = lots[p.serial]; return lot ? building(d, city, lot, d.ease("out", (m.month - p.doneAt) / RISE), after) : null; }),
      d.use(town, 0, 0),
      d.line(0, 0, PANEL_W, 0, { stroke: INK, strokeWidth: 1.2 }),
    ]),
    d.line(x, ROAD.y, x + ROAD.w, ROAD.y, { stroke: FAINT, strokeWidth: 4 }),
    road > 0 && d.line(x, ROAD.y, x + road, ROAD.y, { stroke: STREET_INK, strokeWidth: 4 }),
    road > 4 && d.line(x + 2, ROAD.y, x + road - 1, ROAD.y, { stroke: PAPER, strokeWidth: 0.8, strokeDasharray: [3, 3] }),
    d.text(`${t.miles.toFixed(1)} miles of new street`, { x: x + PANEL_W, y: ROAD.y - 5 }, { ...small, fontSize: 10, align: "right" }),
  ];
}

const STAGE_NAMES = ["Apply", "Review", "Hearing", "Appeal", "Permit", "Build"];
function stageTimes(r: DeepReadonly<RuleSet>): string[] {
  return [
    `${STAGE.apply} mo`,
    r.clock ? `${STAGE.reviewLow}–${STAGE.reviewLow + STAGE.reviewSpan - 1} mo` : `${STAGE.reviewQuick} mo`,
    r.hearing ? `${STAGE.hearing} mo each` : "none",
    r.appeal ? `${STAGE.appeal} mo, 3 in 10` : "none",
    `${STAGE.permit} mo`,
    `${r.inspect ? STAGE.buildCareful : STAGE.buildQuick} mo`,
  ];
}

/** The six lanes of one hall, with how long each takes under its rules. */
function lanes(d: DrawTools, r: DeepReadonly<RuleSet>): Drawing {
  const times = stageTimes(r);
  return STAGE_NAMES.map((name, s) => {
    const off = times[s] === "none";
    return [
      s > 0 && d.line(s * LANES.w, LANES.top - 4, s * LANES.w, LANES.bottom + 2, { stroke: RULE, strokeWidth: 1 }),
      d.text(name, { x: s * LANES.w + LANES.w / 2, y: LANES.names }, { fontSize: 11, fontFamily: SERIF, fill: off ? RULE : INK, align: "center" }),
      d.text(times[s] ?? "", { x: s * LANES.w + LANES.w / 2, y: LANES.names + 13 }, { fontSize: 9.5, fontFamily: SERIF, fill: off ? RULE : STREET_INK, align: "center" }),
      off && d.line(s * LANES.w + 6, (LANES.top + LANES.bottom) / 2, (s + 1) * LANES.w - 6, (LANES.top + LANES.bottom) / 2, { stroke: RULE, strokeWidth: 1, strokeDasharray: [3, 3] }),
    ];
  });
}

const tokenHeight = (homes: number): number => 5 + homes / 17;

/** A proposal: a small building-in-waiting. Blue because it takes a press. */
function token(d: DrawTools, o: { x: number; y: number; h: number; name: string; hot: boolean; picked: boolean; fill: number; color: string; dropped: boolean }): Drawing {
  return d.group({ translate: [o.x, o.y], name: o.name, hitPad: 3 }, [
    d.rect(-4, -o.h, 8, o.h, { fill: o.dropped ? "#c9c2b2" : o.hot ? TOUCH_PALE : PAPER }),
    o.fill > 0 && d.rect(-4, -o.h * o.fill, 8, o.h * o.fill, { fill: o.color }),
    d.rect(-4, -o.h, 8, o.h, { stroke: TOUCH, strokeWidth: o.hot ? 2.4 : 1.3 }),
    o.dropped && d.line(-4, -o.h, 4, 0, { stroke: TOUCH, strokeWidth: 1 }),
    o.picked && d.circle(0, -o.h / 2, 11, { stroke: TOUCH, strokeWidth: 1.5 }),
  ]);
}

/** Where a proposal in the pipeline is drawn: it crosses the lanes it skips on its way into the next one. */
function tokenX(p: DeepReadonly<Project>, stage: number, part: number): number {
  const before = p.spans.findLastIndex((span, s) => s < stage && span > 0);
  const from = (before + 1) * LANES.w;
  return from + part * ((stage + 1) * LANES.w - from);
}

function pipeline(d: DrawTools, m: DeepReadonly<Model>, city: number): Drawing {
  const run = m.runs[city] ?? m.runs[0];
  const x0 = PANEL_X[city] ?? 0;
  const dropped = run.projects.filter((p) => p.fate === "dropped");
  const pitch = Math.min(9, (PANEL_W - 70) / Math.max(1, dropped.length));
  const [expectBefore, expectBuilding] = expectedWait(run.rules);
  const isPicked = (p: DeepReadonly<Project>): boolean => m.picked?.city === city && m.picked.serial === p.serial;
  const isHot = (p: DeepReadonly<Project>): boolean => m.over === `tok-${city}-${p.serial}` || isPicked(p);
  let moving = 0;
  const out: Drawing[] = run.projects.map((p) => {
    const place = placeOf(p, m.month);
    const name = `tok-${city}-${p.serial}`;
    const h = tokenHeight(p.homes);
    if (place.state === "in") {
      moving++;
      const y = LANES.top + 12 + (p.serial % LANES.rows) * LANES.pitch;
      return token(d, { x: x0 + tokenX(p, place.stage, place.part), y, h, name, hot: isHot(p), picked: isPicked(p), fill: place.stage === 5 ? place.part : 0, color: CITY[city] ?? INK, dropped: false });
    }
    if (place.state !== "dropped") return null;
    // A dropped proposal falls out of the permit lane to a row of its own, where it can still be pressed.
    const fall = d.ease("in-out", clamp(place.since / 3, 0, 1));
    const from: Vec2 = [x0 + 5 * LANES.w, LANES.top + 12 + (p.serial % LANES.rows) * LANES.pitch];
    const to: Vec2 = [x0 + 66 + dropped.indexOf(p) * pitch, DROPPED_Y + 4];
    return token(d, { x: from[0] + (to[0] - from[0]) * fall, y: from[1] + (to[1] - from[1]) * fall, h: h * (1 - 0.25 * fall), name, hot: isHot(p), picked: isPicked(p), fill: 0, color: INK, dropped: true });
  });
  const today = pencil(run.rules, { rent: at(run.rent, m.month), rate: at(m.world.rate, m.month), risk: waitRisk(expectBefore) }, expectBefore, expectBuilding);
  return [
    moving === 0 && !today.pays && d.text("No proposals: at today's rent and loan rate a new building does not pay here.", { x: x0 + 40, y: LANES.top + 22, w: PANEL_W - 80 }, { ...note, align: "center" }),
    d.text("dropped", { x: x0, y: DROPPED_Y - 6 }, small),
    d.text(`${dropped.filter((p) => p.permitAt <= m.month).length}`, { x: x0 + 46, y: DROPPED_Y - 6 }, { ...small, fill: INK }),
    out,
  ];
}

/** A top for a pair of charts, the same for the two cities: high enough for this run and the one before. */
function topOf(now: readonly (readonly number[])[], before: readonly (readonly number[] | null)[], step: number, least: number): number {
  const all = [...now, ...before.map((xs) => xs ?? [])];
  return Math.max(least, Math.ceil(Math.max(...all.map((xs) => Math.max(0, ...xs))) / step) * step);
}

interface Trace {
  readonly key: string; readonly slot: 0 | 1; readonly label: string; readonly reading: string;
  readonly values: readonly number[]; readonly ghost: readonly number[] | null; readonly lo: number; readonly hi: number;
  /** A level drawn across the chart, with its label; a thinner second line; ticks hung under the chart. */
  readonly level: number | null; readonly levelLabel: string;
  readonly thin: readonly number[] | null; readonly ticks: readonly number[];
}

/** One of a city's two charts: a line over 25 years up to today, and its reading now. Both are the same size. */
function trace(d: DrawTools, m: DeepReadonly<Model>, city: number, o: DeepReadonly<Trace>): Drawing {
  const whole = Math.floor(m.month);
  const color = CITY[city] ?? INK;
  const px = (t: number): number => (t / MONTHS) * CHART.w;
  const py = (v: number): number => CHART.bottom - ((clamp(v, o.lo, o.hi) - o.lo) / (o.hi - o.lo)) * (CHART.bottom - CHART.top);
  const [r0, r1] = m.world.recession;
  const art = d.symbol({ key: `${o.key}-${city}`, deps: [m.run, whole, o.ghost !== null, o.hi] }, () => [
    d.rect(px(r0), CHART.top - 2, px(Math.min(MONTHS, r1)) - px(r0), CHART.bottom - CHART.top + 2, { fill: FAINT }),
    d.line(0, CHART.bottom, CHART.w, CHART.bottom, { stroke: RULE, strokeWidth: 1 }),
    d.line(0, CHART.top - 2, 0, CHART.bottom, { stroke: RULE, strokeWidth: 1 }),
    o.level !== null && d.line(0, py(o.level), CHART.w, py(o.level), { stroke: RULE, strokeWidth: 1 }),
    d.text(o.levelLabel, { x: 3, y: o.level === null ? CHART.top - 3 : py(o.level) + 2 }, { ...small, fontSize: 9 }),
    o.ghost !== null && d.polyline(o.ghost.map((v, t): Vec2 => [px(t), py(v)]), { stroke: SOFT, strokeWidth: 1, strokeDasharray: [2, 3] }),
    o.thin !== null && whole > 0 && d.polyline(o.thin.slice(0, whole + 1).map((v, t): Vec2 => [px(t), py(v)]), { stroke: STREET_INK, strokeWidth: 1 }),
    whole > 0 && d.polyline(o.values.slice(0, whole + 1).map((v, t): Vec2 => [px(t), py(v)]), { stroke: color, strokeWidth: 2 }),
    o.ticks.filter((t) => t <= whole).map((t) => d.line(px(t), CHART.bottom + 1, px(t), CHART.bottom + 5, { stroke: BAD, strokeWidth: 1 })),
  ]);
  const x0 = (PANEL_X[city] ?? 0) + CHART.x[o.slot];
  const y = py(at(o.values, m.month));
  return [
    d.use(art, x0, 0),
    d.line(x0 + px(m.month), y - 4, x0 + px(m.month), y + 4, { stroke: color, strokeWidth: 2 }),
    d.text(o.label, { x: x0, y: CHART.head + 5 }, small),
    d.text(o.reading, { x: x0 + CHART.w, y: CHART.head }, { fontSize: 16, fontFamily: SERIF, fill: color, align: "right" }),
  ];
}

/** Rent on the left, the street bill on the right: the same size, the same years, the same weight of line. */
function charts(d: DrawTools, m: DeepReadonly<Model>, city: number): Drawing {
  const run = m.runs[city] ?? m.runs[0];
  const t = tally(run, m.month);
  const dropped = run.projects.filter((p) => p.fate === "dropped").map((p) => p.permitAt);
  return [
    trace(d, m, city, {
      key: "rent", slot: 0, label: "rent a month", reading: money(t.rent), values: run.rent, ghost: m.ghost[city] ?? null,
      lo: CHART.lo, hi: topOf([m.runs[0].rent, m.runs[1].rent], m.ghost, 500, 3000), level: RENT_AT_BALANCE, levelLabel: money(RENT_AT_BALANCE),
      thin: null, ticks: dropped,
    }),
    trace(d, m, city, {
      key: "bill", slot: 1, label: "street bill", reading: millions(t.unpaid), values: run.unpaid, ghost: m.ghostBill[city] ?? null,
      lo: 0, hi: topOf([m.runs[0].unpaid, m.runs[1].unpaid], m.ghostBill, 1e7, 3e7), level: null, levelLabel: "",
      thin: null, ticks: [],
    }),
  ];
}

function panel(d: DrawTools, m: DeepReadonly<Model>, city: number): Drawing {
  const run = m.runs[city] ?? m.runs[0];
  const x0 = PANEL_X[city] ?? 0;
  const t = tally(run, m.month);
  const laneArt = d.symbol({ key: `lanes-${city}`, deps: [run.rules] }, () => lanes(d, run.rules));
  const mine = score(t, m.weights);
  return [
    d.text(NAMES[city] ?? "", { x: x0, y: 156 }, { fontSize: 20, fontFamily: SERIF, fill: CITY[city] ?? INK }),
    d.text(t.short > 0 ? `${count(t.short)} households shut out` : "room for everyone", { x: x0 + 64, y: 164 }, small),
    d.text(`${count(t.homes)} homes`, { x: x0 + PANEL_W, y: 160 }, { fontSize: 13, fontFamily: SERIF, fill: INK, align: "right" }),
    skylineLayer(d, m, city),
    d.use(laneArt, x0, 0),
    pipeline(d, m, city),
    charts(d, m, city),
    // The one line that depends on the reader's weights.
    m.started && d.text(mine === null ? `Set a weight above to see how ${NAMES[city] ?? ""} does by it.` : `By your weights, ${NAMES[city] ?? ""} so far: ${mine.toFixed(1)} out of 10`, { x: x0, y: SCORE_Y }, { fontSize: 12.5, fontFamily: SERIF, fill: CITY[city] ?? INK }),
  ];
}

interface Row { readonly label: string; readonly a: string; readonly b: string; readonly bold?: boolean; readonly gap?: boolean; readonly verdict?: boolean }

function sumRows(a: DeepReadonly<Sum> | null, b: DeepReadonly<Sum> | null): Row[] {
  const cell = (f: (s: DeepReadonly<Sum>) => string): Pick<Row, "a" | "b"> => ({ a: a ? f(a) : "–", b: b ? f(b) : "–" });
  return [
    { label: "Rent a month", ...cell((s) => money(s.rent)) },
    { label: "Kept a year (65%)", ...cell((s) => money(s.income)), bold: true },
    { label: "Building and land", ...cell((s) => money(s.build)), gap: true },
    { label: "City fee", ...cell((s) => money(s.fee)) },
    { label: "Parking", ...cell((s) => money(s.parking)) },
    { label: "Months of waiting", ...cell((s) => `${Math.round(s.before + s.building)}`) },
    { label: "Loan rate", ...cell((s) => `${s.rate.toFixed(1)}%`) },
    { label: "Interest while waiting", ...cell((s) => money(s.waiting)) },
    { label: "Cost in all", ...cell((s) => money(s.cost)), bold: true },
    { label: "Return: kept ÷ cost", ...cell((s) => `${s.gain.toFixed(1)}%`), gap: true, bold: true },
    { label: "Extra for a doubtful permit", ...cell((s) => `+${s.risk.toFixed(1)}`) },
    { label: `Needed: loan + ${SPREAD} + extra`, ...cell((s) => `${s.needed.toFixed(1)}%`) },
    { label: "Does it pay?", ...cell((s) => (s.pays ? "yes" : "no")), bold: true, verdict: true },
  ];
}

function sumTable(d: DrawTools, heads: readonly [string, string], colors: readonly [string, string], a: DeepReadonly<Sum> | null, b: DeepReadonly<Sum> | null): Drawing {
  let y = SUM.top;
  const rows = sumRows(a, b).map((r) => {
    if (r.gap) y += 5;
    const style = { fontSize: 11, fontFamily: SERIF, fill: INK, fontWeight: r.bold ? "bold" : "normal" } as const;
    const out = [
      r.gap && d.line(SUM.x, y - 3, SUM.x + SUM.w, y - 3, { stroke: RULE, strokeWidth: 1 }),
      d.text(r.label, { x: SUM.x, y }, { ...style, fill: r.bold ? INK : SOFT }),
      d.text(r.a, { x: SUM.a, y }, { ...style, align: "right", fill: r.verdict && r.a === "no" ? BAD : INK }),
      d.text(r.b, { x: SUM.b, y }, { ...style, align: "right", fill: r.verdict && r.b === "no" ? BAD : INK }),
    ];
    y += SUM.pitch;
    return out;
  });
  return [
    d.text(heads[0], { x: SUM.a, y: SUM.top - 17 }, { fontSize: 11, fontFamily: SERIF, fontWeight: "bold", fill: colors[0], align: "right" }),
    d.text(heads[1], { x: SUM.b, y: SUM.top - 17 }, { fontSize: 11, fontFamily: SERIF, fontWeight: "bold", fill: colors[1], align: "right" }),
    rows,
  ];
}

const whereOf = (p: DeepReadonly<Project>): string =>
  p.caught ? "moved off a flood plain" : p.flaw ? "in a flood plain" : p.edge ? "at the edge" : "inside the city";

/** The middle column: the developer's sum. For both cities today, or for one pressed proposal then and at its permit. */
function sumColumn(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  const whole = Math.floor(m.month);
  const today = (city: number): Sum => {
    const run = m.runs[city] ?? m.runs[0];
    const [before, onSite] = expectedWait(run.rules);
    return pencil(run.rules, { rent: at(run.rent, m.month), rate: at(m.world.rate, m.month), risk: waitRisk(before) }, before, onSite);
  };
  const picked = m.picked === null ? undefined : (m.runs[m.picked.city] ?? m.runs[0]).projects[m.picked.serial];
  const city = m.picked?.city ?? 0;
  const decided = picked !== undefined && picked.atPermit !== null && picked.permitAt <= m.month;
  const table = d.symbol({ key: "sum", deps: [m.run, whole, m.picked] }, () => picked === undefined
    ? sumTable(d, [NAMES[0], NAMES[1]], [CITY[0], CITY[1]], today(0), today(1))
    : sumTable(d, ["applying", "at permit"], [INK, INK], picked.atApply, decided ? picked.atPermit : null));
  const fate = picked === undefined ? "" : !decided ? "not yet at its permit" : picked.fate === "dropped" ? "dropped at its permit" : picked.doneAt <= m.month ? "built" : "being built";
  const hotBack = m.over === "back";
  // Before the first run the column keeps its place and holds only its title.
  if (!m.started) {
    return [
      d.text("Would a new building pay today?", { x: SUM.x, y: 157 }, { fontSize: 15, fontFamily: SERIF, fill: QUIET }),
      d.text("A developer's sum, once the years run.", { x: SUM.x, y: 175 }, { ...small, fill: QUIET }),
    ];
  }
  const anyBox = m.runs.some((run) => run.projects.some((p) => p.applied <= m.month));
  return [
    d.text(picked === undefined ? "Would a new building pay today?" : "Did this one still pay?", { x: SUM.x, y: 157 }, { fontSize: 15, fontFamily: SERIF, fill: INK }),
    d.text(picked === undefined ? "A developer's sum for one home." : `${NAMES[city] ?? ""}'s proposal ${picked.serial + 1}: ${picked.homes} homes ${whereOf(picked)},`, { x: SUM.x, y: 175 }, small),
    d.text(picked === undefined ? "" : `applied ${when(picked.applied)}; ${fate}.`, { x: SUM.x, y: 187 }, small),
    d.use(table, 0, 0),
    picked === undefined
      ? anyBox && d.text("Press any small blue box to see its own sum.", { x: SUM.x, y: 429 }, { ...note, fill: TOUCH })
      : d.group({ name: "back", hitPad: 3 }, [
        d.roundRect(SUM.x, 425, 132, 19, 5, { fill: hotBack ? TOUCH : PAPER, stroke: TOUCH, strokeWidth: 1.5 }),
        d.text("Back to today's sum", { x: SUM.x + 66, y: 434.5 }, { fontSize: 12, fontFamily: SERIF, fill: hotBack ? PAPER : TOUCH, align: "center", valign: "middle" }),
      ]),
  ];
}

interface RuleText { readonly label: string; readonly quick: string; readonly careful: string; readonly note: string }
const RULE_TEXT: Readonly<Record<RuleKey, RuleText>> = {
  fee: {
    label: "Fee per home", quick: "$1,000", careful: "$29,000",
    note: "Fees pay for the parks, schools and pipes new homes need: under $1,000 a home in Texas, $29,000 in California (RAND, 2025). What those works really cost in either city is not measured here, so the fee is counted only as money collected, and set beside the one bill that is sourced: rebuilding new streets and mains.",
  },
  clock: {
    label: "Review", quick: "30-day limit", careful: "no limit",
    note: "Texas law: answer in 30 days or the project is presumed approved (RAND, 2025). With no limit, staff have time to look hard; here that takes 3 to 11 months, which is this model's guess. What the longer look finds is not modeled.",
  },
  hearing: {
    label: "Approval", quick: "by right", careful: "public hearing",
    note: "By right: plans that meet the written code must be approved. A hearing gives neighbors a say. Near Boston 63% of comments at hearings opposed the housing and 15% backed it; 15% of the opposed raised flooding (Einstein and others, 2019). How often a hearing catches a real harm is not measured: that is your dial.",
  },
  appeal: {
    label: "Appeals", quick: "none", careful: "allowed",
    note: "An appeal lets someone a decision would harm challenge it. Here 3 projects in 10 are appealed, each for 13 months, and none is overturned: guesses. While a permit is in doubt a developer wants more: 0.25 points for each year of expected wait past the first, also a guess.",
  },
  parking: {
    label: "Parking", quick: "none required", careful: "1 space a home",
    note: "A required space keeps new cars off the neighbors' streets. One in a parking structure cost about $24,000 (Shoup, 1997: UCLA, 1994 dollars). Guess: it sends 15 more homes in 100 to the edge, as a hearing does; each brings 10 feet of street ($1.3 million a lane-mile to rebuild every 25 years: Littleton, Colorado) and main ($1.4 million a mile: WSSC Water).",
  },
  inspect: {
    label: "Inspections", quick: "prompt", careful: "in a queue",
    note: "Inspectors check the work as it goes up. Where they are stretched, crews wait: building took 21 months in California and 14 in Texas (RAND, 2025). What a hurried inspection misses is not modeled.",
  },
};
const NOTES: Readonly<Record<string, readonly [string, string]>> = {
  "": ["How to read it", "Street bill: money to put by so the new streets ($1.3 million a lane-mile every 25 years) and water mains ($1.4 million a mile every 75) can be replaced on time. It is small: about $230 a year for a home at the edge, less than a week's rent. Red ticks under rent: proposals dropped at their permit. Dotted: the run before. Point at a rule for its sources and guesses. Left out: race, schools, displacement, and where shut-out households go (in life: commute in, double up or leave)."],
  "h-storm": ["The flood", "5.4% of new US homes from 2001 to 2019 went up in flood plains (Agopian and others, 2024), so 5.4 proposals in 100 here are drawn in one, and the written code does not notice. The average flood claim paid was $66,000 (FEMA, 2016 to 2022). A flood plain floods about 1 year in 100, so about 1 run in 5 would see it. Here it always comes, and you choose the year."],
};

/** A hall's rulebook: six two-way switches. The chosen side is filled, bold and ticked. */
function rulebook(d: DrawTools, m: DeepReadonly<Model>, city: number): Drawing {
  const rules = m.rules[city] ?? m.rules[0];
  const x0 = PANEL_X[city] ?? 0;
  const hotName = m.over.startsWith(`rule-${city}-`) ? m.over : "";
  const segX = (careful: boolean): number => BOOK.label + (careful ? BOOK.seg : 0);
  const art = d.symbol({ key: `book-${city}`, deps: [rules, hotName] }, () => [
    d.text(`${NAMES[city] ?? ""}'s rules`, { x: 0, y: BOOK.top - 20 }, { fontSize: 13, fontFamily: SERIF, fill: CITY[city] ?? INK }),
    d.text("the ticked side is in force; press the other", { x: PANEL_W, y: BOOK.top - 18 }, { ...note, fill: TOUCH, align: "right" }),
    RULES.map((key, i) => {
      const y = BOOK.top + i * BOOK.pitch;
      const text = RULE_TEXT[key];
      return [
        d.text(text.label, { x: 0, y: y + BOOK.h / 2 }, { fontSize: 11.5, fontFamily: SERIF, fill: INK, valign: "middle" }),
        [false, true].map((careful) => {
          const on = rules[key] === careful;
          const hot = hotName === `rule-${city}-${key}-${careful ? 1 : 0}`;
          return [
            d.roundRect(segX(careful), y, BOOK.seg, BOOK.h, careful ? [0, 4, 4, 0] : [4, 0, 0, 4], { fill: on ? TOUCH : hot ? TOUCH_PALE : PAPER, stroke: TOUCH, strokeWidth: hot ? 2.2 : 1.2 }),
            d.text(careful ? text.careful : text.quick, { x: segX(careful) + BOOK.seg / 2 + (on ? 5 : 0), y: y + BOOK.h / 2 + 0.5 }, { fontSize: 11, fontFamily: SERIF, fontWeight: on ? "bold" : "normal", fill: on ? PAPER : TOUCH, align: "center", valign: "middle" }),
            on && d.polyline([[segX(careful) + 7, y + 8.5], [segX(careful) + 10, y + 11.5], [segX(careful) + 15, y + 4.5]], { stroke: PAPER, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }),
          ];
        }),
      ];
    }),
  ]);
  return [
    d.use(art, x0, 0),
    // What takes the press: a clear box over each side of each switch.
    RULES.map((key, i) => [false, true].map((careful) =>
      d.rect(x0 + segX(careful), BOOK.top + i * BOOK.pitch - 1, BOOK.seg, BOOK.pitch - 1, { fill: "transparent", name: `rule-${city}-${key}-${careful ? 1 : 0}` }))),
  ];
}

interface ValueRow { readonly name: (typeof WEIGHTS)[number]; readonly label: string; readonly measure: string; readonly show: (t: Tally) => string }
const percent = (v: number | null): string => (v === null ? "–" : `${Math.round(v * 100)}%`);
const VALUE_ROWS: readonly ValueRow[] = [
  { name: "wRent", label: "Cheap rent", measure: "newcomers with a home", show: (t) => percent(t.housedShare) },
  { name: "wPaid", label: "Growth pays its way", measure: "street bill the fees would cover", show: (t) => percent(t.paidShare) },
  { name: "wSay", label: "Neighbors have a say", measure: "homes that had a hearing", show: (t) => percent(t.heardShare) },
  { name: "wHarm", label: "Harms avoided", measure: "flood-plain homes moved off it", show: (t) => percent(t.keptOut) },
];

/** The reader's own weights and one belief, under the developer's sum and in its columns. Sliders are real ones. */
function valuesStrip(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>): Drawing {
  const tallies = [tally(m.runs[0], m.month), tally(m.runs[1], m.month)] as const;
  const dialY = VALUES.top + VALUE_ROWS.length * VALUES.pitch;
  // Before the first run the strip keeps its place and holds only its title.
  if (!m.started) {
    return [
      d.line(SUM.x, VALUES.title - 5, SUM.x + SUM.w, VALUES.title - 5, { stroke: FAINT, strokeWidth: 1 }),
      d.text("What matters to you?", { x: SUM.x, y: VALUES.title }, { fontSize: 13, fontFamily: SERIF, fill: QUIET }),
      d.text("Four weights to set, once the years run.", { x: SUM.x, y: VALUES.title + 18 }, { ...small, fill: QUIET }),
    ];
  }
  for (const [i, row] of VALUE_ROWS.entries()) d.control(row.name, { x: VALUES.slider, y: VALUES.top + i * VALUES.pitch - 3, w: VALUES.sliderW, h: 18 });
  d.control("catches", { x: 544, y: dialY - 3, w: 60, h: 18 });
  return [
    d.line(SUM.x, VALUES.title - 5, SUM.x + SUM.w, VALUES.title - 5, { stroke: RULE, strokeWidth: 1 }),
    d.text("What matters to you?", { x: SUM.x, y: VALUES.title }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    d.text("slide each weight, 0 to 4", { x: SUM.x + SUM.w, y: VALUES.title + 2 }, { ...note, fill: TOUCH, align: "right" }),
    VALUE_ROWS.map((row, i) => {
      const y = VALUES.top + i * VALUES.pitch;
      return [
        d.text(row.label, { x: SUM.x, y }, { fontSize: 11.5, fontFamily: SERIF, fill: INK }),
        d.text(`${m.weights[i] ?? 0}`, { x: SUM.b, y }, { fontSize: 11.5, fontFamily: SERIF, fill: INK, align: "right" }),
        d.text(row.measure, { x: SUM.x + 8, y: y + 15 }, { ...small, fontSize: 10 }),
        d.text(row.show(tallies[0]), { x: SUM.a, y: y + 15 }, { ...small, fontSize: 10, fill: CITY[0], align: "right" }),
        d.text(row.show(tallies[1]), { x: SUM.b, y: y + 15 }, { ...small, fontSize: 10, fill: CITY[1], align: "right" }),
      ];
    }),
    d.text("Your guess: hearings catch", { x: SUM.x + 8, y: dialY }, { ...note, fontSize: 10.5, fill: TOUCH }),
    d.text(`${Math.round(m.catches * 100)}%`, { x: 540, y: dialY }, { ...small, fontSize: 10.5, fill: INK, align: "right" }),
  ];
}

function status(m: DeepReadonly<Model>): string {
  if (!m.started) return "← press to watch 25 years go by";
  if (m.month >= MONTHS) return "Year 25. Switch one rule below and the same years run again.";
  if (m.playing) return `Running: a month every ${m.speed === 1 ? "half second" : m.speed === 4 ? "eighth of a second" : "thirtieth of a second"}.`;
  return "Paused.";
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const overRule = m.over.startsWith("rule-") ? m.over.split("-")[2] : undefined;
  const noted = overRule !== undefined && isRule(overRule) ? overRule : m.over === "h-storm" || m.drag === "storm" ? "h-storm" : (m.noted ?? "");
  // "How to read it" is about what the years draw, so it waits for the first run; a rule's note shows at once.
  const [heading, body] = isRule(noted) ? [RULE_TEXT[noted].label, RULE_TEXT[noted].note] : noted === "" && !m.started ? ["", ""] : (NOTES[noted] ?? ["", ""]);
  const frame = d.symbol({ key: "frame", deps: [noted, m.started] }, () => [
    d.text("Same demand, two city halls", { x: 18, y: 8 }, { fontSize: 20, fontFamily: SERIF, fill: INK }),
    d.text("the outside world, the same for both cities", { x: 18, y: 36 }, note),
    d.line(16, NOTE_Y - 4, 944, NOTE_Y - 4, { stroke: FAINT, strokeWidth: 1 }),
    d.text(heading, { x: 18, y: NOTE_Y }, { fontSize: 10.5, fontFamily: SERIF, fontWeight: "bold", fill: INK }),
    d.text(body, { x: 112, y: NOTE_Y, w: 716, h: 40 }, { fontSize: 10, fontFamily: SERIF, fill: INK, lineHeight: 1.25 }),
  ]);
  d.cursor(m.drag !== "none" ? "grabbing" : m.over.startsWith("h-") ? "grab" : m.over === "" ? "default" : "pointer");
  return [
    d.background(PAPER),
    d.use(frame, 0, 0),
    d.text(status(m), { x: 350, y: 4, w: 200, h: 30 }, { fontSize: m.started ? 11.5 : 13, fontFamily: SERIF, fontStyle: "italic", fill: m.started ? SOFT : TOUCH, valign: "middle", lineHeight: 1.15 }),
    worldLayer(d, m),
    [351, 609].map((x) => d.line(x, 158, x, 606, { stroke: FAINT, strokeWidth: 1 })),
    panel(d, m, 0),
    panel(d, m, 1),
    sumColumn(d, m),
    valuesStrip(d, m),
    rulebook(d, m, 0),
    rulebook(d, m, 1),
    // Run stands alone beside the title, with the opening's one instruction next to it.
    d.buttons("go", { x: 294, y: 6 }, [{ key: "run", label: "Run", pressed: m.playing }]),
    d.buttons("transport", { x: 944, y: 6, corner: "top-right" }, [
      { key: "step", label: "Step a month" },
      { key: "over", label: "Back to year 0", disabled: m.month === 0 },
      { key: "s1", label: "1×", pressed: m.speed === 1 },
      { key: "s4", label: "4×", pressed: m.speed === 4 },
      { key: "s16", label: "16×", pressed: m.speed === 16 },
      { key: "sound", label: "Sound", pressed: m.sound },
    ]),
    d.buttons("world-seed", { x: 16, y: 120 }, [{ key: "world", label: "New random world" }]),
    d.buttons("reset", { x: 944, y: 636, corner: "top-right" }, [{ key: "rules", label: "Reset rules", disabled: RULES.every((key) => m.rules[0][key] === QUICK[key] && m.rules[1][key] === CAREFUL[key]) }]),
  ];
}
