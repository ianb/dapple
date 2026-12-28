// Twelve pendulums let go together. Each is a little shorter than the one in front of it, so in one minute the
// nearest makes 10 swings, the next 11, and the farthest 21. They drift out of step into waves, pairs and
// scatter, and at the minute they are together again. Each rings its own note when it comes back to the right.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice } from "@ianb/dapple";

export const size = { width: 640, height: 640 };
export const accepts = {
  time: "always",
  pointer: ["down"],
  keys: [" "], hint: "Space or a press lets them go again",
} as const satisfies AcceptsDecl;

const COUNT = 12;
/** Ticks in one round: a minute at 60 ticks a second. */
const ROUND = 3600;
const SLOWEST = 10;
/** The widest a pendulum swings, in radians. */
const SWING = 0.36;

interface Ring { readonly n: number; readonly i: number; readonly tick: number; readonly note: string }
interface Model { readonly from: number; readonly now: number; readonly rings: readonly Ring[]; readonly rung: number }

export function init(): Model {
  return { from: 0, now: 0, rings: [], rung: 0 };
}

/** How many swings pendulum `i` has made `ticks` after the release. */
const swings = (i: number, ticks: number): number => ((SLOWEST + i) * ticks) / ROUND;

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "pointer" || (msg.type === "key" && msg.phase === "down")) {
    u.handled("release");
    return { ...m, from: m.now, rings: m.rings };
  }
  if (msg.type !== "tick") return { ...m };
  const [before, after] = [m.now - m.from, msg.tick - m.from];
  // A pendulum rings as it finishes a swing: when its count of swings passes a whole number.
  const rung = Array.from({ length: COUNT }, (_, i) => i).filter((i) => after > 0 && Math.floor(swings(i, after)) > Math.floor(swings(i, before)));
  const rings = rung.map((i, k): Ring => ({ n: m.rung + k, i, tick: msg.tick, note: u.scaleNote(i - 5, { root: "C5" }) }));
  // Keep what is still sounding or still lit: the last second and a half.
  return { ...m, now: msg.tick, rung: m.rung + rings.length, rings: [...m.rings.filter((r) => msg.tick - r.tick < 90), ...rings] };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.rings.map((r): Voice => ({ id: `ring-${r.n}`, at: r.tick, kind: "note", instrument: "kalimba", note: r.note, gain: 0.16 }));
}

export function summary(m: DeepReadonly<Model>) {
  return { seconds: Math.round((m.now - m.from) / 60), rung: m.rung };
}

const NIGHT = "#0e1120";
/** The longest string, in pixels at the front. */
const LONGEST = 468;
const TRAIL = Array.from({ length: 16 }, (_, k) => 16 - k);
const TOP: readonly [number, number] = [320, 70];
/** Farther back is smaller: the row runs away from the eye. */
const depth = (i: number): number => 1 + i * 0.105;
/** A pendulum's length goes as one over its rate squared. */
const length = (i: number): number => LONGEST * (SLOWEST / (SLOWEST + i)) ** 2;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const ticks = m.now - m.from;
  const at = (i: number, when: number): [number, number] => {
    const angle = SWING * Math.cos(Math.PI * 2 * swings(i, when));
    const reach = length(i) / depth(i);
    return [TOP[0] + Math.sin(angle) * reach, TOP[1] + Math.cos(angle) * reach];
  };
  // Farthest first, so the near ones are drawn over them.
  const order = Array.from({ length: COUNT }, (_, k) => COUNT - 1 - k);
  const lit = (i: number): number => Math.max(0, ...m.rings.filter((r) => r.i === i).map((r) => 1 - (m.now - r.tick) / 50));
  return [
    d.background(NIGHT),
    order.map((i) => {
      const bob = at(i, ticks);
      return d.line(TOP[0], TOP[1], bob[0], bob[1], { stroke: "#9aa3c7", strokeWidth: 1.1 / depth(i), opacity: 0.55 / depth(i) });
    }),
    // Where each bob has just been: a streak of marks one tick apart, thinning and fading behind it.
    order.map((i) => TRAIL.map((back) => {
      const [x, y] = at(i, ticks - back);
      return d.circle(x, y, (10 * (1 - back / 20)) / depth(i), { fill: "#d9a05b", opacity: 0.11 * (1 - back / 18) });
    })),
    d.group({ effects: { glow: { blur: 7, color: "#ffb866", strength: 1.6 } } },
      order.map((i) => {
        const [x, y] = at(i, ticks);
        return d.circle(x, y, (11 + lit(i) * 3) / depth(i), { fill: `color-mix(in oklab, #d9a05b, #fff3d6 ${Math.round(lit(i) * 100)}%)` });
      })),
  ];
}
