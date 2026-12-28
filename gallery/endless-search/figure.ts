// Endless search: a maze with no edge and no exit, and something walking it with one hand on the wall. It is not
// looking for anything. The page holds still and turns when the walker nears its edge. Press a room to leave a mark there, and it goes to find it: by the only way there is,
// which may lead far off the page and back. The maze is not stored: each room's one open wall, north or east,
// comes from a hash of where the room is, so the same maze is there however far it walks.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

export const size = { width: 640, height: 640 };
export const accepts = { time: "always", seed: true, pointer: ["down"] } as const satisfies AcceptsDecl;

type Cell = readonly [number, number];
const ROOM = 32;
/** Ticks to walk from one room to the next. */
const PACE = 7;
/** North, east, south, west as steps; north is up the page. */
const WAYS: readonly Cell[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Each room opens north or east, by a hash of its place: that alone makes a maze with one way between any two rooms. */
const opensNorth = (c: Cell, salt: number): boolean => hash(c[0], c[1], salt) < 0.5;
const out = (c: Cell, salt: number): Cell => (opensNorth(c, salt) ? [c[0], c[1] - 1] : [c[0] + 1, c[1]]);
function open(c: Cell, facing: number, salt: number): boolean {
  if (facing === 0) return opensNorth(c, salt);
  if (facing === 1) return !opensNorth(c, salt);
  if (facing === 2) return opensNorth([c[0], c[1] + 1], salt);
  return !opensNorth([c[0] - 1, c[1]], salt);
}
const key = (c: Cell): string => `${c[0]},${c[1]}`;

/** The one way from `a` to `b`: both rooms' open walls are followed until the two trails meet. */
function way(a: Cell, b: Cell, salt: number): Cell[] | null {
  const fromA: Cell[] = [a], fromB: Cell[] = [b];
  const seenA = new Map([[key(a), 0]]), seenB = new Map([[key(b), 0]]);
  for (let k = 0; k < 20000; k++) {
    const [na, nb] = [out(fromA.at(-1) ?? a, salt), out(fromB.at(-1) ?? b, salt)];
    for (const [next, mine, seen, other] of [[na, fromA, seenA, seenB], [nb, fromB, seenB, seenA]] as const) {
      mine.push(next);
      seen.set(key(next), mine.length - 1);
      const met = other.get(key(next));
      if (met !== undefined) {
        const [ia, ib] = mine === fromA ? [mine.length - 1, met] : [met, mine.length - 1];
        return [...fromA.slice(1, ia + 1), ...fromB.slice(0, ib).reverse()];
      }
    }
  }
  return null;
}

interface Found { readonly n: number; readonly tick: number; readonly note: string; readonly gain: number }
interface Model {
  readonly salt: number;
  readonly now: number;
  /** The room it left and the room it is walking to, with the tick it set off. */
  readonly from: Cell; readonly to: Cell; readonly since: number;
  /** Ticks this step takes: seven at a stroll, fewer when the way to a mark is long. */
  readonly pace: number;
  readonly facing: number;
  /** The room at the middle of the page, and the room the page is sliding to. The page holds still while the
   * walker is well inside it and turns when the walker comes near an edge. */
  readonly page: readonly [number, number]; readonly pageTo: Cell;
  readonly trail: readonly Cell[];
  readonly mark: Cell | null;
  readonly route: readonly Cell[];
  /** Rooms covered in one step on the way to the mark, set when the mark is made. */
  readonly hops: number;
  readonly sounds: readonly Found[];
  readonly made: number;
  readonly found: number;
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return { salt: Math.floor(u.random() * 1000), now: 0, from: [0, 0], to: [0, 0], since: -PACE, pace: PACE, facing: 1, page: [0, 0], pageTo: [0, 0], trail: [[0, 0]], mark: null, route: [], hops: 1, sounds: [], made: 0, found: 0 };
}

/** Where it is, between rooms, at a tick. */
const place = (m: DeepReadonly<Model>, tick: number): readonly [number, number] => {
  const u = Math.min(1, (tick - m.since) / m.pace);
  const s = u * u * (3 - 2 * u);
  return [m.from[0] + (m.to[0] - m.from[0]) * s, m.from[1] + (m.to[1] - m.from[1]) * s];
};

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "pointer") {
    const mark: Cell = [Math.round(m.page[0] + (msg.x - 320) / ROOM), Math.round(m.page[1] + (msg.y - 320) / ROOM)];
    u.handled("mark");
    const route = way(m.to, mark, m.salt);
    u.log(`mark ${mark.join(",")} from ${m.to.join(",")}: ${route === null ? "no way found" : `${route.length} rooms`}`);
    return { ...m, mark, route: route ?? [], hops: Math.max(1, Math.ceil((route?.length ?? 0) / 300)) };
  }
  if (msg.type !== "tick") return { ...m };
  const page: [number, number] = [m.page[0] + (m.pageTo[0] - m.page[0]) * 0.14, m.page[1] + (m.pageTo[1] - m.page[1]) * 0.14];
  if (msg.tick - m.since < m.pace) return { ...m, now: msg.tick, page };
  // It has arrived in a room. Is this the mark? Then where next: along the route, or by the wall.
  const here = m.to;
  const sounds = m.sounds.filter((s) => msg.tick - s.tick < 200);
  const atMark = m.mark !== null && m.mark[0] === here[0] && m.mark[1] === here[1];
  const rung: Found[] = atMark ? [0, 2, 4].map((k, i) => ({ n: m.made + i, tick: msg.tick + i * 8, note: u.scaleNote(k + 2, { root: "C5" }), gain: 0.3 })) : [];
  const route = atMark ? [] : m.route;
  // The only way to a mark can be thousands of rooms long. It hurries by how far there is to go, and past a
  // point covers several rooms in a step, so that no search takes much more than ten seconds.
  const hops = Math.min(m.hops, Math.max(1, route.length));
  const pace = route.length === 0 ? PACE : route.length > 120 ? 2 : route.length > 40 ? 4 : PACE;
  const passed = route.slice(0, hops - 1);
  const next = route[hops - 1];
  let facing = m.facing;
  let to: Cell = here;
  if (next !== undefined) {
    to = next;
    const before = passed.at(-1) ?? here;
    facing = Math.max(0, WAYS.findIndex((w) => w[0] === next[0] - before[0] && w[1] === next[1] - before[1]));
  } else {
    // Right hand on the wall: try right, ahead, left, back, and take the first that is open.
    const turn = [1, 0, 3, 2].map((t) => (m.facing + t) % 4).find((w) => open(here, w, m.salt)) ?? m.facing;
    // Turning right round means a dead end: it sounds a low, quiet note of its own.
    if (turn === (m.facing + 2) % 4) rung.push({ n: m.made + rung.length, tick: msg.tick, note: u.scaleNote(Math.floor(hash(here[0], here[1], 7) * 8) - 6, { root: "C4" }), gain: 0.1 });
    facing = turn;
    const step = WAYS[turn] ?? [0, 0];
    to = [here[0] + step[0], here[1] + step[1]];
  }
  return {
    ...m, now: msg.tick, from: here, to, since: msg.tick, pace, page, pageTo: turned(m.pageTo, to), facing, mark: atMark ? null : m.mark, route: next === undefined ? [] : route.slice(hops),
    trail: [...m.trail, here, ...passed].slice(-260), sounds: [...sounds, ...rung], made: m.made + rung.length, found: m.found + (atMark ? 1 : 0),
  };
}

/** The page for a walker heading to `to`: the same page while it is within six rooms of the middle, else one
 * turned a page's width toward it (or straight to it, when it has run several pages off). */
function turned(page: Cell, to: Cell): Cell {
  const shift = (at: number, mid: number): number => (Math.abs(at - mid) <= 6 ? mid : Math.abs(at - mid) > 14 ? at : mid + Math.sign(at - mid) * 10);
  return [shift(to[0], page[0]), shift(to[1], page[1])];
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.sounds.map((s): Voice => ({ id: `s-${s.n}`, at: s.tick, kind: "note", instrument: "kalimba", note: s.note, gain: s.gain }));
}

export function summary(m: DeepReadonly<Model>) {
  return { found: m.found, rooms: m.trail.length, seeking: m.mark !== null };
}

const PAPER = "#f1ece0";
const BLOCK = 8;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const at = place(m, m.now);
  const mid = m.page;
  const toPage = (c: readonly [number, number]): [number, number] => [320 + (c[0] - mid[0]) * ROOM, 320 + (c[1] - mid[1]) * ROOM];
  const dot = toPage(at);
  // Walls are kept in blocks of eight rooms by eight, each drawn once and placed where the walk has brought it.
  const block = (bx: number, by: number) => d.symbol({ key: "block", deps: [bx, by, m.salt], width: BLOCK * ROOM + 4, height: BLOCK * ROOM + 4 }, () => {
    const walls: string[] = [];
    for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
      const c: Cell = [bx * BLOCK + i, by * BLOCK + j];
      const [x, y] = [2 + i * ROOM, 2 + j * ROOM];
      // A room closed to the north has a wall along its top; one closed to the east, down its right side.
      walls.push(opensNorth(c, m.salt) ? `M${x + ROOM} ${y} v${ROOM}` : `M${x} ${y} h${ROOM}`);
    }
    return d.path(walls.join(" "), { fill: "none", stroke: "#b9b2a2", strokeWidth: 1.6, strokeLinecap: "round" });
  });
  const [bx0, by0] = [Math.floor((mid[0] - 10.5) / BLOCK), Math.floor((mid[1] - 10.5) / BLOCK)];
  const blocks = [0, 1, 2, 3].flatMap((j) => [0, 1, 2, 3].map((i) => {
    const [x, y] = toPage([(bx0 + i) * BLOCK - 0.5, (by0 + j) * BLOCK - 0.5]);
    return d.use(block(bx0 + i, by0 + j), x - 2, y - 2);
  }));
  // The trail, newest part darkest: eight runs of rooms, each fainter than the one after.
  const walked = [...m.trail, at];
  const runs = Array.from({ length: 8 }, (_, k) => {
    const [a, b] = [Math.floor((walked.length * k) / 8), Math.floor((walked.length * (k + 1)) / 8) + 1];
    const run = walked.slice(Math.max(0, a - 1), b).map(toPage);
    return run.length < 2 ? null : d.polyline(run, { stroke: "#27314a", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", opacity: 0.06 + 0.5 * ((k + 1) / 8) ** 2 });
  });
  const mark = m.mark === null ? null : toPage(m.mark);
  return [
    d.background(PAPER),
    blocks,
    runs,
    mark !== null && d.circle(mark[0], mark[1], 7, { fill: "#c8452f" }),
    d.circle(dot[0], dot[1], 6, { fill: "#141a2a" }),
    // A soft edge all round, so rooms come out of the paper and go back into it.
    d.rect(0, 0, 640, 640, { fill: d.radialGradient(320, 320, 330, [[0.8, "rgba(241,236,224,0)"], [1, "rgba(241,236,224,1)"]]) }),
  ];
}
