// A maze is a tree. A maze with one way between any two rooms has no loops, so its passages are the branches of
// a tree, and any room can be the root. Point at a room: every passage is colored by how far it is from there.
// Press, and the maze lets go of its grid and hangs from that room as a tree: the same rooms, the same passages,
// nothing cut. Press a room in the tree to hang it from there instead; press the empty paper to fold it back.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Wake } from "@ianb/dapple";

export const size = { width: 640, height: 640 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["hover", "down"],
  params: { again: { type: "button", label: "Another maze" } },
} as const satisfies AcceptsDecl;

const SIDE = 15;
const ROOMS = SIDE * SIDE;
const CELL = 40;
const EDGE = (size.width - SIDE * CELL) / 2;
type Vec = readonly [number, number];

/** A room's place in the grid. */
const inGrid = (room: number): Vec => [EDGE + (room % SIDE + 0.5) * CELL, EDGE + (Math.floor(room / SIDE) + 0.5) * CELL];
const nextDoor = (room: number): number[] => {
  const [x, y] = [room % SIDE, Math.floor(room / SIDE)];
  return [x > 0 ? room - 1 : -1, x < SIDE - 1 ? room + 1 : -1, y > 0 ? room - SIDE : -1, y < SIDE - 1 ? room + SIDE : -1].filter((r) => r >= 0);
};

/** Passages as pairs of rooms: grow from one room, each time opening a wall, picked at random, out of the part already joined. */
function dig(random: () => number): [number, number][] {
  const joined = new Set([Math.floor(random() * ROOMS)]);
  const walls: [number, number][] = [...joined].flatMap((a) => nextDoor(a).map((b): [number, number] => [a, b]));
  const passages: [number, number][] = [];
  while (walls.length > 0) {
    const [wall] = walls.splice(Math.floor(random() * walls.length), 1);
    if (wall === undefined || joined.has(wall[1])) continue;
    joined.add(wall[1]);
    passages.push(wall);
    for (const b of nextDoor(wall[1])) if (!joined.has(b)) walls.push([wall[1], b]);
  }
  return passages;
}

interface Hung { readonly depth: readonly number[]; readonly parent: readonly number[]; readonly at: readonly Vec[]; readonly deepest: number }

/** The maze hung from `root`: each room's distance and parent, and its place on rings round the root. */
function hang(passages: DeepReadonly<[number, number][]>, root: number): Hung {
  const doors: number[][] = Array.from({ length: ROOMS }, () => []);
  for (const [a, b] of passages) { doors[a]?.push(b); doors[b]?.push(a); }
  const depth = Array.from({ length: ROOMS }, () => -1);
  const parent = Array.from({ length: ROOMS }, () => -1);
  const order = [root];
  depth[root] = 0;
  for (const room of order) for (const b of doors[room] ?? []) if (depth[b] === -1) { depth[b] = (depth[room] ?? 0) + 1; parent[b] = room; order.push(b); }
  // A room's share of the circle is its count of dead ends, so twigs get equal room and nothing crosses.
  const ends = Array.from({ length: ROOMS }, () => 0);
  for (const room of [...order].reverse()) {
    if ((ends[room] ?? 0) === 0) ends[room] = 1;
    const up = parent[room] ?? -1;
    if (up >= 0) ends[up] = (ends[up] ?? 0) + (ends[room] ?? 1);
  }
  const deepest = Math.max(...depth);
  const from = Array.from({ length: ROOMS }, () => 0);
  const at: Vec[] = Array.from({ length: ROOMS }, (): Vec => [320, 320]);
  const turn = (2 * Math.PI) / (ends[root] ?? 1);
  for (const room of order) {
    let start = from[room] ?? 0;
    for (const b of doors[room] ?? []) {
      if (parent[b] !== room) continue;
      from[b] = start;
      const mid = (start + (ends[b] ?? 1) / 2) * turn - Math.PI / 2;
      const out = ((depth[b] ?? 0) / deepest) * 296;
      at[b] = [320 + Math.cos(mid) * out, 320 + Math.sin(mid) * out];
      start += ends[b] ?? 1;
    }
  }
  return { depth, parent, at, deepest };
}

interface Model {
  readonly passages: [number, number][];
  readonly root: number;
  readonly hung: boolean;
  /** Where each room is now, and where it is going. */
  readonly at: Vec[];
  readonly to: Vec[];
}

const GRID = Array.from({ length: ROOMS }, (_, room) => inGrid(room));

function begin(u: UpdateTools<typeof accepts>): Model {
  return { passages: dig(() => u.random()), root: Math.floor(ROOMS / 2), hung: false, at: GRID, to: GRID };
}
export const init = begin;

const nearest = (places: DeepReadonly<Vec[]>, p: Vec): { room: number; far: number } =>
  places.reduce((best, q, room) => { const far = Math.hypot(q[0] - p[0], q[1] - p[1]); return far < best.far ? { room, far } : best; }, { room: 0, far: Infinity });

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const keep = { passages: m.passages.map((p): [number, number] => [p[0], p[1]]), at: [...m.at], to: [...m.to] };
  if (msg.type === "button") return begin(u);
  if (msg.type === "pointer" && msg.phase !== "leave") {
    const under = nearest(m.at, [msg.x, msg.y]);
    if (msg.phase === "move") return m.hung || under.far > CELL ? { ...m, ...keep } : { ...m, ...keep, root: under.room };
    if (msg.phase === "down") {
      // In the grid a press hangs the maze from the room pointed at. In the tree, a press on a room hangs it
      // from there, and a press on bare paper folds it back.
      const pick = under.far < 16 || !m.hung;
      const root = pick ? under.room : m.root;
      const hung = pick;
      u.handled(hung ? "hang" : "fold");
      return { ...m, ...keep, root, hung, to: hung ? [...hang(m.passages, root).at] : GRID };
    }
  }
  if (msg.type === "tick") {
    const at = m.at.map((p, room): Vec => {
      const q = m.to[room] ?? p;
      return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3 ? q : [p[0] + (q[0] - p[0]) * 0.09, p[1] + (q[1] - p[1]) * 0.09];
    });
    return { ...m, ...keep, at };
  }
  return { ...m, ...keep };
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.at.every((p, room) => p === m.to[room] || (p[0] === m.to[room]?.[0] && p[1] === m.to[room]?.[1])) ? "never" : "next";
}

export function summary(m: DeepReadonly<Model>) {
  return { root: m.root, hung: m.hung };
}

/**
 * A passage from the room nearer the root to the one beyond it. In the grid it is a straight line. In the tree it
 * runs round the nearer room's ring to the far room's bearing and then straight out, so no two branches cross;
 * `gone` (0 grid, 1 tree) bends it from the one to the other.
 */
function branch(a: Vec, b: Vec, gone: number): Vec[] {
  const [ra, rb] = [Math.hypot(a[0] - 320, a[1] - 320), Math.hypot(b[0] - 320, b[1] - 320)];
  const [ta, tb] = [Math.atan2(a[1] - 320, a[0] - 320), Math.atan2(b[1] - 320, b[0] - 320)];
  // The short way round from one bearing to the other.
  const sweep = ra < 1 ? 0 : ((tb - ta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const arc = Math.abs(sweep) * ra;
  const whole = arc + Math.abs(rb - ra) || 1;
  return Array.from({ length: 9 }, (_, k): Vec => {
    const u = k / 8;
    const along = u * whole;
    const turn = ta + sweep * Math.min(1, arc === 0 ? 1 : along / arc);
    const out = along <= arc ? ra : ra + (rb - ra) * ((along - arc) / (whole - arc || 1));
    const bent: Vec = [320 + Math.cos(turn) * out, 320 + Math.sin(turn) * out];
    const straight: Vec = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    return [straight[0] + (bent[0] - straight[0]) * gone, straight[1] + (bent[1] - straight[1]) * gone];
  });
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const tree = hang(m.passages, m.root);
  // How far the rooms have gone from the grid toward the tree, 0 to 1: the walls fade as they go.
  const offGrid = m.at.reduce((sum, p, room) => { const g = GRID[room] ?? p; return sum + Math.hypot(p[0] - g[0], p[1] - g[1]); }, 0);
  const offTree = m.at.reduce((sum, p, room) => { const t = tree.at[room] ?? p; return sum + Math.hypot(p[0] - t[0], p[1] - t[1]); }, 0);
  const gone = offGrid + offTree === 0 ? 0 : offGrid / (offGrid + offTree);
  const open = new Set(m.passages.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const walls: string[] = [];
  for (let room = 0; room < ROOMS; room++) {
    const [x, y] = [EDGE + (room % SIDE) * CELL, EDGE + Math.floor(room / SIDE) * CELL];
    if (room % SIDE === SIDE - 1 || !open.has(`${room}-${room + 1}`)) walls.push(`M${x + CELL} ${y} v${CELL}`);
    if (room >= ROOMS - SIDE || !open.has(`${room}-${room + SIDE}`)) walls.push(`M${x} ${y + CELL} h${CELL}`);
  }
  walls.push(`M${EDGE} ${EDGE} h${SIDE * CELL} M${EDGE} ${EDGE} v${SIDE * CELL}`);
  // Near the root warm, far from it cool: the color of a passage is the distance of its far end.
  const hue = (depth: number): string => `oklch(${0.86 - (depth / tree.deepest) * 0.34} 0.13 ${70 + (depth / tree.deepest) * 215})`;
  const rootAt = m.at[m.root] ?? [320, 320];
  return [
    d.background("#15171d"),
    gone < 1 && d.path(walls.join(" "), { fill: "none", stroke: "#8d93a6", strokeWidth: 1.5, strokeLinecap: "square", opacity: (1 - gone) * 0.55 }),
    Array.from({ length: ROOMS }, (_, room) => {
      const up = tree.parent[room] ?? -1;
      const [a, b] = [m.at[up], m.at[room]];
      return up < 0 || a === undefined || b === undefined ? null : d.polyline(branch(a, b, gone), { stroke: hue(tree.depth[room] ?? 0), strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" });
    }),
    d.circle(rootAt[0], rootAt[1], 7, { fill: "#fff6dc", effects: { glow: { blur: 8, color: "#ffd98a", strength: 2 } } }),
  ];
}
