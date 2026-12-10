// The Southside Battletrain's dino vehicle: a T. rex standing on a welded
// truck chassis, with seats bolted on its back. It leads the Battletrain in
// the MayDay Parade (events/MayDay_Parade.attach/parade.ts draws it from
// here) and now and then drives around the neighbourhood on its own (dinoLive,
// drawn by street-tea.ts like rare traffic, clickable).
// Note: /_content/map/notes/MayDay_Parade.doc.card
import type { Drawing, Vec2, View } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { LINE, MAP, STREET_PX } from "./street-art-tea.js";
import { figure } from "./street-live-tea.js";
import type { Look } from "./street-live-tea.js";

const HIDE = "#7f7466", HIDE_D = "#5e554a", HIDE_L = "#a79b88";
const RUST = "#9a4f2a", IRON = "#3b3a3f", IRON_L = "#6a6870";

// The vehicle with its wheels on (0, 0), facing right, about 30 px long and
// 22 px tall. f (0..5) works the jaw and the tail; riders seats people on its back.
export function dinoVehicle(v: View, f: number, riders: boolean, look?: Look): Drawing {
  const jaw = f % 3 === 0 ? 1.4 : 0.6;
  const sway = [0, 0.5, 1, 0.5, 0, -0.5][f % 6] ?? 0;
  const tire = (x: number, r: number): Drawing => [
    v.circle(x, -r, r, { fill: "#232227", stroke: LINE, weight: 0.4 }),
    v.circle(x, -r, r * 0.45, { fill: "#e9e7e2", stroke: LINE, weight: 0.25 }),
    v.circle(x, -r, r * 0.15, { fill: IRON }),
  ];
  const rider = (x: number, y: number, k: number): Drawing => riders && look ? v.at({ translate: [x, y] }, figure(v, { ...look, col: look.col + k }, 0, 0.75)) : null;
  return [
    v.ellipse(1, 0.4, 16, 1.8, { fill: "rgba(30,20,10,0.3)" }),
    // the chassis: a welded ladder frame with a rusty claw bumper and hanging steps
    v.rect(-14, -6.2, 27, 2, { fill: IRON, stroke: LINE, weight: 0.45 }),
    v.rect(-14, -6.2, 27, 0.6, { fill: RUST }),
    v.path([["move", 13, -6.2], ["quad", 16.5, -7, 16.4, -3.2], ["line", 15.2, -3.2], ["quad", 15, -5.4, 13, -4.8], ["close"]], { fill: RUST, stroke: LINE, weight: 0.4 }),
    v.path([["move", 13, -4.6], ["quad", 15.6, -4.4, 15.6, -1.6], ["line", 14.6, -1.6], ["quad", 14.4, -3.4, 13, -3.4], ["close"]], { fill: RUST, stroke: LINE, weight: 0.35 }),
    v.polygon([[-1.5, -4.2], [1.5, -4.2], [2.4, -1.2], [-0.6, -1.2]], { fill: "#7a3b22", stroke: LINE, weight: 0.3 }),
    v.line(-1, -2.7, 2, -2.7, { stroke: LINE, weight: 0.3 }),
    // a lawn chair and a fire extinguisher on the back deck
    v.rect(-13.4, -9, 3.6, 2.8, { fill: "#cfe3c6", stroke: LINE, weight: 0.3 }), v.line(-13.4, -6.2, -13.6, -10.8, { stroke: IRON_L, weight: 0.4 }),
    v.rect(4.2, -8.6, 0.9, 2.4, { fill: "#e63946", stroke: LINE, weight: 0.2 }),
    tire(-9.5, 3), tire(-6.6, 3), tire(9, 3),
    // the T. rex: tail out behind, body on two thick legs, a big head with an open jaw
    v.path([["move", -4, -12.2], ["quad", -10, -12.6 + sway, -18, -10.8 + sway * 1.6], ["quad", -10, -10.4 + sway, -3.6, -9.2], ["close"]], { fill: HIDE, stroke: LINE, weight: 0.45, join: "round" }),
    v.path([["move", -1.8, -9.6], ["line", -2.4, -6.2], ["line", 0.6, -6.2], ["line", 1.2, -9.4], ["close"]], { fill: HIDE_D, stroke: LINE, weight: 0.4 }),
    v.path([["move", 3, -9.6], ["line", 3.4, -6.2], ["line", 6.2, -6.2], ["line", 5.6, -10], ["close"]], { fill: HIDE, stroke: LINE, weight: 0.4 }),
    v.ellipse(1.4, -12.4, 6.6, 3.9, { fill: HIDE, stroke: LINE, weight: 0.5 }),
    v.path([["move", 5.6, -14.6], ["quad", 7.6, -16.4, 8.6, -17.8], ["line", 10.6, -15.6], ["quad", 9, -13.4, 6.8, -11]], { fill: HIDE, stroke: LINE, weight: 0.45, join: "round" }),
    v.line(6.2, -11.6, 8.2, -10.2, { stroke: HIDE_D, weight: 0.7, cap: "round" }), // a little arm
    // the head: skull and upper jaw, lower jaw hinged open
    v.path([["move", 7.6, -18.6], ["quad", 9.8, -21.6, 14.6, -20.2], ["line", 17.2, -18.6], ["line", 16.8, -17.2], ["line", 9.6, -16.4], ["quad", 7.8, -16.8, 7.6, -18.6], ["close"]], { fill: HIDE, stroke: LINE, weight: 0.5, join: "round" }),
    v.path([["move", 9.6, -16.4], ["line", 16.4, -17 + jaw], ["line", 16, -15.6 + jaw], ["quad", 12, -14.4 + jaw * 0.6, 9.4, -15.2], ["close"]], { fill: HIDE_D, stroke: LINE, weight: 0.45, join: "round" }),
    v.line(10.4, -16.6, 16.6, -17.4, { stroke: "#ffffff", weight: 0.45, dash: [0.45, 0.35] }),
    v.line(10.4, -15.8, 16, -16.4 + jaw, { stroke: "#ffffff", weight: 0.4, dash: [0.45, 0.35] }),
    v.path([["move", 10.6, -16.5], ["line", 16.4, -17.2], ["line", 16.2, -16.3 + jaw], ["line", 10.4, -15.6], ["close"]], { fill: "#b5383f" }),
    v.circle(11.4, -19, 0.55, { fill: "#ffd23f", stroke: LINE, weight: 0.2 }),
    v.line(8.4, -19.8, 12.4, -20.6, { stroke: HIDE_L, weight: 0.4 }),
    v.ellipse(-1, -14.2, 4.6, 1.2, { fill: "rgba(255,255,255,0.18)" }),
    // a welded frame on its back with three seats, riders in them
    v.line(-5.2, -15.4, 4.4, -15.4, { stroke: IRON_L, weight: 0.5 }),
    [-4.2, -0.8, 2.6].map((x, k) => [
      rider(x + 0.4, -15.2, k),
      v.path([["move", x - 1.2, -15.4], ["line", x + 1.2, -15.4], ["line", x + 1.4, -17], ["line", x - 0.9, -20.2], ["line", x - 1.8, -19.8], ["line", x - 0.8, -17], ["close"]], { fill: "#1f1e23", stroke: LINE, weight: 0.3, join: "round" }),
    ]),
    v.line(-5.6, -15.4, -6.4, -21, { stroke: IRON_L, weight: 0.4 }), v.line(4.8, -15.4, 5.4, -20.4, { stroke: IRON_L, weight: 0.4 }),
  ];
}

export const DINO_SAY = "The Battletrain's dino vehicle";
export const DINO_CARD = {
  title: "The dino vehicle",
  lines: [
    "A T. rex on a welded truck chassis, with seats on its back: one of the Southside Battletrain's vehicles, and an important one.",
    "It rides in the MayDay Parade, and sometimes rides around the neighborhood (local knowledge).",
    "Its route and times here are made up.",
  ],
} as const;

// ── out for a drive ─────────────────────────────────────────────────────────
// Now and then (in most eight-minute stretches) it comes in from the west edge
// along East 31st Street, turns south down Bloomington Avenue, west along
// 35th Street, north up Chicago Avenue, and out west along 31st again. Daytime
// only, closed-form in time, on the right-hand side of each street.
const xOn = (name: string, y: number): number => {
  const pts = STREET_PX.filter((s) => s.n === name).flatMap((s) => s.pts);
  let best = pts[0] ?? [0, 0];
  for (const p of pts) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p;
  return best[0];
};
const yOn = (name: string, x: number): number => {
  const pts = STREET_PX.filter((s) => s.n === name).flatMap((s) => s.pts);
  let best = pts[0] ?? [0, 0];
  for (const p of pts) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
  return best[1];
};
const LOOP: Vec2[] = (() => {
  const xc = xOn("Chicago Avenue", 700), xb = xOn("Bloomington Avenue", 700);
  const y31w = yOn("East 31st Street", MAP.x + 10), y31c = yOn("East 31st Street", xc), y31b = yOn("East 31st Street", xb);
  const y35b = yOn("East 35th Street", xb), y35c = yOn("East 35th Street", xc);
  const xb31 = xOn("Bloomington Avenue", y31b), xb35 = xOn("Bloomington Avenue", y35b), xc35 = xOn("Chicago Avenue", y35c), xc31 = xOn("Chicago Avenue", y31c);
  return [[MAP.x - 30, y31w], [xc31, y31c], [xb31, y31b], [xb35, y35b], [xc35, y35c], [xc31, y31c], [MAP.x - 30, y31w]];
})();
const CUM: number[] = LOOP.reduce<number[]>((c, p, i) => [...c, i === 0 ? 0 : (c[i - 1] ?? 0) + Math.hypot(p[0] - (LOOP[i - 1]?.[0] ?? 0), p[1] - (LOOP[i - 1]?.[1] ?? 0))], []);
const LEN = CUM[CUM.length - 1] ?? 0;
const SPEED = 11; // px/s, unhurried
const PERIOD = 480;
const TRIP = LEN / SPEED;
export function dinoAt(t: number): { p: Vec2; d: Vec2 } | null {
  const n = Math.floor(t / PERIOD);
  if (hash(n, 317) < 0.4) return null; // some eight-minute stretches it stays home
  const s = (t - n * PERIOD - 20) * SPEED;
  if (s < 0 || s > LEN) return null;
  let i = 1;
  while (i < CUM.length - 1 && (CUM[i] ?? 0) < s) i++;
  const a = LOOP[i - 1] ?? [0, 0], b = LOOP[i] ?? a;
  const l = (CUM[i] ?? 0) - (CUM[i - 1] ?? 0) || 1;
  const u = (s - (CUM[i - 1] ?? 0)) / l;
  const d: Vec2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  // keep right: 2.8 px to the right of the centre line
  return { p: [a[0] + (b[0] - a[0]) * u - d[1] * 2.8, a[1] + (b[1] - a[1]) * u + d[0] * 2.8], d };
}
export const DINO_TRIP = TRIP;
export function dinoLive(v: View, t: number, nt: number, mul: string | null): Drawing {
  if (nt > 0.5) return null;
  const at = dinoAt(t);
  if (!at) return null;
  const f = Math.floor(t * 4) % 6;
  const west = at.d[0] < -0.3;
  const look: Look = { kind: "walk", col: 2, skin: 3, look: 1, elder: false };
  const pic = v.picture({ key: "dino-roam", deps: [f, west] }, () => v.at({ scale: [west ? -0.8 : 0.8, 0.8] }, dinoVehicle(v, f, true, look)));
  return v.place(pic, Math.round(at.p[0] * 2) / 2, Math.round(at.p[1] * 2) / 2, mul === null ? { name: "dino-0", hitPad: 3 } : { name: "dino-0", hitPad: 3, multiply: mul });
}
