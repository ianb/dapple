// The tune, and where it puts each ball. Three parts over a 64-step round, eight steps to a bar; a number is a
// step of the C major scale to land on at that step, and a gap is time in the air.
const _ = null;
type Part = readonly (number | null)[];

const MELODY: Part = [
  4, _, 2, 4, 5, _, 4, _, 2, _, 0, 2, 4, _, _, _, 5, _, 4, 5, 7, _, 5, _, 4, _, 2, 1, 0, _, _, _,
  7, _, 5, 7, 8, _, 7, _, 5, _, 4, 5, 7, _, _, _, 8, _, 7, 5, 4, _, 5, _, 2, _, 1, 2, 0, _, _, _,
];
const MIDDLE: Part = [
  _, _, 2, _, _, _, 2, _, _, _, 0, _, _, _, 2, _, _, _, 0, _, _, _, 3, _, _, _, 1, _, _, _, 1, _,
  _, _, 2, _, _, _, 4, _, _, _, 2, _, _, _, 0, _, _, _, 3, _, _, _, 0, _, _, _, 1, _, _, _, 4, _,
];
const BASS: Part = [
  0, _, _, _, 0, _, 4, _, -2, _, _, _, -2, _, 2, _, -4, _, _, _, -4, _, 0, _, -3, _, _, _, -3, _, 1, _,
  0, _, _, _, 0, _, 4, _, -2, _, _, _, -2, _, 2, _, -4, _, _, _, -4, _, 0, _, -3, _, _, _, -3, _, -3, _,
];

export interface Voice3 { readonly part: Part; readonly root: string; readonly instrument: "marimba" | "kalimba" | "epiano"; readonly gain: number; readonly radius: number; readonly row: number; readonly place: (step: number) => number }

/** The three balls: what each plays, how big it is, which row of tiles it keeps to and which tile a note is. */
export const VOICES: readonly Voice3[] = [
  { part: MELODY, root: "C5", instrument: "marimba", gain: 0.3, radius: 0.3, row: 2, place: (s) => s - 4 },
  { part: MIDDLE, root: "C4", instrument: "kalimba", gain: 0.2, radius: 0.38, row: 0, place: (s) => s * 2 - 4 },
  { part: BASS, root: "C3", instrument: "epiano", gain: 0.3, radius: 0.56, row: -2, place: (s) => s + 1 },
];

export const STEPS = 64;
/** Ticks to a step: an eighth note at 120 beats a minute. */
export const STEP_TICKS = 15;
const GRAVITY = 15;

interface Landing { readonly step: number; readonly tile: number }

/** The landings either side of a moment, in steps since the start (the round repeats for ever). */
function around(v: Voice3, steps: number): readonly [Landing, Landing] {
  const landings = v.part.flatMap((s, i) => (s === null ? [] : [{ step: i, tile: v.place(s) }]));
  const round = Math.floor(steps / STEPS);
  const inRound = steps - round * STEPS;
  const next = landings.findIndex((l) => l.step > inRound);
  const first = landings[0] ?? { step: 0, tile: 0 };
  const last = landings.at(-1) ?? first;
  const a = next === -1 ? last : next === 0 ? { ...last, step: last.step - STEPS } : (landings[next - 1] ?? first);
  const b = next === -1 ? { ...first, step: first.step + STEPS } : (landings[next] ?? first);
  return [{ ...a, step: a.step + round * STEPS }, { ...b, step: b.step + round * STEPS }];
}

/** Where a ball is at a tick, as [x, y, z, radius], and the tile it last struck with the seconds since. */
export function ball(v: Voice3, tick: number): { readonly at: readonly [number, number, number, number]; readonly struck: readonly [number, number, number] } {
  const steps = tick / STEP_TICKS;
  const [a, b] = around(v, steps);
  const flight = ((b.step - a.step) * STEP_TICKS) / 60;
  const u = (steps - a.step) / (b.step - a.step);
  // A hop under gravity: the longer it is in the air, the higher it has to go.
  const y = 0.5 * GRAVITY * flight * flight * u * (1 - u);
  return { at: [a.tile + (b.tile - a.tile) * u, v.radius + y, v.row, v.radius], struck: [a.tile, v.row, (u * flight)] };
}
