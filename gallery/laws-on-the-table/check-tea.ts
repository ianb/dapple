// The gate every new law passes before it gets a card. A record says what its law keeps: energy, momentum,
// angular momentum. This file does not take its word. It runs the law alone, with no picture, and measures:
// momentum and angular momentum from a short run of four bodies, energy from the work the law does on bodies
// carried round closed paths (a law keeps energy only if that work comes to nothing). A record whose claim
// differs from the measurement is refused, with the numbers. The same function runs in the figure and in the
// bridge that asks an agent for records.
import { accelerate, activeOf, type ContactLaw, drifted, type DriftLaw, type ForceLaw, type Keeps, type Law, MIDDLE, readLaw, UNIT } from "./law-tea.js";
import { advance, type Body, type Box, circleSpeed, energy, type Laws, TICK } from "./physics-tea.js";

/** A quantity counts as kept when it changes by less than this share of what the law had the chance to change. */
export const KEPT = 1e-5;

/** The largest share by which each quantity changed, over the slider settings tried. `acted` is false if the law never did anything. */
export interface Measured { readonly energy: number; readonly momentum: number; readonly angularMomentum: number; readonly acted: boolean }
export interface Checked { readonly ok: true; readonly law: Law; readonly measured: Measured; readonly keeps: Keeps }
export interface NotChecked { readonly ok: false; readonly problems: readonly string[]; readonly measured?: Measured }

const NOWHERE: Box = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const BARE: Laws = { gravity: false, pull: 1, power: 2, motion: true, drag: false, loss: 0, walls: false, bounce: 1 };
const MASS = [UNIT.sun, UNIT.planet, UNIT.planet, UNIT.planet];
/**
 * Where the four bodies stand and how they move when a force law is tried, from the middle: a lopsided huddle,
 * every pair between 47 and 89 pixels apart, so that a law with a short range still reaches each pair when the
 * huddle is drawn in.
 */
const STANCE = [
  [40, 0, 1.5, -1], [-20, 35, 10, 45], [-25, -30, -40, -20], [20, -45, 45, -8],
] as const;
/** The huddle's size for a law with this range (Infinity for none). Never so tight that the sun swallows a planet at once. */
const huddle = (range: number): number => (Number.isFinite(range) ? Math.min(1, Math.max(0.28, range / 120)) : 2);

function stance(scale: number): Body[] {
  return STANCE.map(([x, y, vx, vy], id) => ({ id, x: MIDDLE[0] + x * scale, y: MIDDLE[1] + y * scale, vx: vx * scale, vy: vy * scale, m: MASS[id] ?? UNIT.planet, gone: false }));
}

interface Totals { readonly px: number; readonly py: number; readonly turn: number; readonly kinetic: number }

function totals(b: readonly Body[]): Totals {
  let [px, py, turn, kinetic] = [0, 0, 0, 0];
  for (const p of b) {
    if (p.gone) continue;
    px += p.m * p.vx;
    py += p.m * p.vy;
    turn += p.m * ((p.x - MIDDLE[0]) * p.vy - (p.y - MIDDLE[1]) * p.vx);
    kinetic += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy);
  }
  return { px, py, turn, kinetic };
}

/** The settings of a slider worth trying: its start and both ends, leaving out any that switch the law off. */
function settings(law: Law): number[] {
  const all = [law.slider.start, law.slider.min, law.slider.max];
  const out = all.filter((s, i) => all.indexOf(s) === i && (law.kind !== "force" && law.kind !== "drift" ? true : s !== 0));
  return out.length > 0 ? out : [law.slider.max];
}

const smallestRange = (law: ForceLaw): number => law.terms.reduce((least, t) => (t.range > 0 ? Math.min(least, t.range) : least), Infinity);

interface Run { readonly momentum: number; readonly angularMomentum: number; readonly acted: boolean }

/** Three seconds of the law alone on four bodies: how far total momentum and angular momentum moved, as shares of all the pushing and twisting the law did. */
function runForce(law: ForceLaw, s: number): Run {
  const range = smallestRange(law);
  let b = stance(huddle(range));
  const forces = [{ terms: law.terms, s }];
  const laws: Laws = { ...BARE, forces };
  const first = totals(b);
  let last = first;
  let [pushed, twisted] = [0, 0];
  const ax = b.map(() => 0);
  const ay = b.map(() => 0);
  for (let t = 0; t < 180; t++) {
    ax.fill(0);
    ay.fill(0);
    accelerate(b, forces, ax, ay, "all");
    const next = advance(b, laws, -1, NOWHERE);
    // A body that falls into the sun ends the trial at the moment before.
    if (next.some((p) => p.gone)) break;
    for (const [i, p] of b.entries()) {
      const a = Math.hypot(ax[i] ?? 0, ay[i] ?? 0);
      pushed += p.m * a * TICK;
      twisted += p.m * a * Math.hypot(p.x - MIDDLE[0], p.y - MIDDLE[1]) * TICK;
    }
    b = next;
    last = totals(b);
  }
  if (pushed === 0) return { momentum: 0, angularMomentum: 0, acted: false };
  return {
    momentum: Math.hypot(last.px - first.px, last.py - first.py) / pushed,
    angularMomentum: Math.abs(last.turn - first.turn) / twisted,
    acted: true,
  };
}

/**
 * One body's closed path for the work test: an ellipse about a point near the middle, gone round `laps` times at an
 * uneven pace. The four are nested, and the laps are chosen so that no group of bodies has windings that add to
 * nothing (a sideways push that weakens as 1/distance does work only in proportion to how often one body goes
 * round another, and with unlucky laps that sum is zero).
 */
interface Loop { readonly cx: number; readonly cy: number; readonly a: number; readonly b: number; readonly tilt: number; readonly laps: number; readonly phase: number; readonly sway: number }
const LOOPS: readonly Loop[] = [
  { cx: 14, cy: 9, a: 34, b: 26, tilt: 0.3, laps: 1, phase: 0, sway: 0.08 },
  { cx: -8, cy: 6, a: 92, b: 80, tilt: 1.1, laps: 2, phase: 1, sway: 0.05 },
  { cx: 10, cy: -14, a: 175, b: 140, tilt: -0.4, laps: -4, phase: 2.2, sway: 0.03 },
  { cx: 5, cy: -5, a: 262, b: 228, tilt: 0.7, laps: 5, phase: 4, sway: 0.02 },
];
const LOOP_STEPS = 36000;
const LOOP_SECONDS = 6;

function onLoop(loop: Loop, part: number, scale: number): readonly [number, number] {
  const turn = 2 * Math.PI * (loop.laps * part + loop.sway * Math.sin(2 * Math.PI * part)) + loop.phase;
  const [x, y] = [loop.a * Math.cos(turn), loop.b * Math.sin(turn)];
  const [c, s] = [Math.cos(loop.tilt), Math.sin(loop.tilt)];
  return [MIDDLE[0] + scale * (loop.cx + x * c - y * s), MIDDLE[1] + scale * (loop.cy + x * s + y * c)];
}

/**
 * Carries the four bodies round closed paths, each winding about the middle and about the others, and adds up the
 * work the law does. A law that keeps energy does no work in sum. The answer is the sum as a share of the most work
 * the law's pushes could have done over those distances.
 */
function loopWork(law: ForceLaw, scale: number): number {
  const forces = [{ terms: law.terms, s: 1 }];
  const dt = LOOP_SECONDS / LOOP_STEPS;
  let at = LOOPS.map((loop) => onLoop(loop, 0, scale));
  let [net, gross] = [0, 0];
  const ax = LOOPS.map(() => 0);
  const ay = LOOPS.map(() => 0);
  for (let n = 1; n <= LOOP_STEPS; n++) {
    const to = LOOPS.map((loop) => onLoop(loop, n / LOOP_STEPS, scale));
    const b = at.map(([x, y], id): Body => {
      const [x2, y2] = to[id] ?? [x, y];
      return { id, x: (x + x2) / 2, y: (y + y2) / 2, vx: (x2 - x) / dt, vy: (y2 - y) / dt, m: MASS[id] ?? UNIT.planet, gone: false };
    });
    ax.fill(0);
    ay.fill(0);
    accelerate(b, forces, ax, ay, "all");
    for (const [i, p] of b.entries()) {
      const work = p.m * ((ax[i] ?? 0) * p.vx + (ay[i] ?? 0) * p.vy) * dt;
      net += work;
      gross += p.m * Math.hypot(ax[i] ?? 0, ay[i] ?? 0) * Math.hypot(p.vx, p.vy) * dt;
    }
    at = to;
  }
  return gross === 0 ? 0 : Math.abs(net) / gross;
}

function measureForce(law: ForceLaw): Measured {
  const range = smallestRange(law);
  const energyShare = Math.max(loopWork(law, 1), Number.isFinite(range) ? loopWork(law, range / 300) : 0);
  let [momentum, angularMomentum, acted] = [0, 0, false];
  for (const s of settings(law)) {
    const run = runForce(law, s);
    momentum = Math.max(momentum, run.momentum);
    angularMomentum = Math.max(angularMomentum, run.angularMomentum);
    acted ||= run.acted;
  }
  return { energy: energyShare, momentum, angularMomentum, acted };
}

/** Two of the law's bodies sent past each other so that they just clip: what the meeting did to the three totals. */
function runContact(law: ContactLaw, value: number): Measured {
  const rule = activeOf(law, value).touch;
  const [i, j] = law.bodies;
  if (rule === undefined || i === undefined || j === undefined) return { energy: 0, momentum: 0, angularMomentum: 0, acted: false };
  const [mi, mj] = [MASS[i] ?? UNIT.planet, MASS[j] ?? UNIT.planet];
  let b: Body[] = [
    { id: 0, x: 1e6, y: 1e6, vx: 0, vy: 0, m: 1, gone: true }, { id: 1, x: 1e6, y: 1e6, vx: 0, vy: 0, m: 1, gone: true },
    { id: 2, x: 1e6, y: 1e6, vx: 0, vy: 0, m: 1, gone: true }, { id: 3, x: 1e6, y: 1e6, vx: 0, vy: 0, m: 1, gone: true },
  ];
  b[i] = { id: i, x: MIDDLE[0] - 40, y: MIDDLE[1] + 30, vx: 60, vy: 0, m: mi, gone: false };
  b[j] = { id: j, x: MIDDLE[0] + 40, y: MIDDLE[1] + 30 + rule.distance / 2, vx: -50, vy: 8, m: mj, gone: false };
  const first = totals(b);
  const slim = (mi * mj) / (mi + mj);
  const closing = Math.hypot(110, 8);
  const laws: Laws = { ...BARE, touches: [rule] };
  for (let t = 0; t < 120; t++) b = advance(b, laws, -1, NOWHERE);
  const last = totals(b);
  const moved = b[i]?.gone === true || b[j]?.gone === true || b[i]?.vx !== 60;
  return {
    energy: Math.abs(last.kinetic - first.kinetic) / (0.5 * slim * closing * closing),
    momentum: Math.hypot(last.px - first.px, last.py - first.py) / (slim * closing),
    angularMomentum: Math.abs(last.turn - first.turn) / (slim * closing * rule.distance),
    acted: moved,
  };
}

/** The first table (a sun, three planets on circles) under gravity or air, with the drift at work for four seconds. */
function runDrift(law: DriftLaw, value: number): Measured {
  const base: Laws = { ...BARE, gravity: true, drag: law.of === "air", loss: 0.3 };
  const planets = [70, 115, 165].map((r, n): Body => {
    const v = circleSpeed(r, base);
    const a = n * 2.1;
    return { id: n + 1, x: MIDDLE[0] + r * Math.cos(a), y: MIDDLE[1] + r * Math.sin(a), vx: v * Math.sin(a), vy: -v * Math.cos(a), m: UNIT.planet, gone: false };
  });
  const orbiting = totals(planets).kinetic;
  // The whole table is given a slow slide as well, so that its total momentum is not nothing to begin with.
  let b: Body[] = [{ id: 0, x: MIDDLE[0], y: MIDDLE[1], vx: 0, vy: 0, m: UNIT.sun, gone: false }, ...planets].map((p) => ({ ...p, vx: p.vx + 20, vy: p.vy - 12 }));
  const first = totals(b);
  const firstEnergy = energy(b, base);
  let log = 0;
  let laws = base;
  for (let t = 0; t < 240; t++) {
    log = drifted(log, law, value, TICK);
    laws = law.of === "gravity" ? { ...base, pull: Math.exp(log) } : { ...base, loss: 0.3 * Math.exp(log) };
    b = advance(b, laws, -1, NOWHERE);
  }
  const last = totals(b);
  const moving = Math.hypot(first.px, first.py);
  const swinging = planets.reduce((sum, p) => sum + p.m * Math.hypot(p.vx, p.vy) * Math.hypot(p.x - MIDDLE[0], p.y - MIDDLE[1]), 0);
  return {
    energy: Math.min(1, Math.abs(energy(b, laws) - firstEnergy) / orbiting),
    momentum: Math.hypot(last.px - first.px, last.py - first.py) / moving,
    angularMomentum: Math.abs(last.turn - first.turn) / swinging,
    acted: value !== 0,
  };
}

/** Runs the law by itself and reports the largest share by which each quantity changed. */
export function measure(law: Law): Measured {
  if (law.kind === "force") return measureForce(law);
  let worst: Measured = { energy: 0, momentum: 0, angularMomentum: 0, acted: false };
  for (const value of settings(law)) {
    const m = law.kind === "contact" ? runContact(law, value) : runDrift(law, value);
    worst = { energy: Math.max(worst.energy, m.energy), momentum: Math.max(worst.momentum, m.momentum), angularMomentum: Math.max(worst.angularMomentum, m.angularMomentum), acted: worst.acted || m.acted };
  }
  return worst;
}

/** A share as a learner or a model can read it: "34%", "0.02%", or for the very small "3 parts in a trillion". */
export function share(x: number): string {
  if (x >= 0.001) return `${x >= 0.1 ? Math.round(x * 100) : Number((x * 100).toPrecision(2))}%`;
  if (x === 0) return "nothing at all";
  const power = Math.ceil(-Math.log10(x) / 3) * 3;
  const names: Record<number, string> = { 6: "a million", 9: "a billion", 12: "a trillion", 15: "a thousand trillion", 18: "a million trillion" };
  return `${Math.max(1, Math.round(x * 10 ** power))} part${Math.round(x * 10 ** power) > 1 ? "s" : ""} in ${names[power] ?? `10^${power}`}`;
}

const TRIAL: Record<Law["kind"], Record<keyof Keeps, string>> = {
  force: {
    momentum: "with this law alone acting on the four bodies for 3 seconds, their total momentum changed by {x} of all the pushing the law did",
    angularMomentum: "with this law alone acting on the four bodies for 3 seconds, their total angular momentum about the middle changed by {x} of all the twisting the law could do",
    energy: "carrying the four bodies round closed paths that wind about the middle and about each other, the law's work did not cancel: {x} of the most it could have done was left over",
  },
  contact: {
    momentum: "when two bodies were sent to clip each other, total momentum changed by {x} of the momentum they met with",
    angularMomentum: "when two bodies were sent to clip each other off-center, total angular momentum changed by {x} of what the glancing meeting carried (bodies here are points and cannot spin)",
    energy: "when two bodies were sent to clip each other, {x} of the energy of their approach was lost or gained",
  },
  drift: {
    momentum: "over 4 seconds on the first table with the drifting law on, total momentum changed by {x} of what the table began with",
    angularMomentum: "over 4 seconds on the first table with the drifting law on, total angular momentum changed by {x} of the planets' own",
    energy: "over 4 seconds on the first table with the drifting law on, total energy changed by {x} of the planets' energy of motion",
  },
};
const QUANTITIES = ["energy", "momentum", "angularMomentum"] as const;

/** Reads a record, bounds it, measures it, and holds its claims to the measurement. */
export function checkLaw(record: unknown): Checked | NotChecked {
  const read = readLaw(record);
  if (!read.ok) return read;
  const { law } = read;
  const measured = measure(law);
  if (!measured.acted) return { ok: false, measured, problems: ["In the program's trial this law did nothing at all: no body was pushed. Widen its range or change which bodies it acts on."] };
  const keeps: Keeps = { energy: measured.energy < KEPT, momentum: measured.momentum < KEPT, angularMomentum: measured.angularMomentum < KEPT };
  const problems: string[] = [];
  for (const q of QUANTITIES) {
    if (law.conserves[q] === keeps[q]) continue;
    const trial = TRIAL[law.kind][q].replace("{x}", share(measured[q]));
    problems.push(keeps[q]
      ? `"conserves.${q}" says false, but the program measured that this law DOES keep it (it changed by ${share(measured[q])}, which is rounding). Set it to true.`
      : `"conserves.${q}" says true, but the program measured otherwise: ${trial}. Set it to false, or change the law so that it does keep it.`);
  }
  return problems.length > 0 ? { ok: false, problems, measured } : { ok: true, law, measured, keeps };
}
