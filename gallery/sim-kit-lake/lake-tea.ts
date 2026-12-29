// The model: phosphorus in a lake's water, after Carpenter, Ludwig & Brock (1999), in the scaled form
//   dx/dt = a − b·x + x^q / (1 + x^q)
// x is phosphorus in the water (in units of m, the level at which the mud's recycling runs at half its maximum),
// a the loading from the land, b the loss rate, and the last term the recycling from the mud, which switches on
// steeply once the water is rich. Rates are in units of r, the recycling's maximum; time in units of m/r.
// Everything about the model is in this file; figure.ts only draws it. It is checked without a screen by a Node script (numbers in about.md).
import { integrate, type Flow, type ParamsOf, type ParamSpecs, type SimDef } from "./simkit-tea.js";

export const PARAMS = {
  loading: { label: "Phosphorus washed in from the land", unit: "", min: 0, max: 0.2, default: 0.04, step: 0.002, driven: true, meaning: "Phosphorus entering the water per unit time, from fertilizer, manure and sewage: the one thing people control." },
  loss: { label: "Losses from the water", unit: "", min: 0.3, max: 0.9, default: 0.55, step: 0.01, meaning: "The share of the water's phosphorus that sinks to the mud or leaves by the outflow, per unit time. Deep, cold, fast-flushed lakes have a high one." },
  steep: { label: "How sharply the mud kicks in", unit: "", min: 2, max: 8, default: 2, step: 1, meaning: "How suddenly the mud starts giving phosphorus back as the water gets richer. Shallow, warm lakes are steeper." },
} as const satisfies ParamSpecs;
export type P = ParamsOf<typeof PARAMS>;

/** `sweep` is the way the loading is moving by itself: 1 rising, -1 falling, 0 held where the reader put it. */
export interface World { stocks: { water: number }; sweep: number }
/** The unattended sweep: the loading goes up to SWEEP[1] and down to SWEEP[0], this much per unit time, slowly enough that the lake nearly keeps up. */
export const SWEEP = [0.02, 0.12] as const;
const SWEEP_RATE = 0.0004;

/** The mud's recycling at water phosphorus x: near zero in a clear lake, near 1 (its maximum) in a rich one. */
export const recycling = (x: number, q: number): number => x ** q / (1 + x ** q);

export const FLOWS: readonly Flow<"water", P>[] = [
  { name: "loading", to: "water", unit: "r", meaning: "washed in from the land", rate: (_, p) => p.loading },
  { name: "loss", from: "water", unit: "r", meaning: "sinks to the mud or flows out", rate: (s, p) => p.loss * s.water },
  { name: "recycling", to: "water", unit: "r", meaning: "released again by the mud", rate: (s, p) => recycling(s.water, p.steep) },
];

/** The loading that would hold the water steady at x: the curve of equilibria, read sideways. */
export const holding = (x: number, p: Pick<P, "loss" | "steep">): number => p.loss * x - recycling(x, p.steep);

/** Phosphorus at or above this reads as a turbid, algae-green lake: the recycling is past half its maximum. */
export const TURBID = 1;
const X_MAX = 3;

export interface Folds {
  /** Loading above which the clear state no longer exists, and the phosphorus there; undefined when the lake has one state only. */
  readonly tip?: { readonly a: number; readonly x: number };
  /** Loading below which the turbid state no longer exists. Negative means no cut in loading can bring the lake back. */
  readonly back?: { readonly a: number; readonly x: number };
}
/** Where the curve of equilibria folds, found by scanning it: a local top is the tipping point, the bottom after it the way back. */
export function folds(p: Pick<P, "loss" | "steep">): Folds {
  const n = 3000;
  const at = (i: number): number => holding((i / n) * X_MAX, p);
  let tip: Folds["tip"];
  for (let i = 1; i < n; i++) {
    const [lo, mid, hi] = [at(i - 1), at(i), at(i + 1)];
    if (tip === undefined && mid > lo && mid >= hi) tip = { a: mid, x: (i / n) * X_MAX };
    else if (tip !== undefined && mid < lo && mid <= hi) return { tip, back: { a: mid, x: (i / n) * X_MAX } };
  }
  return {};
}
/** Reversible: one state for each loading. Hysteretic: two over a range, and a way back. Irreversible: no way back by loading alone. */
export function regime(p: Pick<P, "loss" | "steep">): "reversible" | "hysteretic" | "irreversible" {
  const f = folds(p);
  return f.back === undefined ? "reversible" : f.back.a > 0 ? "hysteretic" : "irreversible";
}

export const LAKE: SimDef<World, typeof PARAMS> = {
  name: "A lake with a tipping point",
  headline: "Undoing the pollution does not undo the green",
  explain: "Phosphorus washes into a lake from farmland. Past a certain amount the mud starts giving it back and the water turns green. Watch where it tips, and how much further back it must go to clear.",
  about: "Phosphorus in the water of a lake. It is washed in from the land, lost to the mud and the outflow, and given back by the mud, slowly while the water is clear and fast once it is rich. Rich water grows algae and turns green and murky (the lake is then called eutrophic).",
  unit: "time unit",
  dt: 0.1,
  speeds: [5, 20, 80],
  opening: { speed: 1 },
  params: PARAMS,
  measures: {
    water: { label: "phosphorus in the water", unit: "", step: 0.01 },
    loading: { label: "phosphorus washed in", unit: "", step: 0.001 },
  },
  assumptions: [
    "The lake is one well-mixed box: no depth, no bays, no seasons.",
    "The mud's store of phosphorus never runs down or builds up, so recycling depends only on the water. (The paper's authors later added the mud as a second, slow stock; this figure does not.)",
    "Recycling follows one S-shaped curve, x^q / (1 + x^q). Its shape is a convenient form, not a measured one.",
    "Nothing is random: no wet years, no storms except the one you send. The loading moves only as you move it, or in the slow steady sweep the figure opens with (0.0004 per unit time, between 0.02 and 0.12).",
    "Amounts are scaled. Phosphorus is counted in units of m, the level at which recycling is half its maximum; rates in units of r, that maximum; time in units of m/r. No real lake's numbers are used, so nothing here is in grams or years.",
    "The default loss rate, 0.55, is chosen to give a lake that tips and can be brought back; it is not from a measurement. With q = 2 the lake is irreversible below b = 0.5 and reversible above about 0.65.",
  ],
  sources: [
    "Carpenter, S. R., Ludwig, D. & Brock, W. A. (1999). Management of eutrophication for lakes subject to potentially irreversible change. Ecological Applications 9(3), 751–771. https://doi.org/10.1890/1051-0761(1999)009[0751:MOEFLS]2.0.CO;2",
    "Carpenter, S. R., Brock, W. A. & Hanson, P. (1999). Ecological and social dynamics in simple models of ecosystem management. Conservation Ecology 3(2), 4 (the recycling term and its symbols). https://hdl.handle.net/10535/2674",
    "The scaled form and the b = 1/2 threshold for q = 2 as printed in a review: https://www.mdpi.com/2071-1050/13/24/13763/htm",
  ],
  init: () => ({ stocks: { water: 0.08 }, sweep: 0 }),
  // The figure opens with the loading already sweeping; the bare start (and every check) holds it still.
  open: (w) => { w.sweep = 1; },
  step(w, c) {
    integrate(FLOWS, w.stocks, c.p, c.t, c.dt, "rk4");
    if (w.sweep > 0 && c.p.loading >= SWEEP[1]) w.sweep = -1;
    else if (w.sweep < 0 && c.p.loading <= SWEEP[0]) w.sweep = 1;
  },
  // The model moves its own parameter: while sweeping, the loading creeps the way `sweep` points.
  ramp: (w, c) => (w.sweep === 0 ? undefined : { loading: c.p.loading + w.sweep * SWEEP_RATE * c.dt }),
  // A hand on the loading slider takes it over.
  onParam(w, c) { if (c.name === "loading") w.sweep = 0; },
  measure: (w, p) => ({ water: w.stocks.water, loading: p.loading }),
};

/** A storm's worth of phosphorus stirred into the water at once. */
export const STORM = 0.4;
