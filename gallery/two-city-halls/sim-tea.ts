// The model behind "Same demand, two city halls": one outside world, and a city that answers it through a set of
// rules. Everything here is plain arithmetic with no drawing, so a script can run it and check it. A run is computed
// whole, all 300 months at once; the figure then moves a playhead through it.

/** Months in a run: 25 years. */
export const MONTHS = 300;
export const HOMES_AT_START = 20000;
/** Jobs a city has for each home it needs. With 24,000 jobs the city wants 20,000 homes. */
export const JOBS_PER_HOME = 1.2;
const JOBS_AT_START = HOMES_AT_START * JOBS_PER_HOME;
/** Rent a month when the city has exactly the homes its jobs call for. */
export const RENT_AT_BALANCE = 1800;
/** Rent rises 2% for each 1% the city is short of homes (an assumption: demand for housing that bends little). */
const RENT_POWER = 2;
/** The share of the distance to that rent covered each month: rents are sticky. */
const RENT_STEP = 0.06;
/** Building and land for one apartment, before the city's own charges. A scenario figure, set between the averages
 *  RAND measured for Texas ($122,000) and California ($343,000). */
export const BUILD_COST = 200000;
/** The share of rent left after running the building. */
export const KEPT = 0.65;
/** What a lender and investors want above the loan rate, in points. */
export const SPREAD = 1.5;
/** A margin of this many points above the needed return brings proposals at the fastest pace. */
const EAGER = 1;
/** The most homes proposed in a month: 6% of the starting city a year. */
const PACE = (HOMES_AT_START * 0.06) / 12;
/** Money is out for a quarter of the cost while waiting for a permit and for 60% of it, on average, while building. */
const OUT_BEFORE = 0.25;
const OUT_BUILDING = 0.6;

/** Points added to the needed return for each expected year of waiting for a permit beyond the first, while the
 *  permit is still in doubt. An assumption of this model: no measured rate was found. Once the permit is in hand the
 *  doubt is over, so the sum done again at the permit leaves it out. */
export const WAIT_RISK = 0.25;

/** The share of new homes drawn in the flood plain: 5.4% of new US housing, 2001 to 2019 (Agopian and others, 2024). */
export const FLOOD_SHARE = 0.054;
/** What a flood costs one home: the average flood insurance claim paid, 2016 to 2022 (FEMA). */
export const FLOOD_DAMAGE = 66000;
/** The share of new homes built on open land at the edge. Measured: 79% across 209 US metro areas, 2000 to 2009
 *  (EPA, 2012). The two subtractions are this model's guess: a lot inside the city is easier to use when no parking
 *  is required and when approval is by right. */
export const EDGE = { base: 0.79, noParking: 0.15, byRight: 0.15 };
/** Feet of new street and water main for each home at the edge: this model's guess, for apartments. */
export const STREET_FEET = 10;
/** Rebuilding a street: $1.3 million a lane-mile, two lanes, every 25 years (Littleton, Colorado, 2016 prices). */
export const STREET = { perFoot: (2 * 1300000) / 5280, life: 25 };
/** Replacing a water main: $1.4 million a mile (WSSC Water, Maryland); 75 years is this model's choice inside the
 *  55 to 110 years AWWA lists by material. */
export const MAIN = { perFoot: 1400000 / 5280, life: 75 };
/** What one edge home's street and main cost a year, if the city puts money by to replace them on time. */
export const STREET_A_YEAR = STREET_FEET * (STREET.perFoot / STREET.life + MAIN.perFoot / MAIN.life);
export const edgeShare = (rules: RuleSet): number => EDGE.base - (rules.parking ? 0 : EDGE.noParking) - (rules.hearing ? 0 : EDGE.byRight);

export const RULES = ["fee", "clock", "hearing", "appeal", "parking", "inspect"] as const;
export type RuleKey = (typeof RULES)[number];
/** For each rule, true is the slower, more careful setting. */
export interface RuleSet {
  readonly fee: boolean; readonly clock: boolean; readonly hearing: boolean;
  readonly appeal: boolean; readonly parking: boolean; readonly inspect: boolean;
}
export const QUICK: RuleSet = { fee: false, clock: false, hearing: false, appeal: false, parking: false, inspect: false };
export const CAREFUL: RuleSet = { fee: true, clock: true, hearing: true, appeal: true, parking: true, inspect: true };

export const FEE = { quick: 1000, careful: 29000 };
export const PARKING = { quick: 0, careful: 24000 };
/** Months in each stage. Only the totals are measured (RAND: 13.1 and 27.9 months before building, 13.9 and 21.0
 *  building); how the wait divides among stages is this model's choice. */
export const STAGE = {
  apply: 10, reviewQuick: 1, reviewLow: 3, reviewSpan: 9, hearing: 4, sentBack: 0.2, appealChance: 0.3, appeal: 13,
  permit: 2, buildQuick: 14, buildCareful: 21,
};

export const STAGES = ["apply", "review", "hearing", "appeal", "permit", "build"] as const;
export type StageKey = (typeof STAGES)[number];

/** A number from 0 to 1 fixed by whole numbers: the same seed and the same proposal give the same luck anywhere. */
export function luck(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (u: number): number => { const c = clamp(u, 0, 1); return c * c * (3 - 2 * c); };

/** A slow wobble between -1 and 1, new every six months, eased between. */
function wobble(seed: number, stream: number, month: number): number {
  const k = Math.floor(month / 6);
  const a = luck(seed, stream, k) * 2 - 1;
  const b = luck(seed, stream, k + 1) * 2 - 1;
  return a + (b - a) * smooth(month / 6 - k);
}

export interface World {
  readonly seed: number;
  /** Jobs in the region each month, and the loan rate in percent. Neither city can change them. */
  readonly jobs: readonly number[];
  readonly rate: readonly number[];
  /** First and last month of each event. */
  readonly boom: readonly [number, number];
  readonly spike: readonly [number, number];
  readonly recession: readonly [number, number];
  /** The month the flood comes. The reader sets its year. */
  readonly storm: number;
}

export const BOOM_FROM = 24;
export const BOOM_TO = 108;
/** Points the loan rate climbs in the spike. */
export const SPIKE = 2;
export const SPIKE_RISE = 9;
export const SPIKE_HOLD = 24;
const SPIKE_FALL = 15;

/** The outside world. `boom` is the extra share of jobs the boom adds (0.3 is 30%); `spikeYear` is the year the loan
 *  rate starts to climb. The seed sets the small wobbles and when the recession comes and how deep it is. */
export function makeWorld(seed: number, boom: number, spikeYear: number, stormYear: number): World {
  const recessionFrom = 168 + Math.floor(luck(seed, 7, 1) * 48);
  const depth = 0.04 + luck(seed, 7, 2) * 0.04;
  const spikeFrom = Math.round(spikeYear * 12);
  const jobs: number[] = [];
  const rate: number[] = [];
  for (let t = 0; t <= MONTHS; t++) {
    const slump = smooth((t - recessionFrom) / 18) * (1 - smooth((t - recessionFrom - 18) / 30));
    const up = smooth((t - spikeFrom) / SPIKE_RISE) * (1 - smooth((t - spikeFrom - SPIKE_RISE - SPIKE_HOLD) / SPIKE_FALL));
    const trend = JOBS_AT_START * 1.008 ** (t / 12);
    jobs.push(trend * (1 + boom * smooth((t - BOOM_FROM) / (BOOM_TO - BOOM_FROM))) * (1 - depth * slump) * (1 + 0.012 * wobble(seed, 1, t) * smooth(t / 12)));
    rate.push(Math.max(2.5, 5 + SPIKE * up - 1.5 * slump + 0.25 * wobble(seed, 2, t) * smooth(t / 12)));
  }
  return { seed, jobs, rate, boom: [BOOM_FROM, BOOM_TO], spike: [spikeFrom, spikeFrom + SPIKE_RISE + SPIKE_HOLD + SPIKE_FALL], recession: [recessionFrom, recessionFrom + 48], storm: Math.round(stormYear * 12) };
}

/** The sum a developer does for one home. Money in dollars, rates in percent. */
export interface Sum {
  readonly rent: number; readonly income: number;
  readonly build: number; readonly fee: number; readonly parking: number;
  readonly before: number; readonly building: number; readonly rate: number; readonly waiting: number;
  /** Points added to the needed return because the permit is in doubt; 0 once it is in hand. */
  readonly risk: number;
  readonly cost: number; readonly gain: number; readonly needed: number; readonly pays: boolean;
}

/** The extra return wanted for a wait of this many months for a permit that may not come. */
export const waitRisk = (before: number): number => WAIT_RISK * Math.max(0, before - 12) / 12;

/** Rent against cost: does a home built under these rules, after this wait, at this rent and loan rate, pay? */
export function pencil(rules: RuleSet, at: { rent: number; rate: number; risk: number }, before: number, building: number): Sum {
  const { rent, rate, risk } = at;
  const fee = rules.fee ? FEE.careful : FEE.quick;
  const parking = rules.parking ? PARKING.careful : PARKING.quick;
  const outlay = BUILD_COST + fee + parking;
  const waiting = (outlay * (rate / 100) * (OUT_BEFORE * before + OUT_BUILDING * building)) / 12;
  const cost = outlay + waiting;
  const income = rent * 12 * KEPT;
  const gain = (income / cost) * 100;
  const needed = rate + SPREAD + risk;
  return { rent, income, build: BUILD_COST, fee, parking, before, building, rate, waiting, risk, cost, gain, needed, pays: gain >= needed };
}

/** The wait a developer expects under a set of rules, in months before building and months building. */
export function expectedWait(rules: RuleSet): readonly [number, number] {
  const review = rules.clock ? STAGE.reviewLow + (STAGE.reviewSpan - 1) / 2 : STAGE.reviewQuick;
  const hearing = rules.hearing ? STAGE.hearing / (1 - STAGE.sentBack) : 0;
  const appeal = rules.appeal ? STAGE.appealChance * STAGE.appeal : 0;
  return [STAGE.apply + review + hearing + appeal + STAGE.permit, rules.inspect ? STAGE.buildCareful : STAGE.buildQuick];
}

export type Fate = "waiting" | "built" | "dropped";

export interface Project {
  /** The nth proposal made in its city. Proposal n has the same size and the same luck in both cities. */
  readonly serial: number;
  readonly homes: number;
  readonly applied: number;
  /** Months spent in each of the six stages; 0 for one it skips. */
  readonly spans: readonly number[];
  readonly hearings: number;
  readonly permitAt: number;
  /** The month it opens, if it is built. */
  readonly doneAt: number;
  /** "waiting" means the permit decision falls after the run ends. */
  readonly fate: Fate;
  readonly atApply: Sum;
  /** The same sum done again on the day of the permit, with the wait it really had. */
  readonly atPermit: Sum | null;
  /** Built on open land at the edge, where it needs new street and pipe; otherwise on a lot inside the city. */
  readonly edge: boolean;
  /** Drawn in the flood plain, which the written code does not notice. */
  readonly flaw: boolean;
  /** A hearing noticed and had it moved: it took one more hearing and is built out of the water's way. */
  readonly caught: boolean;
}

export interface CityRun {
  readonly rules: RuleSet;
  readonly projects: readonly Project[];
  /** By month, 0 to MONTHS. */
  readonly homes: readonly number[];
  readonly rent: readonly number[];
  /** Households the jobs call for beyond the homes there are. */
  readonly short: readonly number[];
  /** Households the jobs have added since the start, whether or not there is a home for them. */
  readonly newcomers: readonly number[];
  /** Homes opened at the edge so far, each of which came with new street and pipe. */
  readonly edgeHomes: readonly number[];
  /** Homes standing in the flood plain so far. */
  readonly wetHomes: readonly number[];
  /** Homes that stood in the flood plain on the day of the flood, and the month it came. */
  readonly flooded: number;
  readonly stormAt: number;
  /** The street bill so far: money that would have to be put by, year by year, to rebuild the new streets and mains
   *  when they wear out. (`streetBill` is the same series, kept under the name the checks use.) */
  readonly unpaid: readonly number[];
  readonly streetBill: readonly number[];
  /** Fees paid so far. */
  readonly fees: readonly number[];
  /** Homes whose permit came after a public hearing, and all homes permitted. */
  readonly heard: readonly number[];
  readonly permitted: readonly number[];
  /** Homes a hearing moved out of the flood plain, counted when they open. */
  readonly moved: readonly number[];
}

const SIZES = [40, 60, 60, 80, 120];
export function sizeOf(seed: number, serial: number): number {
  return SIZES[Math.floor(luck(seed, 11, serial) * SIZES.length)] ?? 60;
}

/** What the rules cannot change about proposal n: whether it is drawn in the flood plain. */
export const flawOf = (seed: number, serial: number): boolean => luck(seed, 32, serial) < FLOOD_SHARE;

function spansOf(seed: number, serial: number, rules: RuleSet, caught: boolean): { spans: number[]; hearings: number } {
  const again = luck(seed, 13, serial);
  const sentBack = (again < STAGE.sentBack ? 1 : 0) + (again < STAGE.sentBack ** 2 ? 1 : 0) + (again < STAGE.sentBack ** 3 ? 1 : 0);
  // A proposal caught in the flood plain is sent back once more to be redrawn.
  const hearings = rules.hearing ? 1 + sentBack + (caught ? 1 : 0) : 0;
  return {
    hearings,
    spans: [
      STAGE.apply,
      rules.clock ? STAGE.reviewLow + Math.floor(luck(seed, 12, serial) * STAGE.reviewSpan) : STAGE.reviewQuick,
      hearings * STAGE.hearing,
      rules.appeal && luck(seed, 14, serial) < STAGE.appealChance ? STAGE.appeal : 0,
      STAGE.permit,
      rules.inspect ? STAGE.buildCareful : STAGE.buildQuick,
    ],
  };
}

interface Draft {
  serial: number; homes: number; applied: number; spans: number[]; hearings: number; permitAt: number;
  doneAt: number; fate: Fate; atApply: Sum; atPermit: Sum | null; edge: boolean; flaw: boolean; caught: boolean;
}

/** A new proposal: what its number fixes (its luck, whether it is in the flood plain) and what the rules make of it. */
function propose(seed: number, serial: number, rules: RuleSet, catchRate: number, o: { homes: number; applied: number; atApply: Sum }): Draft {
  const flaw = flawOf(seed, serial);
  // Not dice: of the flood-plain proposals so far, hearings catch the stated share as evenly as whole proposals allow,
  // so a run does not land far from the reader's figure by luck. `nth` counts flood-plain proposals up to this one.
  let nth = 0;
  for (let k = 0; k <= serial; k++) if (flawOf(seed, k)) nth++;
  const caught = flaw && rules.hearing && Math.floor(nth * catchRate + 1e-9) > Math.floor((nth - 1) * catchRate + 1e-9);
  const { spans, hearings } = spansOf(seed, serial, rules, caught);
  const before = spans.slice(0, 5).reduce((a, b) => a + b, 0);
  const edge = luck(seed, 31, serial) < edgeShare(rules);
  return { serial, ...o, spans, hearings, permitAt: o.applied + before, doneAt: -1, fate: "waiting", atPermit: null, edge, flaw, caught };
}

/** One city's 25 years under one set of rules. `catchRate` (0 to 1) is the reader's own belief: how often a hearing
 *  notices a proposal drawn in the flood plain. */
export function runCity(world: World, rules: RuleSet, catchRate: number): CityRun {
  const drafts: Draft[] = [];
  const homesBy: number[] = [];
  const rentBy: number[] = [];
  const shortBy: number[] = [];
  const newBy: number[] = [];
  const [expectBefore, expectBuilding] = expectedWait(rules);
  const risk = waitRisk(expectBefore);
  const edgeBy: number[] = [];
  const wetBy: number[] = [];
  let edgeHomes = 0;
  let wetHomes = 0;
  let flooded = 0;
  const fee = rules.fee ? FEE.careful : FEE.quick;
  const unpaidBy: number[] = [];
  const streetBy: number[] = [];
  const feesBy: number[] = [];
  const heardBy: number[] = [];
  const permittedBy: number[] = [];
  const movedBy: number[] = [];
  let street = 0;
  let permitted = 0;
  let moved = 0;
  let homes = HOMES_AT_START;
  let rent = RENT_AT_BALANCE;
  let wanted = 0;
  for (let t = 0; t <= MONTHS; t++) {
    const rate = world.rate[t] ?? 5;
    for (const p of drafts) {
      if (p.fate !== "built" || p.doneAt !== t) continue;
      homes += p.homes;
      if (p.edge) edgeHomes += p.homes;
      if (p.flaw && !p.caught) wetHomes += p.homes;
      if (p.caught) moved += p.homes;
    }
    if (t === world.storm) flooded = wetHomes;
    street += (edgeHomes * STREET_A_YEAR) / 12;
    edgeBy.push(edgeHomes);
    wetBy.push(wetHomes);
    const need = (world.jobs[t] ?? 0) / JOBS_PER_HOME;
    const target = RENT_AT_BALANCE * (need / homes) ** RENT_POWER;
    rent = t === 0 ? target : rent + (target - rent) * RENT_STEP;
    homesBy.push(homes);
    rentBy.push(rent);
    shortBy.push(Math.max(0, need - homes));
    newBy.push(Math.max(0, need - HOMES_AT_START));
    // Permits decided this month: the sum again, with today's rent and rate and the wait the project really had.
    for (const p of drafts) {
      if (p.fate !== "waiting" || p.permitAt !== t) continue;
      p.atPermit = pencil(rules, { rent, rate, risk: 0 }, p.permitAt - p.applied, p.spans[5] ?? 0);
      p.fate = p.atPermit.pays ? "built" : "dropped";
      p.doneAt = p.atPermit.pays ? t + (p.spans[5] ?? 0) : -1;
      if (p.atPermit.pays) permitted += p.homes;
    }
    streetBy.push(street);
    feesBy.push(permitted * fee);
    unpaidBy.push(street);
    permittedBy.push(permitted);
    heardBy.push(rules.hearing ? permitted : 0);
    movedBy.push(moved);
    // New proposals: the better a typical project pays today, the faster they come.
    const today = pencil(rules, { rent, rate, risk }, expectBefore, expectBuilding);
    wanted += clamp((today.gain - today.needed) / EAGER, 0, 1) * PACE;
    for (let size = sizeOf(world.seed, drafts.length); wanted >= size; size = sizeOf(world.seed, drafts.length)) {
      wanted -= size;
      drafts.push(propose(world.seed, drafts.length, rules, catchRate, { homes: size, applied: t, atApply: today }));
    }
  }
  return { rules, projects: drafts, homes: homesBy, rent: rentBy, short: shortBy, newcomers: newBy, edgeHomes: edgeBy, wetHomes: wetBy, flooded, stormAt: world.storm, unpaid: unpaidBy, streetBill: streetBy, fees: feesBy, heard: heardBy, permitted: permittedBy, moved: movedBy };
}

/** Where a project is at a moment: its stage (0 to 5), how far through it (0 to 1), or a state outside the pipeline. */
export interface Place { readonly state: "unborn" | "in" | "built" | "dropped"; readonly stage: number; readonly part: number; readonly since: number }

export function placeOf(p: Project, month: number): Place {
  if (month < p.applied) return { state: "unborn", stage: 0, part: 0, since: 0 };
  if (p.fate === "dropped" && month >= p.permitAt) return { state: "dropped", stage: 4, part: 1, since: month - p.permitAt };
  if (p.fate === "built" && month >= p.doneAt) return { state: "built", stage: 5, part: 1, since: month - p.doneAt };
  let start = p.applied;
  for (let s = 0; s < 6; s++) {
    const span = p.spans[s] ?? 0;
    if (span > 0 && month < start + span) return { state: "in", stage: s, part: (month - start) / span, since: month - start };
    start += span;
  }
  // A permit not yet decided when the run ends.
  return { state: "in", stage: 4, part: 1, since: 0 };
}
