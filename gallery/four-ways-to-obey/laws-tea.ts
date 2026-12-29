// Five claims about how the dot answers a kick. Each has an exact statement over a recorded run: `test` looks for a
// counterexample in the run and says where it is. Three are false in the world where kicks add up; two are what that
// world does, so no run there can break them.
import type { Vec2 } from "@ianb/dapple";
import { ALONE, OPPOSITE, UNIT, speed } from "./world-tea.js";
import type { Run } from "./world-tea.js";

export interface Finding {
  readonly broken: boolean;
  /** What the run shows about the claim, in a sentence. */
  readonly note: string;
  /** Where on the trail the counterexample is. */
  readonly at?: Vec2;
}

export interface Law {
  readonly id: string;
  readonly text: string;
  /** Whether it is true where kicks add up. */
  readonly holds: boolean;
  /** For a true claim, why it stands; for a false one, a hint toward the run that breaks it. */
  readonly more: string;
  readonly test: (run: Run) => Finding;
}

const EPS = 1e-9;
const same = (a: Vec2, b: Vec2): boolean => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** A velocity in words. */
export function heading(v: Vec2): string {
  const across = v[0] > EPS ? "right" : v[0] < -EPS ? "left" : "";
  const along = v[1] > EPS ? "down" : v[1] < -EPS ? "up" : "";
  if (across === "" && along === "") return "at rest";
  if (across === "") return `moving straight ${along}`;
  if (along === "") return `moving straight ${across}`;
  return `moving ${along} and to the ${across}`;
}

const ordinal = (i: number): string => `Kick ${i + 1}`;

/** "It always moves in the direction of the last kick": after every kick the motion is along that kick and nowhere else. */
function lastKick(run: Run): Finding {
  const i = run.kicks.findIndex((k) => {
    const [ux, uy] = UNIT[k.dir];
    const along = k.after[0] * ux + k.after[1] * uy;
    const across = k.after[0] * uy - k.after[1] * ux;
    return !(along > EPS && Math.abs(across) < EPS);
  });
  const k = run.kicks[i];
  if (k === undefined) return { broken: false, note: "After every kick in that run it did move the way of the kick: each kick was along the line it was already on." };
  return { broken: true, at: k.at, note: `${ordinal(i)} was ${k.dir}, and after it the dot was ${heading(k.after)}.` };
}

/** "A kick to the left always makes it go left": after every left kick the dot has some leftward motion. */
function leftGoesLeft(run: Run): Finding {
  if (!run.kicks.some((k) => k.dir === "left")) return { broken: false, note: "There is no kick to the left in that run." };
  const i = run.kicks.findIndex((k) => k.dir === "left" && k.after[0] > -EPS);
  const k = run.kicks[i];
  if (k === undefined) return { broken: false, note: "Every kick to the left in that run did leave it moving leftward." };
  return { broken: true, at: k.at, note: `${ordinal(i)} was to the left, and after it the dot was ${heading(k.after)}.` };
}

/** "If you stop kicking, it stops": no stretch of two seconds without a kick ends with the dot moving as fast as it began. */
function stopsAlone(run: Run): Finding {
  for (const mark of run.wake) {
    const i = run.kicks.findLastIndex((k) => k.t < mark.t);
    const k = run.kicks[i];
    if (k === undefined || mark.t - k.t < ALONE) continue;
    if (speed(mark.v) > EPS && speed(mark.v) >= speed(k.after) - EPS) {
      return { broken: true, at: mark.p, note: `After ${ordinal(i).toLowerCase()} it was left alone for two seconds, and at the end it was going exactly as fast as at the start.` };
    }
  }
  return { broken: false, note: "In that run the dot was never left alone for two full seconds while it was moving, or it slowed while it was." };
}

/** "Every kick adds one step of speed in its own direction": each kick changes the velocity by exactly the kick's unit. */
function oneStep(run: Run): Finding {
  const i = run.kicks.findIndex((k) => !same([k.after[0] - k.before[0], k.after[1] - k.before[1]], UNIT[k.dir]));
  const k = run.kicks[i];
  if (k === undefined) {
    const n = run.kicks.length;
    return { broken: false, note: `${n === 1 ? "The one kick" : `All ${n} kicks`} in that run changed its speed by exactly one step in the kick's own direction. Watch the two bars as you kick.` };
  }
  return { broken: true, at: k.at, note: `${ordinal(i)} was ${k.dir}, and it did not change the dot's motion by one step ${k.dir}.` };
}

/** "Two opposite kicks in a row leave its motion as it was": after the second, the velocity is what it was before the first. */
function undoes(run: Run): Finding {
  let pairs = 0;
  for (const [i, k] of run.kicks.entries()) {
    const next = run.kicks[i + 1];
    if (next === undefined || next.dir !== OPPOSITE[k.dir]) continue;
    pairs++;
    if (!same(next.after, k.before)) {
      return { broken: true, at: next.at, note: `${ordinal(i)} and ${ordinal(i + 1).toLowerCase()} were opposite, and after them the dot was ${heading(next.after)}, not ${heading(k.before)} as before.` };
    }
  }
  if (pairs === 0) return { broken: false, note: "That run has no two opposite kicks in a row to test it with." };
  return { broken: false, note: `In that run a kick was followed by its opposite ${pairs === 1 ? "once" : `${pairs} times`}, and each time the dot ended up moving exactly as before.` };
}

export const LAWS: readonly Law[] = [
  { id: "left", text: "A kick to the left always makes it go left.", holds: false, test: leftGoesLeft, more: "A hint: get it moving right, and fast, before you kick left." },
  { id: "step", text: "Every kick adds one step of speed in its own direction, whatever the dot was doing.", holds: true, test: oneStep, more: "No run breaks this one. A kick never sets the motion. It adds one step to it, which is why a kick across the motion gives a diagonal." },
  { id: "alone", text: "If you stop kicking, it stops.", holds: false, test: stopsAlone, more: "A hint: one kick, then hands off for two seconds." },
  { id: "undo", text: "Two opposite kicks, one after the other, leave its motion as it was.", holds: true, test: undoes, more: "No run breaks this one. Each kick adds one step, so a kick and its opposite add up to nothing. That is also the only brake here: kick against the motion." },
  { id: "last", text: "It always moves in the direction of the last kick.", holds: false, test: lastKick, more: "A hint: kick across the way it is moving." },
];
