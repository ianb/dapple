// Checker etude: three balls hop a tune across a checkered floor. The picture is ray traced in the manner of
// early-2000s renders (a hard sun, mirror balls, a floor to the horizon) and then made coarse on purpose: one
// exact ray for each block of pixels, and every color replaced by one of five, dithered. Each ball keeps to its
// own row, each tile along a row is a note of the scale, and a ball lands on its note exactly as it sounds.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, ParamValues, UpdateTools, Voice } from "@ianb/dapple";
import { STEPS, STEP_TICKS, VOICES, ball } from "./tune-tea.js";

export const size = { width: 720, height: 450 };
export const accepts = {
  time: "always",
  pointer: ["hover"],
  params: {
    palette: { type: "select", options: ["Dusk", "Lagoon", "Riso", "Moss", "Ember"], default: "Dusk", label: "Palette" },
    grain: { type: "number", min: 1, max: 10, step: 1, default: 4, label: "Pixel size" },
  },
} as const satisfies AcceptsDecl;

/** Five colors, dark to light: everything in the picture becomes one of them. */
const PALETTES: Record<string, readonly string[]> = {
  Dusk: ["#170f2e", "#5b2a6e", "#d1495b", "#f6ae2d", "#fff3c7"],
  Lagoon: ["#06182f", "#1f4287", "#1fb7a6", "#9df3c4", "#fffbe0"],
  Riso: ["#231942", "#5e548e", "#ff5d8f", "#ffd166", "#f8f7ff"],
  Moss: ["#10200e", "#3a5a40", "#8fa878", "#e9c46a", "#fefae0"],
  Ember: ["#0b0b0f", "#3d1c2b", "#a8322d", "#ff7b2e", "#ffe9a8"],
};
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

interface Note { readonly n: number; readonly tick: number; readonly voice: number; readonly note: string }
interface Model { readonly now: number; readonly notes: readonly Note[]; readonly played: number; readonly turn: number; readonly want: number }

export function init(): Model {
  return { now: 0, notes: [], played: 0, turn: 0, want: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  // The pointer walks the camera round: its place across the picture, -1 to 1.
  if (msg.type === "pointer") return { ...m, want: msg.phase === "leave" ? 0 : (msg.x / size.width) * 2 - 1 };
  if (msg.type !== "tick") return { ...m };
  const turn = m.turn + (m.want - m.turn) * 0.05;
  if (msg.tick % STEP_TICKS !== 0) return { ...m, now: msg.tick, turn };
  const step = (msg.tick / STEP_TICKS) % STEPS;
  const struck = VOICES.flatMap((v, voice) => {
    const s = v.part[step];
    return s === null || s === undefined ? [] : [{ voice, note: u.scaleNote(s, { root: v.root, scale: "major" }) }];
  });
  const notes = struck.map((s, k): Note => ({ ...s, n: m.played + k, tick: msg.tick }));
  return { now: msg.tick, turn, want: m.want, played: m.played + notes.length, notes: [...m.notes.filter((n) => msg.tick - n.tick < 120), ...notes] };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.notes.map((n): Voice => {
    const v = VOICES[n.voice];
    return { id: `note-${n.n}`, at: n.tick, kind: "note", instrument: v?.instrument ?? "marimba", note: n.note, gain: v?.gain ?? 0.2 };
  });
}

export function summary(m: DeepReadonly<Model>) {
  return { notes: m.played, bar: Math.floor(m.now / (STEP_TICKS * 8)) + 1 };
}

const TRACER = `
const SUN = vec3f(-0.62, 0.62, 0.48);
struct Hit { t: f32, n: vec3f, id: i32 }

fn ballHit(ro: vec3f, rd: vec3f, s: vec4f) -> f32 {
  let oc = ro - s.xyz;
  let b = dot(oc, rd);
  let h = b * b - (dot(oc, oc) - s.w * s.w);
  if (h < 0.0) { return -1.0; }
  return -b - sqrt(h);
}
fn nearer(hit: Hit, ro: vec3f, rd: vec3f, s: vec4f, id: i32) -> Hit {
  let t = ballHit(ro, rd, s);
  if (t > 0.001 && t < hit.t) { return Hit(t, normalize(ro + rd * t - s.xyz), id); }
  return hit;
}
fn scene(ro: vec3f, rd: vec3f) -> Hit {
  var hit = Hit(1e9, vec3f(0.0, 1.0, 0.0), -1);
  if (rd.y < -0.0001) { let t = -ro.y / rd.y; if (t > 0.001) { hit = Hit(t, vec3f(0.0, 1.0, 0.0), 0); } }
  hit = nearer(hit, ro, rd, inputs.b0, 1);
  hit = nearer(hit, ro, rd, inputs.b1, 2);
  hit = nearer(hit, ro, rd, inputs.b2, 3);
  return hit;
}
fn lit(p: vec3f) -> f32 {
  let ro = p + SUN * 0.002;
  if (ballHit(ro, SUN, inputs.b0) > 0.0 || ballHit(ro, SUN, inputs.b1) > 0.0 || ballHit(ro, SUN, inputs.b2) > 0.0) { return 0.0; }
  return 1.0;
}
fn sky(rd: vec3f) -> vec3f {
  let up = max(rd.y, 0.0);
  let blue = mix(vec3f(0.5, 0.6, 0.78), vec3f(0.02, 0.06, 0.22), pow(up, 0.45));
  let s = max(dot(rd, SUN), 0.0);
  return blue + vec3f(1.0, 0.9, 0.7) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.18);
}
// A struck tile glows in its ball's color and fades in half a second.
fn glow(tile: vec2f, struck: vec3f, color: vec3f) -> vec3f {
  if (abs(tile.x - struck.x) < 0.5 && abs(tile.y - struck.y) < 0.5) { return color * exp(-struck.z * 4.5); }
  return vec3f(0.0);
}
fn floorColor(p: vec3f, far: f32) -> vec3f {
  let tile = floor(p.xz + 0.5);
  let odd = abs(tile.x + tile.y) % 2.0;
  let ivory = vec3f(0.9, 0.86, 0.74); let ink = vec3f(0.015, 0.02, 0.05);
  // Far away a pixel covers many tiles: the squares give way to their average before they can shimmer.
  let blur = smoothstep(12.0, 34.0, far);
  let base = mix(mix(ivory, ink, odd), (ivory + ink) * 0.5, blur);
  return base + glow(tile, inputs.s0, vec3f(1.0, 0.25, 0.2)) + glow(tile, inputs.s1, vec3f(1.0, 0.7, 0.15)) + glow(tile, inputs.s2, vec3f(0.3, 0.7, 1.0));
}
fn trace(roIn: vec3f, rdIn: vec3f) -> vec3f {
  var ro = roIn; var rd = rdIn; var left = vec3f(1.0); var color = vec3f(0.0);
  for (var bounce = 0; bounce < 3; bounce++) {
    let hit = scene(ro, rd);
    if (hit.id < 0) { color += left * sky(rd); return color; }
    let p = ro + rd * hit.t;
    var albedo = vec3f(0.95); var mirror = 0.3; var tint = vec3f(0.95, 0.96, 1.0); var shine = 90.0;
    if (hit.id == 0) { albedo = floorColor(p, hit.t); mirror = 0.06 + 0.5 * pow(1.0 - max(-rd.y, 0.0), 5.0); tint = vec3f(1.0); shine = 60.0; }
    if (hit.id == 1) { albedo = vec3f(0.95, 0.2, 0.12); mirror = 0.1; tint = vec3f(1.0); }
    if (hit.id == 2) { albedo = vec3f(1.0, 0.75, 0.2); mirror = 0.18; tint = vec3f(1.0, 0.8, 0.4); }
    let sun = lit(p) * max(dot(hit.n, SUN), 0.0);
    let spark = lit(p) * pow(max(dot(reflect(rd, hit.n), SUN), 0.0), shine);
    var local = albedo * (0.16 * vec3f(0.6, 0.75, 1.0) + sun * vec3f(1.05, 1.0, 0.9));
    if (hit.id == 0) { local = mix(local, sky(vec3f(rd.x, 0.02, rd.z)), smoothstep(40.0, 160.0, hit.t)); }
    color += left * ((1.0 - mirror) * local + spark * 1.4);
    left *= mirror * tint;
    ro = p + hit.n * 0.002; rd = reflect(rd, hit.n);
  }
  return color + left * sky(rd);
}
// A 4 by 4 ordered-dither threshold for a block: which of two neighboring colors it gets.
fn bayer(q: vec2f) -> f32 {
  let x = u32(q.x) % 4u; let y = u32(q.y) % 4u;
  let m = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[y * 4u + x] + 0.5) / 16.0;
}
fn ramp(k: i32) -> vec3f {
  if (k <= 0) { return inputs.p0; }
  if (k == 1) { return inputs.p1; }
  if (k == 2) { return inputs.p2; }
  if (k == 3) { return inputs.p3; }
  return inputs.p4;
}
fn shade(px: Pixel) -> vec3f {
  let eye = inputs.eye;
  let fwd = normalize(vec3f(0.0, 0.7, 0.0) - eye);
  let right = normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let upv = cross(right, fwd);
  // One exact ray for each block of pixels: the geometry is as true as ever and the picture is coarse.
  let block = floor(px.pos / inputs.grain);
  let uv = ((block + 0.5) * inputs.grain - vec2f(360.0, 225.0)) / 450.0;
  let lin = trace(eye, normalize(fwd * 1.45 + right * uv.x - upv * uv.y));
  let c = pow(lin / (1.0 + lin * 0.12), vec3f(0.4545));
  // The traced color is only read for how light it is, nudged by how warm: warm things sit a step up the ramp
  // of five colors and cool things a step down. Between two steps, the dither decides block by block.
  let light = clamp(dot(c, vec3f(0.3, 0.59, 0.11)) + (c.r - c.b) * 0.22, 0.0, 1.0);
  let tone = min(light * light * (3.0 - 2.0 * light), 0.999) * 4.0;
  let step = i32(floor(tone));
  return ramp(step + i32(fract(tone) > bayer(block)));
}`;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const ink = (k: number): [number, number, number] => rgb((PALETTES[p.palette] ?? [])[k] ?? "#000000");
  const balls = VOICES.map((v) => ball(v, m.now));
  const turn = -0.95 + Math.sin(m.now / 420) * 0.35 + m.turn * 0.9;
  const eye: [number, number, number] = [Math.sin(turn) * 8.6, 2.6 + Math.sin(m.now / 610) * 0.5, Math.cos(turn) * 8.6];
  const at = (k: number): [number, number, number, number] => { const b = balls[k]?.at ?? [0, -9, 0, 0.1]; return [b[0], b[1], b[2], b[3]]; };
  const struck = (k: number): [number, number, number] => { const s = balls[k]?.struck ?? [99, 99, 9]; return [s[0], s[1], s[2]]; };
  return d.group({ effects: { shader: { code: TRACER, inputs: { eye, b0: at(0), b1: at(1), b2: at(2), s0: struck(0), s1: struck(1), s2: struck(2), grain: p.grain, p0: ink(0), p1: ink(1), p2: ink(2), p3: ink(3), p4: ink(4) } } } }, [
    d.rect(0, 0, size.width, size.height, { fill: "#000" }),
  ]);
}
