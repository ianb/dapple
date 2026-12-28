// Paper well: sheets of white paper, each with a hole cut a little smaller than the one above, under a low sun.
// Nothing is drawn but paper of one color; every edge you see is a shadow. The pointer carries the sun: its
// direction from the middle is where the light comes from, and the farther out it is, the lower the sun.
import type { AcceptsDecl, DrawTools, Msg, ParamValues, UpdateTools } from "@ianb/dapple";
import { curvePoints } from "@ianb/dapple/geometry";
import { noise1 } from "@ianb/dapple/random";

export const size = { width: 640, height: 640 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["hover"],
  params: {
    sheets: { type: "number", min: 3, max: 12, step: 1, default: 9, label: "Sheets" },
    cut: { type: "button", label: "Cut another" },
  },
} as const satisfies AcceptsDecl;

type Vec = readonly [number, number];
interface Model { held: Vec | null; sun: Vec; salt: number }

const MID = 320;
/** Left alone, the sun goes round once in about forty seconds, rising and sinking a little as it goes. */
const orbit = (t: number): Vec => {
  const a = t / 380 - 0.6, r = 190 + Math.sin(t / 170) * 70;
  return [MID + Math.cos(a) * r, MID + Math.sin(a) * r];
};

export function init(u: UpdateTools<typeof accepts>): Model {
  return { held: null, sun: orbit(0), salt: Math.floor(u.random() * 1000) };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "button") return { ...m, salt: Math.floor(u.random() * 1000) };
  if (msg.type === "pointer") return { ...m, held: msg.phase === "leave" ? null : [msg.x, msg.y] };
  if (msg.type !== "tick") return m;
  // The sun eases toward the pointer, and back to its slow round when the pointer has gone.
  const to = m.held ?? orbit(msg.tick);
  return { ...m, sun: [m.sun[0] + (to[0] - m.sun[0]) * 0.07, m.sun[1] + (to[1] - m.sun[1]) * 0.07] };
}

/** The hole in sheet `i` of `n` (0 the deepest): a ring of points whose radius wavers, wider toward the top. */
function hole(i: number, a: { n: number; salt: number }): [number, number][] {
  const k = i / (a.n - 1);
  const r = 40 + Math.pow(k, 0.85) * 222;
  // Each hole sits a little off the one above, so the well leans as it goes down.
  const cx = MID + noise1(i * 0.5, a.salt + 1) * 60 * (1 - k);
  const cy = MID + noise1(i * 0.5, a.salt + 2) * 60 * (1 - k);
  return Array.from({ length: 9 }, (_, j) => {
    const turn = (j / 9) * Math.PI * 2 + i * 0.13;
    const waver = 1 + noise1(j * 1.1 + i * 0.3, a.salt + 3) * 0.2;
    return [cx + Math.cos(turn) * r * waver, cy + Math.sin(turn) * r * waver];
  });
}

/**
 * A sheet with a hole as one outline: around the page, in along a slit to the hole, around the hole the other
 * way, and back out. One plain polygon fills far faster than a path with a hole cut by the even-odd rule,
 * which is tested edge by edge at every pixel, every tick.
 */
function sheet(ring: readonly [number, number][]): (readonly [number, number])[] {
  const edge = curvePoints(ring, { closed: true, step: 3 });
  // Start the hole at its topmost point, so the slit runs straight up to the page's top edge.
  const top = edge.reduce((best, p, k) => (p[1] < (edge[best]?.[1] ?? Infinity) ? k : best), 0);
  const around = [...edge.slice(top), ...edge.slice(0, top + 1)];
  const x = around[0]?.[0] ?? MID;
  return [[x, 0], [640, 0], [640, 640], [0, 640], [0, 0], [x, 0], ...around.reverse()];
}

const PAPER = "#f5f2eb";
/** How far each sheet stands above the one below, in pixels. */
const RISE = 14;

export function draw(d: DrawTools<typeof accepts>, m: Model, p: ParamValues<typeof accepts.params>) {
  const n = p.sheets;
  const sheets = d.symbol({ key: `sheets-${n}-${m.salt}` }, () =>
    Array.from({ length: n }, (_, i) => d.polygon(sheet(hole(i, { n, salt: m.salt })), { fill: PAPER, material: { castsShadow: (i + 1) * RISE } })),
  );
  const [dx, dy] = [MID - m.sun[0], MID - m.sun[1]];
  const slope = 2.3 - Math.min(1, Math.hypot(dx, dy) / 300) * 1.95;
  return d.group({ lighting: { ambient: "#8e93ad", shadows: "soft" } }, [
    d.rect(0, 0, 640, 640, { fill: PAPER }),
    d.use(sheets, 0, 0),
    // A directional light's height is its slope: 100 is 45 degrees. Overhead in the middle, grazing at the rim.
    // The sun is three lights, one above another: the lowest throws the longest shadow and the highest the
    // shortest, so a shadow is deepest against the edge that casts it and thins in steps as it runs out.
    // A grazing light lands thinly on flat paper, so each is turned up as it sinks and lit paper keeps its tone.
    [1, 1.7, 2.9].map((k) => d.light({ kind: "directional", direction: (Math.atan2(dy, dx) * 180) / Math.PI, height: slope * k * 100, energy: 0.125 / ((slope * k) / Math.hypot(1, slope * k)), color: "#ffeed2" })),
  ]);
}
