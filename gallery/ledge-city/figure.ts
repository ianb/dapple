// Ledge city: a rock without top or bottom, crowded with round shelves, each with a dark underside, drips
// hanging from its rim and sometimes thin spires. Press the top or the bottom of the page, or the up and down
// arrows, to climb or go down: the page turns. The manner is after Mark Kistler's "Secret City" drawings from
// 1980s public television (see about.md): dark marker and grey shadow on ochre paper, everything stacked and overlapping.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice, Wake } from "@ianb/dapple";
import { HEIGHT, WIDTH, page } from "./city-tea.js";

export const size = { width: WIDTH, height: HEIGHT };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["down"],
  keys: ["ArrowUp", "ArrowDown"], hint: "Up and down arrows, or press top or bottom",
} as const satisfies AcceptsDecl;

/** Ticks a page takes to turn, and how far it moves: most of a page, so the last shelves seen stay in view. */
const TURN = 40;
const STRIDE = 460;
interface Model { readonly salt: number; readonly at: number; readonly from: number | null; readonly turned: number; readonly trips: number }

export function init(u: UpdateTools<typeof accepts>): Model {
  return { salt: Math.floor(u.random() * 1000), at: 0, from: null, turned: 0, trips: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "tick") return m.from === null ? { ...m } : { ...m, turned: m.turned + 1, from: m.turned + 1 >= TURN ? null : m.from };
  if (m.from !== null) return { ...m };
  const way = msg.type === "key" ? (msg.phase !== "down" ? 0 : msg.key === "ArrowUp" ? -1 : 1) : msg.type === "pointer" ? (msg.y < HEIGHT / 2 ? -1 : 1) : 0;
  if (way === 0) return { ...m };
  u.handled(way < 0 ? "climb" : "descend");
  return { ...m, from: m.at, at: m.at + way, turned: 0, trips: m.trips + 1 };
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.from === null ? "never" : "next";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.trips > 0 ? [{ id: `trip-${m.trips}`, at: "now", kind: "sample", name: "knock", variant: m.trips, gain: 0.2 }] : [];
}

export function summary(m: DeepReadonly<Model>) {
  return { page: m.at, trips: m.trips };
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  // A page is recorded once for the height it shows; a turn slides between two of them.
  const shown = (n: number) => d.symbol({ key: "page", deps: [n, m.salt], width: WIDTH, height: HEIGHT }, () => page(d, n * STRIDE, m.salt));
  if (m.from === null) return d.use(shown(m.at), 0, 0);
  const u = Math.min(1, m.turned / TURN);
  const slide = u * u * (3 - 2 * u) * STRIDE * (m.at - m.from);
  return [d.use(shown(m.from), 0, -slide), d.use(shown(m.at), 0, STRIDE * (m.at - m.from) - slide)];
}
