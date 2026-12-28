// Marble run: a marble bouncing down a stair that never ends, through a world of blocks falling away on every
// side. The picture is ray traced, one exact ray for each coarse block of pixels, and every surface is then cut
// down to five dithered colors of its own hue; the hues turn slowly as the marble goes deeper. Nothing is stored:
// the stair's turns and every block's height come from formulas of where they are.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, ParamValues, UpdateTools, Voice } from "@ianb/dapple";

export const size = { width: 720, height: 480 };
export const accepts = {
  time: "always",
  params: {
    speed: { type: "number", min: 0.5, max: 4, step: 0.5, default: 1.5, label: "Speed" },
    grain: { type: "number", min: 1, max: 10, step: 1, default: 3, label: "Pixel size" },
  },
} as const satisfies AcceptsDecl;

/** How far along the diagonal the stair has gone east by step `n`: it gains between 0.16 and 0.84 a step, so each
 * step is one tile east or one tile south. The shader holds the same formula. */
const east = (n: number): number => Math.floor(n * 0.5 + 1.3 * Math.sin(n * 0.21) + 0.8 * Math.sin(n * 0.087 + 1));
/** The middle of the top of stair `n`: each is half a unit lower than the last. */
const stair = (n: number): readonly [number, number, number] => [east(n) + 0.5, -0.5 * n, n - east(n) + 0.5];

interface Note { readonly n: number; readonly tick: number; readonly note: string }
/** `gone` is how many stairs the marble has come down, with the part of the hop it is in. */
interface Model { readonly gone: number; readonly now: number; readonly notes: readonly Note[] }

export function init(): Model {
  return { gone: 0, now: 0, notes: [] };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type !== "tick") return { ...m };
  const gone = m.gone + u.params.speed / 14;
  const notes = m.notes.filter((n) => msg.tick - n.tick < 90);
  if (Math.floor(gone) === Math.floor(m.gone)) return { gone, now: msg.tick, notes };
  // It lands on a stair: a note that goes up as the stair turns east and down as it turns south.
  const n = Math.floor(gone);
  const lean = ((2 * east(n) - n) % 8 + 8) % 8;
  return { gone, now: msg.tick, notes: [...notes, { n, tick: msg.tick, note: u.scaleNote(lean - 3, { root: "C4" }) }] };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.notes.map((n): Voice => ({ id: `stair-${n.n}`, at: n.tick, kind: "note", instrument: "kalimba", note: n.note, gain: 0.18 }));
}

export function summary(m: DeepReadonly<Model>) {
  return { stairs: Math.floor(m.gone) };
}

const TRACER = `
const RADIUS = 0.44;
fn eastAt(n: f32) -> f32 { return floor(n * 0.5 + 1.3 * sin(n * 0.21) + 0.8 * sin(n * 0.087 + 1.0)); }
fn rnd(c: vec2f) -> f32 { return fract(sin(dot(c, vec2f(127.1, 311.7))) * 43758.5453); }
// How far a tile is from the stair along its diagonal, in tiles.
fn off(c: vec2f) -> f32 { return abs(c.x - eastAt(c.x + c.y)); }
// The height of the block on a tile. The stair itself; a ledge or two beside it; then pillars that stand lower
// the farther out they are, with gaps between them that go down for ever.
fn top(c: vec2f) -> f32 {
  let base = -0.5 * (c.x + c.y);
  let away = off(c);
  if (away < 0.5) { return base; }
  let h = rnd(c);
  if (away < 1.5) { return base - 0.5 - floor(h * 3.0) * 0.5; }
  if (h < 0.52) { return -99999.0; }
  return base - 2.0 - floor(rnd(c + 7.3) * 9.0) - away * 1.1;
}
fn hsv(h: f32, s: f32, v: f32) -> vec3f {
  let k = fract(vec3f(h) + vec3f(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0;
  return v * mix(vec3f(1.0), clamp(abs(k - 3.0) - 1.0, vec3f(0.0), vec3f(1.0)), s);
}
fn bayer(q: vec2f) -> f32 {
  let x = u32(q.x) % 4u; let y = u32(q.y) % 4u;
  let m = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[y * 4u + x] + 0.5) / 16.0;
}
// A surface's light, 0 to 1, becomes one of five steps, the dither choosing between neighbors; each step is a
// color of the surface's hue, turning toward a neighboring hue and deepening as it darkens.
fn ink(light: f32, hue: f32, block: vec2f) -> vec3f {
  let x = clamp(light, 0.0, 0.999) * 4.0;
  let lv = (floor(x) + f32(fract(x) > bayer(block))) / 4.0;
  return hsv(inputs.hue + hue + 0.2 * (1.0 - lv), 0.72 - 0.42 * lv * lv, 0.08 + 0.92 * lv);
}
fn shade(px: Pixel) -> vec3f {
  let block = floor(px.pos / inputs.grain);
  let uv = ((block + 0.5) * inputs.grain - vec2f(360.0, 240.0)) / 480.0 * 11.0;
  // The eye looks down the stair from far off, all its rays side by side: near and far are the same size.
  let d = normalize(vec3f(-1.0, -1.25, -1.0));
  let right = normalize(vec3f(1.0, 0.0, -1.0));
  let upv = normalize(cross(right, d));
  let o = inputs.cam + right * uv.x - upv * (uv.y - 1.2) - d * 40.0;
  // The marble.
  let b = inputs.ball;
  let oc = o - b.xyz; let bq = dot(oc, d); let hq = bq * bq - (dot(oc, oc) - RADIUS * RADIUS);
  var tBall = 1e9;
  if (hq >= 0.0) { tBall = -bq - sqrt(hq); }
  // The blocks: walk the ray tile by tile from just above the stair until it meets a block's side or top.
  let t0 = (inputs.cam.y + 8.0 - o.y) / d.y;
  let p0 = o + d * t0;
  var cell = floor(p0.xz);
  var tx = t0 + (p0.x - cell.x) / -d.x; var tz = t0 + (p0.z - cell.y) / -d.z;
  var tEnter = t0; var face = 0; var kind = -1; var t = 1e9;
  for (var k = 0; k < 140; k++) {
    let h = top(cell);
    if (o.y + d.y * tEnter <= h) { t = tEnter; kind = face; break; }
    let tExit = min(tx, tz);
    if (o.y + d.y * tExit <= h) { t = (h - o.y) / d.y; kind = 3; break; }
    if (tx < tz) { cell.x -= 1.0; tEnter = tx; tx += 1.0 / -d.x; face = 1; } else { cell.y -= 1.0; tEnter = tz; tz += 1.0 / -d.z; face = 2; }
  }
  if (tBall < t) {
    let n = normalize(o + d * tBall - b.xyz);
    let lit = max(dot(n, normalize(vec3f(0.5, 0.8, -0.1))), 0.0);
    let spark = pow(max(dot(reflect(d, n), normalize(vec3f(0.5, 0.8, -0.1))), 0.0), 30.0);
    return ink(0.16 + 0.7 * lit + spark, 0.33, block);
  }
  if (kind < 0) { return ink(0.06 + 0.1 * (px.pos.y / 480.0), 0.7, block); }
  let p = o + d * t;
  // Far below the marble everything sinks toward the dark.
  let deep = 1.0 - clamp((inputs.cam.y - p.y - 1.5) / 13.0, 0.0, 0.86);
  if (kind == 3 || kind == 0) {
    let f = fract(p.xz);
    let rim = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    let onStair = off(cell) < 0.5;
    var light = 0.74;
    if (onStair) { light = 0.98 - 0.14 * ((cell.x + cell.y) % 2.0); }
    if (rim < 0.05) { light -= 0.3; }
    // The marble's shadow falls straight down.
    if (length(p.xz - b.xz) < RADIUS && p.y < b.y) { light -= 0.4; }
    return ink(light * deep, select(0.0, 0.1, onStair), block);
  }
  // Sides: one face in half light, the other in shade, with a line at every half unit of height.
  var light = select(0.34, 0.54, kind == 1);
  if (fract(p.y * 2.0) < 0.1) { light -= 0.12; }
  return ink(light * deep, select(0.62, 0.52, kind == 1), block);
}`;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const n = Math.floor(m.gone), u = m.gone - n;
  const [a, b] = [stair(n), stair(n + 1)];
  const along = (k: number): number => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * u;
  // A hop from stair to stair: forward at an even pace, up and over in an arc.
  const ball: [number, number, number, number] = [along(0), along(1) + 0.44 + 1.6 * u * (1 - u), along(2), 0.44];
  return d.group({ effects: { shader: { code: TRACER, inputs: { cam: [along(0), along(1), along(2)], ball, grain: p.grain, hue: (0.58 + m.gone * 0.004) % 1 } } } }, [
    d.rect(0, 0, size.width, size.height, { fill: "#000" }),
  ]);
}
