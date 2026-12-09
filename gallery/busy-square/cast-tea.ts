// The people who turn up in every scene, and the crowd they move among.
//
// Pip is taking a birthday present across town to Granny Rose's picnic in
// the park. Biscuit the dog is always after something to eat; the butcher
// is always after Biscuit. Tilly lets go of her red balloon in the market,
// and it travels on ahead of her. Mr Quill the bookseller has lost his
// golden key. Zaza juggles wherever there is a crowd. Mitts the cat goes
// wherever the fish are.
import type { Vec2 } from "@ianb/dapple";
import { type Lch, rng } from "./color-tea.js";
import { type Gesture, type Hair, type Hat, type Look, type Pose, PERSON_SCALE, cat, dog, person } from "./folk-tea.js";
import { depth } from "./paint-tea.js";
import { type Figure, type Floor, PERIOD, type Track, loop, pose, shiftTrack, wanderPath } from "./track-tea.js";

export const SKINS: readonly Lch[] = [[0.87, 0.05, 60], [0.76, 0.08, 55], [0.62, 0.09, 50], [0.47, 0.07, 45], [0.82, 0.06, 70]];
export const HAIRS: readonly Lch[] = [[0.25, 0.03, 60], [0.42, 0.08, 55], [0.78, 0.11, 85], [0.56, 0.13, 45], [0.86, 0.01, 90], [0.2, 0.01, 260]];
export const SHIRTS: readonly Lch[] = [
  [0.62, 0.17, 25], [0.55, 0.13, 255], [0.72, 0.14, 140], [0.84, 0.13, 95], [0.5, 0.15, 320], [0.92, 0.02, 90], [0.42, 0.07, 250],
  [0.68, 0.15, 55], [0.62, 0.11, 195], [0.72, 0.09, 350], [0.38, 0.03, 60], [0.76, 0.1, 230], [0.55, 0.1, 160],
];
export const PANTS: readonly Lch[] = [[0.38, 0.07, 255], [0.32, 0.02, 60], [0.56, 0.05, 80], [0.46, 0.08, 255], [0.27, 0.01, 0], [0.62, 0.04, 70]];

const NONE: Lch = [0, 0, 0];

/** Pip: an orange beanie and a long teal scarf over a plum coat. */
export const PIP_HAT: Lch = [0.7, 0.17, 50];
export const PIP_SCARF: Lch = [0.64, 0.12, 192];
export const PIP: Look = { shirt: [0.44, 0.12, 330], pants: [0.32, 0.03, 260], skin: [0.82, 0.07, 60], hair: [0.42, 0.08, 55], hairStyle: "short", hat: "beanie", hatColor: PIP_HAT, scarf: PIP_SCARF, size: 1 };
export const BUTCHER: Look = { shirt: [0.92, 0.01, 90], pants: [0.32, 0.02, 60], skin: [0.74, 0.1, 35], hair: [0.3, 0.02, 60], hairStyle: "bald", hat: "none", hatColor: NONE, apron: true, size: 1.08 };
export const TILLY: Look = { shirt: [0.84, 0.14, 95], pants: [0.46, 0.1, 255], skin: [0.82, 0.07, 60], hair: [0.32, 0.05, 50], hairStyle: "long", hat: "none", hatColor: NONE, size: 0.68 };
export const TILLY_DAD: Look = { shirt: [0.52, 0.1, 255], pants: [0.32, 0.02, 60], skin: [0.82, 0.07, 60], hair: [0.32, 0.05, 50], hairStyle: "short", hat: "cap", hatColor: [0.4, 0.06, 150], bag: [0.46, 0.09, 60], size: 1.04 };
export const ZAZA: Look = { shirt: [0.6, 0.2, 25], pants: [0.84, 0.12, 95], skin: [0.62, 0.09, 50], hair: [0.2, 0.02, 60], hairStyle: "bun", hat: "none", hatColor: NONE, scarf: [0.55, 0.15, 290], size: 1 };
export const PENROSE: Look = { shirt: [0.7, 0.12, 150], pants: [0.46, 0.06, 80], skin: [0.62, 0.09, 50], hair: [0.9, 0.01, 90], hairStyle: "bun", hat: "sunhat", hatColor: [0.88, 0.08, 90], skirt: true, size: 1 };
export const QUILL: Look = { shirt: [0.48, 0.1, 150], pants: [0.45, 0.04, 70], skin: [0.84, 0.05, 60], hair: [0.86, 0.01, 90], hairStyle: "bald", hat: "bowler", hatColor: [0.3, 0.02, 60], glasses: true, size: 1.05 };
export const ROSE: Look = { shirt: [0.62, 0.13, 350], pants: [0.4, 0.05, 300], skin: [0.84, 0.05, 55], hair: [0.94, 0.005, 90], hairStyle: "bun", hat: "none", hatColor: NONE, skirt: true, glasses: true, stick: true, size: 0.94 };
export const WAITER: Look = { shirt: [0.25, 0.02, 260], pants: [0.25, 0.02, 260], skin: [0.7, 0.08, 50], hair: [0.2, 0.02, 60], hairStyle: "short", hat: "none", hatColor: NONE, apron: true, size: 1 };

export function pickOf<T>(r: () => number, xs: readonly T[]): T {
  const x = xs[Math.floor(r() * xs.length)];
  if (x === undefined) throw new Error("empty list");
  return x;
}

const HATS: readonly Hat[] = ["beanie", "cap", "sunhat", "bowler", "none", "none", "none", "none"];
const HAIR_STYLES: readonly Hair[] = ["short", "short", "long", "long", "bun", "bald"];

/** Someone in the crowd. Some wear Pip's orange hat, some a teal scarf; none wear both. */
export function randomLook(r: () => number, i: number): Look {
  const decoy = i % 6;
  const child = r() < 0.12;
  return {
    shirt: pickOf(r, SHIRTS),
    pants: pickOf(r, PANTS),
    skin: pickOf(r, SKINS),
    hair: pickOf(r, HAIRS),
    hairStyle: pickOf(r, HAIR_STYLES),
    hat: decoy === 0 ? "beanie" : pickOf(r, HATS),
    hatColor: decoy === 0 ? PIP_HAT : pickOf(r, SHIRTS),
    ...(decoy === 1 ? { scarf: PIP_SCARF } : decoy === 2 && r() < 0.6 ? { scarf: pickOf(r, SHIRTS) } : {}),
    ...(r() < 0.3 ? { bag: pickOf(r, [[0.46, 0.09, 60], [0.32, 0.04, 30], [0.72, 0.1, 90], [0.5, 0.12, 25]] as const) } : {}),
    ...(r() < 0.3 ? { skirt: true } : {}),
    ...(r() < 0.12 ? { glasses: true } : {}),
    size: child ? 0.7 : 0.94 + r() * 0.12,
  };
}

/** Things anyone in a crowd might say when you click on them. */
const CHATTER: readonly string[] = [
  "Lovely day for it!", "Have you seen my glasses?", "I only came for bread.", "Excuse me, coming through!", "Is it Tuesday?",
  "Mind the pigeons.", "I'm meeting someone. Somewhere.", "What a crowd!", "Smells like fresh bread.", "Hello there!",
  "I think I've lost my shopping list.", "Did you see that dog?", "Hmm?", "Lovely hat!", "I'm in a bit of a hurry.",
  "Two of those, please.", "Wait for me!", "Ooh, look at that.", "Not now, I'm thinking.", "Is it going to rain?",
];

/** A person on the stage: drawn with their look, clickable to hear them. */
export function personFig(look: Look, p: Pose, a: { g?: Gesture; says: string; find?: string }): Figure {
  const h = 18 * PERSON_SCALE * depth(p.y) * look.size;
  return {
    y: p.y,
    hit: { x: p.x, y: p.y - h * 0.5, r: Math.max(14, h * 0.55), says: a.says, ...(a.find === undefined ? {} : { find: a.find }) },
    draw: (v) => person(v, look, p, a.g ?? {}),
  };
}

export function dogFig(p: Pose, a: { sausage?: boolean; frame: number; says: string; find?: string }): Figure {
  return { y: p.y, hit: { x: p.x, y: p.y - 10 * depth(p.y), r: 20, says: a.says, ...(a.find === undefined ? {} : { find: a.find }) }, draw: (v) => dog(v, p, a.sausage === true, a.frame) };
}

export function catFig(p: Pose, a: { frame: number; says: string; find?: string; fish?: boolean; asleep?: boolean }): Figure {
  return { y: p.y, hit: { x: p.x, y: p.y - 8 * depth(p.y), r: 18, says: a.says, ...(a.find === undefined ? {} : { find: a.find }) }, draw: (v) => cat(v, p, a.frame, { fish: a.fish === true, asleep: a.asleep === true }) };
}

/** A crowd of `n` wanderers on `floor`; `seed` makes each scene's crowd its own. */
export function crowd(floor: Floor, a: { n: number; seed: number; speed?: [number, number] }): readonly { readonly look: Look; readonly track: Track; readonly says: string }[] {
  const r = rng(a.seed);
  const [s0, s1] = a.speed ?? [0.45, 0.8];
  return Array.from({ length: a.n }, (_, i) => {
    const pts = wanderPath(floor, r);
    const speed = s0 + r() * (s1 - s0);
    // Some stop to chat or look at something for a while.
    const waits = pts.map(() => (r() < 0.3 ? 120 + r() * 300 : 0));
    return { look: randomLook(r, i + a.seed), track: shiftTrack(loop(pts, speed, waits), r() * PERIOD), says: pickOf(r, CHATTER) };
  });
}

export function crowdFigs(c: ReturnType<typeof crowd>, frame: number): Figure[] {
  return c.map((w) => personFig(w.look, pose(w.track, frame), { says: w.says }));
}

export type { Vec2 };
