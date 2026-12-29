// The model behind The council: a small city of 12 by 12 blocks, one step a year for 50 years. No imports, so a
// plain script can run and check it. Money is in 2025 dollars throughout. Every number a rule uses is in K below, and
// the card the figure opens ("What does this model assume?") is written from the same K, so the two cannot drift.

export const SIDE = 12;
export const YEARS = 50;
/** Years between elections. */
export const TERM = 4;
/** Building lots in a block. A block is 660 feet square (10 acres) with its streets; each lot is about 0.47 acre. */
export const LOTS = 16;

/** What can stand on a lot, and how many homes it holds. */
export const FORMS = ["empty", "houses", "fourplexes", "mid-rise flats", "a tower"] as const;
export const HOMES_A_LOT = [0, 3, 11, 36, 90] as const;
/** The four zones. Each allows its own form and every smaller one. */
export const ZONES = ["Houses only", "Up to fourplex", "Mid-rise", "Anything"] as const;

export const K = {
  /** Jobs for each household (United States: about 160 million jobs, 130 million households). */
  jobsPerHome: 1.2,
  /** Median household income, United States, 2023 (Census). */
  income: 80610,
  /** Rent a month for a middling home when the city has the homes its jobs call for: a quarter of income. */
  rent0: 1680,
  /** The share of homes empty when the market is in balance. */
  vacancy0: 0.05,
  /** The least that is ever empty: homes between tenants. */
  vacancyFloor: 0.02,
  /** Rent covers this share of the gap to its resting level each year. */
  rentStep: 0.5,
  /** Rent of a home in each form against the city's middling home; a new one rents for `fresh` times that. */
  rentBy: [0, 1.45, 0.95, 0.85, 0.9],
  fresh: 1.15,
  /** Rent at the center is 1.5 times the middling rent and falls off by a tenth for each block out. */
  centerRent: 1.5,
  falloff: 0.1,
  /** Building one home: $166 a square foot for a house (home builders' survey, 2024). Sizes and the multiples for
   *  taller buildings are the model's. */
  buildBy: [0, 300000, 183000, 212000, 324000],
  /** An empty lot at a middling spot. */
  land: 150000,
  /** The share of rent left after upkeep, insurance and management. */
  kept: 0.65,
  /** A buyer pays a year's kept rent divided by this, at a 5% loan rate; each point of loan rate adds half a point. */
  yield0: 0.045,
  yieldPerPoint: 0.005,
  /** A developer wants this much over costs, or does not start. */
  margin: 0.1,
  /** Months before building: by right, then the months a hearing adds (RAND: 13.1 and 27.9 for flats). */
  before: [0, 4, 4, 13, 13],
  hearingAdds: 15,
  /** Months building (Census: 10 for a house, 19 for two to four homes, 20 for flats; the tower is a guess). */
  building: [0, 10, 19, 20, 30],
  /** City fee per home: by right, and with hearings (RAND: under $1,000 in Texas, $29,000 in California). */
  fee: [1000, 29000],
  /** With hearings, this share of proposals is refused. */
  refused: 0.25,
  /** Lots one proposal takes, by the form it builds. */
  take: [0, 4, 2, 1, 1],
  /** A building younger than this is not knocked down for a bigger one. */
  rest: 20,
  /** Homes started in a year cannot pass this share of all homes. */
  startCap: 0.02,
  /** Homes lost each year to fire, decay and conversion (home builders' figure: 3.1 in 1,000). */
  loss: 0.0031,
  /** Rebuilding a block's streets and pipes, and how long they last. */
  rebuild: 1900000,
  life: 50,
  /** What the city pays to extend streets and pipes to a new block; the developer pays the rest. */
  extend: 600000,
  park: 1000000,
  /** A park lifts rents on its block and the four beside it; worn-out streets lower them. */
  parkLift: 0.03,
  wornDrop: 0.03,
  /** The city's own property tax rate: where it starts, and the range the slider allows. */
  tax0: 0.004,
  taxLow: 0.002,
  taxHigh: 0.008,
  /** Money from the state and federal governments, per household. */
  transfer: 1970,
  /** Running the city: per household, and per block with streets. */
  runHome: 2450,
  runBlock: 53000,
  /** Taxed values follow market values by this share a year. */
  valueStep: 0.3,
  /** Share of each form's homes lived in by their owner. */
  ownBy: [0, 0.85, 0.4, 0.15, 0.15],
  /** Share of owners and of renters who vote in a city election. */
  turnout: [0.3, 0.15],
  /** A sitting council starts with this share of each voter's goodwill. */
  goodwill: 0.57,
  /** Votes lost or won: per unit of value growth, for an upzoned block, for a wholly rebuilt block, for worn
   *  streets, for a park, per point of tax rate, per unit of services cut, per unit of rent growth. */
  sway: { value: 1.5, upzoned: 0.25, rebuilt: 0.5, worn: 0.12, park: 0.04, tax: 0.6, cut: 0.5, rent: 1.5 },
};

/** A number from 0 to 1 fixed by whole numbers: the same seed gives the same luck anywhere. */
export function luck(seed: number, a: number, b: number, c: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul((a + 1) | 0, 0x85ebca6b) ^ Math.imul((b + 1) | 0, 0xc2b2ae35) ^ Math.imul((c + 1) | 0, 0x27d4eb2f)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------------------------------------------
// The outside world

export interface World {
  readonly seed: number;
  /** Jobs in the region's share that falls to this city, at the start of each year 0 to YEARS. */
  readonly jobs: readonly number[];
  /** The loan rate in percent, and the share of normal lending on offer, in each year. */
  readonly rate: readonly number[];
  readonly credit: readonly number[];
  /** What each year is called on the strip: "", "boom", "rates jump" or "recession". */
  readonly label: readonly string[];
}

/** The outside world for 50 years: steady growth of 0.7% a year, two booms, a jump in loan rates, two recessions. The
 *  seed moves each by a few years and adds small wobbles. Nothing the city does changes it. */
export function makeWorld(seed: number, jobs0: number): World {
  const boom1 = 3 + Math.floor(luck(seed, 1, 0, 0) * 4);
  const spike = 12 + Math.floor(luck(seed, 1, 1, 0) * 4);
  const bust1 = 19 + Math.floor(luck(seed, 1, 2, 0) * 5);
  const boom2 = 30 + Math.floor(luck(seed, 1, 3, 0) * 5);
  const bust2 = 41 + Math.floor(luck(seed, 1, 4, 0) * 5);
  const jobs = [jobs0];
  const rate: number[] = [];
  const credit: number[] = [];
  const label: string[] = [];
  const between = (t: number, from: number, years: number): boolean => t >= from && t < from + years;
  for (let t = 0; t < YEARS; t++) {
    // Which year of a recession this is: 0 to 2 in the first, 3 and 4 in the second, -1 in none.
    const bust = between(t, bust1, 3) ? t - bust1 : between(t, bust2, 2) ? 3 + t - bust2 : -1;
    const up = t === spike || t === spike + 3 ? 1.5 : between(t, spike + 1, 2) ? 3 : 0;
    const boom = between(t, boom1, 6) ? 0.025 : between(t, boom2, 5) ? 0.02 : 0;
    const growth = bust >= 0 ? [-0.035, -0.025, 0.005, -0.03, -0.01][bust] ?? 0 : 0.007 + 0.004 * (luck(seed, 2, t, 0) * 2 - 1) + boom;
    jobs.push((jobs[t] ?? jobs0) * (1 + growth));
    rate.push(5 + 0.3 * (luck(seed, 3, t, 0) * 2 - 1) + up - (bust >= 0 ? 1.5 : 0));
    credit.push(bust >= 0 ? [0.25, 0.25, 0.5, 0.3, 0.4][bust] ?? 1 : 1);
    label.push(bust >= 0 ? "recession" : up > 0 ? "rates jump" : boom > 0 ? "boom" : "");
  }
  return { seed, jobs, rate, credit, label };
}

// ---------------------------------------------------------------------------------------------------------------
// The city

export interface Proj {
  /** The form being built and the one it replaces. */
  readonly to: number; readonly from: number;
  /** In years: when it was proposed, when its permit is decided, when it opens. */
  readonly proposed: number; readonly permitAt: number; readonly doneAt: number;
  /** Whether it was proposed under hearings (and so can be refused). */
  readonly heard: boolean;
  readonly permitted: boolean;
}
export interface Lot {
  readonly form: number;
  /** The year the building on it went up, or the lot fell empty. */
  readonly since: number;
  readonly proj: Proj | null;
}
interface DraftLot { form: number; since: number; proj: Proj | null }
export interface Note { readonly year: number; readonly text: string }
export interface Block {
  readonly water: boolean;
  /** Blocks from the center. */
  readonly r: number;
  /** Whether it has streets and pipes, and the year they were last laid. */
  readonly served: boolean;
  readonly laid: number;
  readonly zone: number;
  readonly park: boolean;
  readonly lots: readonly Lot[];
  /** Lots a proposal has taken since the last election. */
  readonly termLots: number;
  /** The share of this block's owners who voted for the council last time, or -1 before any vote. */
  readonly support: number;
  readonly log: readonly Note[];
}
/** A block while a year is being worked out. */
interface DraftBlock {
  readonly water: boolean; readonly r: number;
  served: boolean; laid: number; zone: number; park: boolean; lots: DraftLot[]; termLots: number; support: number; log: Note[];
}

export interface Election {
  readonly year: number;
  readonly ownersFor: number; readonly ownersAgainst: number;
  readonly rentersFor: number; readonly rentersAgainst: number;
  /** Households the jobs call for who do not live here, and so have no vote. */
  readonly shutOut: number;
  readonly won: boolean;
  readonly why: string;
  /** Blocks whose zoning the new council put back, and whether it put the tax rate back too. */
  readonly reverted: number;
  readonly taxBack: boolean;
}

export interface Stats {
  readonly year: number;
  readonly homes: number; readonly households: number; readonly shutOut: number;
  readonly rent: number; readonly vacancy: number;
  readonly tax: number; readonly transfers: number; readonly fees: number; readonly running: number;
  /** Tax and transfers less running costs. Below zero, services are cut to match: the state requires balance. */
  readonly balance: number;
  /** The wear on streets and pipes not yet paid for, less what is saved for repairs. */
  readonly liability: number;
  readonly started: number; readonly cap: number; readonly dropped: number; readonly refused: number;
  readonly opened: number; readonly lost: number;
  readonly extended: number; readonly rebuilt: number; readonly parks: number;
  readonly served: number; readonly worn: number;
  /** What a house at a middling spot is taxed on. */
  readonly houseValue: number;
}

export interface City {
  readonly seed: number;
  /** Years played. */
  readonly year: number;
  readonly blocks: readonly Block[];
  /** Each block's zone when the present term began. */
  readonly zoneAtTerm: readonly number[];
  readonly rent: number;
  /** Taxed values against their starting level. */
  readonly valueIndex: number;
  /** 0: by right. 1: a hearing first. */
  readonly process: number;
  readonly taxRate: number;
  /** Where spare money goes: 0 new streets, 1 repairs, 2 parks, 3 evenly. */
  readonly split: number;
  readonly funds: readonly [number, number, number];
  /** The share of services cut last year. */
  readonly cut: number;
  readonly term: { readonly rent: number; readonly valueIndex: number; readonly taxRate: number };
  readonly stats: readonly Stats[];
  readonly elections: readonly Election[];
}

export const blockName = (i: number): string => `${"ABCDEFGHIJKL"[i % SIDE] ?? "?"}${Math.floor(i / SIDE) + 1}`;
export const homesIn = (b: Block): number => sum(b.lots.map((l) => HOMES_A_LOT[l.form] ?? 0));
const neighbors = (i: number): number[] => {
  const [x, y] = [i % SIDE, Math.floor(i / SIDE)];
  return [x > 0 ? i - 1 : -1, x < SIDE - 1 ? i + 1 : -1, y > 0 ? i - SIDE : -1, y < SIDE - 1 ? i + SIDE : -1].filter((n) => n >= 0);
};
export const isWorn = (b: Block, year: number): boolean => b.served && year - b.laid >= K.life;
const nearPark = (blocks: readonly Block[], i: number): boolean =>
  (blocks[i]?.park ?? false) || neighbors(i).some((n) => blocks[n]?.park ?? false);

/** Rent at a block against the city's middling rent: highest at the center, falling with distance. This is the one
 *  line taken from the monocentric model of Alonso, Muth and Mills. */
export function place(blocks: readonly Block[], i: number, year: number): number {
  const b = blocks[i];
  if (b === undefined) return 1;
  return K.centerRent * Math.exp(-K.falloff * b.r) * (nearPark(blocks, i) ? 1 + K.parkLift : 1) * (isWorn(b, year) ? 1 - K.wornDrop : 1);
}

/** The river's column in each row: it wanders between the eighth and eleventh columns. */
export function riverColumn(seed: number, y: number): number {
  return clamp(Math.round(8.4 + 1.15 * Math.sin(y * 0.55 + luck(seed, 4, 0, 0) * 6.283)), 7, 10);
}

function startLots(seed: number, i: number, r: number, served: boolean): DraftLot[] {
  const order = Array.from({ length: LOTS }, (_, k) => k).toSorted((a, b) => luck(seed, 5, i, a) - luck(seed, 5, i, b));
  const empty = Math.floor(luck(seed, 6, i, 0) * 4);
  const forms = order.map((_, rank) => {
    if (!served) return 0;
    if (r < 1.5) return rank < 6 ? 3 : rank < 14 ? 2 : 1;
    if (r < 2.6) return rank < 5 ? 2 : 1;
    return rank < empty && r > 3 ? 0 : 1;
  });
  const lots: DraftLot[] = Array.from({ length: LOTS }, () => ({ form: 0, since: 0, proj: null }));
  order.map((k, rank) => {
    const lot = lots[k];
    if (lot !== undefined) { lot.form = forms[rank] ?? 0; lot.since = -20 - Math.floor(luck(seed, 7, i, k) * 40); }
    return lot;
  });
  return lots;
}

export function makeBlocks(seed: number): Block[] {
  return Array.from({ length: SIDE * SIDE }, (_, i): DraftBlock => {
    const [x, y] = [i % SIDE, Math.floor(i / SIDE)];
    const r = Math.hypot(x - 5.5, y - 5.5);
    const water = riverColumn(seed, y) === x;
    const served = !water && r <= 4.6;
    return {
      water, r, served,
      laid: -Math.round(clamp(46 - r * 8 + luck(seed, 8, i, 0) * 6, 2, 49)),
      // The old center was built before the zoning: its mid-rise flats could not be built again under it.
      zone: served && r < 2.6 ? 1 : 0,
      park: false, lots: water ? [] : startLots(seed, i, r, served), termLots: 0, support: -1, log: [],
    };
  });
}

export const totalHomes = (blocks: readonly Block[]): number => sum(blocks.map(homesIn));

/** The share of a year's kept rent a buyer pays for, given the loan rate and the city's tax rate. */
export const yieldAt = (rate: number, taxRate: number): number => K.yield0 + K.yieldPerPoint * (rate - 5) + (taxRate - K.tax0);

/** What one home sells for. */
export function homeValue(form: number, spot: number, rent: number, cap: number, fresh: boolean): number {
  return (rent * (K.rentBy[form] ?? 0) * spot * (fresh ? K.fresh : 1) * 12 * K.kept) / cap;
}

export interface Market { readonly year: number; readonly rent: number; readonly rate: number; readonly taxRate: number; readonly process: number }
export const marketOf = (c: City, w: World): Market =>
  ({ year: c.year, rent: c.rent, rate: w.rate[Math.min(c.year, YEARS - 1)] ?? 5, taxRate: c.taxRate, process: c.process });

/** The sum a developer does for one proposal. */
export interface Sum {
  readonly form: number;
  /** The lots it would take. */
  readonly picks: readonly number[];
  readonly homes: number; readonly knockedDown: number;
  readonly each: number; readonly sells: number;
  readonly build: number; readonly buy: number; readonly fees: number;
  readonly months: number; readonly rate: number; readonly interest: number;
  readonly cost: number; readonly need: number; readonly pencils: boolean;
}

/** The lots a proposal for `form` would take on a block: empty ones first, then the smallest buildings, leaving
 *  alone anything already in a proposal and anything built in the last 20 years. Houses go only on empty lots. */
function pickLots(b: Block, form: number, year: number): number[] {
  return b.lots
    .map((lot, k) => ({ lot, k }))
    .filter(({ lot }) => lot.proj === null && lot.form < form && (lot.form === 0 || (form > 1 && year - lot.since >= K.rest)))
    .toSorted((p, q) => p.lot.form - q.lot.form || p.k - q.k)
    .slice(0, K.take[form] ?? 1)
    .map(({ k }) => k);
}

const monthsFor = (form: number, heard: boolean): readonly [number, number] =>
  [(K.before[form] ?? 4) + (heard ? K.hearingAdds : 0), K.building[form] ?? 10];

/** The sum for building `form` on the given lots of a block, at a market. */
export function sumOn(blocks: readonly Block[], i: number, form: number, picks: readonly number[], mk: Market, heard: boolean): Sum {
  const b = blocks[i];
  const spot = place(blocks, i, mk.year);
  const cap = yieldAt(mk.rate, mk.taxRate);
  const olds = picks.map((k) => b?.lots[k]?.proj?.from ?? b?.lots[k]?.form ?? 0);
  const homes = picks.length * (HOMES_A_LOT[form] ?? 0);
  const each = homeValue(form, spot, mk.rent, cap, true);
  const buy = sum(olds.map((old) => (old === 0 ? K.land * spot * spot : (HOMES_A_LOT[old] ?? 0) * homeValue(old, spot, mk.rent, cap, false))));
  const build = homes * (K.buildBy[form] ?? 0);
  const fees = homes * (K.fee[heard ? 1 : 0] ?? 0);
  const [before, building] = monthsFor(form, heard);
  const months = before + building;
  const interest = (mk.rate / 100) * (months / 12) * (buy + build / 2);
  const cost = build + buy + fees + interest;
  const need = cost * (1 + K.margin);
  return {
    form, picks, homes, knockedDown: sum(olds.map((old) => HOMES_A_LOT[old] ?? 0)), each, sells: each * homes,
    build, buy, fees, months, rate: mk.rate, interest, cost, need, pencils: each * homes >= need,
  };
}

/** What a developer would try on a block this year: the best-paying form the zone allows (`allowed`, null when no
 *  lot is free), and the next form up that the zone forbids (`barred`), for comparison. */
export interface Try { readonly allowed: Sum | null; readonly barred: Sum | null }
export function tryBlock(blocks: readonly Block[], i: number, mk: Market): Try {
  const b = blocks[i];
  if (b === undefined || b.water || !b.served) return { allowed: null, barred: null };
  const heard = mk.process === 1;
  const sums = [1, 2, 3, 4].map((form) => {
    const picks = pickLots(b, form, mk.year);
    return picks.length === 0 ? null : sumOn(blocks, i, form, picks, mk, heard);
  });
  const gain = (s: Sum): number => (s.sells - s.need) / s.picks.length;
  const legal = sums.filter((s): s is Sum => s !== null && s.form <= b.zone + 1).toSorted((p, q) => gain(q) - gain(p));
  const shut = sums.filter((s): s is Sum => s !== null && s.form > b.zone + 1).toSorted((p, q) => gain(q) - gain(p));
  return { allowed: legal[0] ?? null, barred: shut[0] ?? null };
}

export function makeCity(seed: number): City {
  const blocks = makeBlocks(seed);
  const homes = totalHomes(blocks);
  const first: Stats = {
    year: 0, homes, households: Math.round(homes * (1 - K.vacancy0)), shutOut: 0, rent: K.rent0, vacancy: K.vacancy0,
    tax: 0, transfers: 0, fees: 0, running: 0, balance: 0, liability: liabilityOf(blocks, 0, 0),
    started: 0, cap: 0, dropped: 0, refused: 0, opened: 0, lost: 0, extended: 0, rebuilt: 0, parks: 0,
    served: blocks.filter((b) => b.served).length, worn: 0, houseValue: homeValue(1, 1, K.rent0, K.yield0, false),
  };
  const money = ledger(blocks, first.households, 1, K.tax0);
  return {
    seed, year: 0, blocks, zoneAtTerm: blocks.map((b) => b.zone), rent: K.rent0, valueIndex: 1, process: 0, taxRate: K.tax0,
    split: 3, funds: [0, 0, 0], cut: 0, term: { rent: K.rent0, valueIndex: 1, taxRate: K.tax0 },
    stats: [{ ...first, ...money, balance: money.tax + money.transfers - money.running }], elections: [],
  };
}

/** Jobs at the start: what the starting homes call for. */
export const jobsAtStart = (c: City): number => (c.stats[0]?.households ?? 0) * K.jobsPerHome;

function liabilityOf(blocks: readonly Block[], year: number, saved: number): number {
  return Math.max(0, sum(blocks.map((b) => (b.served ? Math.min(1, (year - b.laid) / K.life) * K.rebuild : 0))) - saved);
}

/** A year's tax, transfers and running costs. Taxed value is each home's starting-market value times the index. */
function ledger(blocks: readonly Block[], households: number, valueIndex: number, taxRate: number): { tax: number; transfers: number; running: number } {
  const value = sum(blocks.map((b, i) => {
    if (b.water) return 0;
    const spot = place(blocks, i, 0);
    return sum(b.lots.map((l) => (HOMES_A_LOT[l.form] ?? 0) * homeValue(l.form, spot, K.rent0, K.yield0, false)));
  }));
  return {
    tax: taxRate * value * valueIndex,
    transfers: K.transfer * households,
    running: K.runHome * households + K.runBlock * blocks.filter((b) => b.served).length,
  };
}

/** Paint a block's zone. It allows; it builds nothing. Buildings bigger than a new, lower zone stay. */
export function setZone(c: City, i: number, zone: number): City {
  const b = c.blocks[i];
  if (b === undefined || b.water || b.zone === zone) return c;
  return { ...c, blocks: c.blocks.map((old, k) => (k === i ? { ...old, zone } : old)) };
}

// ---------------------------------------------------------------------------------------------------------------
// One year

interface Tally { started: number; dropped: number; refused: number; opened: number; lost: number; fees: number; extended: number; rebuilt: number; parks: number }

const copyBlocks = (blocks: readonly Block[]): DraftBlock[] =>
  blocks.map((b) => ({ ...b, lots: b.lots.map((l) => ({ ...l })), log: [...b.log] }));
const note = (b: DraftBlock, year: number, text: string): void => { b.log = [...b.log.slice(-7), { year, text }]; };

/** Homes lost to fire, decay and conversion: each building has the same small chance. */
function lose(blocks: DraftBlock[], seed: number, t: number, tally: Tally): void {
  blocks.map((b, i) => b.lots.map((lot, k) => {
    if (lot.form === 0 || lot.proj !== null || luck(seed, 20 + t, i, k) >= K.loss) return lot;
    tally.lost += HOMES_A_LOT[lot.form] ?? 0;
    note(b, t, `${FORMS[lot.form] ?? ""} on one lot lost to fire or decay`);
    lot.form = 0;
    lot.since = t;
    return lot;
  }));
}

/** Permits that fall due this year: refused at a hearing, dropped because the sum no longer pays, or granted. */
function decidePermits(blocks: DraftBlock[], seed: number, mk: Market, tally: Tally): void {
  const t = mk.year;
  blocks.map((b, i) => {
    const due = b.lots.map((lot, k) => ({ lot, k })).filter(({ lot }) => lot.proj !== null && !lot.proj.permitted && lot.proj.permitAt < t + 1);
    const first = due[0]?.lot.proj;
    if (first === undefined || first === null) return b;
    const picks = due.map(({ k }) => k);
    const homes = picks.length * (HOMES_A_LOT[first.to] ?? 0);
    const refused = first.heard && luck(seed, 70 + Math.floor(first.proposed), i, first.to) < K.refused;
    const pays = sumOn(blocks, i, first.to, picks, mk, first.heard).pencils;
    if (refused || !pays) {
      due.map(({ lot }) => { lot.proj = null; return lot; });
      if (refused) tally.refused += homes; else tally.dropped += homes;
      note(b, t, refused ? `${homes} homes refused at the hearing` : `${homes} homes dropped at the permit: the sum no longer paid`);
      return b;
    }
    due.map(({ lot }) => {
      if (lot.proj !== null) lot.proj = { ...lot.proj, permitted: true };
      lot.form = 0;
      return lot;
    });
    tally.fees += homes * (K.fee[first.heard ? 1 : 0] ?? 0);
    return b;
  });
}

/** New proposals: every block's best sum that pays, best first, until the year's homes reach the cap. */
function propose(blocks: DraftBlock[], mk: Market, cap: number, tally: Tally): void {
  const t = mk.year;
  const wanted = blocks
    .map((_, i) => ({ i, s: tryBlock(blocks, i, mk).allowed }))
    .filter((c): c is { i: number; s: Sum } => c.s !== null && c.s.pencils)
    .toSorted((p, q) => q.s.sells / q.s.need - p.s.sells / p.s.need || p.i - q.i);
  for (const { i, s } of wanted) {
    if (tally.started >= cap) break;
    const b = blocks[i];
    if (b === undefined) continue;
    const heard = mk.process === 1;
    const [before, building] = monthsFor(s.form, heard);
    s.picks.map((k) => {
      const lot = b.lots[k];
      if (lot !== undefined) lot.proj = { to: s.form, from: lot.form, proposed: t, permitAt: t + before / 12, doneAt: t + (before + building) / 12, heard, permitted: false };
      return lot;
    });
    b.termLots += s.picks.length;
    tally.started += s.homes;
    note(b, t, `${s.homes} homes proposed (${FORMS[s.form] ?? ""}), to open in ${Math.round(before + building)} months`);
  }
}

function open(blocks: DraftBlock[], t: number, tally: Tally): void {
  blocks.map((b) => {
    const done = b.lots.filter((lot) => lot.proj !== null && lot.proj.permitted && lot.proj.doneAt < t + 1);
    if (done.length === 0) return b;
    const to = done[0]?.proj?.to ?? 0;
    done.map((lot) => {
      lot.form = lot.proj?.to ?? 0;
      lot.since = lot.proj?.doneAt ?? t;
      lot.proj = null;
      return lot;
    });
    tally.opened += done.length * (HOMES_A_LOT[to] ?? 0);
    note(b, t, `${done.length * (HOMES_A_LOT[to] ?? 0)} homes opened (${FORMS[to] ?? ""})`);
    return b;
  });
}

const SPLITS: readonly (readonly [number, number, number])[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3]];
export const splitOf = (split: number): readonly [number, number, number] => SPLITS[split] ?? [1 / 3, 1 / 3, 1 / 3];

/** The next block to get streets: one beside a block that has them, nearest the center. */
function nextToServe(blocks: readonly Block[]): number {
  const edge = blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b, i }) => !b.water && !b.served && neighbors(i).some((n) => blocks[n]?.served ?? false))
    .toSorted((p, q) => p.b.r - q.b.r || p.i - q.i);
  return edge[0]?.i ?? -1;
}
function nextPark(blocks: readonly Block[]): number {
  const want = blocks
    .map((b, i) => ({ i, homes: b.served && !nearPark(blocks, i) ? homesIn(b) : 0 }))
    .filter((c) => c.homes > 0)
    .toSorted((p, q) => q.homes - p.homes || p.i - q.i);
  return want[0]?.i ?? -1;
}
function oldestWorn(blocks: readonly Block[], t: number): number {
  const worn = blocks.map((b, i) => ({ b, i })).filter(({ b }) => isWorn(b, t)).toSorted((p, q) => p.b.laid - q.b.laid || p.i - q.i);
  return worn[0]?.i ?? -1;
}

/** Spend the year's spare money by the chosen split. What a pot cannot yet afford waits in it. */
function spend(blocks: DraftBlock[], funds: readonly [number, number, number], t: number, tally: Tally): [number, number, number] {
  let [streets, repairs, parks] = funds;
  for (let i = nextToServe(blocks); streets >= K.extend && i >= 0; i = nextToServe(blocks)) {
    const b = blocks[i];
    if (b === undefined) break;
    streets -= K.extend;
    b.served = true;
    b.laid = t;
    tally.extended++;
    note(b, t, "streets and pipes laid; the bill to rebuild them comes in 50 years");
  }
  for (let i = oldestWorn(blocks, t); repairs >= K.rebuild && i >= 0; i = oldestWorn(blocks, t)) {
    const b = blocks[i];
    if (b === undefined) break;
    repairs -= K.rebuild;
    b.laid = t;
    tally.rebuilt++;
    note(b, t, "streets and pipes rebuilt");
  }
  for (let i = nextPark(blocks); parks >= K.park && i >= 0; i = nextPark(blocks)) {
    const b = blocks[i];
    if (b === undefined) break;
    parks -= K.park;
    b.park = true;
    tally.parks++;
    note(b, t, "a park opened");
  }
  return [streets, repairs, parks];
}

interface Voters { owners: number; renters: number }
function votersOf(b: Block, occupied: number): Voters {
  const owners = sum(b.lots.map((l) => (HOMES_A_LOT[l.form] ?? 0) * (K.ownBy[l.form] ?? 0))) * occupied;
  return { owners, renters: homesIn(b) * occupied - owners };
}

interface Mood { readonly value: number; readonly rent: number; readonly tax: number; readonly cut: number; readonly eased: number }

/** The vote. Owners vote on their home's value, their block's stability, the tax rate and the streets; renters on
 *  rent. Each number is a share of that group voting for the sitting council. */
function vote(blocks: DraftBlock[], zoneAtTerm: readonly number[], mood: Mood, year: number, occupied: number, shutOut: number, bad: string): Election {
  const s = K.sway;
  const renterShare = clamp(K.goodwill - s.rent * clamp(mood.rent, -0.2, 0.3) - s.cut * mood.cut, 0.05, 0.95);
  const swing = { value: 0, upzoned: 0, rebuilt: 0, worn: 0, tax: 0, cut: 0, rent: 0 };
  let [ownersFor, ownersAll, rentersAll, upzonedBlocks] = [0, 0, 0, 0];
  blocks.map((b, i) => {
    if (b.water || !b.served) return b;
    const v = votersOf(b, occupied);
    const up = b.zone > (zoneAtTerm[i] ?? 0) ? 1 : 0;
    const parts = {
      value: s.value * clamp(mood.value, -0.2, 0.2), upzoned: -s.upzoned * up * mood.eased, rebuilt: (-s.rebuilt * mood.eased * b.termLots) / LOTS,
      worn: isWorn(b, year) ? -s.worn : 0, tax: -s.tax * mood.tax * 100, cut: -s.cut * mood.cut,
    };
    const share = clamp(K.goodwill + parts.value + parts.upzoned + parts.rebuilt + parts.worn + parts.tax + parts.cut + (nearPark(blocks, i) ? s.park : 0), 0.05, 0.95);
    const ballots = v.owners * (K.turnout[0] ?? 0);
    swing.value += parts.value * ballots; swing.upzoned += parts.upzoned * ballots; swing.rebuilt += parts.rebuilt * ballots;
    swing.worn += parts.worn * ballots; swing.tax += parts.tax * ballots; swing.cut += parts.cut * ballots;
    ownersFor += share * ballots; ownersAll += ballots; rentersAll += v.renters * (K.turnout[1] ?? 0);
    upzonedBlocks += up;
    b.support = v.owners > 0 ? share : -1;
    return b;
  });
  swing.rent = -s.rent * clamp(mood.rent, -0.2, 0.3) * rentersAll;
  const rentersFor = renterShare * rentersAll;
  const won = ownersFor + rentersFor > (ownersAll + rentersAll) / 2;
  const pct = (v: number): string => `${Math.abs(Math.round(v * 100))}%`;
  const ownerPart = Math.round((ownersAll / Math.max(1, ownersAll + rentersAll)) * 100);
  const reasons: Readonly<Record<keyof typeof swing, string>> = {
    value: `Home values ${mood.value >= 0 ? "rose" : "fell"} ${pct(mood.value)} this term, and owners cast ${ownerPart}% of the votes.${mood.value < 0 && bad !== "" ? ` (${bad} did that, not you.)` : ""}`,
    upzoned: `You upzoned ${upzonedBlocks} blocks this term, and most owners on them voted against you.`,
    rebuilt: "Owners on blocks where building was proposed this term voted against you.",
    worn: "Owners on blocks with worn-out streets voted against you.",
    tax: mood.tax > 0 ? "You raised the tax rate this term, and owners voted against it." : "You cut the tax rate this term, and owners liked that.",
    cut: "The budget ran short, services were cut, and everyone noticed.",
    rent: `Rent ${mood.rent >= 0 ? "rose" : "fell"} ${pct(mood.rent)} this term; renters ${mood.rent >= 0 ? "turned against you, but few of them vote" : "liked that"}.`,
  };
  const keys = ["value", "upzoned", "rebuilt", "worn", "tax", "cut", "rent"] as const;
  const ranked = keys.toSorted((p, q) => (won ? swing[q] - swing[p] : swing[p] - swing[q]));
  const top = ranked[0] ?? "value";
  // A reason must move at least 2 votes in 100 to be worth giving.
  const least = 0.02 * (ownersAll + rentersAll);
  const plain = won ? swing[top] < least : swing[top] > -least;
  return {
    year, ownersFor, ownersAgainst: ownersAll - ownersFor, rentersFor, rentersAgainst: rentersAll - rentersFor, shutOut, won,
    taxBack: false, why: plain ? (won ? "Nothing much moved the voters, and a sitting council usually wins." : "No one thing did it: several small grievances added up.") : reasons[top], reverted: 0,
  };
}

/** What in the outside world went wrong during a term, in words; "" if nothing did. */
function blame(w: World, from: number, to: number): string {
  const labels = w.label.slice(Math.max(0, from), to);
  if (labels.includes("recession")) return "The recession";
  return (w.rate[to - 1] ?? 5) - (w.rate[Math.max(0, from - 1)] ?? 5) > 0.7 ? "Rising loan rates" : "";
}

/** Play one year. The same city and world always give the same next city. */
export function step(c: City, w: World): City {
  if (c.year >= YEARS) return c;
  const t = c.year;
  const mk = marketOf(c, w);
  const blocks = copyBlocks(c.blocks);
  const tally: Tally = { started: 0, dropped: 0, refused: 0, opened: 0, lost: 0, fees: 0, extended: 0, rebuilt: 0, parks: 0 };
  lose(blocks, c.seed, t, tally);
  decidePermits(blocks, c.seed, mk, tally);
  const cap = Math.round(K.startCap * totalHomes(blocks) * (w.credit[t] ?? 1));
  propose(blocks, mk, cap, tally);
  decidePermits(blocks, c.seed, mk, tally);
  open(blocks, t, tally);

  // Households and rent. The jobs call for `wanted` households; the dearer the rent, the fewer of them come.
  const homes = totalHomes(blocks);
  const wanted = (w.jobs[t + 1] ?? 0) / K.jobsPerHome;
  const resting = (K.rent0 * wanted) / (homes * (1 - K.vacancy0));
  const rent = c.rent + K.rentStep * (resting - c.rent);
  const households = Math.round(Math.min(homes * (1 - K.vacancyFloor), (wanted * K.rent0) / rent));
  const shutOut = Math.max(0, Math.round(wanted) - households);

  // Money. Taxed values follow the market slowly.
  const market = (rent / K.rent0) * (K.yield0 / yieldAt(mk.rate, c.taxRate));
  const valueIndex = c.valueIndex + K.valueStep * (market - c.valueIndex);
  const money = ledger(blocks, households, valueIndex, c.taxRate);
  const balance = money.tax + money.transfers - money.running;
  const spare = Math.max(0, balance) + tally.fees;
  const parts = splitOf(c.split);
  const funds = spend(blocks, [c.funds[0] + spare * parts[0], c.funds[1] + spare * parts[1], c.funds[2] + spare * parts[2]], t, tally);
  const cut = balance < 0 ? -balance / money.running : 0;
  const year = t + 1;

  const stats: Stats = {
    year, homes, households, shutOut, rent, vacancy: 1 - households / homes, ...money, fees: tally.fees, balance,
    liability: liabilityOf(blocks, year, funds[1]), started: tally.started, cap, dropped: tally.dropped, refused: tally.refused,
    opened: tally.opened, lost: tally.lost, extended: tally.extended, rebuilt: tally.rebuilt, parks: tally.parks,
    served: blocks.filter((b) => b.served).length, worn: blocks.filter((b) => isWorn(b, year)).length,
    houseValue: homeValue(1, 1, K.rent0, K.yield0, false) * valueIndex,
  };
  const next: City = { ...c, year, blocks, rent, valueIndex, funds, cut: Math.max(cut, 0), stats: [...c.stats, stats] };
  if (year % TERM !== 0) return next;

  const mood: Mood = {
    value: valueIndex / c.term.valueIndex - 1, rent: rent / c.term.rent - 1, tax: c.taxRate - c.term.taxRate,
    cut: Math.max(cut, c.cut), eased: c.process === 1 ? 0.5 : 1,
  };
  const result = vote(blocks, c.zoneAtTerm, mood, year, households / homes, shutOut, blame(w, year - TERM, year));
  // Lose, and the new council puts back every block upzoned this term, and the tax rate if it was raised.
  let reverted = 0;
  const taxBack = !result.won && c.taxRate > c.term.taxRate;
  const taxRate = taxBack ? c.term.taxRate : c.taxRate;
  if (!result.won) {
    blocks.map((b, i) => {
      const was = c.zoneAtTerm[i] ?? 0;
      if (b.zone <= was) return b;
      note(b, year, `the new council put the zoning back to "${ZONES[was] ?? ""}"`);
      b.zone = was;
      reverted++;
      return b;
    });
  }
  blocks.map((b) => { b.termLots = 0; return b; });
  return {
    ...next, taxRate, zoneAtTerm: blocks.map((b) => b.zone), term: { rent, valueIndex, taxRate },
    elections: [...c.elections, { ...result, reverted, taxBack }],
  };
}
