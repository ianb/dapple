// Checker etude: three balls hop a tune across a checkered floor. The picture is ray traced, a pixel at a time,
// in the manner of early-2000s renders: a hard sun, mirror balls, a floor to the horizon. Each ball keeps to its
// own row, each tile along a row is a note of the scale, and a ball lands on its note exactly as it sounds.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Voice } from "@ianb/dapple";
import { STEPS, STEP_TICKS, VOICES, ball } from "./tune-tea.js";

export const size = { width: 720, height: 450 };
export const accepts = { time: "always", pointer: ["hover"] } as const satisfies AcceptsDecl;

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
const SUN = vec3f(0.48, 0.72, -0.5);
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
  let blue = mix(vec3f(0.62, 0.76, 0.95), vec3f(0.05, 0.16, 0.5), pow(up, 0.5));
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
  let blur = smoothstep(18.0, 60.0, far);
  let base = mix(mix(ivory, ink, odd), (ivory + ink) * 0.5, blur);
  return base + glow(tile, inputs.s0, vec3f(1.0, 0.25, 0.2)) + glow(tile, inputs.s1, vec3f(1.0, 0.7, 0.15)) + glow(tile, inputs.s2, vec3f(0.3, 0.7, 1.0));
}
fn trace(roIn: vec3f, rdIn: vec3f) -> vec3f {
  var ro = roIn; var rd = rdIn; var left = vec3f(1.0); var color = vec3f(0.0);
  for (var bounce = 0; bounce < 3; bounce++) {
    let hit = scene(ro, rd);
    if (hit.id < 0) { color += left * sky(rd); return color; }
    let p = ro + rd * hit.t;
    var albedo = vec3f(0.9); var mirror = 0.82; var tint = vec3f(0.95, 0.96, 1.0); var shine = 180.0;
    if (hit.id == 0) { albedo = floorColor(p, hit.t); mirror = 0.06 + 0.5 * pow(1.0 - max(-rd.y, 0.0), 5.0); tint = vec3f(1.0); shine = 60.0; }
    if (hit.id == 1) { albedo = vec3f(0.85, 0.08, 0.06); mirror = 0.28; tint = vec3f(1.0); }
    if (hit.id == 2) { albedo = vec3f(0.95, 0.62, 0.12); mirror = 0.6; tint = vec3f(1.0, 0.8, 0.4); }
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
fn shade(px: Pixel) -> vec3f {
  let eye = inputs.eye;
  let fwd = normalize(vec3f(0.0, 0.7, 0.0) - eye);
  let right = normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let upv = cross(right, fwd);
  var sum = vec3f(0.0);
  // Four rays a pixel, a quarter of a pixel apart, soften the stairs on every edge.
  for (var k = 0; k < 4; k++) {
    let jit = vec2f(f32(k % 2) - 0.5, f32(k / 2) - 0.5) * 0.5;
    let uv = (px.pos + jit - vec2f(360.0, 225.0)) / 450.0;
    sum += trace(eye, normalize(fwd * 1.45 + right * uv.x - upv * uv.y));
  }
  let c = sum / 4.0;
  // Bright values roll off instead of clipping, then go to the screen's curve.
  return pow(c / (1.0 + c * 0.12), vec3f(0.4545));
}`;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const balls = VOICES.map((v) => ball(v, m.now));
  const turn = -0.95 + Math.sin(m.now / 420) * 0.35 + m.turn * 0.9;
  const eye: [number, number, number] = [Math.sin(turn) * 8.6, 2.6 + Math.sin(m.now / 610) * 0.5, Math.cos(turn) * 8.6];
  const at = (k: number): [number, number, number, number] => { const b = balls[k]?.at ?? [0, -9, 0, 0.1]; return [b[0], b[1], b[2], b[3]]; };
  const struck = (k: number): [number, number, number] => { const s = balls[k]?.struck ?? [99, 99, 9]; return [s[0], s[1], s[2]]; };
  return d.group({ effects: { shader: { code: TRACER, inputs: { eye, b0: at(0), b1: at(1), b2: at(2), s0: struck(0), s1: struck(1), s2: struck(2) } } } }, [
    d.rect(0, 0, size.width, size.height, { fill: "#000" }),
  ]);
}
