// The lake as data: who eats whom (each link has a source in about.md), how each hunter can be escaped, and the
// one function that turns "I am this, I met that, I did this" into what happens. Nothing here is drawn.
import type { Id, Sign } from "./art-tea.js";

export type Verb = "eat" | "ignore" | "deep" | "weeds" | "chase";
export const VERBS: readonly Verb[] = ["eat", "ignore", "deep", "weeds", "chase"];
export const VERB_LABEL: Readonly<Record<Verb, string>> = {
  eat: "Eat it", ignore: "Let it pass", deep: "Dive deep", weeds: "Hide in weeds", chase: "Chase it off",
};

interface Creature {
  /** As a label under its drawing. */
  readonly label: string;
  /** "Pike eat perch": the word for many of them. */
  readonly many: string;
  /** "a pike". */
  readonly one: string;
  /** Rough rank by size, for who can chase off whom. */
  readonly rank: number;
  /** It does not swim away: algae, a burrowing nymph, a cloud of plankton. */
  readonly still?: boolean;
  /** Lives on the bottom. */
  readonly bottom?: boolean;
  /** What a hunter from above shows first. */
  readonly sign?: Sign;
  /** The line when it turns up, as the player sees it. */
  readonly arrives: string;
}

export const CREATURES: Readonly<Record<Id, Creature>> = {
  algae: { label: "algae", many: "algae", one: "algae", rank: 0, still: true, bottom: true, arrives: "A green fuzz of algae grows on the stones here." },
  zoop: { label: "water fleas", many: "water fleas", one: "a water flea", rank: 0, still: true, arrives: "A cloud of water fleas drifts by, animals the size of sand grains." },
  mayfly: { label: "mayfly nymph", many: "mayfly nymphs", one: "a mayfly nymph", rank: 1, still: true, bottom: true, arrives: "A mayfly nymph pokes out of its burrow in the mud." },
  cray: { label: "crayfish", many: "crayfish", one: "a crayfish", rank: 3, bottom: true, arrives: "A crayfish walks along the bottom, claws out in front." },
  minnow: { label: "fathead minnow", many: "fathead minnows", one: "a fathead minnow", rank: 2, arrives: "A fathead minnow flickers up, no longer than a finger." },
  gill: { label: "bluegill", many: "bluegills", one: "a bluegill", rank: 4, arrives: "A bluegill hovers in front of you, round as a saucer." },
  perch: { label: "yellow perch", many: "perch", one: "a perch", rank: 5, arrives: "A yellow perch comes up, gold with dark bars." },
  walleye: { label: "walleye", many: "walleye", one: "a walleye", rank: 7, arrives: "A walleye rises out of the dim water, its eye pale as glass." },
  pike: { label: "northern pike", many: "pike", one: "a pike", rank: 8, arrives: "A northern pike glides in, long and green, and hangs still." },
  loon: { label: "common loon", many: "loons", one: "a loon", rank: 9, sign: "paddler", arrives: "An oval shape paddles across the surface above you." },
  osprey: { label: "osprey", many: "ospreys", one: "an osprey", rank: 9, sign: "shadow", arrives: "The bright surface above you goes dark. You cannot see what did it." },
  heron: { label: "great blue heron", many: "herons", one: "a heron", rank: 9, sign: "legs", arrives: "You are feeding in the shallows. Two thin stalks stand in the water beside you." },
  otter: { label: "river otter", many: "otters", one: "an otter", rank: 9, sign: "bubbles", arrives: "A trail of bubbles curls down from the surface, coming your way." },
  angler: { label: "angler", many: "anglers", one: "an angler", rank: 9, sign: "hull", arrives: "Something long floats overhead. Under it hangs a minnow, oddly still." },
};

export const PLAYABLE: readonly Id[] = ["minnow", "gill", "perch", "cray", "walleye", "pike"];
export const ALL: readonly Id[] = ["algae", "zoop", "mayfly", "cray", "minnow", "gill", "perch", "walleye", "pike", "loon", "osprey", "heron", "otter", "angler"];

/** [eater, eaten]. Every pair is in the table in about.md with the page it was read from. */
export const LINKS: readonly (readonly [Id, Id])[] = [
  ["minnow", "algae"], ["minnow", "zoop"], ["minnow", "mayfly"],
  ["cray", "algae"], ["cray", "mayfly"],
  ["gill", "zoop"], ["gill", "mayfly"], ["gill", "minnow"],
  ["perch", "zoop"], ["perch", "mayfly"], ["perch", "cray"], ["perch", "minnow"],
  ["walleye", "mayfly"], ["walleye", "cray"], ["walleye", "minnow"], ["walleye", "perch"],
  ["pike", "cray"], ["pike", "minnow"], ["pike", "gill"], ["pike", "perch"], ["pike", "walleye"],
  ["loon", "cray"], ["loon", "minnow"], ["loon", "gill"], ["loon", "perch"],
  ["osprey", "gill"], ["osprey", "perch"], ["osprey", "walleye"], ["osprey", "pike"],
  ["heron", "cray"], ["heron", "gill"], ["heron", "perch"],
  ["otter", "cray"], ["otter", "gill"], ["otter", "perch"],
  ["angler", "gill"], ["angler", "perch"], ["angler", "walleye"], ["angler", "pike"],
];
/** Printed on the web from the start: nobody the reader can be takes part in it. */
export const GIVEN: readonly (readonly [Id, Id])[] = [["zoop", "algae"]];

export const key = (eater: Id, eaten: Id): string => `${eater}>${eaten}`;
const LINK_KEYS: ReadonlySet<string> = new Set(LINKS.map(([a, b]) => key(a, b)));
export const eats = (eater: Id, eaten: Id): boolean => LINK_KEYS.has(key(eater, eaten));

/** How to get away from each hunter, and one line each way. Sources and the simplifications are in about.md. */
interface Escape { readonly works: "deep" | "weeds"; readonly away: string; readonly caught: string }
const ESCAPES: Readonly<Partial<Record<Id, Escape>>> = {
  pike: { works: "deep", away: "The pike stayed by its weeds and did not follow you down.", caught: "Pike wait among the weeds for exactly this." },
  walleye: { works: "weeds", away: "The walleye lost you among the stems.", caught: "By day walleye keep to deep, dim water, where you went." },
  gill: { works: "deep", away: "The bluegill stayed near its weeds.", caught: "Bluegills live among the weeds you hid in." },
  perch: { works: "weeds", away: "The perch could not follow you into the thick stems.", caught: "Perch feed near the bottom, where you went." },
  loon: { works: "weeds", away: "A loon hunts by sight, and lost you in the weeds.", caught: "A loon dives deeper than this lake goes." },
  osprey: { works: "deep", away: "An osprey plunges only about a metre down.", caught: "The weeds grow in shallow water, within an osprey's reach." },
  heron: { works: "deep", away: "A heron wades. It cannot follow into deep water.", caught: "The heron was standing in those weeds." },
  otter: { works: "deep", away: "Otters mostly catch slow fish, and you outran it in open water.", caught: "An otter noses through the weeds for whatever hides there." },
};

export type Kind = "fed" | "eaten" | "escaped" | "wasted" | "passed" | "lucky";
/** How the two of them move while the outcome plays. */
export type Move = "bite" | "struck" | "caught" | "dodged" | "fled" | "pass" | "stay" | "shoo" | "balk" | "hooked";

export interface Outcome {
  readonly kind: Kind;
  readonly move: Move;
  readonly line: string;
  /** Energy gained or lost, the cost of the time included. */
  readonly energy: number;
  /** The link this showed, if any, as its key. */
  readonly learn: string | null;
  /** A hunter from above that showed itself. */
  readonly reveal: Id | null;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const rule = (eater: Id, eaten: Id): string => `${cap(CREATURES[eater].many)} ${eater === "angler" ? "catch" : "eat"} ${CREATURES[eaten].many}.`;

/** The chance that a hunter you ignored was not hunting. */
export const LUCK = 0.15;

function hunted(me: Id, other: Id, verb: Verb, luck: number): Outcome {
  const seen = { learn: key(other, me), reveal: CREATURES[other].sign === undefined ? null : other };
  const it = cap(CREATURES[other].one);
  if (verb === "ignore" && luck < LUCK) {
    return { kind: "lucky", move: "pass", line: `${it}, and it went by without striking. That was luck, not a rule.`, energy: -1, learn: null, reveal: seen.reveal };
  }
  if (verb === "ignore") return { kind: "eaten", move: "struck", line: `Eaten. It was ${CREATURES[other].one}, and you held still. ${rule(other, me)}`, energy: 0, ...seen };
  if (verb === "eat") return { kind: "eaten", move: "struck", line: `Eaten. You tried to bite it, and it was ${CREATURES[other].one}. ${rule(other, me)}`, energy: 0, ...seen };
  if (verb === "chase") {
    if (me === "cray" && other === "perch") {
      return { kind: "escaped", move: "shoo", line: `The perch came to eat you, and turned away from your raised claws. ${rule(other, me)}`, energy: -1, ...seen };
    }
    return { kind: "eaten", move: "struck", line: `Eaten. ${cap(CREATURES[me].one)} cannot chase off ${CREATURES[other].one}. ${rule(other, me)}`, energy: 0, ...seen };
  }
  const esc = ESCAPES[other];
  if (esc !== undefined && esc.works === verb) return { kind: "escaped", move: "dodged", line: `Escaped. ${it} struck at you. ${esc.away}`, energy: -1, ...seen };
  return { kind: "eaten", move: "caught", line: `Eaten by ${CREATURES[other].one}. ${esc?.caught ?? ""}`, energy: 0, ...seen };
}

function baited(me: Id, verb: Verb): Outcome {
  const none = { learn: null, reveal: null };
  // Anglers do not fish for minnows or crayfish, and the game never sends them the boat; the cell is filled anyway.
  if (verb === "eat" && !eats("angler", me)) return { kind: "wasted", move: "balk", line: "Not food. It was bait on a hook, meant for something bigger than you.", energy: -2, ...none };
  switch (verb) {
    case "eat": return { kind: "eaten", move: "hooked", line: `Hooked. The minnow had a hook in it, and the long shape was a boat. ${rule("angler", me)}`, energy: 0, learn: key("angler", me), reveal: "angler" };
    case "ignore": return { kind: "passed", move: "stay", line: "You left the still minnow alone, and nothing happened.", energy: -1, ...none };
    case "chase": return { kind: "wasted", move: "balk", line: "It only swung on a thin line. The rush cost you energy.", energy: -2, ...none };
    case "deep":
    case "weeds": return { kind: "wasted", move: "fled", line: "Nothing came after you. Fleeing cost you energy.", energy: -2, ...none };
  }
}

/** What happens. `luck` is a number from 0 up to 1, drawn once for the meeting. */
export function outcome(me: Id, other: Id, verb: Verb, luck: number): Outcome {
  const none = { learn: null, reveal: null };
  const them = CREATURES[other];
  if (other === "angler") return baited(me, verb);
  if (eats(other, me)) return hunted(me, other, verb, luck);
  const food = eats(me, other);
  switch (verb) {
    case "eat":
      if (food) return { kind: "fed", move: "bite", line: `Fed. ${rule(me, other)}`, energy: 2, learn: key(me, other), reveal: null };
      return { kind: "wasted", move: "balk", line: `Not food. ${cap(CREATURES[me].many)} do not eat ${them.many}. The try cost you energy.`, energy: -2, ...none };
    case "ignore":
      return { kind: "passed", move: them.still === true ? "stay" : "pass", line: food ? "You let it go. Nothing happened, and you are a little hungrier." : "You let it be. Nothing happened.", energy: -1, ...none };
    case "deep":
    case "weeds":
      return { kind: "wasted", move: "fled", line: `Nothing came after you: ${them.many} do not eat ${CREATURES[me].many}. Fleeing cost you energy.`, energy: -2, ...none };
    case "chase":
      if (them.still === true) return { kind: "wasted", move: "balk", line: `${cap(them.many)} do not run. The rush cost you energy.`, energy: -2, ...none };
      if (food || them.rank <= CREATURES[me].rank) return { kind: "wasted", move: "shoo", line: "It fled. The chase cost you energy.", energy: -2, ...none };
      return { kind: "wasted", move: "balk", line: "It did not move for you. The rush cost you energy.", energy: -2, ...none };
  }
}

/**
 * What this creature can meet, each with a weight. Things tied to it by a link come up more often than things
 * that are not; hunters from above come less often than hunters in the water; and the first meeting of a life is
 * never with a hunter.
 */
export function meetings(me: Id, first: boolean): readonly (readonly [Id, number])[] {
  const out: (readonly [Id, number])[] = [];
  for (const other of ALL) {
    if (other === me) continue;
    const hunts = eats(other, me);
    const above = CREATURES[other].sign !== undefined;
    if (above && !hunts) continue;
    if (first && hunts) continue;
    out.push([other, above ? 1.2 : hunts || eats(me, other) ? 3 : 1]);
  }
  return out;
}

export const START_ENERGY = 5;
export const MAX_ENERGY = 8;
export const DAY = 10;
