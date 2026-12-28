// Worlds next door: an endless maze, each room of it a little floating world drawn in marker, joined to its
// neighbors by tubes. Press a tube, or an arrow key, to travel down it: the page turns to the next world. The
// drawing manner is after Mark Kistler's 1980s public-television drawing lessons (see about.md): flattened circles,
// overlapping, shading on one side, a shadow from everything, and far things small and high.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice, Wake } from "@ianb/dapple";
import { emsTech, strokeText } from "@ianb/dapple/lettering";
import { HEIGHT, STEP, WAY_NAMES, WIDTH, named, ways, world, type Page } from "./world-tea.js";

export const size = { width: WIDTH, height: HEIGHT };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["down"],
  keys: ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"], hint: "Arrow keys or a press on a tube to travel",
} as const satisfies AcceptsDecl;

/** Ticks a page takes to turn. */
const TURN = 34;
/** `turned` counts the ticks of the page turn under way. */
interface Model { readonly salt: number; readonly at: Page; readonly from: Page | null; readonly way: number; readonly turned: number; readonly trips: number; readonly bumps: number }

export function init(u: UpdateTools<typeof accepts>): Model {
  return { salt: Math.floor(u.random() * 1000), at: { x: 0, y: 0 }, from: null, way: 0, turned: 0, trips: 0, bumps: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "tick") return m.from === null ? { ...m } : { ...m, turned: m.turned + 1, from: m.turned + 1 >= TURN ? null : m.from };
  if (m.from !== null) return { ...m };
  const way = msg.type === "key"
    ? (msg.phase === "down" ? ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"].indexOf(msg.key) : -1)
    : msg.type === "pointer" ? WAY_NAMES.findIndex((name) => msg.target === `go-${name}`) : -1;
  if (way < 0) return { ...m };
  // No tube that way: a dull knock, and the page stays.
  if (ways(m.at, m.salt)[way] !== true) return { ...m, bumps: m.bumps + 1 };
  u.handled("travel");
  const step = STEP[way] ?? [0, 0];
  return { ...m, from: m.at, at: { x: m.at.x + step[0], y: m.at.y + step[1] }, way, turned: 0, trips: m.trips + 1 };
}

/** It ticks only while a page is turning. */
export function wake(m: DeepReadonly<Model>): Wake {
  return m.from === null ? "never" : "next";
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return [
    ...(m.trips > 0 ? [{ id: `trip-${m.trips}`, at: "now", kind: "sample", name: "select", variant: m.trips, gain: 0.3 } as const] : []),
    ...(m.bumps > 0 ? [{ id: `bump-${m.bumps}`, at: "now", kind: "sample", name: "knock", variant: m.bumps, gain: 0.25 } as const] : []),
  ];
}

export function summary(m: DeepReadonly<Model>) {
  return { world: named(m.at, m.salt), x: m.at.x, y: m.at.y, trips: m.trips };
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const page = (p: Page) => d.symbol({ key: "world", deps: [p.x, p.y, m.salt], width: WIDTH, height: HEIGHT }, () => {
    const name = strokeText(named(p, m.salt), { font: emsTech, fontSize: 30, x: 22, y: HEIGHT - 20 });
    return [world(d, p, m.salt), d.path(name.data, { fill: "none", stroke: "#16161d", strokeWidth: 2.4, brush: "ink", gesture: { seed: 3 } })];
  });
  if (m.from === null) return d.use(page(m.at), 0, 0);
  // The page turns: the world left slides off the way you came from and the next slides in behind it.
  const u = Math.min(1, m.turned / TURN);
  const s = u * u * (3 - 2 * u);
  const step = STEP[m.way] ?? [0, 0];
  return [
    d.use(page(m.from), -step[0] * WIDTH * s, -step[1] * HEIGHT * s),
    d.use(page(m.at), step[0] * WIDTH * (1 - s), step[1] * HEIGHT * (1 - s)),
  ];
}
