// Marble run: a marble on a track that never ends and never repeats: ramps, bumps, banked turns, drops, jumps
// across gaps, loops and helixes, with simple towers, boxes and arches standing beside it. Its speed follows the
// slopes. Two looks for the same course: "Lo-fi" (coarse pixels and a few dithered colors, the hues turning as
// it goes down) and "Marker" (dark line and grey shade on ochre paper, after 1980s drawing lessons).
import type { AcceptsDecl, DeepReadonly, DrawTools, Drawing, Msg, ParamValues, UpdateTools, Voice } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { PIECES, add, cross, dot, longer, start, sub, times, trimmed, unit, where, type Course, type Structure, type Vec3 } from "./course-tea.js";

export const size = { width: 720, height: 480 };
export const accepts = {
  time: "always",
  seed: true,
  params: {
    look: { type: "select", options: ["Lo-fi", "Marker"], default: "Lo-fi", label: "Look" },
    speed: { type: "number", min: 0.5, max: 2, step: 0.25, default: 1, label: "Speed" },
    grain: { type: "number", min: 1, max: 8, step: 1, default: 3, label: "Pixel size" },
  },
} as const satisfies AcceptsDecl;

interface Heard { readonly n: number; readonly tick: number; readonly note: string | null }
interface Model {
  readonly salt: number;
  readonly course: Course;
  /** Where the marble is along the course, in samples, and how fast it is going, in units a second. */
  readonly at: number; readonly pace: number;
  readonly eye: Vec3;
  readonly heard: readonly Heard[];
  readonly made: number;
}

const enough = (c: Course, a: { at: number; salt: number }): Course => {
  let course = c;
  while (course.first + course.samples.length - a.at < 170) course = longer(course, a.salt);
  return trimmed(course, { at: a.at, keep: 70 });
};

export function init(u: UpdateTools<typeof accepts>): Model {
  const salt = Math.floor(u.random() * 1000);
  return { salt, course: enough(start(), { at: 0, salt }), at: 0, pace: 3, eye: [0, 0, 0], heard: [], made: 0 };
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type !== "tick") return m;
  const [here, next] = [where(m.course, m.at), where(m.course, m.at + 1)];
  const step = Math.hypot(...sub(next.p, here.p)) || 0.3;
  // It gathers speed going down and loses it going up, with a little push and a little drag, so it neither stops nor runs away.
  const slope = (next.p[1] - here.p[1]) / step;
  const pace = Math.max(2.4, Math.min(12, m.pace + (10 * -slope - 0.5 * m.pace + 1.8) / 60));
  const at = m.at + ((pace * u.params.speed) / 60) / step;
  const there = where(m.course, at);
  const heard = m.heard.filter((h) => msg.tick - h.tick < 120);
  // A note for each new piece of track, its pitch set by the kind of piece; a knock for landing a jump.
  const fresh: Heard[] = [
    ...(Math.floor(at) !== Math.floor(m.at) && there.kind !== here.kind ? [{ n: m.made, tick: msg.tick, note: u.scaleNote(there.kind * 2 - 4, { root: "C4" }) }] : []),
    ...(here.gap && !there.gap ? [{ n: m.made + 1, tick: msg.tick, note: null }] : []),
  ];
  // The eye follows a point a little way down the track, so more of what is coming is in view.
  const eye = add(m.eye, times(sub(where(m.course, at + 14).p, m.eye), 0.07));
  return { salt: m.salt, course: enough(m.course, { at, salt: m.salt }), at, pace, eye, heard: [...heard, ...fresh], made: m.made + 2 };
}

export function sound(m: DeepReadonly<Model>): readonly Voice[] {
  return m.heard.map((h): Voice => (h.note === null
    ? { id: `h-${h.n}`, at: h.tick, kind: "sample", name: "knock", variant: h.n, gain: 0.3 }
    : { id: `h-${h.n}`, at: h.tick, kind: "note", instrument: "marimba", note: h.note, gain: 0.22 }));
}

export function summary(m: DeepReadonly<Model>) {
  return { samples: Math.floor(m.at), piece: PIECES[where(m.course, m.at).kind], down: Math.round(-where(m.course, m.at).p[1]) };
}

// The view: from above and to one side, all lines of sight side by side, so near and far are the same size.
const INTO = unit([-1, -1.25, -1]);
const RIGHT = unit([1, 0, -1]);
const RISE = unit(cross(RIGHT, INTO));
const SUN = unit([-0.35, 1, 0.45]);
const SCALE = 25;
const HALF = 0.62;
/** Hues for the seven kinds of piece, in degrees. */
const HUES = [205, 165, 35, 285, 355, 320, 95];

const POSTERIZE = `
fn bayer(q: vec2f) -> f32 {
  let x = u32(q.x) % 4u; let y = u32(q.y) % 4u;
  let m = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[y * 4u + x] + 0.5) / 16.0;
}
// Each block of pixels takes the color at its middle, and each of red, green and blue is cut to four steps,
// the dither deciding between neighbors.
fn shade(px: Pixel) -> vec3f {
  let block = floor(px.pos / inputs.grain);
  let c = sample((block + 0.5) * inputs.grain).rgb;
  return floor(c * 3.0 + bayer(block)) / 3.0;
}`;

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>) {
  const marker = p.look === "Marker";
  const INK = "#231c16";
  const toPage = (q: Vec3): [number, number] => { const r = sub(q, m.eye); return [360 + SCALE * dot(r, RIGHT), 250 - SCALE * dot(r, RISE)]; };
  // In the marker look every corner is a pixel or so off true, the same way each time, as a hand's line is.
  const drawn = (q: Vec3, key: number): [number, number] => { const [x, y] = toPage(q); return marker ? [x + (hash(key, 1) - 0.5) * 1.8, y + (hash(key, 2) - 0.5) * 1.8] : [x, y]; };
  const hueOf = (kind: number, depth: number): number => ((HUES[kind] ?? 0) - depth * 2.2 + 720) % 360;
  /** A face's fill for how much it is lit (0 to 1): a hue in the lo-fi look, paper and greys in the marker look. */
  const face = (a: { lit: number; hue: number; soft?: boolean }): string => (marker
    ? `color-mix(in oklab, #4a4658, ${a.soft === true ? "#f6d98c" : "#f8e9b8"} ${Math.round(18 + a.lit * 82)}%)`
    : `hsl(${Math.round(a.hue)} ${a.soft === true ? 38 : 72}% ${Math.round(14 + a.lit * 56)}%)`);
  const edge = { stroke: marker ? INK : "rgba(8,8,20,0.55)", strokeWidth: marker ? 2.2 : 1.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const items: { far: number; node: Drawing }[] = [];

  // The track: a strip of four-cornered pieces, each lit by how it faces the sun and dark where its underside shows.
  const c = m.course;
  const from = Math.max(0, Math.floor(m.at) - c.first - 50), to = Math.min(c.samples.length - 1, Math.floor(m.at) - c.first + 100);
  for (let i = from; i < to; i++) {
    const [a, b] = [c.samples[i], c.samples[i + 1]];
    if (a === undefined || b === undefined || a.gap) continue;
    const n = c.first + i;
    const normal = unit(cross(a.side, sub(b.p, a.p)));
    const top = dot(normal, INTO) < 0;
    const lit = top ? 0.42 + 0.58 * Math.max(0, dot(normal, SUN)) - (n % 2) * 0.1 : 0.12;
    const corners = [drawn(add(a.p, times(a.side, HALF)), n * 2), drawn(add(b.p, times(b.side, HALF)), n * 2 + 2), drawn(add(b.p, times(b.side, -HALF)), n * 2 + 3), drawn(add(a.p, times(a.side, -HALF)), n * 2 + 1)] as const;
    items.push({ far: dot(add(a.p, b.p), INTO) / 2, node: [
      d.polygon(corners, { fill: face({ lit, hue: hueOf(a.kind, -a.p[1]) }), ...edge }),
      // A leg down from the track every so often, where the track is the right way up.
      n % 9 === 0 && normal[1] > 0.7 ? (() => { const [x, y] = toPage(a.p); return d.line(x, y + 4, x, y + 190, { stroke: marker ? "rgba(35,28,22,0.35)" : "rgba(8,8,20,0.4)", strokeWidth: marker ? 2 : 3 }); })() : null,
    ] });
  }

  /** A box with its top's middle at `at`: its top and whichever of its four sides face the eye. */
  const box = (a: { at: Vec3; u: Vec3; v: Vec3; tall: number; hue: number; key: number }): void => {
    const corner = (su: number, sv: number, down: number): Vec3 => add(a.at, add(times(a.u, su), add(times(a.v, sv), [0, -down, 0])));
    const sides: readonly (readonly [number, number, number, number, Vec3])[] = [[1, -1, 1, 1, unit(a.u)], [-1, 1, -1, -1, times(unit(a.u), -1)], [1, 1, -1, 1, unit(a.v)], [-1, -1, 1, -1, times(unit(a.v), -1)]];
    const quads = sides.filter((s) => dot(s[4], INTO) < 0).map((s, k) => {
      const pts = [corner(s[0], s[1], 0), corner(s[2], s[3], 0), corner(s[2], s[3], a.tall), corner(s[0], s[1], a.tall)].map((q, j) => drawn(q, a.key * 16 + k * 4 + j));
      return d.polygon(pts, { fill: face({ lit: 0.22 + 0.4 * Math.max(0, dot(s[4], SUN) + 0.45), hue: a.hue, soft: true }), ...edge });
    });
    const lid = [corner(1, 1, 0), corner(1, -1, 0), corner(-1, -1, 0), corner(-1, 1, 0)].map((q, j) => drawn(q, a.key * 16 + 12 + j));
    items.push({ far: dot(a.at, INTO) + 0.01, node: [quads, d.polygon(lid, { fill: face({ lit: 0.95, hue: a.hue, soft: true }), ...edge })] });
  };
  const structure = (s: Structure): void => {
    const [u, v]: [Vec3, Vec3] = [[Math.cos(s.turn), 0, Math.sin(s.turn)], [-Math.sin(s.turn), 0, Math.cos(s.turn)]];
    const hue = hueOf(Math.floor(hash(s.near, 3) * 7), -s.at[1]) + 20;
    if (s.kind === 0) { box({ at: s.at, u: times(u, s.wide), v: times(v, s.wide * 0.8), tall: s.tall, hue, key: s.near }); return; }
    if (s.kind === 2) {
      // An arch: two posts and a beam across, for the track to run under.
      for (const k of [-1, 1]) box({ at: add(s.at, add(times(u, k * 1.2), [0, 1.9, 0])), u: times(u, 0.17), v: times(v, 0.17), tall: 8, hue, key: s.near + k });
      box({ at: add(s.at, [0, 2.25, 0]), u: times(u, 1.5), v: times(v, 0.22), tall: 0.36, hue, key: s.near + 5 });
      return;
    }
    // A round tower: a circle seen from above is a flattened one, about two thirds as tall as it is wide.
    const [x, y] = toPage(s.at);
    const [rx, ry, tall] = [s.wide * SCALE, s.wide * SCALE * 0.66, s.tall * SCALE * RISE[1]];
    const arc = (cy: number, r: number, sign: number): [number, number][] => Array.from({ length: 11 }, (_, k): [number, number] => [x - r * Math.cos((k / 10) * Math.PI), cy + sign * r * 0.66 * Math.sin((k / 10) * Math.PI)]);
    items.push({ far: dot(s.at, INTO) + 0.01, node: [
      d.polygon([[x - rx, y], ...arc(y + tall, rx, 1), [x + rx, y]], { fill: face({ lit: 0.72, hue, soft: true }), ...edge }),
      d.polygon([[x + rx * 0.25, y + ry * 0.9], ...arc(y + tall, rx, 1).filter((q) => q[0] > x + rx * 0.25), [x + rx, y]], { fill: marker ? "rgba(60,58,84,0.45)" : "rgba(0,0,20,0.4)" }),
      d.ellipse(x, y, rx, ry, { fill: face({ lit: 0.95, hue, soft: true }), ...edge }),
      d.polygon([[x - rx * 0.75, y], [x, y - rx * 1.7], [x + rx * 0.75, y], ...arc(y, rx * 0.75, 1).reverse()], { fill: face({ lit: 0.8, hue: hue + 150 }), ...edge }),
      [0.25, 0.5].map((k) => d.ellipse(x - rx * 0.35, y + tall * k * 0.5 + 14, 2, 3, { fill: INK })),
    ] });
  };
  for (const s of c.structures) if (s.near - m.at > -50 && s.near - m.at < 100) structure(s);

  // The marble sits on the track's upper side, or flies free over a gap.
  const [here, next] = [where(c, m.at), where(c, m.at + 1)];
  const lift = here.gap ? ([0, 1, 0] as const) : unit(cross(here.side, sub(next.p, here.p)));
  const ball = add(here.p, times(lift, 0.44));
  const [bx, by] = toPage(ball);
  const r = 0.44 * SCALE;
  items.push({ far: dot(ball, INTO) - 0.35, node: [
    d.circle(bx, by, r, { fill: d.radialGradient(bx - r * 0.35, by - r * 0.4, r * 1.5, marker ? [[0, "#ffffff"], [0.55, "#e9e2d2"], [1, "#77728a"]] : [[0, "#ffffff"], [0.3, `hsl(${hueOf(4, m.at * 0.02)} 90% 62%)`], [1, `hsl(${hueOf(4, m.at * 0.02) + 40} 80% 16%)`]]), ...edge }),
  ] });

  const scene = [
    d.rect(0, 0, 720, 480, { fill: marker ? "#e3a640" : d.linearGradient(0, 0, 0, 480, [[0, `hsl(${hueOf(3, -m.eye[1]) + 40} 45% 9%)`], [1, `hsl(${hueOf(3, -m.eye[1])} 55% 22%)`]]) }),
    items.toSorted((a, b) => b.far - a.far).map((it) => it.node),
  ];
  return marker ? scene : d.group({ effects: { shader: { code: POSTERIZE, inputs: { grain: p.grain } } } }, scene);
}
