// Still water: a moon, a far shore with one lit window, and their reflection. Only the top half is drawn. The
// water is a shader that shows each pixel the sky straight above it, pushed about by ripples. Move the pointer in
// the sky to carry the moon; press on the water to drop a stone.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

export const size = { width: 640, height: 640 };
export const accepts = { time: "always", pointer: ["hover", "down"] } as const satisfies AcceptsDecl;

/** The waterline. */
const SHORE = 330;
type Vec = readonly [number, number];
interface Stone { readonly n: number; readonly at: Vec; readonly tick: number }
interface Model { readonly now: number; readonly moon: Vec; readonly want: Vec; readonly stones: readonly Stone[]; readonly thrown: number }

export function init(): Model {
  return { now: 0, moon: [430, 140], want: [430, 140], stones: [], thrown: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "pointer" && msg.phase === "down" && msg.y > SHORE + 6) {
    u.handled("stone");
    // A press arrives before its tick, so the stone lands on the tick about to come. Four rings at most: a new stone takes the place of the oldest.
    return { ...m, thrown: m.thrown + 1, stones: [...m.stones.slice(-3), { n: m.thrown, at: [msg.x, msg.y], tick: m.now + 1 }] };
  }
  if (msg.type === "pointer" && msg.phase === "move" && msg.y < SHORE - 50) return { ...m, want: [msg.x, Math.max(50, msg.y)] };
  if (msg.type !== "tick") return { ...m };
  return { ...m, now: msg.tick, moon: [m.moon[0] + (m.want[0] - m.moon[0]) * 0.06, m.moon[1] + (m.want[1] - m.moon[1]) * 0.06] };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.stones.map((s): Voice => ({ id: `stone-${s.n}`, at: s.tick, kind: "sample", name: "drop", variant: s.n, gain: 0.35 }));
}

export function summary(m: DeepReadonly<Model>) {
  return { stones: m.thrown };
}

const WATER = `
const SHORE = ${SHORE}.0;
// One stone's push on the picture at p: a ring that widens and dies away. Rings lie flat on the water, so they
// are three times as wide as they are tall.
fn ring(p: vec2f, stone: vec3f) -> vec2f {
  if (stone.z < 0.0) { return vec2f(0.0); }
  let d = vec2f(p.x - stone.x, (p.y - stone.y) * 3.0);
  let r = length(d) + 0.001;
  let front = stone.z * 70.0;
  let wave = sin((r - front) * 0.22) * exp(-abs(r - front) / 34.0) * exp(-stone.z * 0.55);
  return d / r * wave * 16.0;
}
fn shade(px: Pixel) -> vec3f {
  if (px.pos.y < SHORE) { return px.color.rgb; }
  // 0 at the far shore, 1 at the near edge; far water is seen at a flatter angle, so its waves are packed tight.
  let near = (px.pos.y - SHORE) / (640.0 - SHORE);
  let rows = log(near + 0.03) * 17.0;
  let swell = vec2f(
    sin(rows * 1.7 - inputs.t * 0.9 + px.pos.x * 0.045) * (0.5 + near * 7.0),
    (sin(rows * 2.3 + inputs.t * 1.3 + sin(px.pos.x * 0.031 + inputs.t * 0.4) * 1.8) + 0.8 * sin(rows * 6.3 - inputs.t * 1.9 + px.pos.x * 0.11)) * (1.0 + near * 15.0));
  // Small quick waves tip the water much more than they move it: each throws its piece of the sky far up or
  // down, which is what breaks a moon into a long path of slivers.
  let chop = sin(px.pos.y * 0.9 + sin(px.pos.x * 0.05 + inputs.t * 1.7) * 2.6 - inputs.t * 3.1) * sin(px.pos.x * 0.083 + px.pos.y * 0.31 + inputs.t * 0.9);
  let rings = ring(px.pos, inputs.s0) + ring(px.pos, inputs.s1) + ring(px.pos, inputs.s2) + ring(px.pos, inputs.s3);
  let push = swell + rings + vec2f(0.0, chop * (5.0 + near * 62.0));
  let up = vec2f(clamp(px.pos.x + push.x, 0.5, 639.5), min(SHORE - 0.5, 2.0 * SHORE - px.pos.y - push.y));
  // Water gives back less than it is shown, and less still close by, where one looks down into it. A ring's
  // near slope tips toward the sky and catches a little of its light, so a ring shows on dark water too.
  let sheen = max(0.0, rings.y) * 0.02 + max(0.0, swell.y) * 0.0012 * near;
  return sample(up).rgb * mix(0.92, 0.7, near) + vec3f(0.004, 0.008, 0.02) + vec3f(0.45, 0.55, 0.8) * sheen;
}`;

const STARS = Array.from({ length: 46 }, (_, i): [number, number, number] => [hash(i, 1) * 640, hash(i, 2) ** 1.6 * 280, 0.5 + hash(i, 3) * 0.9]);
const HILLS: Vec[] = [[0, 330], [0, 318], [60, 312], [130, 316], [190, 304], [250, 309], [300, 318], [380, 321], [450, 313], [520, 306], [580, 312], [640, 316], [640, 330]];

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  // Each stone as where it fell and its age in seconds; an empty place is marked by an age below zero.
  const stone = (i: number): [number, number, number] => {
    const s = m.stones[i];
    return s === undefined ? [0, 0, -1] : [s.at[0], s.at[1], Math.max(0, m.now - s.tick) / 60];
  };
  return [
    d.group({ effects: { shader: { code: WATER, inputs: { t: m.now / 60, s0: stone(0), s1: stone(1), s2: stone(2), s3: stone(3) } } } }, [
      d.rect(0, 0, 640, 640, { fill: d.linearGradient(0, 0, 0, SHORE, [[0, "#070b1c"], [0.7, "#152048"], [1, "#2b3a6b"]]) }),
      d.circle(m.moon[0], m.moon[1], 110, { fill: d.radialGradient(m.moon[0], m.moon[1], 110, [[0.28, "rgba(190,205,255,0.3)"], [1, "rgba(190,205,255,0)"]]) }),
      d.circle(m.moon[0], m.moon[1], 34, { fill: "#f6f3e6" }),
      d.polygon(HILLS, { fill: "#050814" }),
      d.rect(447, 316, 3, 3, { fill: "#ffb45e", effects: { glow: { blur: 3, color: "#ff9a3c", strength: 3 } } }),
    ]),
    // The stars are left out of the mirror: broken up by the water, they read as dust.
    STARS.map(([x, y, r]) => d.circle(x, y, r, { fill: "#dfe6ff", opacity: 0.35 + r * 0.4 })),
  ];
}
