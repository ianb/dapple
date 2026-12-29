// The water: a side view of the lake, the reader's creature on the left, and whatever it has met. Every position
// is a function of the phase and the frames spent in it, so the scene holds no state of its own.
import type { Drawing, DrawingSymbol, DrawTools, Vec2 } from "@ianb/dapple";
import { tween, tweenPoint } from "@ianb/dapple/motion";
import { hash } from "@ianb/dapple/random";
import { creatureArt, signArt } from "./art-tea.js";
import type { Id, Sign } from "./art-tea.js";
import { CREATURES } from "./lake-tea.js";
import type { Outcome, Verb } from "./lake-tea.js";

export const SCENE = { x: 16, y: 16, w: 500, h: 404 };
/** The surface, in the scene's own coordinates. */
const SURF = 54;
export const APPROACH = 44;
export const ACT = 84;

export type Phase = "pick" | "approach" | "choose" | "act" | "result" | "over";
export type End = "eaten" | "starved" | "lived";

export interface Stage {
  readonly me: Id | null;
  readonly other: Id;
  readonly phase: Phase;
  readonly f: number;
  readonly verb: Verb;
  readonly out: Outcome | null;
  readonly end: End | null;
}

/** Drawn length in the scene. Not to one scale: a water flea is drawn far too big so that it can be seen. */
const LEN: Readonly<Record<Id, number>> = {
  algae: 62, zoop: 64, mayfly: 40, cray: 66, minnow: 50, gill: 72, perch: 88, walleye: 124, pike: 156,
  loon: 112, osprey: 124, heron: 100, otter: 150, angler: 100,
};

const bedY = (x: number): number => (x <= 60 ? 306 : x >= 250 ? 388 : 306 + ((x - 60) / 190) * 82);

const ANCHOR: Readonly<Record<Sign, Vec2>> = {
  shadow: [185, SURF], hull: [330, SURF], legs: [84, SURF], bubbles: [236, SURF], paddler: [352, SURF],
};

export function creatureSymbol(d: DrawTools, id: Id): DrawingSymbol {
  return d.symbol({ key: `creature-${id}` }, () => creatureArt(d, id));
}

function backdrop(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "lake", width: SCENE.w, height: SCENE.h }, () => {
    const weeds: Drawing[] = [];
    for (let i = 0; i < 13; i++) {
      const x = 6 + i * 9.5 + hash(i, 3) * 6;
      const top = 96 + hash(i, 5) * 90;
      const lean = (hash(i, 7) - 0.5) * 34;
      const foot = bedY(x) + 4;
      weeds.push(d.curve([[x, foot], [x + lean * 0.3, foot - (foot - top) * 0.4], [x - lean * 0.3, foot - (foot - top) * 0.75], [x + lean, top]], false, {
        stroke: ["#2f5b3c", "#3f7048", "#285040"][i % 3] ?? "#2f5b3c", strokeWidth: 5 + hash(i, 9) * 3, strokeLinecap: "round",
      }));
    }
    const rays: readonly Vec2[] = [[120, 60], [250, 46], [400, 70]];
    const stones: readonly (readonly [number, number, number, number])[] = [[150, 352, 13, 6], [215, 380, 10, 5], [300, 392, 16, 6], [420, 394, 12, 5], [465, 391, 8, 4]];
    return [
      d.rect(0, 0, SCENE.w, SCENE.h, { fill: d.linearGradient(0, SURF, 0, SCENE.h, [[0, "#b7d6cf"], [0.35, "#78a9a8"], [1, "#2c5560"]]) }),
      // Above the surface: a pale strip of sky.
      d.rect(0, 0, SCENE.w, SURF, { fill: "#e6efe9" }),
      // Light coming down.
      rays.map(([x, w]) => d.polygon([[x - w / 2, SURF], [x + w / 2, SURF], [x + w + 40, 330], [x - 10, 330]], {
        fill: d.linearGradient(0, SURF, 0, 330, [[0, "rgba(240,250,244,0.28)"], [1, "rgba(240,250,244,0)"]]),
      })),
      d.curve([[0, SURF], [60, SURF - 2], [130, SURF + 1], [210, SURF - 2], [300, SURF + 1], [390, SURF - 2], [500, SURF]], false, { stroke: "#f4faf6", strokeWidth: 2.5 }),
      // The bed: shallow on the left, where the weeds are, and deep on the right.
      d.polygon([[0, 306], [60, 306], [250, 388], [500, 388], [500, SCENE.h], [0, SCENE.h]], { fill: "#3b4a41" }),
      d.polyline([[0, 306], [60, 306], [250, 388], [500, 388]], { stroke: "#56675a", strokeWidth: 3 }),
      stones.map(([x, y, rx, ry]) => d.ellipse(x, y, rx, ry, { fill: "#55655c" })),
      weeds,
    ];
  });
}

interface Spots {
  /** Where the reader's creature waits. */
  readonly P: Vec2;
  /** Where the other one stops. */
  readonly O: Vec2;
  /** Where the reader flees to. */
  readonly R: Vec2;
  /** Where a hunter starts its strike, and where it leaves by. */
  readonly S: Vec2;
  readonly X: Vec2;
}

function spots(me: Id, other: Id, verb: Verb): Spots {
  const low = CREATURES[me].bottom === true;
  const px = other === "heron" ? 132 : 185;
  const P: Vec2 = [px, low ? bedY(px) - 14 : other === "heron" ? 236 : 215];
  const R: Vec2 = verb === "weeds" ? [58, low ? 294 : 256] : [300, low ? 374 : 362];
  const them = CREATURES[other];
  if (other === "osprey") return { P, R, O: [185, 130], S: [185, -70], X: [140, -90] };
  if (other === "loon") return { P, R, O: [340, 130], S: [352, SURF + 20], X: [560, 120] };
  if (other === "heron") return { P, R, O: [100, 150], S: [100, SURF - 44], X: [100, SURF - 44] };
  if (other === "otter") return { P, R, O: [300, 150], S: [322, 130], X: [570, 150] };
  if (other === "angler") return { P, R, O: [360, 208], S: [360, 208], X: [360, SURF] };
  const O: Vec2 = them.bottom === true ? [362, bedY(362) - (other === "algae" ? 20 : 13)] : other === "zoop" ? [362, 180] : [368, 215];
  return { P, R, O, S: O, X: [600, O[1]] };
}

interface Pose { readonly at: Vec2; readonly a: number }
interface Play { readonly me: Pose; readonly them: Pose; readonly sign: number }

type Key = readonly [number, Vec2];
const at = (keys: readonly Key[], u: number): Vec2 => {
  const [x = 0, y = 0] = tweenPoint(keys, u, "in-out");
  return [x, y];
};
const mid = (a: Vec2, b: Vec2, k: number): Vec2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Where both are, `u` of the way through the outcome. */
function act(s: Spots, st: Stage, u: number): Play {
  const { P, O, R, S, X } = s;
  const lunge = st.verb === "eat" || st.verb === "chase" ? mid(P, O, 0.35) : P;
  const gone = tween([[0.42, 1], [0.52, 0]], u);
  const fade = tween([[0.86, 1], [1, 0]], u);
  switch (st.out?.move) {
    case "bite":
      return { me: { at: at([[0, P], [0.45, mid(P, O, 0.86)], [0.54, mid(P, O, 0.86)], [1, P]], u), a: 1 }, them: { at: O, a: tween([[0.4, 1], [0.5, 0]], u) }, sign: 1 };
    case "struck":
      return { me: { at: at([[0, P], [0.3, lunge]], u), a: gone }, them: { at: at([[0, S], [0.45, lunge], [0.54, lunge], [1, X]], u), a: 1 }, sign: fade };
    case "caught":
      return { me: { at: at([[0, P], [0.42, R]], u), a: tween([[0.62, 1], [0.7, 0]], u) }, them: { at: at([[0, S], [0.2, S], [0.64, R], [0.74, R], [1, X]], u), a: 1 }, sign: fade };
    case "dodged":
      return { me: { at: at([[0, P], [0.34, R], [0.86, R], [1, P]], u), a: 1 }, them: { at: at([[0, S], [0.15, S], [0.5, P], [0.58, P], [0.9, X]], u), a: 1 }, sign: fade };
    case "fled":
      return { me: { at: at([[0, P], [0.45, R], [0.54, R], [1, P]], u), a: 1 }, them: { at: O, a: fade }, sign: fade };
    case "pass":
      return { me: { at: P, a: 1 }, them: { at: at([[0, O], [0.5, [P[0] + 20, P[1] - 70]], [1, [-110, P[1] - 70]]], u), a: 1 }, sign: fade };
    case "shoo":
      return { me: { at: at([[0, P], [0.3, lunge], [0.6, lunge], [1, P]], u), a: 1 }, them: { at: at([[0, O], [0.22, O], [0.85, X]], u), a: 1 }, sign: fade };
    case "balk":
      return { me: { at: at([[0, P], [0.4, mid(P, O, 0.7)], [0.48, mid(P, O, 0.7)], [1, P]], u), a: 1 }, them: { at: O, a: fade }, sign: fade };
    case "hooked":
      return { me: { at: at([[0, P], [0.34, O], [0.5, O], [1, [O[0], SURF - 30]]], u), a: tween([[0.86, 1], [1, 0]], u) }, them: { at: O, a: tween([[0.3, 1], [0.36, 0]], u) }, sign: 1 };
    case "stay":
    case undefined: {
      const slow = tween([[0, 1], [1, 0]], u);
      return { me: { at: P, a: 1 }, them: { at: O, a: slow }, sign: slow };
    }
  }
}

function play(s: Spots, st: Stage): Play {
  if (st.phase === "approach") {
    const u = st.f / APPROACH;
    const from: Vec2 = CREATURES[st.other].still === true ? s.O : [s.O[0] + 230, s.O[1]];
    return { me: { at: s.P, a: 1 }, them: { at: at([[0, from], [1, s.O]], u), a: u }, sign: u };
  }
  if (st.phase === "choose") return { me: { at: s.P, a: 1 }, them: { at: s.O, a: 1 }, sign: 1 };
  return act(s, st, st.phase === "act" ? st.f / ACT : 1);
}

/** The heron never comes under water: only its neck and bill do. */
function stab(d: DrawTools, from: Vec2, tip: Vec2): Drawing {
  const len = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
  if (len < 44) return null;
  const turn = (Math.atan2(tip[1] - from[1], tip[0] - from[0]) * 180) / Math.PI;
  return d.group({ translate: [from[0], from[1]], rotate: turn }, [
    d.line(0, 0, len - 40, 0, { stroke: "#8fa2ae", strokeWidth: 8, strokeLinecap: "round" }),
    d.ellipse(len - 38, 0, 10, 6.5, { fill: "#eef0ee" }),
    d.polygon([[len - 32, -4], [len, 0], [len - 32, 4]], { fill: "#d9a334" }),
    d.circle(len - 36, -2, 1.6, { fill: "#d9c21a" }),
  ]);
}

function bubbles(d: DrawTools, where: Vec2, u: number): Drawing {
  if (u <= 0 || u >= 1) return null;
  return [0, 1, 2, 3, 4, 5].map((k) => d.circle(where[0] + (hash(k, 21) - 0.5) * 40, where[1] - u * (50 + hash(k, 22) * 60), 2 + hash(k, 23) * 3, {
    stroke: "#eef5f2", strokeWidth: 1.2, fill: "rgba(238,245,242,0.2)", opacity: 1 - u,
  }));
}

/** One creature, placed by its middle, facing the way it is going. */
function placed(d: DrawTools, id: Id, pose: Pose, right: boolean, turned = 0): Drawing {
  if (pose.a <= 0.01) return null;
  const k = LEN[id] / 100;
  return d.group({ translate: [pose.at[0], pose.at[1]], rotate: turned, scale: [right ? k : -k, k], opacity: Math.min(1, pose.a) }, d.use(creatureSymbol(d, id), 0, 0));
}

/** The hunter itself, once it strikes. A hunter from above was only a sign until now. */
function hunter(d: DrawTools, st: Stage, s: Spots, p: Play, right: boolean): Drawing {
  if (CREATURES[st.other].sign === undefined) return placed(d, st.other, p.them, right);
  const move = st.out?.move;
  const striking = move === "struck" || move === "caught" || move === "dodged";
  if (!striking || st.phase !== "act") return null;
  if (st.other === "heron") return stab(d, s.S, p.them.at);
  return placed(d, st.other, p.them, st.other === "osprey" || right);
}

/** The reader's own creature: gone when eaten, belly up when starved. */
function self(d: DrawTools, st: Stage, me: Id, p: Play, right: boolean): Drawing {
  const over = st.phase === "over";
  if (over && st.end === "eaten") return null;
  const starved = over && st.end === "starved";
  const mine: Pose = starved ? { at: [p.me.at[0], p.me.at[1] - 24], a: 0.7 } : p.me;
  return [
    placed(d, me, mine, right, starved ? 180 : 0),
    mine.a > 0.5 && st.phase !== "act" && d.text("you", { x: mine.at[0], y: mine.at[1] + LEN[me] * 0.3 + 8 }, { fontSize: 12, fontFamily: "Georgia, serif", fontStyle: "italic", fill: "#eef5f2", align: "center" }),
  ];
}

/** What is seen of the other before it acts: a sign on the surface, and under a boat the bait. */
function omen(d: DrawTools, st: Stage, s: Spots, p: Play): Drawing {
  const sign = CREATURES[st.other].sign;
  if (sign === undefined || p.sign <= 0.01) return null;
  const slide = st.phase === "approach" && sign !== "legs" ? (1 - st.f / APPROACH) * 90 : 0;
  return [
    d.group({ translate: [ANCHOR[sign][0] + slide, ANCHOR[sign][1]], opacity: Math.min(1, p.sign) }, signArt(d, sign)),
    st.other === "angler" && placed(d, "minnow", { at: [s.O[0] + slide, s.O[1]], a: Math.min(p.them.a, p.sign) }, false),
  ];
}

export function scene(d: DrawTools, st: Stage): Drawing {
  const lake = d.use(backdrop(d), 0, 0);
  if (st.me === null || st.phase === "pick") return d.group({ translate: [SCENE.x, SCENE.y] }, lake);
  const s = spots(st.me, st.other, st.verb);
  const p = play(s, st);
  // Which way each is heading, from where it will be a moment later.
  const acting = st.phase === "act";
  const later = acting ? act(s, st, Math.min(1, st.f / ACT + 0.03)) : p;
  const u = acting ? st.f / ACT : 1;
  const kind = st.out?.kind;
  return d.group({ translate: [SCENE.x, SCENE.y] }, d.clip([[0, 0], [SCENE.w, 0], [SCENE.w, SCENE.h], [0, SCENE.h]], [
    lake,
    d.text("weeds", { x: 12, y: SURF + 10 }, { fontSize: 12, fontFamily: "Georgia, serif", fontStyle: "italic", fill: "#2f5148" }),
    d.text("deep water", { x: 490, y: 364 }, { fontSize: 12, fontFamily: "Georgia, serif", fontStyle: "italic", fill: "#a9c4c0", align: "right" }),
    omen(d, st, s, p),
    // The line that takes a hooked fish up.
    acting && st.out?.move === "hooked" && u > 0.34 && d.line(s.O[0], SURF + 10, p.me.at[0], p.me.at[1], { stroke: "#dfe8e4", strokeWidth: 1 }),
    st.other !== "angler" && hunter(d, st, s, p, later.them.at[0] - p.them.at[0] > 0.3),
    self(d, st, st.me, p, later.me.at[0] - p.me.at[0] >= -0.3),
    acting && (kind === "eaten" || kind === "fed") && bubbles(d, kind === "fed" ? s.O : p.me.at, (u - 0.45) * 1.8),
  ]));
}
