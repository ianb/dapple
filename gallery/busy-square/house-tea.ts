// Scene 5, No. 12 Wick Lane: Mr Quill's narrow house on a Sunday, front wall
// off, from getting up to going to bed. He has a routine: wash, breakfast,
// the post, the paper, the workbench, the washing, the garden, his model
// railway in the attic, supper, the television, bed.
//
// You can poke at him. Knock on the door, ring the phone, flick a light
// switch, leave the tap running, bang the boiler, derail his train, set off
// the alarm clock, leave a cake on the step. He stops what he is doing, goes
// to see to it, and goes back. Everything he does is still a pure function of
// the frame and the list of pokes: the pokes become errands he runs in order,
// each from wherever the last one left him. Too many pokes and he gets cross;
// when he is cross enough he shouts at the door instead of answering it. A
// cake cheers him up.
import type { Drawing, Vec2, DrawTools } from "@ianb/dapple";
import { type Lch, ok, rng, shift, toward } from "./color-tea.js";
import { personFig } from "./cast-tea.js";
import { type Gesture, type Look, cat, goldenKey } from "./folk-tea.js";
import { type Expr, type Holding, quill, quillAsleep, quillHead } from "./quill-tea.js";
import { bookshelf, mouseDraw, mouseNose, painting } from "./home-tea.js";
import { H, INK, W, depth, vec } from "./paint-tea.js";
import { type Poke, type Scene, keyPortrait, thing } from "./scene-tea.js";
import { type Figure, still } from "./track-tea.js";
import { TICKS_PER_SECOND, type Span, type Stop, type Walk, arrival, cycle, mod, progress, span, spring, walk, walkAt, within } from "@ianb/dapple/motion";
import { breath, strike, sway, walkGait } from "@ianb/dapple/creature";

/** The house keeps its own, slower day: 80 seconds, twice the other scenes' loop. */
const DAY_LEN = 80;
/** The day in frames, for the drawing code that still counts frames. */
const PERIOD = DAY_LEN * TICKS_PER_SECOND;
/** Frames to seconds, at the edge where the scene is handed a frame. */
const sec = (f: number): number => f / TICKS_PER_SECOND;
/** Seconds into the day. */
const dayT = (t: number): number => mod(t, DAY_LEN);

const WOOD: Lch = [0.55, 0.08, 60];
const WASH_FX = { granulate: 0.6, edges: 0.55, blotch: 0.4, bleed: 1.2 } as const;
const TERRACOTTA: Lch = [0.58, 0.13, 38];
const SAGE: Lch = [0.62, 0.08, 145];
const BLOSSOM: Lch = [0.86, 0.08, 355];
const CONCRETE: Lch = [0.72, 0.02, 80];
const BRICK: Lch = [0.52, 0.1, 35];

function lit(d: DrawTools, x0: number, x1: number, c: Lch): ReturnType<DrawTools["linearGradient"]> {
  return d.linearGradient(x0, 0, x1, 0, [[0, ok(shift(c, 0.06))], [0.45, ok(c)], [1, ok(shift(c, -0.08))]]);
}

// ── the house's bones ────────────────────────────────────────────────

/** Each level's floor at the cut, top to bottom. */
const LV = { attic: 232, first: 392, ground: 552, cellar: 706 } as const;
const FLOORS: readonly number[] = [LV.attic, LV.first, LV.ground, LV.cellar];
const SLAB = 12;
const FLOOR_D = 22;
const HX0 = 180;
const HX1 = 990;
/** The stairwell, in the middle of the house. */
const SX0 = 560;
const SX1 = 680;
/** The stairs climb right to left, from STAIR_LO on the lower floor to STAIR_HI on the upper. */
const STAIR_LO = SX1 - 8;
const STAIR_HI = SX0 + 18;
/** The left-hand rooms' furniture was laid out 120 px to the right; it is drawn shifted. */
const LEFT = -120;
const ROOF_APEX: Vec2 = [585, 22];
const EAVE_Y = 128;

const on = (level: number, back = 10): number => level - back;
const ceiling = (level: number): number => {
  const i = FLOORS.indexOf(level);
  const up = FLOORS[i - 1];
  return up === undefined ? EAVE_Y : up + SLAB;
};

/** Everyone the same size on every floor, as in Linden Court. */
const SIZE = 1.35;
function flat(look: Look, y: number): Look {
  return { ...look, size: (look.size * SIZE) / depth(y) };
}
function flatAt(d: DrawTools, x: number, y: number, drawing: Drawing): Drawing {
  const k = SIZE / depth(y);
  return d.group({ translate: [x, y], scale: k }, d.group({ translate: [-x, -y] }, drawing));
}

/** Mr Quill at home: no hat, a cardigan. */

// ── the clock ────────────────────────────────────────────────────────

/** The hour shown on the clocks: 6 am at frame 0, two in the morning at the end. */
const hourOf = (f: number): number => 6 + ((((f % PERIOD) + PERIOD) % PERIOD) / PERIOD) * 20;

/** Daylight 0..1, and the sky's color. */
function daylight(f: number): number {
  const h = hourOf(f);
  return Math.max(0, Math.min(1, (h - 6) / 1.5, (20.5 - h) / 1.8));
}
function skyColor(f: number, y: number): Lch {
  const d = daylight(f);
  const h = hourOf(f);
  const night: Lch = [0.22, 0.06, 272];
  const day: Lch = y < 0.5 ? [0.72, 0.1, 235] : [0.86, 0.06, 220];
  const glow: Lch = [0.78, 0.13, 45];
  const base = toward(night, day, d);
  // Pink at dawn, orange at dusk, near the horizon.
  const edge = Math.max(0, 1 - Math.abs(h - 6.6) / 0.9) + Math.max(0, 1 - Math.abs(h - 20) / 1.2);
  return toward(base, glow, Math.min(0.7, edge * y));
}

// ── rooms ────────────────────────────────────────────────────────────

interface Room {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly x0: number;
  readonly x1: number;
  readonly wall: Lch;
  readonly paper: "stars" | "leaves" | "gingham" | "scales" | "brick" | "boards" | "plain";
  readonly floor: Lch;
}

const ROOMS: readonly Room[] = [
  { id: "attic", name: "attic", level: LV.attic, x0: HX0, x1: HX1, wall: [0.78, 0.08, 70], paper: "boards", floor: [0.6, 0.09, 55] },
  { id: "bed", name: "bedroom", level: LV.first, x0: HX0, x1: SX0, wall: [0.72, 0.05, 262], paper: "stars", floor: [0.62, 0.09, 50] },
  { id: "bath", name: "bathroom", level: LV.first, x0: SX1, x1: HX1, wall: [0.88, 0.04, 180], paper: "scales", floor: [0.84, 0.03, 60] },
  { id: "living", name: "sitting room", level: LV.ground, x0: HX0, x1: SX0, wall: [0.82, 0.05, 130], paper: "leaves", floor: [0.56, 0.1, 50] },
  { id: "kitchen", name: "kitchen", level: LV.ground, x0: SX1, x1: HX1, wall: [0.91, 0.06, 90], paper: "gingham", floor: [0.66, 0.12, 30] },
  { id: "work", name: "workshop", level: LV.cellar, x0: HX0, x1: SX0, wall: [0.66, 0.05, 50], paper: "brick", floor: [0.5, 0.03, 70] },
  { id: "utility", name: "boiler room", level: LV.cellar, x0: SX1, x1: HX1, wall: [0.7, 0.06, 200], paper: "plain", floor: [0.58, 0.03, 70] },
];

const switchAt = (r: Room): Vec2 => (r.id === "attic" ? [SX0 - 20, ceiling(r.level) + 92] : [r.x0 + (r.level === LV.ground && r.x0 === HX0 ? 44 : 14), ceiling(r.level) + 50]);

/** Things against the back walls and the places he goes to use them. */
const AT = {
  bed: vec(452 + LEFT, on(LV.first, 12)),
  alarm: vec(478 + LEFT, LV.first - FLOOR_D - 22),
  basin: vec(712, on(LV.first)),
  stove: vec(716, on(LV.ground)),
  sink: vec(782, on(LV.ground)),
  radio: vec(884, LV.ground - FLOOR_D - 58),
  fridge: vec(930, on(LV.ground)),
  table: vec(868, on(LV.ground, 4)),
  door: vec(200, on(LV.ground)),
  step: vec(150, on(LV.ground, 4)),
  phone: vec(340 + LEFT, on(LV.ground)),
  chair: vec(460 + LEFT, on(LV.ground, 6)),
  tv: vec(590 + LEFT, on(LV.ground)),
  bench: vec(420 + LEFT, on(LV.cellar)),
  boiler: vec(722, on(LV.cellar)),
  washer: vec(850, on(LV.cellar)),
  line: vec(1100, on(LV.ground, 4)),
  plants: vec(1150, on(LV.ground, 2)),
  railway: vec(520 + LEFT, on(LV.attic)),
  railwayTable: vec(470 + LEFT, LV.attic - 46),
  mouseHole: vec(620 + LEFT, LV.cellar - FLOOR_D),
} as const;

// ── walking about the house ──────────────────────────────────────────

const levelOf = (y: number): number => FLOORS.reduce((best, l) => (Math.abs(on(l) - y) < Math.abs(on(best) - y) ? l : best), LV.ground);

/** The way from a to b: along the floor, and up or down the stairs as needed. */
function pathBetween(a: Vec2, b: Vec2): Vec2[] {
  const pts: Vec2[] = [a];
  let l = levelOf(a[1]);
  const lb = levelOf(b[1]);
  while (l !== lb) {
    const i = FLOORS.indexOf(l);
    const up = FLOORS.indexOf(lb) < i;
    const next = FLOORS[up ? i - 1 : i + 1] ?? lb;
    if (up) pts.push([STAIR_LO, on(l)], [STAIR_HI, on(next)]);
    else pts.push([STAIR_HI, on(l)], [STAIR_LO, on(next)]);
    l = next;
  }
  pts.push(b);
  return pts;
}

/** Stops along a path, at three-quarter speed on the stairs. */
function stopsAlong(pts: readonly Vec2[], speed: number): Stop[] {
  return pts.map((at, i) => {
    const prev = pts[i - 1];
    if (prev === undefined) return { at };
    const climbing = Math.abs(prev[1] - at[1]) > 30;
    return { at, speed: climbing ? speed * 0.75 : speed };
  });
}

/** A walk from `a` to `b` through the house, setting off at `start` seconds. */
function walkBetween(a: Vec2, b: Vec2, o: { readonly start: number; readonly speed: number }): Walk {
  return walk(stopsAlong(pathBetween(a, b), o.speed), o);
}
const lastPoint = (w: Walk): Vec2 => w.points[w.points.length - 1] ?? AT.bed;

// ── his day ──────────────────────────────────────────────────────────

type Act = "asleep" | "wash" | "kettle" | "eat" | "post" | "read" | "hammer" | "washing" | "hang" | "water" | "railway" | "cook" | "tv" | "teeth" | "walk";

/** px per second: a brisk shuffle. */
const SPEED = 240;
/** Where he goes and what he does there, and roughly how long in seconds: stays stretch to fill the day left over after walking. */
const DAY: readonly { readonly spot: Vec2; readonly stay: number; readonly act: Act }[] = [
  { spot: AT.bed, stay: 1.5, act: "asleep" },
  { spot: AT.basin, stay: 1.17, act: "wash" },
  { spot: AT.stove, stay: 1.0, act: "kettle" },
  { spot: AT.table, stay: 1.5, act: "eat" },
  { spot: AT.door, stay: 0.83, act: "post" },
  { spot: AT.chair, stay: 2.5, act: "read" },
  { spot: AT.bench, stay: 2.5, act: "hammer" },
  { spot: AT.washer, stay: 0.83, act: "washing" },
  { spot: AT.line, stay: 1.5, act: "hang" },
  { spot: AT.plants, stay: 1.17, act: "water" },
  { spot: AT.railway, stay: 2.67, act: "railway" },
  { spot: AT.stove, stay: 1.5, act: "cook" },
  { spot: AT.table, stay: 1.17, act: "eat" },
  { spot: AT.chair, stay: 2.0, act: "tv" },
  { spot: AT.basin, stay: 0.67, act: "teeth" },
  { spot: AT.bed, stay: 1.0, act: "asleep" },
];

/** The whole day as one walk, with each activity a wait at its stop; and each activity's stay as a span. */
const { DAY_WALK, STAYS } = (() => {
  const legs: Stop[][] = [];
  let p: Vec2 = AT.bed;
  for (const d of DAY) {
    legs.push(stopsAlong(pathBetween(p, d.spot), SPEED).slice(1));
    p = d.spot;
  }
  const flatStops = (waits: readonly number[]): Stop[] => [{ at: AT.bed }, ...legs.flatMap((l, i) => l.map((s, j) => (j === l.length - 1 ? { ...s, wait: waits[i] ?? 0 } : s)))];
  const walking = walk(flatStops([]), { start: 0, speed: SPEED }).span.dur;
  const stays = DAY.reduce((n, d) => n + d.stay, 0);
  const k = (DAY_LEN - walking) / stays;
  if (k < 0.5) throw new Error(`Mr Quill's day is too full: ${walking.toFixed(1)} s of walking`);
  const w = walk(flatStops(DAY.map((d) => d.stay * k)), { start: 0, speed: SPEED });
  let stop = 0;
  const out = DAY.map((d, i) => {
    stop += legs[i]?.length ?? 0;
    return { act: d.act, spot: d.spot, stop, stay: arrival(w, stop) };
  });
  return { DAY_WALK: w, STAYS: out };
})();

/** When he starts and stops doing `act` (the first time in the day), in seconds. */
function when(act: Act): Span {
  return STAYS.find((x) => x.act === act)?.stay ?? span(0, 0);
}
const POST = when("post");
const HANG = when("hang");
const WAKE = when("asleep").end;

/** Where his routine has him at `t` seconds, and what he is doing. */
function routine(t: number): { p: Vec2; act: Act } {
  const g = dayT(t);
  const at = walkAt(DAY_WALK, g);
  const stay = at.moving ? undefined : STAYS.find((x) => x.stop === at.stop && within(g, x.stay));
  return { p: at.p, act: stay?.act ?? (g >= (STAYS[STAYS.length - 1]?.stay.start ?? DAY_LEN) ? "asleep" : "walk") };
}

// ── pokes, and what he does about them ───────────────────────────────

interface Reaction {
  /** Where he goes to see to it; null: he reacts where he stands. */
  readonly spot: Vec2 | null;
  /** Seconds he spends seeing to it. */
  readonly dur: number;
  readonly says: string;
  readonly g?: Gesture;
  /** How much it puts him out (negative cheers him up). */
  readonly bother: number;
  /** Too cross to come: what he shouts instead. */
  readonly shout?: string;
  readonly hurry?: boolean;
}

const lightReaction = (r: Room): Reaction => ({ spot: [switchAt(r)[0] + 12, on(r.level)], dur: 0.7, says: `Who's been playing with the ${r.name} light?`, g: { armsUp: 0.5 }, bother: 1 });

const REACT: Readonly<Record<string, Reaction>> = {
  door: { spot: AT.door, dur: 1.7, says: "Hello? ...Nobody there. Funny.", g: { armsUp: 0.3 }, bother: 1, shout: "GO AWAY! I'm busy!", hurry: true },
  phone: { spot: AT.phone, dur: 2.2, says: "Hello? Quill speaking. ...Hello?", g: { armsUp: 0.45 }, bother: 1, shout: "I'm NOT answering that!", hurry: true },
  alarm: { spot: [AT.alarm[0] - 14, on(LV.first)], dur: 0.8, says: "Who set my alarm clock?", g: { armsUp: 0.5 }, bother: 1.2 },
  tap: { spot: AT.sink, dur: 1, says: "Who left the tap running? Waste of water.", g: { armsUp: 0.5 }, bother: 1, hurry: true },
  fridge: { spot: AT.fridge, dur: 1.2, says: "Fridge door open again. Ooh, cheese.", g: { holding: "apple" }, bother: 0.6 },
  boiler: { spot: AT.boiler, dur: 1.5, says: "Not again! A good thump usually does it.", g: { armsUp: 0.9 }, bother: 1.2 },
  washer: { spot: AT.washer, dur: 1.3, says: "Stop jumping about, you silly machine!", g: { armsUp: 0.7 }, bother: 1 },
  train: { spot: AT.railway, dur: 1.8, says: "A derailment on the 4:15! Back you go.", g: { armsUp: 0.4 }, bother: 1 },
  radio: { spot: [AT.radio[0], on(LV.ground)], dur: 3.7, says: "Ooh, I love this one! Tum-ti-tum...", g: { armsUp: 0.8 }, bother: -0.6 },
  tv: { spot: AT.chair, dur: 4.3, says: "Oh, the snooker's on! Just for a minute.", g: { sitting: true }, bother: -0.4 },
  cake: { spot: [AT.step[0] + 6, AT.step[1]], dur: 1.8, says: "A cake! On my step! Who could it be from?", g: { holding: "present" }, bother: -3.5 },
  him: { spot: null, dur: 1, says: "Ah! Who's there?!", g: { armsUp: 1, hop: 10 }, bother: 2 },
  ...Object.fromEntries(ROOMS.map((r) => [`light:${r.id}`, lightReaction(r)])),
};

/** An errand, all times in seconds. */
interface Errand {
  readonly kind: string;
  readonly at: number;
  readonly r: Reaction;
  readonly start: number;
  readonly walk: Walk;
  readonly arrive: number;
  readonly done: number;
  /** The walk back to his routine, if nothing else came up first. */
  ret: Walk | null;
  end: number;
  readonly shouted: boolean;
  readonly woke: boolean;
}

/** How put out he is at `t` seconds, from the pokes before it: above 0 is cheerful, below -3.5 is cross. */
function moodAt(pokes: readonly Poke[], t: number): number {
  let m = 0.5;
  for (const p of pokes) {
    const at = sec(p.at);
    if (at >= t) continue;
    const r = REACT[p.kind];
    if (r === undefined) continue;
    const woke = routine(at).act === "asleep" && r.bother > 0 ? 1.5 : 1;
    m -= r.bother * woke * Math.exp(-(t - at) / 25);
  }
  return m;
}

const CROSS = -3.5;

/** The pokes turned into errands, in order, each starting where the last left him. */
function errands(pokes: readonly Poke[]): readonly Errand[] {
  const out: Errand[] = [];
  const sorted = pokes.toSorted((a, b) => a.at - b.at);
  for (const pk of sorted) {
    const r = REACT[pk.kind];
    if (r === undefined) continue;
    const at = sec(pk.at);
    // A second knock while he's already on his way only makes him crosser.
    if (out.some((e) => e.kind === pk.kind && e.done > at)) continue;
    const prev = out[out.length - 1];
    let start = at;
    let from: Vec2;
    if (prev !== undefined && at < prev.end) {
      if (at <= prev.done) {
        // Straight on to this one when he's finished the last.
        start = prev.done;
        from = lastPoint(prev.walk);
      } else {
        from = prev.ret === null ? lastPoint(prev.walk) : walkAt(prev.ret, at).p;
      }
      prev.ret = null;
      prev.end = start;
    } else {
      from = routine(start).p;
    }
    const cross = moodAt(sorted, at) < CROSS;
    const shouted = cross && r.shout !== undefined;
    const spot = shouted || r.spot === null ? from : r.spot;
    const go = walkBetween(from, spot, { start, speed: r.hurry === true ? SPEED * 1.3 : SPEED });
    const arrive = go.span.end;
    const done = arrive + (shouted ? 1.2 : r.dur);
    // Back to wherever his day has got to by the time he gets there.
    const guess = walkBetween(spot, routine(done).p, { start: done, speed: SPEED }).span.dur;
    const ret = walkBetween(spot, routine(done + guess).p, { start: done, speed: SPEED });
    out.push({ kind: pk.kind, at, r, start, walk: go, arrive, done, ret, end: ret.span.end, shouted, woke: routine(at).act === "asleep" });
  }
  return out;
}

type Doing = { kind: "routine"; act: Act; p: Vec2 } | { kind: "errand"; e: Errand; phase: "going" | "there" | "back"; p: Vec2 };

/** What he is doing at `t` seconds. */
function doing(eps: readonly Errand[], t: number): Doing {
  for (let i = eps.length - 1; i >= 0; i--) {
    const e = eps[i];
    if (e === undefined || t < e.start || t >= e.end) continue;
    if (t < e.arrive) return { kind: "errand", e, phase: "going", p: walkAt(e.walk, t).p };
    const spot = lastPoint(e.walk);
    if (t < e.done) return { kind: "errand", e, phase: "there", p: spot };
    return { kind: "errand", e, phase: "back", p: e.ret === null ? spot : walkAt(e.ret, t).p };
  }
  const r = routine(t);
  return { kind: "routine", act: r.act, p: r.p };
}

/** Is the trouble a poke of `kind` made still going on at `t` seconds (the phone still ringing, the tap still running)? */
function trouble(eps: readonly Errand[], kind: string, t: number): Errand | null {
  for (let i = eps.length - 1; i >= 0; i--) {
    const e = eps[i];
    if (e === undefined || e.kind !== kind) continue;
    if (t < e.at) continue;
    // Seen to once he has finished there; shouting at it doesn't fix it, but phones give up.
    const fixed = e.shouted ? e.at + (kind === "phone" ? 5 : 1.5) : kind === "tv" || kind === "radio" ? e.done : e.arrive + Math.min(e.r.dur, 0.5);
    return t < fixed ? e : null;
  }
  return null;
}

// ── drawing the house ────────────────────────────────────────────────

function roomShell(d: DrawTools, r: Room): Drawing {
  const top = ceiling(r.level);
  const back = r.level - FLOOR_D;
  const w = r.x1 - r.x0;
  const rr = rng(r.x0 + r.level);
  const pattern = (): Drawing => {
    switch (r.paper) {
      case "stars": {
        // Little gold stars and moons on night blue.
        const cols = Math.ceil(w / 26);
        return Array.from({ length: cols * Math.ceil((back - top) / 24) }, (_, i) => {
          const cx = r.x0 + (i % cols) * 26 + 10 + (Math.floor(i / cols) % 2) * 13;
          const cy = top + Math.floor(i / cols) * 24 + 12;
          return i % 3 === 0
            ? d.path([["M", cx + 3, cy - 4], ["Q", cx - 4, cy, cx + 3, cy + 4], ["Q", cx - 1, cy, cx + 3, cy - 4]], { fill: ok([0.86, 0.1, 88], 0.35) })
            : d.polygon(Array.from({ length: 10 }, (_u, k): Vec2 => [cx + Math.sin((k * Math.PI) / 5) * (k % 2 === 0 ? 3.2 : 1.3), cy - Math.cos((k * Math.PI) / 5) * (k % 2 === 0 ? 3.2 : 1.3)]), { fill: ok([0.86, 0.1, 88], 0.3) });
        });
      }
      case "leaves": {
        // Trailing sprigs, as on old botanical paper.
        const cols = Math.ceil(w / 34);
        return Array.from({ length: cols * Math.ceil((back - top) / 40) }, (_, i) => {
          const cx = r.x0 + (i % cols) * 34 + 14 + (Math.floor(i / cols) % 2) * 17;
          const cy = top + Math.floor(i / cols) * 40 + 10;
          return [
            d.curve([[cx, cy], [cx + 4, cy + 12], [cx, cy + 24]], false, { stroke: ok(shift(r.wall, -0.12, 0.02), 0.3), strokeWidth: 0.8 }),
            [0, 1, 2].map((k) => d.ellipse(cx + (k % 2 === 0 ? -3 : 5), cy + 5 + k * 7, 3.2, 1.6, { fill: ok(shift(r.wall, -0.1, 0.03), 0.28) })),
            i % 4 === 0 && d.circle(cx + 2, cy - 2, 2, { fill: ok([0.8, 0.1, 20], 0.25) }),
          ];
        });
      }
      case "gingham":
        return [
          Array.from({ length: Math.ceil(w / 10) }, (_, i) => d.rect(r.x0 + i * 10, back - 50, 5, 50, { fill: ok([0.7, 0.12, 25], 0.12) })),
          Array.from({ length: 5 }, (_, i) => d.rect(r.x0, back - 50 + i * 10, w, 5, { fill: ok([0.7, 0.12, 25], 0.12) })),
          Array.from({ length: Math.ceil(w / 40) }, (_, i) => d.circle(r.x0 + 20 + i * 40, top + 30 + (i % 2) * 24, 2.4, { fill: ok(shift(r.wall, -0.1, 0.05), 0.25) })),
        ];
      case "scales":
        return Array.from({ length: Math.ceil(56 / 7) }, (_, row) => Array.from({ length: Math.ceil(w / 12) + 1 }, (_c, i) => d.arc(r.x0 + i * 12 + (row % 2) * 6, back - 56 + row * 7, 6, 0, 180, { stroke: ok(shift(r.wall, -0.12, 0.03), 0.28), strokeWidth: 0.7 })));
      case "brick":
        return Array.from({ length: Math.ceil((back - top) / 8) }, (_, row) => Array.from({ length: Math.ceil(w / 20) + 1 }, (_c, i) => d.rect(r.x0 + i * 20 - (row % 2) * 10, top + row * 8, 18, 6.5, { fill: ok(shift(BRICK, (rr() - 0.5) * 0.05 + 0.12, -0.05), 0.55) })));
      case "boards":
        return Array.from({ length: Math.ceil(w / 22) }, (_, i) => d.line(r.x0 + i * 22, top, r.x0 + i * 22, back, { stroke: ok(shift(r.wall, -0.12), 0.5), strokeWidth: 0.8 }));
      case "plain":
        return null;
    }
  };
  const shape: Vec2[] = r.id === "attic" ? [[r.x0, back], [r.x0, roofIn(r.x0)], [ROOF_APEX[0], roofIn(ROOF_APEX[0])], [r.x1, roofIn(r.x1)], [r.x1, back]] : [[r.x0, top], [r.x1, top], [r.x1, back], [r.x0, back]];
  return [
    d.polygon(shape, { fill: d.linearGradient(0, top, 0, back, [[0, ok(shift(r.wall, -0.06))], [1, ok(r.wall)]]) }),
    d.clip(shape, pattern()),
    d.polygon([[r.x0, back], [r.x1, back], [r.x1, r.level], [r.x0, r.level]], { fill: d.linearGradient(0, back, 0, r.level, [[0, ok(shift(r.floor, -0.06))], [1, ok(r.floor)]]) }),
    Array.from({ length: 4 }, (_, i) => d.line(r.x0, back + i * 5.5 + 3, r.x1, back + i * 5.5 + 3, { stroke: ok(shift(r.floor, -0.1), 0.4), strokeWidth: 0.5 })),
    d.line(r.x0, back, r.x1, back, { stroke: ok(shift(r.wall, -0.3), 0.6), strokeWidth: 1.6 }),
    r.id !== "attic" && d.rect(r.x0, top, w, 10, { fill: d.linearGradient(0, top, 0, top + 10, [[0, ok([0.2, 0.04, 260], 0.25)], [1, ok([0.2, 0.04, 260], 0)]]) }),
    // A radiator under the window, a pipe up the wall, the light switch, the ceiling lamp.
    r.id !== "attic" && r.id !== "work" && radiator(d, r.x1 - 70, back - 30),
    d.rect(switchAt(r)[0] - 3, switchAt(r)[1] - 5, 6, 10, { fill: ok([0.95, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    r.id !== "attic" && [d.line((r.x0 + r.x1) / 2, top, (r.x0 + r.x1) / 2, top + 14, { stroke: ok(INK, 0.7), strokeWidth: 0.8 }), d.path([["M", (r.x0 + r.x1) / 2 - 10, top + 24], ["Q", (r.x0 + r.x1) / 2, top + 8, (r.x0 + r.x1) / 2 + 10, top + 24], ["Z"]], { fill: ok([0.6, 0.12, 30]) })],
  ];
}

/** The underside of the roof, over the attic. */
function roofIn(x: number): number {
  const [ax, ay] = ROOF_APEX;
  const k = Math.abs(x - ax) / (ax - (HX0 - 30));
  return ay + 18 + k * (EAVE_Y + 14 - ay - 18);
}

function radiator(d: DrawTools, x: number, y: number): Drawing {
  return [
    d.rect(x, y, 44, 24, { fill: ok([0.92, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    Array.from({ length: 7 }, (_, i) => d.line(x + 4 + i * 6, y + 3, x + 4 + i * 6, y + 21, { stroke: ok(INK, 0.25), strokeWidth: 1 })),
  ];
}

function slab(d: DrawTools, l: number): Drawing {
  return [
    d.rect(HX0 - 10, l, HX1 - HX0 + 20, SLAB, { fill: lit(d, HX0, HX1, CONCRETE) }),
    d.line(HX0 - 10, l, HX1 + 10, l, { stroke: ok(INK, 0.7), strokeWidth: 1 }),
    d.line(HX0 - 10, l + SLAB, HX1 + 10, l + SLAB, { stroke: ok(INK, 0.5), strokeWidth: 0.7 }),
  ];
}

function stairs(d: DrawTools): Drawing {
  const flights: [number, number][] = [[LV.first, LV.attic], [LV.ground, LV.first], [LV.cellar, LV.ground]];
  return [
    FLOORS.filter((l) => l !== LV.attic).map((l) => d.rect(SX0, ceiling(l), SX1 - SX0, l - ceiling(l) - FLOOR_D + 1, { fill: ok([0.84, 0.03, 80]) })),
    FLOORS.filter((l) => l !== LV.attic).map((l) => d.polygon([[SX0, l - FLOOR_D], [SX1, l - FLOOR_D], [SX1, l], [SX0, l]], { fill: ok([0.55, 0.06, 55]) })),
    [SX0, SX1].map((x) => FLOORS.filter((l) => l !== LV.attic).map((l) => d.line(x, ceiling(l), x, l, { stroke: ok(INK, 0.35), strokeWidth: 2 }))),
    flights.map(([lo, hi]) => {
      const n = 12;
      const x0 = STAIR_LO + 6;
      const x1 = STAIR_HI - 6;
      const y0 = on(lo, 4);
      const y1 = on(hi, 4);
      return [
        d.polygon([[x0 + 8, y0 + 4], [x1 - 6, y1 + 4], [x1 - 6, y1 + 16], [x0 + 8, y0 + 16]], { fill: ok([0.42, 0.07, 50]) }),
        Array.from({ length: n }, (_, i) => {
          const xa = x0 + ((x1 - x0) * i) / n;
          const ya = y0 + ((y1 - y0) * i) / n;
          const xb = x0 + ((x1 - x0) * (i + 1)) / n;
          const yb = y0 + ((y1 - y0) * (i + 1)) / n;
          return d.path([["M", xa, ya], ["L", xa, yb], ["L", xb, yb]], { stroke: ok([0.35, 0.06, 50]), strokeWidth: 1.6 });
        }),
        d.line(x0, y0 - 30, x1, y1 - 30, { stroke: ok(WOOD), strokeWidth: 2.4 }),
        Array.from({ length: 6 }, (_, i) => {
          const x = x0 + ((x1 - x0) * (i + 0.5)) / 6;
          const y = y0 + ((y1 - y0) * (i + 0.5)) / 6;
          return d.line(x, y - 30, x, y, { stroke: ok(WOOD, 0.8), strokeWidth: 1 });
        }),
      ];
    }),
    // Under the stairs: a broom, a mop bucket, the vacuum cleaner and the gas meter.
    d.group({ translate: [SX0 - HX0 + 4, 0] }, [d.line(232, on(LV.ground) - 4, 222, on(LV.ground) - 64, { stroke: ok(WOOD), strokeWidth: 2 }),
    d.polygon([[214, on(LV.ground) - 64], [232, on(LV.ground) - 64], [228, on(LV.ground) - 74], [218, on(LV.ground) - 74]], { fill: ok([0.6, 0.12, 80]) }),
    d.rect(244, LV.ground - FLOOR_D - 20, 22, 20, { fill: ok([0.6, 0.15, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.rect(244, LV.cellar - FLOOR_D - 60, 30, 26, { fill: ok([0.85, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.circle(259, LV.cellar - FLOOR_D - 47, 7, { fill: ok([0.98, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.text("GAS", { x: 259, y: LV.cellar - FLOOR_D - 32 }, { fontSize: 6, align: "center", fill: ok(INK) })]),
  ];
}

function furnish(d: DrawTools, r: Room): Drawing {
  return r.x0 === HX0 && r.id !== "attic" ? d.group({ translate: [LEFT, 0] }, furnishAt(d, r)) : furnishAt(d, r);
}

function furnishAt(d: DrawTools, r: Room): Drawing {
  const back = r.level - FLOOR_D;
  const top = ceiling(r.level);
  switch (r.id) {
    case "attic":
      return [
        // The model railway on its trestle table; the train itself is drawn live.
        d.group({ translate: [LEFT, 0] }, [
        d.rect(AT.railwayTable[0] - 110, AT.railwayTable[1] + 10, 220, 6, { fill: ok(WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        [-100, 100].map((k) => d.line(AT.railwayTable[0] + k, AT.railwayTable[1] + 16, AT.railwayTable[0] + k, back + 10, { stroke: ok(shift(WOOD, -0.1)), strokeWidth: 3 })),
        d.ellipse(AT.railwayTable[0], AT.railwayTable[1] + 4, 104, 12, { fill: ok([0.55, 0.12, 140]) }),
        d.ellipse(AT.railwayTable[0], AT.railwayTable[1] + 4, 90, 9, { stroke: ok([0.35, 0.03, 60]), strokeWidth: 2 }),
        d.polygon([[AT.railwayTable[0] - 30, AT.railwayTable[1] + 2], [AT.railwayTable[0] - 10, AT.railwayTable[1] - 14], [AT.railwayTable[0] + 10, AT.railwayTable[1] + 2]], { fill: ok([0.5, 0.06, 140]) }),
        d.rect(AT.railwayTable[0] + 30, AT.railwayTable[1] - 8, 14, 10, { fill: ok([0.85, 0.08, 40]) }),
        ].map((drawing) => d.group({ translate: [-LEFT, 0] }, drawing))),
        // A round window, a trunk, boxes, the water tank.
        d.circle(ROOF_APEX[0], 110, 18, { fill: ok([0.4, 0.05, 60]) }),
        d.rect(690, back - 30, 60, 30, { fill: lit(d, 690, 750, [0.45, 0.09, 40]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.rect(690, back - 18, 60, 3, { fill: ok([0.75, 0.12, 85]) }),
        d.rect(770, back - 24, 30, 24, { fill: ok([0.7, 0.08, 75]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.rect(778, back - 44, 26, 20, { fill: ok([0.66, 0.08, 70]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.rect(850, back - 52, 70, 52, { fill: lit(d, 850, 920, [0.55, 0.03, 230]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.text("WATER", { x: 885, y: back - 30 }, { fontSize: 8, align: "center", fill: ok([0.95, 0.01, 90]) }),
        d.line(885, back, 885, LV.attic + SLAB, { stroke: ok([0.6, 0.1, 50]), strokeWidth: 2 }),
      ];
    case "bed":
      return [
        painting(d, 330, top + 24, 34, 26, [0.7, 0.1, 150]),
        // The bed, head to the left; the blanket is drawn over him.
        d.rect(330, AT.bed[1] - 40, 10, 40, { fill: ok(WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(330, AT.bed[1] - 20, 140, 14, { fill: ok([0.95, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.ellipse(352, AT.bed[1] - 22, 14, 6, { fill: ok([0.98, 0.01, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.5 }),
        d.rect(466, AT.bed[1] - 28, 8, 28, { fill: ok(WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        // Bedside table and alarm clock; the wardrobe; a window.
        d.rect((AT.alarm[0] - LEFT) - 12, AT.alarm[1] + 8, 24, 22, { fill: ok(shift(WOOD, 0.05)), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(548, back - 96, 58, 96, { fill: lit(d, 548, 606, [0.42, 0.07, 45]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.line(577, back - 92, 577, back - 4, { stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        d.rect(390, top + 20, 50, 56, { fill: ok([0.95, 0.02, 90]) }),
      ];
    case "bath":
      return [
        // Basin and mirror, the loo with its cistern, the bath, a towel.
        d.rect(AT.basin[0] - 14, back - 92, 28, 30, { fill: ok([0.85, 0.04, 210]), stroke: ok([0.6, 0.06, 70]), strokeWidth: 2 }),
        d.path([["M", AT.basin[0] - 16, back - 46], ["L", AT.basin[0] + 16, back - 46], ["Q", AT.basin[0] + 14, back - 34, AT.basin[0], back - 34], ["Q", AT.basin[0] - 14, back - 34, AT.basin[0] - 16, back - 46]], { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.line(AT.basin[0], back - 34, AT.basin[0], back, { stroke: ok([0.97, 0.01, 90]), strokeWidth: 6 }),
        d.rect(772, back - 70, 22, 16, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.line(783, back - 54, 783, back - 26, { stroke: ok([0.7, 0.02, 90]), strokeWidth: 1.4 }),
        d.path([["M", 770, back - 26], ["L", 798, back - 26], ["Q", 796, back, 784, back], ["Q", 772, back, 770, back - 26]], { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.path([["M", 840, back - 34], ["L", 970, back - 34], ["Q", 968, back + 2, 940, back + 2], ["L", 870, back + 2], ["Q", 842, back + 2, 840, back - 34]], { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.line(950, back - 34, 950, back - 48, { stroke: ok([0.75, 0.02, 90]), strokeWidth: 2 }),
        d.rect(812, back - 70, 16, 30, { fill: ok([0.65, 0.15, 25]) }),
      ];
    case "living":
      return [
        // The phone on its little table; the fireplace, mantel clock; bookshelf; armchair; television.
        d.rect((AT.phone[0] - LEFT) - 14, back - 34, 28, 34, { fill: ok(shift(WOOD, 0.05)), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(372, back - 60, 60, 60, { fill: ok([0.6, 0.04, 40]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.rect(366, back - 64, 72, 6, { fill: ok(WOOD) }),
        d.rect(386, back - 40, 32, 40, { fill: ok([0.2, 0.02, 40]) }),
        bookshelf(d, 640, top + 20, 34, back - top - 20, 1205),
        d.rect(440, AT.chair[1] - 50, 44, 44, { fill: lit(d, 440, 484, [0.5, 0.14, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
        d.rect(436, AT.chair[1] - 26, 52, 18, { fill: ok([0.55, 0.14, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect((AT.tv[0] - LEFT) - 24, back - 26, 48, 26, { fill: ok(WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect((AT.tv[0] - LEFT) - 22, back - 62, 44, 36, { fill: ok([0.45, 0.04, 60]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.line((AT.tv[0] - LEFT) - 6, back - 62, (AT.tv[0] - LEFT) - 14, back - 78, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.line((AT.tv[0] - LEFT) + 6, back - 62, (AT.tv[0] - LEFT) + 14, back - 78, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
      ];
    case "kitchen":
      return [
        // Stove, sink and draining board, the counter (kettle, toaster, radio), the fridge, the table.
        d.rect(AT.stove[0] - 26, back - 44, 52, 44, { fill: ok([0.92, 0.02, 90]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.rect(AT.stove[0] - 18, back - 34, 36, 24, { fill: ok([0.25, 0.02, 260]) }),
        [-12, 12].map((k) => d.ellipse(AT.stove[0] + k, back - 46, 8, 2.5, { fill: ok([0.2, 0.01, 0]) })),
        d.rect(AT.sink[0] - 26, back - 44, 52, 44, { fill: ok([0.7, 0.1, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(AT.sink[0] - 20, back - 46, 40, 6, { fill: ok([0.8, 0.02, 220]) }),
        d.path([["M", AT.sink[0], back - 46], ["L", AT.sink[0], back - 60], ["L", AT.sink[0] + 10, back - 60]], { stroke: ok([0.75, 0.02, 90]), strokeWidth: 2 }),
        d.rect(812, back - 44, 98, 44, { fill: ok([0.7, 0.1, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(812, back - 46, 98, 4, { fill: ok(WOOD) }),
        d.ellipse(824, back - 54, 8, 8, { fill: ok([0.75, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(846, back - 58, 18, 12, { fill: ok([0.8, 0.02, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(AT.fridge[0] - 2, back - 96, 50, 96, { fill: lit(d, AT.fridge[0] - 2, AT.fridge[0] + 48, [0.94, 0.02, 200]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.line(AT.fridge[0] - 2, back - 66, AT.fridge[0] + 48, back - 66, { stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        // His chair at the kitchen table, a heart cut in its back.
        d.rect(AT.table[0] - 14, AT.table[1] - 52, 4, 52, { fill: ok(shift(WOOD, 0.05)), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        d.rect(AT.table[0] - 14, AT.table[1] - 52, 22, 20, { fill: ok(shift(WOOD, 0.05)), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        d.path([["M", AT.table[0] - 3, AT.table[1] - 36], ["C", AT.table[0] - 10, AT.table[1] - 42, AT.table[0] - 5, AT.table[1] - 48, AT.table[0] - 3, AT.table[1] - 44], ["C", AT.table[0] - 1, AT.table[1] - 48, AT.table[0] + 4, AT.table[1] - 42, AT.table[0] - 3, AT.table[1] - 36]], { fill: ok(INK, 0.5) }),
        // Pip's postcard on the fridge door is a find, drawn live.
      ];
    case "work":
      return [
        // Pegboard of tools over the workbench, the fuse box, shelves of jars.
        d.rect(340, back - 96, 150, 50, { fill: ok([0.72, 0.06, 70]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
        [[356, "saw"], [382, "ham"], [404, "spa"], [426, "scr"], [450, "ham"], [470, "spa"]].map(([x, t]) => {
          const X = Number(x);
          return t === "saw"
            ? d.polygon([[X - 8, back - 86], [X + 8, back - 86], [X + 8, back - 60], [X - 8, back - 66]], { fill: ok([0.8, 0.02, 220]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })
            : t === "ham"
              ? [d.line(X, back - 88, X, back - 58, { stroke: ok(WOOD), strokeWidth: 2 }), d.rect(X - 6, back - 90, 12, 5, { fill: ok([0.4, 0.02, 260]) })]
              : d.line(X, back - 88, X, back - 60, { stroke: ok([0.55, 0.02, 260]), strokeWidth: 2 });
        }),
        d.rect(330, back - 40, 170, 8, { fill: ok(WOOD), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        [336, 494].map((x) => d.line(x, back - 32, x, back, { stroke: ok(shift(WOOD, -0.1)), strokeWidth: 4 })),
        d.rect(350, back - 52, 14, 12, { fill: ok([0.6, 0.15, 25]) }),
        d.rect(540, back - 92, 34, 44, { fill: ok([0.5, 0.03, 250]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.text("FUSES", { x: 557, y: back - 82 }, { fontSize: 6.5, align: "center", fill: ok([0.9, 0.01, 90]) }),
        Array.from({ length: 6 }, (_, i) => d.rect(546 + (i % 3) * 8, back - 74 + Math.floor(i / 3) * 12, 5, 8, { fill: ok([0.85, 0.02, 90]) })),
        [0, 1].map((k) => [
          d.line(584, back - 70 + k * 30, 632, back - 70 + k * 30, { stroke: ok(WOOD), strokeWidth: 2.5 }),
          [0, 1, 2, 3].map((i) => d.rect(588 + i * 11, back - 82 + k * 30, 8, 11, { fill: ok([0.7, 0.14, 40 + i * 30], 0.85), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
        ]),
        d.ellipse(AT.mouseHole[0], AT.mouseHole[1], 6, 5, { fill: ok([0.12, 0.02, 40]) }),
      ];
    case "utility":
      return [
        // The boiler and its gauge and pipes, the hot water cylinder, the washing machine, the ironing board.
        d.rect(AT.boiler[0] - 26, back - 100, 52, 100, { fill: lit(d, AT.boiler[0] - 26, AT.boiler[0] + 26, [0.6, 0.12, 30]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
        d.circle(AT.boiler[0], back - 76, 9, { fill: ok([0.95, 0.01, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(AT.boiler[0] - 10, back - 40, 20, 12, { fill: ok([0.25, 0.04, 40]) }),
        [-14, 0, 14].map((k) => d.line(AT.boiler[0] + k, back - 100, AT.boiler[0] + k, top, { stroke: ok([0.62, 0.12, 55]), strokeWidth: 3 })),
        d.rect(772, back - 90, 34, 90, { fill: lit(d, 772, 806, [0.65, 0.12, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
        d.rect(910, back - 46, 60, 4, { fill: ok([0.85, 0.05, 220]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
        d.line(920, back - 42, 960, back, { stroke: ok(INK, 0.6), strokeWidth: 1 }),
        d.line(960, back - 42, 920, back, { stroke: ok(INK, 0.6), strokeWidth: 1 }),
        d.ellipse(940, back - 2, 16, 5, { fill: ok([0.7, 0.08, 70]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
      ];
    default:
      return null;
  }
}

/** The windows in the back walls, which show the sky. */
const WINDOWS: readonly [number, number, number, number][] = [
  [390 + LEFT, ceiling(LV.first) + 20, 50, 56],
  [880, ceiling(LV.first) + 24, 40, 40],
  [500 + LEFT, ceiling(LV.ground) + 24, 50, 52],
  [740, ceiling(LV.ground) + 18, 48, 44],
];

/** A potted plant: a fern, a trailing one, a snake plant or a cactus. */
function plant(d: DrawTools, x: number, y: number, kind: "fern" | "trail" | "snake" | "cactus" | "herb", k = 1): Drawing {
  const pot = d.path([["M", x - 7 * k, y - 12 * k], ["L", x + 7 * k, y - 12 * k], ["L", x + 5 * k, y], ["L", x - 5 * k, y], ["Z"]], { fill: ok(TERRACOTTA), stroke: ok(INK, 0.6), strokeWidth: 0.6 });
  const leaf = (a: number, len: number, c: Lch): Drawing => d.group({ translate: [x, y - 12 * k], rotate: a * (180 / Math.PI) }, d.ellipse(0, -len / 2, len * 0.22, len / 2, { fill: ok(c), stroke: ok(shift(c, -0.15), 0.6), strokeWidth: 0.5 }));
  switch (kind) {
    case "fern":
      return [[-1.1, -0.6, -0.2, 0.2, 0.6, 1.1].map((a, i) => leaf(a, (16 + (i % 2) * 6) * k, shift(SAGE, (i % 3) * 0.04, 0.03))), pot];
    case "snake":
      return [[-0.25, -0.08, 0.1, 0.28].map((a, i) => leaf(a, (24 + (i % 2) * 8) * k, [0.5, 0.1, 140 + i * 6])), pot];
    case "cactus":
      return [d.ellipse(x, y - 20 * k, 5 * k, 9 * k, { fill: ok([0.55, 0.1, 150]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }), d.circle(x + 1, y - 29 * k, 2 * k, { fill: ok([0.75, 0.15, 350]) }), pot];
    case "herb":
      return [[-0.5, 0, 0.5].map((a) => leaf(a, 10 * k, SAGE)), pot];
    case "trail":
      return [
        pot,
        [-1, 1].map((side) => d.curve([[x + side * 5 * k, y - 10 * k], [x + side * 12 * k, y + 10 * k], [x + side * 8 * k, y + 34 * k]], false, { stroke: ok([0.45, 0.1, 140]), strokeWidth: 1 })),
        Array.from({ length: 8 }, (_, i) => d.ellipse(x + (i % 2 === 0 ? -1 : 1) * (8 + (i % 3) * 2) * k, y + (i * 4 - 4) * k, 2.6 * k, 1.8 * k, { fill: ok(shift(SAGE, (i % 2) * 0.06, 0.04)) })),
      ];
  }
}

function rug(d: DrawTools, x: number, y: number, rx: number, c: Lch): Drawing {
  return [0, 1, 2, 3].map((i) => d.ellipse(x, y, rx - i * rx * 0.2, 6 - i * 1.3, { fill: ok(i % 2 === 0 ? c : shift(c, 0.12, -0.04, 30)), stroke: ok(shift(c, -0.15), 0.4), strokeWidth: 0.5 }));
}

function picture(d: DrawTools, x: number, y: number, w: number, h: number, tilt: number, c: Lch): Drawing {
  return d.group({ translate: [x, y], rotate: tilt * (180 / Math.PI) }, [
    d.rect(-w / 2, -h / 2, w, h, { fill: ok(c), stroke: ok([0.55, 0.1, 75]), strokeWidth: 2.4 }),
    d.circle(-w * 0.12, -h * 0.05, Math.min(w, h) * 0.22, { fill: ok(shift(c, 0.15, 0.02, 50)) }),
    d.path([["M", -w / 2, h / 2], ["L", -w * 0.1, 0], ["L", w * 0.2, h * 0.2], ["L", w / 2, -h * 0.1], ["L", w / 2, h / 2], ["Z"]], { fill: ok(shift(c, -0.12, 0.02, -40), 0.8) }),
  ]);
}

function bookStack(d: DrawTools, x: number, y: number, n: number, seed: number): Drawing {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const w = 18 + r() * 8;
    return d.rect(x - w / 2 + (r() - 0.5) * 4, y - (i + 1) * 4.4, w, 4, { fill: ok([0.45 + r() * 0.3, 0.1 + r() * 0.06, r() * 360]), stroke: ok(INK, 0.4), strokeWidth: 0.4 });
  });
}

/** A string of little flags or bulbs hung between two points. */
function garland(d: DrawTools, a: Vec2, b: Vec2, sag: number, n: number, kind: "flags" | "bulbs" | "photos"): Drawing {
  const pt = (u: number): Vec2 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * sag];
  const colors: readonly Lch[] = [[0.65, 0.15, 25], [0.85, 0.13, 90], [0.6, 0.1, 230], [0.7, 0.1, 150], [0.8, 0.09, 350]];
  return [
    d.curve(Array.from({ length: 9 }, (_, i) => pt(i / 8)), false, { stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    Array.from({ length: n }, (_, i) => {
      const [x, y] = pt((i + 0.5) / n);
      const c = colors[i % colors.length] ?? [0.8, 0.1, 30];
      return kind === "flags"
        ? d.polygon([[x - 5, y], [x + 5, y], [x, y + 9]], { fill: ok(c) })
        : kind === "bulbs"
          ? d.circle(x, y + 3, 2.2, { fill: ok([0.9, 0.12, 85]) })
          : d.group({ translate: [x, y + 1], rotate: ((i % 3) * 0.1 - 0.1) * (180 / Math.PI) }, [d.rect(-5, 0, 10, 11, { fill: "white", stroke: ok(INK, 0.4), strokeWidth: 0.4 }), d.rect(-4, 1, 8, 7, { fill: ok(c, 0.8) })]);
    }),
  ];
}

/** Rugs, plants, pictures, books: what makes it his. */
function decor(d: DrawTools): Drawing {
  const bedTop = ceiling(LV.first);
  const liv = ceiling(LV.ground);
  const backG = LV.ground - FLOOR_D;
  const backF = LV.first - FLOOR_D;
  const backA = LV.attic - FLOOR_D;
  return [
    // Bedroom: a round rug, photos on a string, a snake plant, books by the bed.
    rug(d, 300, LV.first - 6, 60, [0.7, 0.1, 20]),
    garland(d, [370, bedTop + 14], [540, bedTop + 14], 12, 6, "photos"),
    plant(d, 540, backF, "snake", 1.1),
    bookStack(d, 380, LV.first - 8, 4, 77),
    // Bathroom: a duck on the bath, a cactus on the sill, a bath mat, a hanging fern.
    d.ellipse(905, LV.first - 8, 34, 5, { fill: ok([0.75, 0.1, 350]) }),
    d.group({ translate: [880, backF - 36] }, [d.ellipse(0, 0, 6, 4, { fill: ok([0.88, 0.16, 92]) }), d.circle(4, -5, 3, { fill: ok([0.88, 0.16, 92]) }), d.polygon([[6.5, -5.4], [9.5, -4.4], [6.5, -3.4]], { fill: ok([0.7, 0.16, 50]) })]),
    plant(d, 900, ceiling(LV.first) + 64, "cactus", 0.8),
    d.line(960, ceiling(LV.first), 960, ceiling(LV.first) + 18, { stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    plant(d, 960, ceiling(LV.first) + 30, "trail", 0.9),
    // Sitting room: a braided rug, pictures hung a bit crooked, a fringed lamp, books everywhere, a trailing plant on the shelf.
    rug(d, 360, LV.ground - 6, 110, [0.6, 0.12, 30]),
    picture(d, 266, liv + 30, 22, 18, -0.06, [0.7, 0.08, 220]),
    picture(d, 298, liv + 26, 16, 22, 0.05, [0.75, 0.1, 60]),
    picture(d, 282, liv + 52, 18, 14, 0.03, [0.62, 0.1, 150]),
    d.line(410, backG + 8, 410, backG - 56, { stroke: ok([0.4, 0.05, 60]), strokeWidth: 2 }),
    d.path([["M", 398, backG - 56], ["L", 422, backG - 56], ["L", 416, backG - 74], ["L", 404, backG - 74], ["Z"]], { fill: ok([0.8, 0.12, 60]), stroke: ok(INK, 0.5), strokeWidth: 0.6 }),
    Array.from({ length: 8 }, (_, i) => d.line(399 + i * 3, backG - 56, 399 + i * 3, backG - 52, { stroke: ok([0.6, 0.14, 25]), strokeWidth: 0.8 })),
    bookStack(d, 296, LV.ground - 6, 6, 31),
    bookStack(d, 545, LV.ground - 6, 3, 32),
    plant(d, 537, liv + 22, "trail", 1),
    plant(d, 500, liv + 70, "cactus", 0.7),
    // Kitchen: bunting, herbs on the sill, copper pans, a striped rug.
    garland(d, [690, liv + 10], [980, liv + 10], 14, 12, "flags"),
    [730, 752, 774].map((x, i) => plant(d, x, liv + 62, i === 1 ? "fern" : "herb", 0.65)),
    d.line(692, liv + 40, 742, liv + 40, { stroke: ok([0.4, 0.04, 60]), strokeWidth: 1.6 }),
    [700, 716, 732].map((x, i) => [d.line(x, liv + 40, x, liv + 46, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }), d.circle(x, liv + 52 + i, 6 - i, { fill: ok([0.6, 0.13, 50]), stroke: ok([0.45, 0.12, 45]), strokeWidth: 1 })]),
    rug(d, 870, LV.ground - 6, 60, [0.65, 0.1, 200]),
    // Attic: fairy lights along the rafters, a rag rug, an easel with his painting.
    garland(d, [240, roofIn(240) + 8], [585, roofIn(585) + 10], 16, 14, "bulbs"),
    garland(d, [585, roofIn(585) + 10], [930, roofIn(930) + 8], 16, 14, "bulbs"),
    rug(d, 350, LV.attic - 6, 80, [0.62, 0.11, 300]),
    d.line(948, backA + 8, 960, backA - 70, { stroke: ok(WOOD), strokeWidth: 2 }),
    d.line(972, backA + 8, 960, backA - 70, { stroke: ok(WOOD), strokeWidth: 2 }),
    d.rect(940, backA - 64, 40, 32, { fill: ok([0.95, 0.03, 90]), stroke: ok(WOOD), strokeWidth: 1.6 }),
    d.circle(952, backA - 52, 6, { fill: ok([0.85, 0.13, 85], 0.8) }),
    d.path([["M", 942, backA - 34], ["Q", 960, backA - 50, 978, backA - 34]], { fill: ok([0.6, 0.12, 230], 0.7) }),
    plant(d, 760, backA, "fern", 1),
    // Workshop: a bicycle on the wall, paint tins.
    d.group({ translate: [420, ceiling(LV.cellar) + 30] }, [[-16, 16].map((k) => d.circle(k, 0, 11, { stroke: ok(INK, 0.7), strokeWidth: 1.2 })), d.path("M-16 0 L-2 -10 L10 -10 L16 0 M-2 -10 L2 0 L-16 0", { stroke: ok([0.6, 0.15, 25]), strokeWidth: 1.4 })]),
    [200, 214, 228].map((x, i) => d.rect(x, LV.cellar - 16, 12, 12, { fill: ok(([[0.6, 0.15, 25], [0.55, 0.12, 240], [0.8, 0.13, 90]] as const)[i] ?? [0.6, 0.1, 0]), stroke: ok(INK, 0.5), strokeWidth: 0.5 })),
    // Boiler room: an airer of socks.
    garland(d, [820, ceiling(LV.cellar) + 16], [980, ceiling(LV.cellar) + 16], 4, 7, "flags"),
  ];
}

/** The roof in rows of scalloped tiles. */
function roof(d: DrawTools): Drawing {
  const [ax, ay] = ROOF_APEX;
  const left: Vec2 = [HX0 - 40, EAVE_Y + 16];
  const right: Vec2 = [HX1 + 40, EAVE_Y + 16];
  const shape: Vec2[] = [left, [ax, ay], right, [HX1 + 20, EAVE_Y + 16], [ax, ay + 22], [HX0 - 20, EAVE_Y + 16]];
  return [
    d.polygon(shape, { fill: d.linearGradient(0, ay, 0, EAVE_Y + 16, [[0, ok(shift(TERRACOTTA, 0.04))], [1, ok(shift(TERRACOTTA, -0.06))]]) }),
    d.clip(shape, [-1, 1].map((side) => Array.from({ length: 34 }, (_, i) => {
      const u = i / 34;
      const x = ax + side * u * (ax - left[0]);
      const y = ay + u * (left[1] - ay);
      return [0, 1, 2].map((row) => d.arc(x, y + row * 7 - 2, 6, 0, 180, { stroke: ok(shift(TERRACOTTA, -0.14), 0.7), strokeWidth: 1 }));
    }))),
  ];
}

/** Outside: ivy up the walls, the street with its lamp, the garden with its blossom tree and flowers. */
function outside(d: DrawTools): Drawing {
  const r = rng(404);
  const ivy = (x: number, side: number): Drawing => [
    d.curve([[x, LV.ground - 10], [x + side * 6, LV.ground - 120], [x - side * 3, LV.ground - 230], [x + side * 5, LV.ground - 330]], false, { stroke: ok([0.38, 0.08, 130]), strokeWidth: 1.4 }),
    Array.from({ length: 30 }, (_, i) => {
      const y = LV.ground - 14 - i * 11;
      return d.group({ translate: [x + Math.sin(i * 1.7) * 6, y], rotate: (r() * 2 - 1) * (180 / Math.PI) }, d.ellipse(side * 3, 0, 4, 2.6, { fill: ok(shift(SAGE, -0.08 + r() * 0.1, 0.04)) }));
    }),
  ];
  return [
    ivy(HX0 - 6, -1),
    ivy(HX1 + 6, 1),
    // Flowerpots by the front door.
    plant(d, 130, LV.ground - 16, "fern", 1),
    d.group({ translate: [100, LV.ground - 16] }, [d.path("M-7 -12 L7 -12 L5 0 L-5 0 Z", { fill: ok(TERRACOTTA) }), Array.from({ length: 6 }, (_, i) => d.line(-4 + i * 1.6, -12, -6 + i * 2.4, -28 - (i % 2) * 4, { stroke: ok([0.55, 0.1, 290]), strokeWidth: 1.6 }))]),
    // The street lamp.
    d.line(70, LV.ground - 16, 70, LV.ground - 150, { stroke: ok([0.3, 0.03, 260]), strokeWidth: 3 }),
    d.path([["M", 60, LV.ground - 150], ["L", 80, LV.ground - 150], ["L", 76, LV.ground - 168], ["L", 64, LV.ground - 168], ["Z"]], { fill: ok([0.9, 0.12, 88]), stroke: ok([0.3, 0.03, 260]), strokeWidth: 1.4 }),
    // Garden: a picket fence, the blossom tree, sunflowers, bunting to the shed.
    Array.from({ length: 22 }, (_, i) => d.path([["M", 1004 + i * 9, LV.ground - 18], ["L", 1004 + i * 9, LV.ground - 46], ["L", 1008 + i * 9, LV.ground - 50], ["L", 1012 + i * 9, LV.ground - 46], ["L", 1012 + i * 9, LV.ground - 18]], { fill: ok([0.95, 0.02, 90]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
    d.path([["M", 1080, LV.ground - 18], ["Q", 1084, LV.ground - 120, 1072, LV.ground - 200], ["L", 1086, LV.ground - 200], ["Q", 1094, LV.ground - 120, 1094, LV.ground - 18], ["Z"]], { fill: ok([0.42, 0.07, 45]) }),
    Array.from({ length: 26 }, () => d.circle(1080 + (r() - 0.5) * 140, LV.ground - 220 + (r() - 0.5) * 90, 14 + r() * 14, { fill: ok(shift(BLOSSOM, (r() - 0.5) * 0.08, r() * 0.04), 0.85) })),
    [1016, 1034, 1052].map((x, i) => [d.line(x, LV.ground - 18, x, LV.ground - 70 - i * 6, { stroke: ok([0.45, 0.1, 140]), strokeWidth: 1.6 }), Array.from({ length: 10 }, (_, k) => d.group({ translate: [x, LV.ground - 72 - i * 6], rotate: k * 36 }, d.ellipse(0, -6, 2.4, 4, { fill: ok([0.85, 0.16, 85]) }))), d.circle(x, LV.ground - 72 - i * 6, 4, { fill: ok([0.4, 0.08, 55]) })]),
    garland(d, [HX1 + 30, LV.ground - 140], [1150, LV.ground - 126], 12, 7, "flags"),
  ];
}

function setting(d: DrawTools): Drawing {
  return d.place(d.picture({ key: "wick-lane", width: W, height: H }, () => {
    const r = rng(12);
    return d.group({ effects: { wash: WASH_FX, paper: 0.5 } }, [
      // Earth around the cellar, the pavement, the lawn.
      d.rect(0, LV.ground, W, H - LV.ground, { fill: d.linearGradient(0, LV.ground, 0, H, [[0, ok([0.42, 0.06, 55])], [1, ok([0.3, 0.05, 50])]]) }),
      Array.from({ length: 60 }, () => d.circle(r() * W, LV.ground + 20 + r() * (H - LV.ground), 1 + r() * 3, { fill: ok([0.5, 0.05, 60], 0.6) })),
      d.rect(0, LV.ground - 16, HX0, 16 + SLAB, { fill: ok([0.7, 0.02, 80]) }),
      d.line(0, LV.ground - 16, HX0, LV.ground - 16, { stroke: ok(INK, 0.4), strokeWidth: 0.8 }),
      d.rect(HX1, LV.ground - 18, W - HX1, 18 + SLAB, { fill: ok([0.58, 0.13, 140]) }),
      // The house: walls, rooms, floors, stairs.
      d.rect(HX0 - 10, EAVE_Y, HX1 - HX0 + 20, LV.cellar + SLAB - EAVE_Y, { fill: ok(BRICK) }),
      ROOMS.map((rm) => [roomShell(d, rm), furnish(d, rm)]),
      stairs(d),
      FLOORS.map((l) => slab(d, l)),
      // The roof and chimney, an aerial, the gutter and downpipe.
      roof(d),
      d.rect(820, 40, 34, 60, { fill: ok(BRICK), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      d.rect(816, 36, 42, 8, { fill: ok(shift(BRICK, -0.08)) }),
      d.line(360, 104, 360, 50, { stroke: ok(INK, 0.7), strokeWidth: 1.2 }),
      [0, 1, 2].map((i) => d.line(348 - i * 2, 56 + i * 8, 372 + i * 2, 56 + i * 8, { stroke: ok(INK, 0.7), strokeWidth: 1 })),
      d.line(HX1 + 30, EAVE_Y + 16, HX1 + 30, LV.ground - 18, { stroke: ok([0.4, 0.02, 260]), strokeWidth: 3 }),
      // The front door frame, number, letterbox; the doormat; the doorbell.
      d.rect(HX0 - 10, ceiling(LV.ground) + 20, 10, LV.ground - ceiling(LV.ground) - 20, { fill: ok([0.35, 0.03, 60]) }),
      d.text("12", { x: HX0 - 30, y: ceiling(LV.ground) + 28 }, { fontSize: 12, align: "center", fill: ok([0.85, 0.1, 85]), fontWeight: "bold", fontFamily: "Georgia, serif" }),
      d.rect(HX0 - 60, LV.ground - 4, 50, 4, { fill: ok([0.55, 0.1, 40]) }),
      // The garden: a shed, the washing line posts, a bin, a water butt, the outside tap.
      d.rect(1120, LV.ground - 104, 70, 86, { fill: lit(d, 1120, 1190, [0.5, 0.1, 140]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }),
      d.polygon([[1112, LV.ground - 104], [1155, LV.ground - 130], [1198, LV.ground - 104]], { fill: ok([0.35, 0.05, 40]) }),
      d.rect(1144, LV.ground - 74, 22, 56, { fill: ok([0.42, 0.1, 140]) }),
      [1030, 1180].map((x) => d.line(x, LV.ground - 18, x, LV.ground - 120, { stroke: ok(WOOD), strokeWidth: 2.4 })),
      d.curve([[1030, LV.ground - 116], [1105, LV.ground - 106], [1180, LV.ground - 116]], false, { stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
      d.rect(1010, LV.ground - 54, 26, 36, { fill: ok([0.35, 0.03, 260]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
      d.rect(1007, LV.ground - 58, 32, 6, { fill: ok([0.3, 0.03, 260]) }),
      // Next door's walls.
      d.rect(0, 150, 60, LV.ground - 166, { fill: ok([0.55, 0.06, 60]) }),
      d.rect(12, 200, 30, 40, { fill: ok([0.35, 0.03, 260]) }),
      d.rect(12, 320, 30, 40, { fill: ok([0.35, 0.03, 260]) }),
      decor(d),
      outside(d),
    ]);
  }), 0, 0);
}

// ── live things ──────────────────────────────────────────────────────

function sky(d: DrawTools, f: number): Drawing {
  const sunlight = daylight(f);
  const h = hourOf(f);
  const sunU = (h - 6) / 14.5;
  const r = rng(5);
  return [
    d.rect(0, 0, W, LV.ground, { fill: d.linearGradient(0, 0, 0, LV.ground, [[0, ok(skyColor(f, 0))], [1, ok(skyColor(f, 1))]]) }),
    sunlight < 0.6 && Array.from({ length: 50 }, () => d.circle(r() * W, r() * 300, 0.6 + r(), { fill: ok([0.97, 0.05, 95], (1 - sunlight / 0.6) * (0.5 + r() * 0.5)) })),
    sunU > 0 && sunU < 1 && d.circle(60 + sunU * 1080, 200 - Math.sin(sunU * Math.PI) * 170, 22, { fill: ok([0.95, 0.15, 90]) }),
    h > 20.5 && d.circle(1100, 70, 18, { fill: ok([0.97, 0.03, 95]) }),
    // Clouds by day.
    sunlight > 0.3 && [0, 1, 2].map((i) => {
      const x = ((f * 0.15 + i * 430) % (W + 200)) - 100;
      return [-16, 0, 16].map((k) => d.circle(x + k, 70 + i * 40 + Math.abs(k) * 0.3, 16 - Math.abs(k) * 0.3, { fill: ok([0.97, 0.01, 240], 0.8 * sunlight) }));
    }),
  ];
}

function windowPanes(d: DrawTools, f: number): Drawing {
  return WINDOWS.map(([x, y, w, h]) => [
    d.rect(x, y, w, h, { fill: d.linearGradient(0, y, 0, y + h, [[0, ok(skyColor(f, 0.3))], [1, ok(skyColor(f, 0.8))]]) }),
    d.line(x + w / 2, y, x + w / 2, y + h, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.line(x, y + h / 2, x + w, y + h / 2, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 1.6 }),
    d.rect(x, y, w, h, { stroke: ok([0.95, 0.02, 90]), strokeWidth: 2.4 }),
  ]);
}

/** A sound written in the air, wobbling. */
function sfx(d: DrawTools, text: string, at: Vec2, f: number, color: Lch = [0.55, 0.18, 25]): Drawing {
  return d.group({ translate: at, rotate: (Math.sin(f / 4) * 0.08) * (180 / Math.PI) }, d.text(text, { x: 0, y: 0 }, { fontSize: 13, align: "center", valign: "middle", fill: ok(color), fontWeight: "bold", fontFamily: "Georgia, serif", overlay: true }));
}

function speech(d: DrawTools, text: string, at: Vec2): Drawing {
  const size = 11;
  const w = Math.min(200, d.textWidth(text, { fontSize: size, fontFamily: "Georgia, serif" })) + 14;
  const lines = Math.ceil(d.textWidth(text, { fontSize: size, fontFamily: "Georgia, serif" }) / 200 + 0.1);
  const h = lines * size * 1.25 + 8;
  const x = Math.max(4, Math.min(W - w - 4, at[0] - w / 2));
  const y = at[1] - h - 10;
  return [
    d.polygon([[at[0] - 5, y + h - 1], [at[0] + 5, y + h - 1], [at[0], at[1] - 2]], { fill: ok([0.99, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }),
    d.roundRect(x, y, w, h, 7, { fill: ok([0.99, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.8 }),
    d.rect(at[0] - 4, y + h - 2, 8, 3, { fill: ok([0.99, 0.01, 90]) }),
    d.text(text, { x: x + 7, y: y + 4, w: w - 14, h: h - 6 }, { fontSize: size, fontFamily: "Georgia, serif", fill: ok([0.32, 0.05, 55]), overlay: true }),
  ];
}

const TRAIN_C: Lch = [0.5, 0.16, 25];
function train(d: DrawTools, f: number, derailed: Errand | null): Drawing {
  const [cx, cy] = AT.railwayTable;
  if (derailed !== null) {
    return [
      [0, 1, 2].map((i) => d.group({ translate: [cx + 70 + i * 16, cy + 6 + (i % 2) * 4], rotate: (0.5 + i * 0.4) * (180 / Math.PI) }, d.rect(-7, -4, 14, 8, { fill: ok(i === 0 ? TRAIN_C : [0.55, 0.1, 140]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }))),
      sfx(d, "CRASH!", [cx + 90, cy - 26], f),
    ];
  }
  return [0, 1, 2].map((i) => {
    const a = f / 30 - i * 0.18;
    const x = cx + Math.cos(a) * 90;
    const y = cy + 4 + Math.sin(a) * 9;
    return d.group({ translate: [x, y - 4], scale: [Math.sin(a) > 0 ? 1 : -1, 1] }, [
      d.rect(-7, -4, 14, 8, { fill: ok(i === 0 ? TRAIN_C : [0.55, 0.1, 140 + i * 40]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
      i === 0 && d.rect(3, -9, 3, 5, { fill: ok(INK) }),
      i === 0 && d.circle(5 - Math.sin(f / 5) * 3, -14 - (f % 20) * 0.4, 2 + (f % 20) * 0.1, { fill: ok([0.95, 0.01, 90], 0.6 - (f % 20) * 0.03) }),
    ]);
  });
}

function things(d: DrawTools, f: number, eps: readonly Errand[], task: Doing): Drawing {
  return [
    thingsHome(d, f, eps, task),
    thingsKitchen(d, f, eps, task),
    thingsLine(d, f),
    thingsSmoke(d, f, task),
  ];
}

function thingsHome(d: DrawTools, f: number, eps: readonly Errand[], task: Doing): Drawing {
  const t = sec(f);
  const tr = (k: string): Errand | null => trouble(eps, k, t);
  const phone = tr("phone");
  const alarm = tr("alarm");
  const radio = tr("radio");
  const tv = tr("tv") !== null || (task.kind === "routine" && task.act === "tv");
  const answering = (k: string): boolean => task.kind === "errand" && task.e.kind === k && task.phase === "there" && !task.e.shouted;
  const doorOpen = task.kind === "errand" && (task.e.kind === "door" || task.e.kind === "cake") && task.phase === "there" && !task.e.shouted;
  const postOpen = task.kind === "routine" && task.act === "post";
  const back = (l: number): number => l - FLOOR_D;
  const shake = (k: number): number => Math.sin(f * 1.3) * k;
  return [
    // The front door, open while he answers it.
    d.group({ translate: [HX0 - 10, 0] }, doorOpen ? d.polygon([[0, ceiling(LV.ground) + 20], [-26, ceiling(LV.ground) + 30], [-26, LV.ground - 4], [0, LV.ground]], { fill: ok([0.45, 0.14, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }) : [d.rect(0, ceiling(LV.ground) + 20, 10, LV.ground - ceiling(LV.ground) - 20, { fill: ok([0.45, 0.14, 150]), stroke: ok(INK, 0.6), strokeWidth: 0.8 }), d.circle(2, LV.ground - 60, 2, { fill: ok([0.85, 0.12, 85]) })]),
    postOpen && dayT(t) < POST.start + 1 / 3 && d.rect(HX0 + 2, LV.ground - 40, 12, 8, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    // The telephone, ringing.
    d.group({ translate: [AT.phone[0] + (phone !== null && !answering("phone") ? shake(1.5) : 0), back(LV.ground) - 34] }, [
      d.rect(-9, -8, 18, 8, { fill: ok([0.3, 0.02, 0]) }),
      !answering("phone") && d.path("M-10 -10 Q0 -15 10 -10 L8 -7 L-8 -7 Z", { fill: ok([0.25, 0.02, 0]) }),
    ]),
    phone !== null && !answering("phone") && sfx(d, "RING RING!", [AT.phone[0], back(LV.ground) - 64], f),
    // The alarm clock.
    d.group({ translate: [AT.alarm[0] + (alarm !== null ? shake(2) : 0), AT.alarm[1]] }, [d.circle(0, 0, 7, { fill: ok([0.75, 0.12, 25]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }), d.circle(0, 0, 5, { fill: ok([0.97, 0.01, 90]) }), d.line(0, 0, 0, -4, { stroke: ok(INK), strokeWidth: 0.8 }), d.line(0, 0, 3, 0, { stroke: ok(INK), strokeWidth: 0.8 })]),
    (alarm !== null || (dayT(t) > WAKE - 0.5 && dayT(t) < WAKE)) && sfx(d, "BRRRING!", [AT.alarm[0], AT.alarm[1] - 22], f),
    // The radio, the television.
    d.rect(AT.radio[0] - 12, AT.radio[1], 24, 14, { fill: ok([0.55, 0.12, 40]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    radio !== null && [0, 1, 2].map((i) => sfx(d, i % 2 === 0 ? "♪" : "♫", [AT.radio[0] - 10 + i * 12 + Math.sin(f / 10 + i) * 4, AT.radio[1] - 12 - ((f + i * 20) % 60) * 0.5], f, [0.45, 0.15, 290])),
    d.rect(AT.tv[0] - 18, back(LV.ground) - 58, 36, 28, { fill: tv ? ok([0.7, 0.12, 140 + Math.sin(f / 7) * 40]) : ok([0.3, 0.03, 200]) }),
    tv && d.ellipse(AT.tv[0], back(LV.ground) - 40, 10, 3, { fill: ok([0.5, 0.15, 140]) }),
  ];
}

function thingsKitchen(d: DrawTools, f: number, eps: readonly Errand[], task: Doing): Drawing {
  const t = sec(f);
  const tr = (k: string): Errand | null => trouble(eps, k, t);
  const tap = tr("tap");
  const fridge = tr("fridge");
  const boiler = tr("boiler");
  const washer = tr("washer");
  const kettle = task.kind === "routine" && (task.act === "kettle" || task.act === "cook");
  const back = (l: number): number => l - FLOOR_D;
  const shake = (k: number): number => Math.sin(f * 1.3) * k;
  return [
    // The kitchen tap, the kettle, the fridge door.
    tap !== null && [d.line(AT.sink[0] + 10, back(LV.ground) - 58, AT.sink[0] + 10, back(LV.ground) - 44, { stroke: ok([0.75, 0.1, 230], 0.8), strokeWidth: 2 }), sfx(d, "splish", [AT.sink[0] + 20, back(LV.ground) - 70], f, [0.55, 0.12, 240])],
    tap !== null && t - tap.at > 1 && d.ellipse(AT.sink[0], LV.ground - 4, Math.min(60, (t - tap.at - 1) * 18), 3, { fill: ok([0.72, 0.1, 230], 0.6) }),
    kettle && [0, 1, 2].map((i) => d.circle(AT.stove[0] - 12 + Math.sin(f / 9 + i) * 3, back(LV.ground) - 56 - ((f + i * 15) % 45) * 0.6, 3 + ((f + i * 15) % 45) * 0.08, { fill: ok([0.97, 0.01, 90], 0.6 - ((f + i * 15) % 45) / 80) })),
    kettle && d.ellipse(AT.stove[0] - 12, back(LV.ground) - 52, 8, 6, { fill: ok([0.6, 0.02, 260]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    fridge !== null && openFridge(d, AT.fridge[0] - 2, back(LV.ground), (t - fridge.at) * TICKS_PER_SECOND),
    // The boiler and the washing machine.
    boiler !== null && [sfx(d, f % 30 < 15 ? "BANG!" : "CLANK!", [AT.boiler[0] + 30, back(LV.cellar) - 110], f), [0, 1].map((i) => d.circle(AT.boiler[0] + 20 + i * 8, back(LV.cellar) - 100 - ((f + i * 10) % 30), 4, { fill: ok([0.95, 0.01, 90], 0.5) }))],
    d.group({ translate: [AT.washer[0] + (washer !== null ? shake(3) : 0), back(LV.cellar) + (washer !== null ? Math.abs(Math.sin(f * 0.7)) * -4 : 0)] }, [
      d.rect(-24, -50, 48, 50, { fill: ok([0.95, 0.01, 90]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
      d.circle(0, -24, 14, { fill: ok([0.5, 0.06, 230]), stroke: ok([0.75, 0.02, 90]), strokeWidth: 3 }),
      d.group({ translate: [0, -24], rotate: (f / (washer !== null ? 1.5 : 6)) * (180 / Math.PI) }, [d.circle(-5, 0, 4, { fill: ok([0.7, 0.14, 25]) }), d.circle(5, 2, 3, { fill: ok([0.85, 0.12, 95]) })]),
    ]),
    washer !== null && sfx(d, "THUMPA THUMPA", [AT.washer[0], back(LV.cellar) - 66], f),
  ];
}

function thingsLine(d: DrawTools, f: number): Drawing {
  const t = sec(f);
  const back = (l: number): number => l - FLOOR_D;
  return [
    // The washing on the line once he has hung it.
    dayT(t) > HANG.start + 2 / 3 && [0, 1, 2, 3].map((i) => {
      const x = 1046 + i * 34;
      const swayX = Math.sin(f / 25 + i) * 3;
      return d.polygon([[x, LV.ground - 112], [x + 22, LV.ground - 112], [x + 22 + swayX, LV.ground - 84], [x + swayX, LV.ground - 86]], { fill: ok(([[0.95, 0.01, 90], [0.55, 0.12, 250], [0.75, 0.12, 25], [0.95, 0.01, 90]] as const)[i] ?? [0.9, 0, 0]), stroke: ok(INK, 0.4), strokeWidth: 0.4 });
    }),
    // The mantel clock and the kitchen clock tell the time.
    [[404 + LEFT, back(LV.ground) - 78], [800, ceiling(LV.ground) + 30]].map(([x, y]) => {
      const h = hourOf(f);
      const X = x ?? 0;
      const Y = y ?? 0;
      return [
        d.circle(X, Y, 9, { fill: ok([0.97, 0.02, 90]), stroke: ok(WOOD), strokeWidth: 2 }),
        d.line(X, Y, X + Math.sin(((h % 12) / 12) * Math.PI * 2) * 5, Y - Math.cos(((h % 12) / 12) * Math.PI * 2) * 5, { stroke: ok(INK), strokeWidth: 1.4 }),
        d.line(X, Y, X + Math.sin((h % 1) * Math.PI * 2) * 7, Y - Math.cos((h % 1) * Math.PI * 2) * 7, { stroke: ok(INK), strokeWidth: 0.8 }),
      ];
    }),
  ];
}

function thingsSmoke(d: DrawTools, f: number, task: Doing): Drawing {
  const back = (l: number): number => l - FLOOR_D;
  return [
    // Smoke from the chimney while the fire's lit.
    hourOf(f) > 17 && [0, 1, 2].map((i) => d.circle(837 + Math.sin(f / 20 + i) * 6, 30 - ((f + i * 30) % 90) * 0.5, 6 + ((f + i * 30) % 90) * 0.08, { fill: ok([0.75, 0.01, 260], 0.45 - ((f + i * 30) % 90) / 220) })),
    hourOf(f) > 17 && fire(d, 402 + LEFT, back(LV.ground) - 1, f),
    // The birdhouse he's making on the workbench.
    birdhouse(d, 330, back(LV.cellar) - 40, f),
    task.kind === "routine" && task.act === "hammer" && f % 300 < 130 && strike(cycle(sec(f), 22 / 60).u).impact > 0.6 && d.text("tap!", { x: AT.bench[0] + 34, y: back(LV.cellar) - 78 }, { fontSize: 10, fill: ok(INK, 0.8), fontFamily: "Georgia, serif", fontStyle: "italic" }),
    task.kind === "routine" && task.act === "hammer" && f % 300 >= 130 && f % 300 < 240 && [0, 1, 2].map((i) => d.circle(AT.bench[0] + 44 + i * 3, back(LV.cellar) - 36 + ((f + i * 7) % 20), 1, { fill: ok([0.8, 0.08, 75]) })),
  ];
}

/** The fridge with its door swung open: lit inside, full of his things, a breath of cold. */
function openFridge(d: DrawTools, x: number, floor: number, age: number): Drawing {
  const top = floor - 96;
  const swingOpen = Math.min(1, age / 10);
  const dw = 26 * swingOpen;
  const items: Drawing = [
    // Top shelf: milk, a jam jar, cheese.
    d.rect(x + 6, top + 10, 8, 18, { fill: "white", stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.rect(x + 6, top + 10, 8, 4, { fill: ok([0.6, 0.14, 250]) }),
    d.rect(x + 18, top + 18, 9, 10, { fill: ok([0.55, 0.17, 20]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    d.polygon([[x + 31, top + 28], [x + 46, top + 28], [x + 46, top + 20]], { fill: ok([0.88, 0.14, 92]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    // Middle: eggs, a pie, a dish under a cloth.
    [0, 1, 2, 3].map((i) => d.ellipse(x + 8 + i * 5, top + 50, 2.2, 3, { fill: ok([0.92, 0.04, 75]), stroke: ok(INK, 0.4), strokeWidth: 0.4 })),
    d.path([["M", x + 28, top + 53], ["Q", x + 37, top + 42, x + 46, top + 53], ["Z"]], { fill: ok([0.7, 0.1, 65]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    // Bottom drawer: a lettuce and carrots.
    d.circle(x + 14, top + 82, 7, { fill: ok([0.7, 0.15, 135]), stroke: ok(INK, 0.4), strokeWidth: 0.4 }),
    [0, 1].map((i) => d.line(x + 28 + i * 6, top + 88, x + 34 + i * 6, top + 76, { stroke: ok([0.68, 0.16, 55]), strokeWidth: 3, strokeLinecap: "round" })),
  ];
  return [
    // The light inside.
    d.rect(x, top, 50, 96, { fill: d.linearGradient(0, top, 0, floor, [[0, ok([0.98, 0.03, 220])], [1, ok([0.86, 0.04, 220])]]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
    d.circle(x + 25, top + 4, 3, { fill: ok([0.99, 0.06, 95]) }),
    [30, 58, 70].map((h) => d.line(x + 2, top + h, x + 48, top + h, { stroke: ok([0.75, 0.04, 220]), strokeWidth: 1.4 })),
    d.rect(x + 2, top + 70, 46, 24, { fill: ok([0.92, 0.03, 220], 0.5), stroke: ok([0.75, 0.04, 220]), strokeWidth: 0.8 }),
    items,
    // The door, swung out on its left hinge, with bottles in its racks.
    d.polygon([[x, top], [x - dw, top + 5], [x - dw, floor + 3], [x, floor]], { fill: d.linearGradient(x - dw, 0, x, 0, [[0, ok([0.97, 0.02, 210])], [1, ok([0.88, 0.03, 210])]]), stroke: ok(INK, 0.7), strokeWidth: 0.8 }),
    swingOpen > 0.6 && [24, 56].map((h) => [
      d.line(x - dw + 2, top + h + 3, x - 2, top + h, { stroke: ok([0.7, 0.04, 220]), strokeWidth: 1.2 }),
      [0, 1, 2].map((i) => d.rect(x - dw + 4 + i * 7, top + h - 12 + i * 0.6, 5, 12, { fill: ok(([[0.6, 0.12, 140], [0.95, 0.02, 90], [0.6, 0.15, 25]] as const)[i] ?? [0.8, 0, 0]), stroke: ok(INK, 0.4), strokeWidth: 0.3 })),
    ]),
    // Cold air rolling out along the floor.
    [0, 1, 2].map((i) => {
      const t = ((age + i * 20) % 60) / 60;
      return d.ellipse(x + 10 - t * 40, floor + 8 - t * 3, 10 + t * 14, 3 + t * 3, { fill: ok([0.97, 0.02, 220], 0.35 * (1 - t)) });
    }),
  ];
}

/** Flames in the grate: logs, licking tongues of fire that flicker, a glow, a spark now and then. */
function fire(d: DrawTools, x: number, y: number, f: number): Drawing {
  const tongue = (dx: number, h: number, w: number, c: Lch, phase: number): Drawing => {
    const lean = Math.sin(f / 7 + phase) * 2.4;
    const hh = h * (0.8 + 0.25 * Math.sin(f / 4.3 + phase * 2));
    return d.path([["M", x + dx - w, y - 6], ["Q", x + dx - w * 1.1, y - 6 - hh * 0.5, x + dx + lean, y - 6 - hh], ["Q", x + dx + w * 1.1, y - 6 - hh * 0.5, x + dx + w, y - 6], ["Z"]], { fill: ok(c) });
  };
  return [
    d.ellipse(x, y - 10, 22, 16, { fill: d.radialGradient(x, y - 10, 22, [[0, ok([0.8, 0.16, 60], 0.5)], [1, ok([0.8, 0.16, 60], 0)]]) }),
    tongue(-6, 22, 5, [0.6, 0.2, 30], 0),
    tongue(5, 26, 6, [0.62, 0.2, 35], 2),
    tongue(-1, 30, 6, [0.72, 0.18, 55], 1),
    tongue(-5, 16, 3.6, [0.85, 0.15, 85], 3),
    tongue(4, 18, 3.6, [0.88, 0.14, 90], 4),
    // Logs across the grate.
    d.group({ translate: [x, y - 4], rotate: 10.313 }, d.rect(-14, -3, 28, 6, { fill: ok([0.38, 0.07, 50]), stroke: ok(INK, 0.6), strokeWidth: 0.6 })),
    d.group({ translate: [x, y - 4], rotate: -11.459 }, d.rect(-13, -3, 26, 6, { fill: ok([0.42, 0.07, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.6 })),
    d.circle(x - 13, y - 6, 2.4, { fill: ok([0.65, 0.17, 45]) }),
    f % 50 < 20 && d.circle(x + Math.sin(f) * 6, y - 30 - (f % 50), 0.9, { fill: ok([0.9, 0.15, 85], 1 - (f % 50) / 20) }),
  ];
}

/** The birdhouse on the workbench, built up as the morning goes on. */
function birdhouse(d: DrawTools, x: number, y: number, f: number): Drawing {
  const h = when("hammer");
  const g = dayT(sec(f));
  const p = progress(g, h);
  if (g < h.start) return d.rect(x - 14, y - 4, 30, 4, { fill: ok([0.72, 0.08, 75]), stroke: ok(INK, 0.5), strokeWidth: 0.5 });
  return [
    d.rect(x - 14, y - 4, 30, 4, { fill: ok([0.72, 0.08, 75]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    p > 0.2 && d.rect(x - 10, y - 24, 20, 20, { fill: ok(p > 0.8 ? [0.62, 0.12, 200] : [0.75, 0.08, 75]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    p > 0.45 && d.polygon([[x - 14, y - 22], [x, y - 36], [x + 14, y - 22]], { fill: ok(p > 0.8 ? [0.58, 0.15, 30] : [0.7, 0.08, 70]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    p > 0.6 && d.circle(x, y - 15, 3.6, { fill: ok([0.25, 0.04, 50]) }),
    p > 0.7 && d.line(x, y - 9, x + 6, y - 9, { stroke: ok(WOOD), strokeWidth: 1.4 }),
  ];
}

/** How dark each room is: the lights he keeps on, and the ones you have switched. */
/** Lamplight at dusk and after: a warm pool under each lit room's lamp, the attic's fairy lights, the street lamp. */
/** The room he's in, if any. */
function roomAt(p: Vec2): Room | undefined {
  const l = levelOf(p[1]);
  return ROOMS.find((r) => r.level === l && p[0] >= r.x0 && p[0] <= r.x1);
}

/** All the stretches of his day spent doing `act`. */
const stretchesOf = (act: Act): typeof STAYS => STAYS.filter((x) => x.act === act);
const roomOfSpot = (p: Vec2): string | undefined => roomAt(p)?.id;
const SUPPER = stretchesOf("eat")[1]?.stay ?? span(0, 0);
const TEETH = when("teeth");
const BEDTIME = stretchesOf("asleep")[1]?.stay.start ?? DAY_LEN;

/**
 * Whether he has a room's light on. By day it doesn't matter. Once it starts
 * to get dark he switches a light on when he settles into a room and off when
 * he's done there; the sitting-room lamp and the attic's fairy lights stay on
 * all evening, and the bedroom light goes on when he comes up to bed.
 */
function lightOn(r: Room, f: number, d: Doing): boolean {
  const g = dayT(sec(f));
  if (daylight(f) > 0.85) return true;
  if (g >= BEDTIME + 2 / 3 || g < WAKE) return false;
  const evening = hourOf(f) > 12;
  if (evening && (r.id === "living" || r.id === "attic") && g < TEETH.start) return true;
  if (r.id === "bed" && g >= TEETH.end - 1 / 6) return true;
  if (r.id === "kitchen" && g >= when("cook").start && g < SUPPER.end + 0.5) return true;
  // Wherever he has settled to do something, or has gone to see to something.
  if (d.kind === "errand" && d.phase !== "going" && roomOfSpot(lastPoint(d.e.walk)) === r.id && (d.phase === "there" || sec(f) - d.e.done < 1 / 3)) return true;
  return STAYS.some((x) => g >= x.stay.start && g < x.stay.end + 1 / 3 && roomOfSpot(x.spot) === r.id);
}

/** Lit, after any switch you've flicked. */
function isLit(r: Room, f: number, eps: readonly Errand[], d: Doing): boolean {
  const flicked = trouble(eps, `light:${r.id}`, sec(f)) !== null;
  const isOn = lightOn(r, f, d);
  return flicked ? !isOn : isOn;
}

function glows(d: DrawTools, f: number, eps: readonly Errand[], task: Doing): Drawing {
  const night = 1 - daylight(f);
  if (night < 0.05) return null;
  const litRoom = (r: Room): boolean => isLit(r, f, eps, task);
  const warm = (x: number, y: number, rx: number, ry: number, a: number): Drawing => d.ellipse(x, y, rx, ry, { fill: d.radialGradient(x, y, rx, ry, [[0, ok([0.8, 0.17, 70], a * night)], [0.5, ok([0.7, 0.15, 60], a * night * 0.5)], [1, ok([0.7, 0.15, 60], 0)]]) });
  return [
    // Night settles over everything; then the lamps light it back up.
    d.rect(0, 0, W, LV.cellar + SLAB + 10, { fill: ok([0.16, 0.08, 275], 0.3 * night) }),
    d.group({ blend: "screen" }, [
    ROOMS.map((r) => {
      if (!litRoom(r)) return null;
      const cx = r.id === "attic" ? 585 : (r.x0 + r.x1) / 2;
      const top = r.id === "attic" ? 110 : ceiling(r.level);
      return [warm(cx, top + 66, (r.x1 - r.x0) * 0.55, 84, 0.55), d.circle(cx, top + 24, 4, { fill: ok([0.97, 0.12, 88], night) })];
    }),
    litRoom(ROOMS[0] ?? { id: "attic", name: "", level: 0, x0: 0, x1: 0, wall: [0, 0, 0], paper: "plain", floor: [0, 0, 0] }) && Array.from({ length: 28 }, (_, i) => {
      const u = (i + 0.5) / 14;
      const side = i < 14 ? 0 : 1;
      const a: Vec2 = side === 0 ? [240, roofIn(240) + 8] : [585, roofIn(585) + 10];
      const b: Vec2 = side === 0 ? [585, roofIn(585) + 10] : [930, roofIn(930) + 8];
      const uu = u - side;
      const x = a[0] + (b[0] - a[0]) * uu;
      const y = a[1] + (b[1] - a[1]) * uu + Math.sin(uu * Math.PI) * 16 + 3;
      const tw = 0.6 + 0.4 * Math.sin(f / 15 + i * 1.3);
      return d.circle(x, y, 7, { fill: d.radialGradient(x, y, 7, [[0, ok([0.95, 0.14, 85], 0.7 * night * tw)], [1, ok([0.95, 0.14, 85], 0)]]) });
    }),
    warm(70, LV.ground - 140, 60, 110, 0.5),
    d.circle(70, LV.ground - 159, 6, { fill: ok([0.98, 0.12, 88], night) }),
    WINDOWS.map(([x, y, w, h]) => warm(x + w / 2, y + h / 2, w * 0.9, h * 0.9, 0.15)),
  ]),
  ];
}

/** Dusk comes on slowly over every room; a lit room stays warm, an unlit one goes dark. A light switched off by day still shows. */
function darkness(d: DrawTools, f: number, eps: readonly Errand[], task: Doing): Drawing {
  const dusk = 1 - daylight(f);
  const g = dayT(sec(f));
  const landing = g < BEDTIME + 2 / 3 && g >= WAKE;
  return [
    dusk > 0.02 && d.rect(SX0, ceiling(LV.first), SX1 - SX0, LV.cellar - ceiling(LV.first), { fill: ok([0.12, 0.05, 270], dusk * (landing ? 0.25 : 0.6)) }),
    ROOMS.map((r) => {
      const roomLit = isLit(r, f, eps, task);
      const a = roomLit ? dusk * 0.08 : Math.max(dusk * 0.62, trouble(eps, `light:${r.id}`, sec(f)) !== null ? 0.28 : 0);
      if (a < 0.01) return null;
      const top = r.id === "attic" ? 30 : ceiling(r.level);
      const shape: Vec2[] = r.id === "attic" ? [[r.x0, r.level], [r.x0, roofIn(r.x0)], [ROOF_APEX[0], roofIn(ROOF_APEX[0])], [r.x1, roofIn(r.x1)], [r.x1, r.level]] : [[r.x0, top], [r.x1, top], [r.x1, r.level], [r.x0, r.level]];
      return d.polygon(shape, { fill: ok([0.12, 0.05, 270], a) });
    }),
  ];
}

// ── him ──────────────────────────────────────────────────────────────

const ACT_SAYS: Readonly<Record<Act, string>> = {
  asleep: "Zzz... mmm... first editions...",
  wash: "Brrr! Cold water wakes you up.",
  kettle: "First, a nice cup of tea.",
  eat: "Toast and marmalade. Just right.",
  post: "Post! A bill, a bill, and... a postcard from Pip!",
  read: "Let's see what the paper says.",
  hammer: "A birdhouse for the blossom tree. Tap, tap.",
  washing: "Whites in, socks in... where's the other sock?",
  hang: "Good drying weather.",
  water: "There you go, tomatoes. Drink up.",
  railway: "The 4:15 to Little Wick, right on time!",
  cook: "Sausages for supper. Biscuit isn't getting these.",
  tv: "Ooh, the quiz is on.",
  teeth: "Brush, brush, brush.",
  walk: "Busy, busy.",
};

const MOOD_WORDS: readonly [number, string, Lch][] = [
  [1.2, "cheerful", [0.62, 0.15, 145]],
  [-1.8, "content", [0.6, 0.1, 90]],
  [CROSS, "fed up", [0.6, 0.14, 55]],
  [-Infinity, "furious", [0.55, 0.19, 25]],
];
function moodWord(m: number): (typeof MOOD_WORDS)[number] {
  return MOOD_WORDS.find(([t]) => m > t) ?? MOOD_WORDS[MOOD_WORDS.length - 1] ?? [0, "", [0, 0, 0]];
}

interface Him {
  readonly fig: Figure;
  readonly line: string | null;
  readonly head: Vec2;
}

/** The arm's angle for a blow every `beat` seconds: a wind-up, a hang at the top, a fast fall and a recoil (canvas-loop/creature `strike`). */
function swing(t: number, beat: number): number {
  return 1.0 + strike(cycle(t, beat).u).lift * 1.5;
}

/** The walk he is on at `t`, if any: his day's, or an errand's way there or back. */
function walkNow(d: Doing, t: number): { w: Walk; at: number } | null {
  if (d.kind === "routine") return { w: DAY_WALK, at: dayT(t) };
  if (d.phase === "going") return { w: d.e.walk, at: t };
  if (d.phase === "back" && d.e.ret !== null) return { w: d.e.ret, at: t };
  return null;
}

/** He's drawn a little larger than life, so his face reads. */
const Q = 1.2;

/** What shows of him this frame: face, arms, what he holds, what he says. */
interface Stance {
  expr: Expr;
  arms: number;
  wave: number;
  front: number | undefined;
  back: number | undefined;
  hop: number;
  sitting: boolean;
  holding: Holding | undefined;
  line: string | null;
}

/** His mood, read three ways. */
interface Mind {
  readonly cheerful: boolean;
  readonly content: boolean;
  readonly cross: boolean;
}

/** What he says about the job he is on, when nothing has prompted him. */
function actSays(act: Act | null, f: number): string {
  return act === "eat" && hourOf(f) > 15 ? "Sausages and mash. Lovely." : act === null ? "One thing after another today." : ACT_SAYS[act];
}

/** His face when nothing is happening. */
function restingFace(f: number, { cheerful, content, cross }: Mind): Expr {
  return cheerful ? (Math.sin(f / 70) > 0.3 ? "beam" : "smile") : content ? "smile" : cross ? "furious" : "grump";
}

type Calling = Extract<Doing, { kind: "errand" }>;

/** What he is holding or doing with his arms for the errand he is at. */
function errandProps(s: Stance, e: Errand, f: number): void {
  const t = sec(f);
  if (e.kind === "him") s.expr = "shock";
  if (e.kind === "radio") {
    s.expr = "sing";
    s.arms = 0.6;
    s.wave = 1;
    s.hop = Math.abs(Math.sin(f / 6)) * 5;
  }
  if (e.kind === "boiler" || e.kind === "washer") {
    s.holding = "wrench";
    s.front = swing(t, 26 / 60);
    s.back = 0.5;
  }
  if (e.kind === "phone" && !e.shouted) {
    s.holding = "phone";
    s.front = 2.75;
  }
  if (e.kind === "cake" && !e.shouted) s.holding = "cake";
}

/** He has arrived at the errand. */
function errandThere(s: Stance, e: Errand, f: number, { content, cross }: Mind): void {
  const t = sec(f);
  // Arms spring into the gesture as he arrives, rather than popping into place.
  s.arms = (e.shouted ? 0.9 : (e.r.g?.armsUp ?? 0)) * spring(t - e.arrive, { bounce: 0.35, visualDuration: 0.35 });
  s.hop = e.r.g?.hop ?? 0;
  s.sitting = e.r.g?.sitting === true;
  s.expr = e.shouted ? "furious" : e.r.bother < 0 ? "beam" : cross ? "furious" : content ? "flat" : "grump";
  errandProps(s, e, f);
  s.line = e.shouted ? (e.r.shout ?? e.r.says) : (e.woke && e.r.bother > 0 ? "*Yawn* At this hour? " : "") + (cross && e.r.bother > 0 ? `Grr. ${e.r.says}` : e.r.says);
}

/** He is on his way to the errand. */
function errandGoing(s: Stance, e: Errand, f: number): void {
  if (sec(f) - e.start < 0.4 && e.r.bother > 0) s.expr = "shock";
  if (sec(f) - e.start < 0.85) s.line = e.kind === "phone" ? "Coming, coming!" : e.kind === "door" ? "Who's that knocking?" : e.kind === "cake" ? "What's that on the step?" : e.r.bother > 0 ? "What's all that about?" : null;
}

/** He has finished the errand and is walking back. */
function errandBack(s: Stance, e: Errand, f: number, { cheerful, cross }: Mind): void {
  if (e.kind === "cake" && !e.shouted) {
    s.holding = "cake";
    s.expr = "beam";
  }
  if (sec(f) - e.done < 0.67) s.line = cross ? "Can't a man get any peace?!" : cheerful ? "Lovely. Now, where was I?" : "Now, where was I?";
}

function errandStance(s: Stance, d: Calling, f: number, mind: Mind): void {
  if (d.phase === "there") errandThere(s, d.e, f, mind);
  else if (d.phase === "going") errandGoing(s, d.e, f);
  else errandBack(s, d.e, f, mind);
}

/** Making a birdhouse: hammering, sawing, then standing back to admire it. */
function hammerStance(s: Stance, f: number, content: boolean): void {
  const phase = f % 300;
  if (phase < 130) {
    s.holding = "hammer";
    s.front = swing(sec(f), 22 / 60);
    s.back = 1.2;
    if (content) s.expr = "flat";
  } else if (phase < 240) {
    s.holding = "saw";
    s.front = 1.25 + Math.sin(f / 3.5) * 0.3;
    s.back = 1.0;
    if (content) s.expr = "flat";
  } else {
    s.back = 0.4;
    s.front = 0.6;
    if (content) s.expr = "beam";
  }
}

/** The routine job he is standing at. */
function actStance(s: Stance, act: Act, f: number, content: boolean): void {
  switch (act) {
    case "read":
      s.sitting = true;
      s.holding = "paper";
      break;
    case "eat":
      s.sitting = true;
      if (content) s.expr = "chew";
      break;
    case "tv":
      s.sitting = true;
      if (content) s.expr = Math.sin(f / 90) > 0.5 ? "beam" : "smile";
      break;
    case "hammer":
      hammerStance(s, f, content);
      break;
    case "hang":
      s.arms = 0.9;
      break;
    case "washing":
      s.holding = "basket";
      break;
    case "water":
      s.holding = "can";
      s.front = 1.3;
      break;
    case "kettle":
      s.holding = "cup";
      s.front = 1.35 + Math.max(0, Math.sin(f / 50)) * 0.9;
      break;
    case "cook":
      // Stirring the pot.
      s.front = 1.4 + Math.sin(f / 6) * 0.15;
      s.back = 0.9;
      break;
    case "wash":
      s.arms = 0.5 + 0.15 * Math.sin(f / 3);
      s.expr = content ? "flat" : s.expr;
      break;
    case "teeth":
      s.holding = "toothbrush";
      s.front = 2.45 + Math.sin(f / 2) * 0.08;
      break;
    case "post":
      s.holding = "paper";
      if (content) s.expr = "beam";
      break;
    case "railway":
      s.arms = 0.3;
      if (content) s.expr = "beam";
      break;
    case "asleep":
    case "walk":
      break;
  }
}

function him(f: number, pokes: readonly Poke[], eps: readonly Errand[]): Him {
  const t = sec(f);
  const task = doing(eps, t);
  // His legs come from the distance he has walked, so his feet keep pace, and his stride settles as he sets off and arrives.
  const walkOn = walkNow(task, t);
  const g = walkOn === null ? null : walkGait(walkOn.w, walkOn.at, { stepLength: 16 });
  const moving = g !== null && (g.pose.moving || g.amp > 0.02);
  const dx = g === null ? 0 : Math.cos(g.pose.heading * (Math.PI / 180));
  const [x0, y] = task.p;
  // Standing, he breathes and shifts his weight a little.
  const x = moving ? x0 : x0 + sway(t, { seed: 5 }) * 1.2;
  const mood = moodAt(pokes, sec(f));
  const word = moodWord(mood)[1];
  const act: Act | null = task.kind === "routine" ? task.act : null;
  const asleep = act === "asleep";
  const cheerful = mood > 1.2;
  const content = mood > -1.8;
  const cross = mood < CROSS;
  // His face at rest follows his mood.
  const s: Stance = { expr: restingFace(f, { cheerful, content, cross }), arms: 0, wave: 0, front: undefined, back: undefined, hop: 0, sitting: false, holding: undefined, line: null };
  const mind: Mind = { cheerful, content, cross };
  if (task.kind === "errand") errandStance(s, task, f, mind);
  else if (act !== null && !moving) actStance(s, act, f, content);
  const { expr, arms, wave, front, back, hop, sitting, holding, line } = s;
  const says = line ?? (asleep ? ACT_SAYS.asleep : `${actSays(act, f)} (He seems ${word}.)`);
  const face: 1 | -1 = moving ? (dx < 0 ? -1 : 1) : act === "read" || act === "tv" ? 1 : x > 900 ? -1 : 1;
  const pillow: Vec2 = [AT.bed[0] - 96, AT.bed[1] - 30];
  const top = sitting ? y - 62 * Q : y - 70 * Q;
  const fig: Figure = {
    y: y + 0.5,
    hit: { x: asleep ? pillow[0] + 30 : x, y: asleep ? pillow[1] + 4 : y - 40, r: 34, says, find: "quill", poke: "him" },
    draw: (d) => {
      if (asleep) {
        return [
          quillAsleep(d, pillow, f),
          [0, 1, 2].map((i) => d.text("z", { x: pillow[0] + 4 + i * 9 + Math.sin(f / 20 + i) * 3, y: pillow[1] - 30 - i * 11 - ((f / 3) % 6) }, { fontSize: 10 + i * 3, fill: ok([0.45, 0.08, 260], 0.85), fontFamily: "Georgia, serif", fontStyle: "italic" })),
        ];
      }
      return [
        quill(d, { x, y, face, frame: f, walking: moving, ...(moving && g !== null ? { gait: g } : { rise: breath(t, { seed: 5 }) }), sitting, arms, wave, hop, ...(holding === undefined ? {} : { holding }), ...(front === undefined ? {} : { front }), ...(back === undefined ? {} : { back }), expr, scale: Q }),
        moodMarks(d, [x, top], f, mood),
      ];
    },
  };
  return { fig, line, head: asleep ? [pillow[0], pillow[1] - 18] : [x, top - 4] };
}

/** Little signs over his head: hearts when he's cheerful, a rain cloud when fed up, steam when furious. */
function moodMarks(d: DrawTools, at: Vec2, f: number, mood: number): Drawing {
  const [x, y] = at;
  if (mood > 1.2) {
    const t = (f % 160) / 160;
    return t < 0.7 && d.group({ translate: [x + 10 + Math.sin(t * 9) * 4, y - t * 30], scale: 0.9 + t * 0.3 }, d.path("M0 3 C-7 -2 -3 -8 0 -4 C3 -8 7 -2 0 3", { fill: ok([0.66, 0.2, 10], 1 - t / 0.7) }));
  }
  if (mood < CROSS) {
    return [-1, 1].map((side) => {
      const t = ((f + (side > 0 ? 10 : 0)) % 24) / 24;
      return d.circle(x + side * (14 + t * 10), y + 22 - t * 14, 3 + t * 4, { fill: ok([0.96, 0.01, 90], 0.8 * (1 - t)) });
    });
  }
  if (mood < -1.8) {
    return [
      [-7, 0, 7].map((k) => d.circle(x + k, y - 6 + Math.abs(k) * 0.4, 7 - Math.abs(k) * 0.25, { fill: ok([0.55, 0.02, 260], 0.85) })),
      [-5, 0, 5].map((k, i) => d.line(x + k, y + 2 + ((f / 2 + i * 4) % 10), x + k - 1, y + 5 + ((f / 2 + i * 4) % 10), { stroke: ok([0.6, 0.1, 240], 0.8), strokeWidth: 1.2, strokeLinecap: "round" })),
    ];
  }
  return null;
}

// ── finds and pokeable things ────────────────────────────────────────

const STEP_CAKE = (d: DrawTools, x: number, y: number): Drawing => [
  d.ellipse(x, y, 13, 4, { fill: ok([0.97, 0.01, 90]), stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
  d.rect(x - 10, y - 12, 20, 11, { fill: ok([0.6, 0.1, 55]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
  d.rect(x - 10, y - 14, 20, 4, { fill: ok([0.95, 0.04, 350]) }),
  d.circle(x, y - 16, 2.5, { fill: ok([0.6, 0.2, 25]) }),
];

/** The kitchen table, drawn in front of him when he sits at it: gingham cloth, teapot in its cosy, a plate. */
function kitchenTable(d: DrawTools, x: number, y: number, f: number): Drawing {
  const h = hourOf(f);
  return [
    [-26, 26].map((k) => d.line(x + k, y - 30, x + k * 0.9, y, { stroke: ok(shift(WOOD, -0.1)), strokeWidth: 3, strokeLinecap: "round" })),
    d.path([["M", x - 34, y - 34], ["L", x + 34, y - 34], ["L", x + 36, y - 18], ["Q", x, y - 14, x - 36, y - 18], ["Z"]], { fill: ok([0.95, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.7 }),
    d.clip([[x - 36, y - 34], [x + 36, y - 34], [x + 36, y - 14], [x - 36, y - 14]], [Array.from({ length: 10 }, (_, i) => d.rect(x - 36 + i * 8, y - 34, 4, 22, { fill: ok([0.65, 0.13, 25], 0.35) })), [0, 1].map((i) => d.rect(x - 36, y - 32 + i * 8, 72, 4, { fill: ok([0.65, 0.13, 25], 0.35) }))]),
    d.ellipse(x - 12, y - 36, 10, 3, { fill: "white", stroke: ok(INK, 0.5), strokeWidth: 0.5 }),
    h > 15 ? d.ellipse(x - 12, y - 38, 5, 2, { fill: ok([0.55, 0.13, 35]) }) : [d.rect(x - 17, y - 40, 10, 3, { fill: ok([0.8, 0.12, 70]) })],
    d.path([["M", x + 10, y - 34], ["Q", x + 10, y - 52, x + 22, y - 52], ["Q", x + 34, y - 52, x + 34, y - 34], ["Z"]], { fill: ok([0.62, 0.13, 330]), stroke: ok(INK, 0.6), strokeWidth: 0.6 }),
    d.circle(x + 22, y - 54, 3, { fill: ok([0.85, 0.1, 90]) }),
    [0, 1, 2].map((i) => d.line(x + 12 + i * 4, y - 46 + (i % 2) * 4, x + 16 + i * 4, y - 46 + (i % 2) * 4, { stroke: ok([0.85, 0.1, 90], 0.8), strokeWidth: 1 })),
  ];
}

function tortoise(d: DrawTools, x: number, y: number, frame: number, flip: number): Drawing {
  return d.group({ translate: [x, y], scale: [flip * 1.4, 1.4] }, [
    d.ellipse(0, 0.5, 8, 1.5, { fill: ok([0.2, 0.04, 260], 0.3) }),
    [-4, 4].map((k) => d.ellipse(k + Math.sin(frame / 12 + k) * 0.6, -1, 1.6, 1.8, { fill: ok([0.6, 0.08, 120]) })),
    d.ellipse(8 + Math.sin(frame / 30) * 0.8, -3, 2.6, 2, { fill: ok([0.62, 0.08, 120]) }),
    d.circle(9.4, -3.6, 0.4, { fill: ok(INK) }),
    d.path("M-7 -1.5 Q0 -11 7 -1.5 Z", { fill: ok([0.5, 0.1, 60]), stroke: ok(INK, 0.6), strokeWidth: 0.5 }),
    d.line(-3, -5, 3, -5, { stroke: ok([0.38, 0.08, 55]), strokeWidth: 0.6 }),
    d.line(0, -8, 0, -2, { stroke: ok([0.38, 0.08, 55]), strokeWidth: 0.6 }),
  ]);
}

function sock(d: DrawTools, x: number, y: number): Drawing {
  return d.path([["M", x - 4, y - 10], ["L", x + 1, y - 10], ["L", x + 1, y - 3], ["Q", x + 8, y - 3, x + 8, y], ["L", x - 3, y], ["Q", x - 5, y, x - 4, y - 4], ["Z"]], { fill: ok([0.65, 0.15, 290]), stroke: ok(INK, 0.6), strokeWidth: 0.6 });
}

function postcard(d: DrawTools, x: number, y: number): Drawing {
  return d.group({ translate: [x, y], rotate: -6.875 }, [d.rect(-9, -6, 18, 12, { fill: ok([0.97, 0.03, 90]), stroke: ok(INK, 0.6), strokeWidth: 0.5 }), d.rect(-8, -5, 8, 10, { fill: ok([0.65, 0.12, 230]) }), d.circle(-4, -1, 2, { fill: ok([0.9, 0.14, 90]) }), [0, 1, 2].map((i) => d.line(2, -3 + i * 3, 7, -3 + i * 3, { stroke: ok(INK, 0.5), strokeWidth: 0.4 }))]);
}

const KEY_HOOK: Vec2 = [208, ceiling(LV.ground) + 40];
const SOCK_AT: Vec2 = [300, LV.first - 4];
const CARD_AT: Vec2 = [AT.fridge[0] + 30, LV.ground - FLOOR_D - 78];

function figures(frame: number, pokes: readonly Poke[]): readonly Figure[] {
  const f = frame;
  const eps = errands(pokes);
  const me = him(f, pokes, eps);
  const figs: Figure[] = [me.fig];
  const pokeAt = (kind: string, at: Vec2, says: string, r = 16): Figure => ({ y: -1, hit: { x: at[0], y: at[1], r, says, poke: kind }, draw: () => null });
  figs.push(
    pokeAt("door", [HX0 - 6, LV.ground - 60], "Knock knock!", 22),
    pokeAt("phone", [AT.phone[0], LV.ground - FLOOR_D - 42], "Ring ring!"),
    pokeAt("alarm", AT.alarm, "Brrring!", 12),
    pokeAt("tap", [AT.sink[0] + 4, LV.ground - FLOOR_D - 56], "Turn the tap on", 12),
    pokeAt("fridge", [AT.fridge[0] + 22, LV.ground - FLOOR_D - 50], "Open the fridge", 22),
    pokeAt("radio", [AT.radio[0], AT.radio[1] + 6], "Turn on the radio", 12),
    pokeAt("tv", [AT.tv[0], LV.ground - FLOOR_D - 46], "Turn on the television", 18),
    pokeAt("boiler", [AT.boiler[0], LV.cellar - FLOOR_D - 60], "Bang on the boiler", 24),
    pokeAt("washer", [AT.washer[0], LV.cellar - FLOOR_D - 26], "Kick the washing machine", 22),
    pokeAt("train", [AT.railwayTable[0], AT.railwayTable[1]], "Knock the train off its track", 30),
    pokeAt("cake", [AT.step[0], AT.step[1] - 8], "Leave a cake on the step", 18),
    ...ROOMS.map((r) => pokeAt(`light:${r.id}`, switchAt(r), `Flick the ${r.name} light switch`, 10)),
  );
  // Finds: the spare key by the door, the odd sock under the bed, Pip's postcard on the fridge,
  // the mouse in the workshop, and Bramble the tortoise in the garden.
  figs.push(thing([KEY_HOOK[0], KEY_HOOK[1] + 4], { find: "key", says: "The spare key to the bookshop, on its hook by the door. So that's where it was!", r: 12, draw: (d) => [d.line(KEY_HOOK[0] - 4, KEY_HOOK[1] - 8, KEY_HOOK[0] - 4, KEY_HOOK[1] - 4, { stroke: ok(INK), strokeWidth: 1 }), goldenKey(d, KEY_HOOK, 1.2)] }));
  figs.push(thing(SOCK_AT, { find: "sock", says: "The other sock! Under the bed all along.", r: 12, draw: (d) => sock(d, SOCK_AT[0], SOCK_AT[1]) }));
  figs.push({ y: CARD_AT[1], hit: { x: CARD_AT[0], y: CARD_AT[1], r: 12, says: "A postcard from Pip: 'Dear Mr Quill, the park was lovely. The ducks say hello.'", find: "card" }, draw: (d) => (dayT(sec(f)) < POST.end && trouble(eps, "fridge", f) === null ? null : postcard(d, CARD_AT[0], CARD_AT[1])) });
  const mouseOut = Math.sin(f / 140) > 0.4;
  const mx = AT.mouseHole[0] - (mouseOut ? (Math.sin(f / 140) - 0.4) * 160 : 0);
  figs.push({ y: LV.cellar - 4, hit: { x: mouseOut ? mx : AT.mouseHole[0], y: AT.mouseHole[1] - 2, r: 12, says: mouseOut ? "Squeak! (Crumbs under the workbench.)" : "Squeak? (A nose in the skirting board.)", find: "mouse" }, draw: (d) => (mouseOut ? mouseDraw(d, { x: mx, y: AT.mouseHole[1] + 2, dx: Math.cos(f / 140) > 0 ? -1 : 1, dy: 0, moving: true, stride: f }, f) : mouseNose(d, [AT.mouseHole[0] - 6, AT.mouseHole[1] + 3], f)) });
  const tu = ((f % PERIOD) / PERIOD) * Math.PI * 2;
  const tx = 1080 + Math.sin(tu) * 50;
  const ty = LV.ground - 6;
  figs.push({ y: ty, hit: { x: tx, y: ty - 6, r: 16, says: "Bramble the tortoise, heading for the lettuces. He'll get there by Thursday.", find: "tortoise" }, draw: (d) => tortoise(d, tx, ty, f, Math.cos(tu) > 0 ? 1 : -1) });
  // The cake on the step, until he takes it in; the cat next door watching.
  figs.push({ y: AT.table[1] + 3, draw: (d) => kitchenTable(d, AT.table[0] + 22, AT.table[1] + 3, f) });
  const cake = trouble(eps, "cake", sec(f));
  if (cake !== null && sec(f) < cake.arrive) figs.push({ y: AT.step[1], draw: (d) => STEP_CAKE(d, AT.step[0], AT.step[1]) });
  figs.push({ y: LV.ground - 18, hit: { x: 40, y: LV.ground - 30, r: 16, says: "Next door's cat, watching Mr Quill's house with great interest." }, draw: (d) => flatAt(d, 40, LV.ground - 18, cat(d, still(40, LV.ground - 18, [1, 0]), f, { asleep: daylight(f) < 0.3 })) });
  // The postman, in the morning.
  const pf = dayT(sec(f));
  if (pf > POST.start - 140 / 60 && pf < POST.start + 80 / 60) {
    const u = (pf - (POST.start - 140 / 60)) / (220 / 60);
    const px = u < 0.45 ? -20 + (u / 0.45) * 150 : u < 0.6 ? 130 : 130 - ((u - 0.6) / 0.4) * 160;
    const postie: Look = { shirt: [0.45, 0.1, 255], pants: [0.3, 0.05, 255], skin: [0.62, 0.09, 50], hair: [0.2, 0.02, 60], hairStyle: "short", hat: "cap", hatColor: [0.3, 0.06, 255], bag: [0.55, 0.15, 25], size: 1 };
    const py = on(LV.ground, 6);
    figs.push(personFig(flat(postie, py), { x: px, y: py, dx: u < 0.45 ? 1 : u < 0.6 ? 0.01 : -1, dy: 0, moving: u < 0.45 || u > 0.6, stride: f * 0.4 }, { says: "Morning! Post for Mr Quill.", g: u >= 0.45 && u < 0.6 ? { armsUp: 0.5 } : {} }));
  }
  return figs;
}

// ── the scene ────────────────────────────────────────────────────────

/** The mood plaque, top left: how he's feeling and why. */
function moodSign(d: DrawTools, f: number, pokes: readonly Poke[]): Drawing {
  const m = moodAt(pokes, sec(f));
  const [, word, c] = moodWord(m);
  const expr: Expr = m > 1.2 ? "beam" : m > -1.8 ? "smile" : m > CROSS ? "grump" : "furious";
  const x = 70;
  const y = 44;
  return [
    d.roundRect(x - 58, y - 30, 150, 60, 12, { fill: ok([0.97, 0.03, 88], 0.94), stroke: ok(shift(c, -0.1)), strokeWidth: 2 }),
    d.circle(x - 28, y + 2, 22, { fill: ok(c, 0.35) }),
    d.group({ translate: [x - 28, y + 6], scale: 1.3 }, quillHead(d, expr, f)),
    d.text("Mr Quill is", { x: x + 2, y: y - 16 }, { fontSize: 10, fill: ok([0.45, 0.05, 60]), fontFamily: "Georgia, serif", fontStyle: "italic" }),
    d.text(word, { x: x + 2, y: y + 0 }, { fontSize: 16, fill: ok(shift(c, -0.15)), fontFamily: "Georgia, serif", fontWeight: "bold" }),
  ];
}

export const HOUSE: Scene = {
  id: "house",
  title: "12 Wick Lane",
  time: "Sunday",
  intro: "Mr Quill's day off. Click around his house: knock, ring, flick a switch... and see what he does.",
  finds: [
    { id: "quill", name: "Mr Quill", hint: "at home", story: "Mr Quill's Sunday: tea, the post, the workbench, the washing, the garden, his model railway, supper and the telly. Unless someone keeps knocking.", portrait: (d, x, y) => d.group({ translate: [x, y - 20], scale: 1.15 }, quillHead(d, "smile", 0)) },
    { id: "tortoise", name: "Bramble", hint: "in no hurry", story: "Bramble the tortoise spends the whole day crossing the lawn to the lettuces, and the whole night coming back.", portrait: (d, x, y) => tortoise(d, x - 2, y - 6, 0, 1) },
    { id: "mouse", name: "the mouse", hint: "in the cellar", story: "A mouse lives behind the workshop skirting board and comes out for the sawdust crumbs.", portrait: (d, x, y) => mouseDraw(d, { ...still(x - 2, y - 8), dx: 0.01 }, 0) },
    { id: "sock", name: "the odd sock", hint: "it's purple", story: "Mr Quill has been one sock short since Tuesday.", portrait: (d, x, y) => sock(d, x, y - 6) },
    { id: "card", name: "Pip's postcard", hint: "on the fridge", story: "It comes in the morning post, and he puts it on the fridge.", portrait: (d, x, y) => postcard(d, x, y - 14) },
    { id: "key", name: "the spare key", hint: "golden", story: "The spare key to the bookshop. He's been looking for it all week.", portrait: keyPortrait },
  ],
  back: (d, frame, pokes) => {
    const eps = errands(pokes);
    return [sky(d, frame), setting(d), windowPanes(d, frame), things(d, frame, eps, doing(eps, sec(frame))), train(d, frame, trouble(eps, "train", sec(frame)))];
  },
  figures,
  front: (d, frame, pokes) => {
    const eps = errands(pokes);
    const task = doing(eps, sec(frame));
    const me = him(frame, pokes, eps);
    const door = trouble(eps, "door", sec(frame));
    return [
      darkness(d, frame, eps, task),
      glows(d, frame, eps, task),
      door !== null && sec(frame) - door.at < 70 / 60 && sfx(d, "KNOCK KNOCK!", [HX0 - 40, LV.ground - 110], frame),
      me.line !== null && speech(d, me.line, me.head),
      moodSign(d, frame, pokes),
    ];
  },
};
