// The law language: what a new law card may say, and how the world carries it out. A law is a plain JSON record
// in one of three kinds (a force, a rule for bodies that touch, a slow drift of a built-in law), read and bounded
// by `readLaw`. Nothing here trusts the record's writer: every number has a range, and `check-tea.ts` then
// measures what the law keeps. LAWS.md in this directory is the format in prose.
import type { Body } from "./physics-tea.js";

/** The yardsticks a law's numbers are counted in: the same ones `physics-tea.ts` sets the table by. */
export const UNIT = { r: 120, period: 6, sun: 1000, planet: 0.1 } as const;
/** The sun's pull on a planet 120 pixels away at strength 1, in pixels per second per second. */
export const A_UNIT = ((2 * Math.PI) / UNIT.period) ** 2 * UNIT.r;
/** The speed of a circle of radius 120 round the sun, in pixels per second. */
export const V_UNIT = (2 * Math.PI * UNIT.r) / UNIT.period;
/** Where the sun starts: the point a law means by "middle". */
export const MIDDLE: readonly [number, number] = [310, 252];
/** A force reads any distance as at least NEAR and at most FAR pixels, so no power of it runs away. */
export const NEAR = 12;
export const FAR = 600;
/** The hardest a term may push at its worst distance and speed, in units of A_UNIT. */
export const PEAK = 250;
/** With a made-up law on the table no body goes faster than this, in pixels per second. */
export const SPEED_CAP = 3000;
/** A drift stops when it has made its law this many times weaker or stronger. */
export const DRIFT_LIMIT = 20;
const MASSES = [UNIT.sun, UNIT.planet, UNIT.planet, UNIT.planet];
const ALL = [0, 1, 2, 3];

export type PairDirection = "along" | "across";
export type EachDirection = "fixed" | "toward" | "around" | "forward" | "sideways";
const PAIR_DIRECTIONS = ["along", "across"] as const;
const EACH_DIRECTIONS = ["fixed", "toward", "around", "forward", "sideways"] as const;

/** One part of a force law. See LAWS.md for what each field means. */
export interface Term {
  readonly on: "pair" | "each";
  readonly direction: PairDirection | EachDirection;
  readonly k: number;
  readonly rPower: number;
  readonly vPower: number;
  readonly own: number;
  readonly other: number;
  readonly angle: number;
  readonly point: "middle" | "sun";
  readonly range: number;
  readonly bodies: readonly number[];
  /** Worked out by the reader: scales the masses so that the hardest-pushed body on the table gets A_UNIT at k = 1. */
  readonly norm: number;
}

export interface Slider { readonly label: string; readonly unit: string; readonly min: number; readonly max: number; readonly start: number }
export interface Keeps { readonly energy: boolean; readonly momentum: boolean; readonly angularMomentum: boolean }

interface Common {
  readonly name: string;
  readonly statement: string;
  readonly slider: Slider;
  readonly conserves: Keeps;
  readonly realWorld: string;
}
export interface ForceLaw extends Common { readonly kind: "force"; readonly terms: readonly Term[] }
export interface ContactLaw extends Common {
  readonly kind: "contact";
  readonly result: "merge" | "bounce";
  readonly bodies: readonly number[];
  readonly distance: number;
  readonly restitution: number;
  readonly sliderSets: "distance" | "restitution";
}
export interface DriftLaw extends Common { readonly kind: "drift"; readonly of: "gravity" | "air"; readonly direction: "weaker" | "stronger" }
export type Law = ForceLaw | ContactLaw | DriftLaw;

/** A force law on the table with its slider at s. */
export interface Active { readonly terms: readonly Term[]; readonly s: number }
/** A contact law on the table, with the slider's setting already in it. */
export interface Touch { readonly result: "merge" | "bounce"; readonly bodies: readonly number[]; readonly distance: number; readonly restitution: number }

// ---------------------------------------------------------------------------------------------------------------
// Reading a record

export interface ReadLaw { readonly ok: true; readonly law: Law }
export interface Refused { readonly ok: false; readonly problems: readonly string[] }

type Fields = Map<string, unknown>;

function fieldsOf(record: unknown): Fields | null {
  if (typeof record !== "object" || record === null || Array.isArray(record)) return null;
  return new Map<string, unknown>(Object.entries(record));
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  if (typeof value !== "string") return false;
  for (const item of list) if (item === value) return true;
  return false;
}

const words = (s: string): number => s.trim().split(/\s+/).filter((w) => w !== "").length;

interface TextRule { readonly key: string; readonly maxWords: number; readonly maxChars: number; readonly required: boolean }

function text(f: Fields, rule: TextRule, problems: string[], where = ""): string {
  const v = f.get(rule.key);
  const name = `"${where}${rule.key}"`;
  if (v === undefined && !rule.required) return "";
  if (typeof v !== "string") { problems.push(`${name} must be a string${v === undefined ? " and is missing" : ""}.`); return ""; }
  const s = v.trim().replace(/\s+/g, " ");
  if (s === "" && rule.required) problems.push(`${name} is empty.`);
  if (words(s) > rule.maxWords) problems.push(`${name} has ${words(s)} words; the card has room for ${rule.maxWords}.`);
  if (s.length > rule.maxChars) problems.push(`${name} has ${s.length} characters; the card has room for ${rule.maxChars}.`);
  return s;
}

interface NumberRule { readonly key: string; readonly min: number; readonly max: number; readonly fallback: number | null }

function number(f: Fields, rule: NumberRule, problems: string[], where = ""): number {
  const v = f.get(rule.key);
  const name = `"${where}${rule.key}"`;
  if (v === undefined || v === null) {
    if (rule.fallback === null) problems.push(`${name} is missing: a number from ${rule.min} to ${rule.max}.`);
    return rule.fallback ?? rule.min;
  }
  if (typeof v !== "number" || !Number.isFinite(v)) { problems.push(`${name} must be a number.`); return rule.fallback ?? rule.min; }
  if (v < rule.min || v > rule.max) { problems.push(`${name} is ${v}; it must be from ${rule.min} to ${rule.max}.`); return rule.fallback ?? rule.min; }
  return v;
}

function choice<T extends string>(f: Fields, key: string, list: readonly T[], problems: string[], where = ""): T | undefined {
  const v = f.get(key);
  if (isOneOf(list, v)) return v;
  problems.push(`"${where}${key}" must be one of ${list.map((x) => `"${x}"`).join(" | ")}; got ${v === undefined ? "nothing" : JSON.stringify(v)}.`);
  return undefined;
}

/** A list of the bodies a law is about: 0 is the sun, 1 to 3 the planets from the nearest out. */
function bodyList(f: Fields, atLeast: number, problems: string[], where = ""): readonly number[] {
  const v = f.get("bodies");
  if (v === undefined || v === null || v === "all") return ALL;
  const name = `"${where}bodies"`;
  if (!Array.isArray(v)) { problems.push(`${name} must be a list of body numbers, such as [1, 2]: 0 is the sun, 1 to 3 the planets.`); return ALL; }
  const out: number[] = [];
  for (const item of v) {
    if (typeof item === "number" && ALL.includes(item) && !out.includes(item)) out.push(item);
    else problems.push(`${name} holds ${JSON.stringify(item)}; it may hold each of 0, 1, 2, 3 once.`);
  }
  if (out.length < atLeast) problems.push(`${name} needs at least ${atLeast} bod${atLeast === 1 ? "y" : "ies"}.`);
  return out.toSorted((a, b) => a - b);
}

const power = (x: number, n: number): number => (n === 0 ? 1 : n === 1 ? x : x ** n);

/** One over the largest mass factor any body on the first table would feel, so that k = 1 means A_UNIT for that body. */
function normOf(on: "pair" | "each", bodies: readonly number[], own: number, other: number): number {
  let most = 0;
  for (const i of bodies) {
    const mi = MASSES[i] ?? UNIT.planet;
    if (on === "each") { most = Math.max(most, power(mi, own - 1)); continue; }
    for (const j of bodies) if (j !== i) most = Math.max(most, power(mi, own - 1) * power(MASSES[j] ?? UNIT.planet, other));
  }
  return most > 0 ? 1 / most : 1;
}

function readTerm(raw: unknown, n: number, problems: string[]): Term | null {
  const where = `terms[${n}].`;
  const f = fieldsOf(raw);
  if (f === null) { problems.push(`"terms[${n}]" must be an object.`); return null; }
  const on = choice(f, "on", ["pair", "each"] as const, problems, where);
  if (on === undefined) return null;
  const direction = on === "pair" ? choice(f, "direction", PAIR_DIRECTIONS, problems, where) : choice(f, "direction", EACH_DIRECTIONS, problems, where);
  const k = number(f, { key: "k", min: -1, max: 1, fallback: null }, problems, where);
  if (k === 0) problems.push(`"${where}k" is 0, so the term does nothing.`);
  const rPower = number(f, { key: "rPower", min: -3, max: 2, fallback: 0 }, problems, where);
  const vPower = number(f, { key: "vPower", min: 0, max: 2, fallback: 0 }, problems, where);
  if (on === "pair" && vPower !== 0) problems.push(`"${where}vPower" belongs only to an "each" term; a "pair" term cannot depend on speed.`);
  const own = number(f, { key: "own", min: 0, max: 2, fallback: 1 }, problems, where);
  const other = on === "pair" ? number(f, { key: "other", min: 0, max: 2, fallback: 1 }, problems, where) : 0;
  const angle = number(f, { key: "angle", min: 0, max: 360, fallback: direction === "fixed" ? null : 0 }, problems, where);
  const point = f.get("point") === undefined ? "middle" : choice(f, "point", ["middle", "sun"] as const, problems, where) ?? "middle";
  const range = number(f, { key: "range", min: 0, max: FAR, fallback: 0 }, problems, where);
  if (range !== 0 && range < 20) problems.push(`"${where}range" is ${range}; a range is 0 (none) or from 20 to ${FAR} pixels.`);
  const bodies = bodyList(f, on === "pair" ? 2 : 1, problems, where);
  if (direction === undefined) return null;
  return { on, direction, k, rPower, vPower, own, other, angle, point, range, bodies, norm: normOf(on, bodies, own, other) };
}

/** How many A_UNITs a term can reach at the slider's largest setting, at the distance and speed that suit it worst. */
export function peakOf(t: Term, slider: Slider): number {
  const far = t.range > 0 ? Math.min(FAR, t.range) : FAR;
  const r = t.rPower < 0 ? (UNIT.r / NEAR) ** -t.rPower : (far / UNIT.r) ** t.rPower;
  return Math.abs(t.k) * Math.max(Math.abs(slider.min), Math.abs(slider.max)) * r * 4 ** t.vPower;
}

function readSlider(f: Fields, lo: number, hi: number, problems: string[]): Slider {
  const s = fieldsOf(f.get("slider"));
  if (s === null) {
    problems.push("\"slider\" is missing: { \"label\": \"...\", \"min\": n, \"max\": n, \"start\": n }.");
    return { label: "", unit: "", min: lo, max: hi, start: lo };
  }
  const label = text(s, { key: "label", maxWords: 4, maxChars: 20, required: true }, problems, "slider.");
  const unit = text(s, { key: "unit", maxWords: 3, maxChars: 12, required: false }, problems, "slider.");
  const min = number(s, { key: "min", min: lo, max: hi, fallback: null }, problems, "slider.");
  const max = number(s, { key: "max", min: lo, max: hi, fallback: null }, problems, "slider.");
  const start = number(s, { key: "start", min: lo, max: hi, fallback: null }, problems, "slider.");
  if (!(min < max)) problems.push(`"slider.min" (${min}) must be less than "slider.max" (${max}).`);
  else if (start < min || start > max) problems.push(`"slider.start" (${start}) must lie from "slider.min" (${min}) to "slider.max" (${max}).`);
  return { label, unit, min, max, start };
}

function readKeeps(f: Fields, problems: string[]): Keeps {
  const c = fieldsOf(f.get("conserves"));
  const one = (key: string): boolean => {
    const v = c?.get(key);
    if (typeof v !== "boolean") problems.push(`"conserves.${key}" must be true or false: does this law, acting alone, keep it?`);
    return v === true;
  };
  return { energy: one("energy"), momentum: one("momentum"), angularMomentum: one("angularMomentum") };
}

function readCommon(f: Fields, range: readonly [number, number], problems: string[]): Common {
  return {
    name: text(f, { key: "name", maxWords: 6, maxChars: 22, required: true }, problems),
    statement: text(f, { key: "statement", maxWords: 18, maxChars: 130, required: true }, problems),
    slider: readSlider(f, range[0], range[1], problems),
    conserves: readKeeps(f, problems),
    realWorld: text(f, { key: "realWorld", maxWords: 20, maxChars: 130, required: true }, problems),
  };
}

function readForce(f: Fields, problems: string[]): ForceLaw {
  const common = readCommon(f, [-5, 5], problems);
  const raw = f.get("terms");
  const terms: Term[] = [];
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 3) problems.push("\"terms\" must be a list of one to three terms.");
  else {
    for (const [n, item] of raw.entries()) {
      const t = readTerm(item, n, problems);
      if (t !== null) terms.push(t);
    }
  }
  for (const [n, t] of terms.entries()) {
    const peak = peakOf(t, common.slider);
    if (peak <= PEAK) continue;
    const worst = t.rPower < 0 ? `${NEAR} pixels apart` : `${t.range > 0 ? Math.min(FAR, t.range) : FAR} pixels away`;
    problems.push(`"terms[${n}]" is too violent: with the slider at its largest and bodies ${worst}${t.vPower > 0 ? " at four times orbit speed" : ""}, ` +
      `it pushes ${Math.round(peak)} times as hard as the sun pulls a planet at 120 pixels; the limit is ${PEAK}. ` +
      `Make "k" or the slider's range ${Math.ceil(peak / PEAK)} times smaller, or use a gentler power.`);
  }
  return { ...common, kind: "force", terms };
}

function readContact(f: Fields, problems: string[]): ContactLaw {
  const sliderSets = choice(f, "sliderSets", ["distance", "restitution"] as const, problems) ?? "distance";
  const common = readCommon(f, sliderSets === "distance" ? [6, 40] : [0, 1], problems);
  const result = choice(f, "result", ["merge", "bounce"] as const, problems) ?? "merge";
  if (result === "merge" && sliderSets === "restitution") problems.push("A \"merge\" has no restitution: \"sliderSets\" must be \"distance\".");
  return {
    ...common, kind: "contact", result, sliderSets,
    bodies: bodyList(f, 2, problems),
    distance: number(f, { key: "distance", min: 6, max: 40, fallback: 14 }, problems),
    restitution: number(f, { key: "restitution", min: 0, max: 1, fallback: 1 }, problems),
  };
}

function readDrift(f: Fields, problems: string[]): DriftLaw {
  const common = readCommon(f, [0, 30], problems);
  return {
    ...common, kind: "drift",
    of: choice(f, "of", ["gravity", "air"] as const, problems) ?? "gravity",
    direction: choice(f, "direction", ["weaker", "stronger"] as const, problems) ?? "weaker",
  };
}

/** Reads a record into a law with every default filled in, or says everything that is wrong with it. */
export function readLaw(record: unknown): ReadLaw | Refused {
  const f = fieldsOf(record);
  if (f === null) return { ok: false, problems: ["A law is one JSON object."] };
  const problems: string[] = [];
  const kind = choice(f, "kind", ["force", "contact", "drift"] as const, problems);
  if (kind === undefined) return { ok: false, problems };
  const law = kind === "force" ? readForce(f, problems) : kind === "contact" ? readContact(f, problems) : readDrift(f, problems);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, law };
}

// ---------------------------------------------------------------------------------------------------------------
// Carrying a law out

/** How a term's strength changes with distance: the power of r, and the fade to nothing over the last fifth of its range. */
function reach(r: number, t: Term): number {
  const g = power(Math.min(FAR, Math.max(NEAR, r)) / UNIT.r, t.rPower);
  if (t.range <= 0) return g;
  const x = (t.range - r) / (0.2 * t.range);
  return x <= 0 ? 0 : x >= 1 ? g : g * x * x * (3 - 2 * x);
}

function pairTerm(b: readonly Body[], t: Term, s: number, ax: number[], ay: number[]): void {
  const c = s * t.k * A_UNIT * t.norm;
  for (const [n, i] of t.bodies.entries()) {
    const p = b[i];
    if (p === undefined || p.gone) continue;
    for (const j of t.bodies.slice(n + 1)) {
      const q = b[j];
      if (q === undefined || q.gone) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const r = Math.hypot(dx, dy);
      if (r < 1e-9) continue;
      const g = c * reach(r, t);
      if (g === 0) continue;
      // "along" pulls each toward the other; "across" pushes each to its own right as it faces the other.
      const [ux, uy] = t.direction === "along" ? [dx / r, dy / r] : [-dy / r, dx / r];
      const onP = g * power(p.m, t.own - 1) * power(q.m, t.other);
      const onQ = g * power(q.m, t.own - 1) * power(p.m, t.other);
      ax[i] = (ax[i] ?? 0) + onP * ux;
      ay[i] = (ay[i] ?? 0) + onP * uy;
      ax[j] = (ax[j] ?? 0) - onQ * ux;
      ay[j] = (ay[j] ?? 0) - onQ * uy;
    }
  }
}

interface Push { readonly a: number; readonly ux: number; readonly uy: number }

/** What an "each" term does to one body: a size (pixels per second per second, signed) and a direction, or null for nothing. */
function eachPush(p: Body, t: Term, s: number, sun: Body | undefined): Push | null {
  const [px, py] = t.point === "sun" ? [sun?.x ?? MIDDLE[0], sun?.y ?? MIDDLE[1]] : MIDDLE;
  if (t.point === "sun" && p.id === 0) return null;
  const dx = px - p.x;
  const dy = py - p.y;
  const r = Math.hypot(dx, dy);
  const v = Math.hypot(p.vx, p.vy);
  const a = s * t.k * A_UNIT * t.norm * power(p.m, t.own - 1) * reach(r, t) * power(v / V_UNIT, t.vPower);
  if (a === 0) return null;
  switch (t.direction) {
    case "fixed": {
      const rad = (t.angle * Math.PI) / 180;
      return { a, ux: Math.cos(rad), uy: Math.sin(rad) };
    }
    case "toward": return r < 1e-9 ? null : { a, ux: dx / r, uy: dy / r };
    case "around": return r < 1e-9 ? null : { a, ux: dy / r, uy: -dx / r };
    case "forward": return v < 1e-9 ? null : { a, ux: p.vx / v, uy: p.vy / v };
    case "sideways": return v < 1e-9 ? null : { a, ux: -p.vy / v, uy: p.vx / v };
    case "along":
    case "across": return null;
  }
}

const steers = (t: Term): boolean => t.direction === "forward" || t.direction === "sideways";

/**
 * Adds to ax, ay what the laws do to each body. "steady" leaves out the terms that follow a body's own velocity
 * (`steer` applies those, exactly); "all" counts everything, for measuring.
 */
export function accelerate(b: readonly Body[], laws: readonly Active[], ax: number[], ay: number[], mode: "steady" | "all"): void {
  for (const law of laws) {
    if (law.s === 0) continue;
    for (const t of law.terms) {
      if (t.on === "pair") { pairTerm(b, t, law.s, ax, ay); continue; }
      if (mode === "steady" && steers(t)) continue;
      for (const i of t.bodies) {
        const p = b[i];
        if (p === undefined || p.gone) continue;
        const push = eachPush(p, t, law.s, b[0]);
        if (push === null) continue;
        ax[i] = (ax[i] ?? 0) + push.a * push.ux;
        ay[i] = (ay[i] ?? 0) + push.a * push.uy;
      }
    }
  }
}

/** Whether any term needs `steer`. */
export const anySteer = (laws: readonly Active[]): boolean => laws.some((law) => law.s !== 0 && law.terms.some(steers));

/** The "forward" and "sideways" terms over h seconds: one changes a body's speed and never its heading, the other its heading and never its speed. */
export function steer(p: Body, laws: readonly Active[], h: number, sun: Body | undefined): Body {
  let { vx, vy } = p;
  for (const law of laws) {
    if (law.s === 0) continue;
    for (const t of law.terms) {
      if (!steers(t) || !t.bodies.includes(p.id)) continue;
      const push = eachPush({ ...p, vx, vy }, t, law.s, sun);
      if (push === null) continue;
      const v = Math.hypot(vx, vy);
      if (t.direction === "forward") {
        const to = Math.max(0, v + push.a * h) / v;
        [vx, vy] = [vx * to, vy * to];
      } else {
        const turn = (push.a * h) / v;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        [vx, vy] = [vx * c - vy * s, vx * s + vy * c];
      }
    }
  }
  return vx === p.vx && vy === p.vy ? p : { ...p, vx, vy };
}

function merged(p: Body, q: Body): readonly [Body, Body] {
  // The heavier keeps its name; of two alike, the nearer the sun's.
  const [keep, lose] = q.m > p.m ? [q, p] : [p, q];
  const m = p.m + q.m;
  const whole: Body = {
    ...keep, m,
    x: (p.m * p.x + q.m * q.x) / m, y: (p.m * p.y + q.m * q.y) / m,
    vx: (p.m * p.vx + q.m * q.vx) / m, vy: (p.m * p.vy + q.m * q.vy) / m,
  };
  const rest: Body = { ...lose, gone: true, vx: 0, vy: 0, into: keep.id };
  return keep === p ? [whole, rest] : [rest, whole];
}

function bounced(p: Body, q: Body, e: number): readonly [Body, Body] {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-9) return [p, q];
  const [nx, ny] = [dx / r, dy / r];
  const closing = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
  if (closing >= 0) return [p, q];
  const j = (-(1 + e) * closing) / (1 / p.m + 1 / q.m);
  return [
    { ...p, vx: p.vx - (j / p.m) * nx, vy: p.vy - (j / p.m) * ny },
    { ...q, vx: q.vx + (j / q.m) * nx, vy: q.vy + (j / q.m) * ny },
  ];
}

/** Bodies that have come within a contact law's distance of each other join or bounce. The held body is left alone. */
export function touch(b: readonly Body[], rules: readonly Touch[], held: number): readonly Body[] {
  let out: Body[] | null = null;
  for (const rule of rules) {
    for (const [n, i] of rule.bodies.entries()) {
      for (const j of rule.bodies.slice(n + 1)) {
        const p = (out ?? b)[i];
        const q = (out ?? b)[j];
        if (p === undefined || q === undefined || p.gone || q.gone || i === held || j === held) continue;
        if (Math.hypot(q.x - p.x, q.y - p.y) >= rule.distance) continue;
        const [p2, q2] = rule.result === "merge" ? merged(p, q) : bounced(p, q, rule.restitution);
        if (p2 === p && q2 === q) continue;
        out ??= [...b];
        out[i] = p2;
        out[j] = q2;
      }
    }
  }
  return out ?? b;
}

/** The law as the stepper wants it, with the card's slider at `value`. A drift is neither: see `driftRate`. */
export function activeOf(law: Law, value: number): { readonly force?: Active; readonly touch?: Touch } {
  switch (law.kind) {
    case "force": return { force: { terms: law.terms, s: value } };
    case "contact": return { touch: { result: law.result, bodies: law.bodies, distance: law.sliderSets === "distance" ? value : law.distance, restitution: law.sliderSets === "restitution" ? value : law.restitution } };
    case "drift": return {};
  }
}

/** How fast a drift law changes the logarithm of its target's strength, per second, with the slider at `value` percent a second. */
export const driftRate = (law: DriftLaw, value: number): number => ((law.direction === "weaker" ? -1 : 1) * value) / 100;
/** A drift's logarithm after one more step of h seconds, held within the limit. */
export function drifted(log: number, law: DriftLaw, value: number, h: number): number {
  const limit = Math.log(DRIFT_LIMIT);
  return Math.min(limit, Math.max(-limit, log + driftRate(law, value) * h));
}
