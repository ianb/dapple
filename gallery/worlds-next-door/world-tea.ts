// One little world, drawn the way a marker-on-paper drawing lesson builds things up: every shape is a cylinder,
// a dome or a slab seen from a little above (so circles are flattened), nearer things overlap farther ones, far
// things are smaller and higher, one side of everything is shaded and everything throws a shadow the same way.
import type { Drawing, DrawTools, Style } from "@ianb/dapple";
import { curvePoints } from "@ianb/dapple/geometry";
import { hash, rng } from "@ianb/dapple/random";

export const WIDTH = 720;
export const HEIGHT = 480;
type Vec = readonly [number, number];
export interface Page { readonly x: number; readonly y: number }

/** Each world opens north or east, by a hash of its place: an endless maze of worlds with one way between any two. */
const opensNorth = (p: Page, salt: number): boolean => hash(p.x, p.y, salt) < 0.5;
/** Which of north, east, south, west have a tube to the next world. */
export const ways = (p: Page, salt: number): readonly boolean[] => [opensNorth(p, salt), !opensNorth(p, salt), opensNorth({ x: p.x, y: p.y + 1 }, salt), !opensNorth({ x: p.x - 1, y: p.y }, salt)];
export const STEP: readonly Vec[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const WAY_NAMES = ["north", "east", "south", "west"] as const;

const INK = "#16161d";
const PAPER = "#f6f1e4";
const MARKERS = ["#ff7a59", "#ffc94d", "#5fc9c1", "#8f9bff", "#ff8fc0", "#9bd66b"];
const line = (seed: number, width = 2.6): Style => ({ stroke: INK, strokeWidth: width, brush: "ink", gesture: { pressure: [[0, 0.7], [0.5, 1], [1, 0.75]], wobble: 0.7, seed } });
const SHADE: Style = { fill: "rgba(22,22,29,0.2)" };

/** The lower half of a flattened circle, left to right, and the upper half, right to left. */
const under = (c: Vec, r: number): Vec[] => Array.from({ length: 13 }, (_, k): Vec => [c[0] - r * Math.cos((k / 12) * Math.PI), c[1] + r * 0.34 * Math.sin((k / 12) * Math.PI)]);
const over = (c: Vec, r: number): Vec[] => Array.from({ length: 13 }, (_, k): Vec => [c[0] + r * Math.cos((k / 12) * Math.PI), c[1] - r * 0.34 * Math.sin((k / 12) * Math.PI)]);

interface Tower { readonly at: Vec; readonly r: number; readonly tall: number; readonly top: number; readonly color: string; readonly seed: number }

/** A tower standing at `at` (the middle of its foot): its shadow, its body, its shaded side, its top, its windows. */
function tower(d: DrawTools, t: Tower): Drawing {
  const [x, y] = t.at;
  const head: Vec = [x, y - t.tall];
  const body = [[x - t.r, head[1]] as Vec, ...under([x, y], t.r), [x + t.r, head[1]] as Vec];
  const dark = [[x + t.r * 0.42, head[1]] as Vec, ...under([x, y], t.r).filter((p) => p[0] >= x + t.r * 0.42), [x + t.r, head[1]] as Vec];
  const cap = t.top === 0
    ? [d.ellipse(x, head[1], t.r, t.r * 0.34, { fill: PAPER, ...line(t.seed + 2) })]
    : t.top === 1
      ? [d.polygon([...Array.from({ length: 17 }, (_, k): Vec => [x - t.r * Math.cos((k / 16) * Math.PI), head[1] - t.r * 0.95 * Math.sin((k / 16) * Math.PI)]), ...under(head, t.r).reverse()], { fill: t.color, ...line(t.seed + 2) }),
        d.polygon([...Array.from({ length: 8 }, (_, k): Vec => [x + t.r * Math.cos((k / 16) * Math.PI), head[1] - t.r * 0.95 * Math.sin((k / 16) * Math.PI)]), [x + t.r * 0.3, head[1] - t.r * 0.45], [x + t.r * 0.5, head[1] + t.r * 0.28]], SHADE)]
      : [d.polygon([[x, head[1] - t.r * 2.1], ...under(head, t.r * 1.25).reverse()], { fill: t.color, ...line(t.seed + 2) }),
        d.polygon([[x, head[1] - t.r * 2.1], [x + t.r * 1.25, head[1]], ...under(head, t.r * 1.25).filter((p) => p[0] > x + t.r * 0.4).reverse()], SHADE),
        d.line(x, head[1] - t.r * 2.1, x, head[1] - t.r * 2.1 - 14, line(t.seed + 5, 2)), d.circle(x, head[1] - t.r * 2.1 - 17, 3.5, { fill: INK })];
  const rows = Math.max(1, Math.floor(t.tall / 26));
  return [
    // The shadow lies on the ground, away from the light, which comes from the upper left.
    d.ellipse(x + t.r * 1.5, y + t.r * 0.12, t.r * 1.7, t.r * 0.3, { fill: "rgba(22,22,29,0.28)" }),
    d.polygon(body, { fill: PAPER }),
    d.polygon(dark, SHADE),
    d.polyline(body, line(t.seed)),
    cap,
    Array.from({ length: rows }, (_, k) => d.ellipse(x - t.r * 0.3, y - 16 - k * 24, Math.max(2.5, t.r * 0.16), Math.max(3.5, t.r * 0.2), { fill: INK })),
  ];
}

/** A slab of ground floating in space: a flattened circle with a thick rim, craters, and its towers front to back. */
function island(d: DrawTools, a: { at: Vec; r: number; color: string; seed: number; towers: number }): Drawing {
  const r = rng(a.seed);
  const [x, y] = a.at;
  const thick = a.r * 0.22;
  const rim = [...under([x, y], a.r), ...under([x, y + thick], a.r * 0.86).reverse()];
  const stand = Array.from({ length: a.towers }, (_, k): Tower => {
    const turn = r() * Math.PI * 2, out = Math.sqrt(r()) * 0.68;
    return { at: [x + Math.cos(turn) * a.r * out, y + Math.sin(turn) * a.r * 0.34 * out], r: a.r * (0.07 + r() * 0.08), tall: a.r * (0.25 + r() * 0.75), top: Math.floor(r() * 3), color: MARKERS[Math.floor(r() * MARKERS.length)] ?? PAPER, seed: a.seed + k * 10 };
  }).sort((p, q) => p.at[1] - q.at[1]);
  const craters = Array.from({ length: 3 }, () => { const turn = r() * Math.PI * 2; return [x + Math.cos(turn) * a.r * 0.74, y + Math.sin(turn) * a.r * 0.25, a.r * (0.05 + r() * 0.05)] as const; });
  return [
    d.polygon(rim, { fill: PAPER }),
    d.polygon(rim, { fill: "rgba(22,22,29,0.34)" }),
    d.polygon(rim, line(a.seed + 1)),
    // Contour lines down the rim say that it is round.
    [0.12, 0.3, 0.5, 0.7, 0.88].map((u, k) => { const turn = u * Math.PI; return d.line(x - a.r * Math.cos(turn), y + a.r * 0.34 * Math.sin(turn) + 2, x - a.r * 0.86 * Math.cos(turn), y + thick + a.r * 0.29 * Math.sin(turn) - 2, line(a.seed + 20 + k, 1.6)); }),
    d.ellipse(x, y, a.r, a.r * 0.34, { fill: a.color, ...line(a.seed + 2, 3) }),
    craters.map(([cx, cy, cr], k) => [d.ellipse(cx, cy, cr, cr * 0.4, { fill: "rgba(22,22,29,0.3)", ...line(a.seed + 30 + k, 1.6) }), d.ellipse(cx + cr * 0.15, cy + cr * 0.12, cr * 0.75, cr * 0.26, { fill: a.color })]),
    stand.map((t) => tower(d, t)),
  ];
}

/** A tube from the island off the page: a fat line with ink round it, rings along it, and a shaded underside. */
function tube(d: DrawTools, a: { from: Vec; way: number; seed: number }): Drawing {
  // A tube leaves the page at the middle of an edge, square across it, so that it meets the next page's tube as the page turns.
  const ends: readonly Vec[] = [[WIDTH * 0.5, 0], [WIDTH, HEIGHT * 0.54], [WIDTH * 0.5, HEIGHT], [0, HEIGHT * 0.54]];
  const to = ends[a.way] ?? a.from;
  const bow = (hash(a.seed, 3) - 0.5) * 120;
  const mid: Vec = [(a.from[0] + to[0]) / 2 + (a.way % 2 === 0 ? bow : 0), (a.from[1] + to[1]) / 2 + (a.way % 2 === 1 ? bow : -30)];
  const step = STEP[a.way] ?? [0, 0];
  const path = curvePoints([a.from, mid, [to[0] - step[0] * 60, to[1] - step[1] * 60], to], { step: 6 });
  const rings = path.flatMap((p, k) => {
    const q = path[k + 1];
    if (q === undefined || k % 5 !== 2) return [];
    const along = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = [(-(q[1] - p[1]) / along) * 13, ((q[0] - p[0]) / along) * 13];
    return [d.line(p[0] - nx, p[1] - ny, p[0] + nx, p[1] + ny, { stroke: INK, strokeWidth: 1.8, strokeLinecap: "round" })];
  });
  return d.group({ name: `go-${WAY_NAMES[a.way] ?? ""}`, hitPad: 8 }, [
    d.polyline(path, { stroke: INK, strokeWidth: 32, strokeLinecap: "butt", strokeLinejoin: "round" }),
    d.polyline(path, { stroke: PAPER, strokeWidth: 26, strokeLinecap: "butt", strokeLinejoin: "round" }),
    d.polyline(path.map(([px, py]): Vec => [px + 3, py + 7]), { stroke: "rgba(22,22,29,0.2)", strokeWidth: 10, strokeLinecap: "butt", strokeLinejoin: "round" }),
    rings,
  ]);
}

const SOUNDS = ["zo", "ri", "ba", "nu", "ke", "mi", "tor", "vex", "lu", "pim", "gra", "wob", "squ", "dax", "oo", "fli"];
/** A world's name, from where it is. */
export const named = (p: Page, salt: number): string => {
  const pick = (k: number): string => SOUNDS[Math.floor(hash(p.x * 31 + k, p.y * 17 - k, salt + 9) * SOUNDS.length)] ?? "zo";
  return `${pick(1)}${pick(2)}${hash(p.x, p.y, salt + 4) < 0.4 ? pick(3) : ""}-${Math.floor(hash(p.x, p.y, salt + 5) * 9) + 1}`.toUpperCase();
};

/** The whole page for one world. */
export function world(d: DrawTools, p: Page, salt: number): Drawing {
  const seed = Math.floor(hash(p.x, p.y, salt + 1) * 1e6);
  const r = rng(seed);
  const color = MARKERS[Math.floor(r() * MARKERS.length)] ?? PAPER;
  const home: Vec = [WIDTH * (0.42 + r() * 0.16), HEIGHT * (0.6 + r() * 0.08)];
  const size = 150 + r() * 50;
  const stars = Array.from({ length: 34 }, (): readonly [number, number, number] => [r() * WIDTH, r() * HEIGHT * 0.8, r()]);
  const planet: Vec = [WIDTH * (r() < 0.5 ? 0.14 + r() * 0.1 : 0.8 + r() * 0.1), 70 + r() * 60];
  const far = Array.from({ length: 1 + Math.floor(r() * 2) }, (_, k) => ({ at: [WIDTH * (k === 0 ? 0.16 + r() * 0.12 : 0.76 + r() * 0.12), 170 + r() * 80] as Vec, r: 44 + r() * 26, color: MARKERS[Math.floor(r() * MARKERS.length)] ?? PAPER, seed: seed + 500 + k * 100, towers: 1 + Math.floor(r() * 3) }));
  return [
    d.rect(0, 0, WIDTH, HEIGHT, { fill: PAPER }),
    stars.map(([x, y, s], k) => (s < 0.3
      ? [d.line(x - 5, y, x + 5, y, line(seed + k, 1.4)), d.line(x, y - 5, x, y + 5, line(seed + k + 1, 1.4))]
      : d.circle(x, y, 0.8 + s * 1.2, { fill: INK }))),
    // A ringed planet a long way off: small, high, and behind everything.
    d.ellipse(planet[0], planet[1], 46, 11, line(seed + 70, 1.8)),
    d.circle(planet[0], planet[1], 24, { fill: MARKERS[Math.floor(r() * MARKERS.length)] ?? PAPER, ...line(seed + 71, 2.2) }),
    d.polyline(under(planet, 46).map(([x, y]): Vec => [x, y - 4]), line(seed + 72, 1.8)),
    far.map((f) => island(d, f)),
    ways(p, salt).map((open, way) => (open ? tube(d, { from: [home[0] + (STEP[way]?.[0] ?? 0) * size * 0.7, home[1] + (STEP[way]?.[1] ?? 0) * size * 0.2 + 14], way, seed: seed + way }) : null)),
    island(d, { at: home, r: size, color, seed, towers: 4 + Math.floor(r() * 4) }),
  ];
}
