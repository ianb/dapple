// The model behind One street, eighty years: twenty lots, 1945 to 2025, one decision a year per lot. No imports, so a
// plain script can run it. Every sum is in 2025 dollars. The three yearly series are real (Robert Shiller's
// housing file); what is assumed is named where it is set and again in about.md.

export const Y0 = 1945;
export const Y1 = 2025;
export const LOTS = 20;
/** The year the rules are set. Before it both streets run under the same loose rules. */
export const RULES_YEAR = 1960;

/** Real US home price index, 1890 = 100, yearly means, 1945 to 2022 (Shiller, Irrational Exuberance, figure 3.1 data). */
const HPI = [
  87.8, 106.5, 109.3, 101.2, 100.0, 105.9, 103.9, 104.0, 114.5, 114.9, 115.6, 114.2, 113.6, 112.2, 111.0, 110.0, 109.3, 109.2, 109.0, 109.3,
  109.1, 107.7, 106.2, 104.8, 105.8, 108.0, 109.3, 110.2, 106.0, 102.6, 102.3, 103.8, 109.1, 116.8, 121.2, 117.1, 112.9, 108.6, 108.4, 108.8,
  111.2, 118.7, 124.8, 128.7, 130.3, 126.0, 119.3, 116.4, 114.7, 114.7, 113.7, 113.0, 113.7, 118.3, 123.8, 130.2, 136.8, 145.4, 155.5, 170.4,
  188.2, 194.8, 185.7, 163.1, 148.2, 142.0, 132.5, 131.4, 141.9, 148.8, 155.4, 161.3, 167.1, 172.5, 175.3, 183.6, 205.2, 218.3,
];
/** Real building cost index, 1979 = 100, 1945 to 2023 (same file). */
const BUILD = [
  50.4, 54.1, 54.7, 54.0, 55.1, 59.9, 59.3, 58.9, 60.8, 62.3, 66.0, 68.8, 69.2, 68.9, 71.0, 71.6, 71.6, 72.6, 73.4, 74.4,
  75.5, 76.7, 77.2, 79.4, 83.3, 83.0, 89.4, 95.7, 100.3, 97.1, 94.1, 96.2, 99.2, 100.6, 100.0, 93.7, 90.5, 89.0, 91.5, 89.1,
  86.3, 85.1, 85.8, 84.3, 81.7, 79.6, 76.7, 77.1, 78.9, 79.9, 77.7, 77.9, 79.4, 78.8, 79.0, 78.7, 76.6, 76.8, 76.3, 80.8,
  82.8, 82.7, 83.2, 83.4, 84.8, 84.6, 86.2, 85.7, 86.1, 86.5, 88.5, 89.7, 90.4, 91.5, 91.5, 91.1, 100.6, 106.2, 100.4,
];
/** Long-term interest rate, percent: the ten-year US Treasury yield each January, 1945 to 2023 (same file). */
const LONG = [
  2.37, 2.19, 2.25, 2.44, 2.31, 2.32, 2.57, 2.68, 2.83, 2.48, 2.61, 2.9, 3.46, 3.09, 4.02, 4.72, 3.84, 4.08, 3.83, 4.17,
  4.19, 4.61, 4.58, 5.53, 6.04, 7.79, 6.24, 5.95, 6.46, 6.99, 7.5, 7.74, 7.21, 7.96, 9.1, 10.8, 12.57, 14.59, 10.46, 11.67,
  11.38, 9.19, 7.08, 8.67, 9.09, 8.21, 8.09, 7.03, 6.6, 5.75, 7.78, 5.65, 6.58, 5.54, 4.72, 6.66, 5.16, 5.04, 4.05, 4.15,
  4.22, 4.42, 4.76, 3.74, 2.52, 3.73, 3.39, 1.97, 1.91, 2.86, 1.88, 2.09, 2.43, 2.58, 2.71, 1.76, 1.08, 1.76, 3.53,
];
/** The price file stops at January 2023, when the index stood at 209.3; the last three years hold that. */
const HPI_LAST = 209.3;
const HPI_2022 = 218.3;

const at = (series: readonly number[], year: number, last: number): number => series[Math.round(year) - Y0] ?? last;
export const priceIndex = (year: number): number => at(HPI, year, HPI_LAST);
export const longRate = (year: number): number => at(LONG, year, 3.53);

// What is assumed. Each is one plain number, so it can be argued with.
/** The national median price of an existing house in 2022, $386,300, in 2025 dollars. */
const HOUSE_2022 = 422_000;
/** A house on this street sells for this multiple of the national figure: a wanted street in a city that keeps growing round it. */
export const streetPremium = (year: number): number => 1.7 + (0.6 * (year - Y0)) / (Y1 - Y0);
/** Building a house: $428,215 for 2,647 square feet in 2024 (the home builders' survey), in 2025 dollars a square foot, moved through time by the cost index. */
const COST_2024 = 166;
/** A builder borrows at the long rate plus this many points. */
const SPREAD = 2;
/** A builder wants this share of the money laid out, over and above costs, or does not start. */
const WANT = 0.1;
/** In a year, the chance that a built lot comes into the hands of someone who would rebuild it; and an empty one. */
const SELLS = 0.025;
const FILLS = 0.3;
/** A parking space with its share of the aisle, in square feet, and the price of one in a parking structure. */
export const SPACE = 330;
export const STRUCTURE_SPACE = 32_500;
export const LOT_AREA = 5000;
/** The lot behind its twenty-foot front yard: what building and parking have to share. */
export const USABLE = 4000;

export const buildCost = (year: number): number => (COST_2024 * at(BUILD, year, 100.4)) / 100.4;
export const borrowRate = (year: number): number => (longRate(year) + SPREAD) / 100;
/** What a standard house sells for on this street. */
export const housePrice = (year: number): number => (streetPremium(year) * HOUSE_2022 * priceIndex(year)) / HPI_2022;
/** What the place is worth for one detached house on one lot, beyond the house itself: the land. */
export const landValue = (year: number): number => Math.max(20_000, housePrice(year) - 1500 * buildCost(year) * 0.75);

export type Kind = "vacant" | "cottage" | "house" | "duplex" | "fourplex" | "shop" | "midrise";

export interface Spec {
  readonly name: string;
  readonly homes: number;
  /** Floor area of the whole building, and of the ground it covers, in square feet. */
  readonly floor: number;
  readonly footprint: number;
  /** The land value the whole building commands, as a multiple of one detached house's. */
  readonly place: number;
  /** Building cost per square foot, as a multiple of a house's. */
  readonly dear: number;
  /** Months from permit to finished. */
  readonly months: number;
  readonly next: readonly Kind[];
}

export const SPECS: Readonly<Record<Kind, Spec>> = {
  vacant: { name: "empty lot", homes: 0, floor: 0, footprint: 0, place: 0.5, dear: 1, months: 0, next: ["cottage"] },
  cottage: { name: "cottage", homes: 1, floor: 1000, footprint: 1000, place: 1, dear: 1, months: 10, next: ["duplex", "house"] },
  house: { name: "large house", homes: 1, floor: 2600, footprint: 1400, place: 1.35, dear: 1, months: 10, next: ["duplex"] },
  duplex: { name: "duplex", homes: 2, floor: 2400, footprint: 1200, place: 1.6, dear: 1, months: 19, next: ["fourplex"] },
  fourplex: { name: "fourplex", homes: 4, floor: 4000, footprint: 2000, place: 2.8, dear: 1.05, months: 19, next: ["shop"] },
  shop: { name: "shop with six flats", homes: 6, floor: 7600, footprint: 2600, place: 4.6, dear: 1.2, months: 17, next: ["midrise"] },
  midrise: { name: "five-floor block", homes: 16, floor: 15000, footprint: 3000, place: 8, dear: 1.5, months: 22, next: [] },
};

export interface Rules {
  /** The next building up the ladder may be built without a hearing. Off: detached houses only. */
  readonly stepUp: boolean;
  /** Two parking spaces on the lot for every home. */
  readonly parking: boolean;
  /** 5,000 square feet of lot for every home. */
  readonly lotMin: boolean;
  /** Months to get a permit. */
  readonly wait: number;
}
export const FROZEN: Rules = { stepUp: false, parking: true, lotMin: true, wait: 3 };
export const LOOSE: Rules = { stepUp: true, parking: false, lotMin: false, wait: 3 };

/** A building as it stands from a moment on. */
export interface Stage { readonly from: number; readonly kind: Kind; readonly built: number }
export interface Project {
  /** When the lot changed hands and the permit was filed, when the permit came, when the building was done. */
  readonly filed: number; readonly permit: number; readonly done: number;
  readonly from: Kind; readonly to: Kind;
}
export interface Lot {
  readonly stages: readonly Stage[];
  readonly projects: readonly Project[];
  readonly renewed: readonly number[];
  /** This lot's land against the street's: the corners are worth a little more. */
  readonly worth: number;
}
export interface Street { readonly lots: readonly Lot[] }

/** A fraction in [0, 1) fixed by the seed and three whole numbers. */
export function chance(seed: number, a: number, b: number, c: number): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function stageAt(lot: Lot, year: number): Stage {
  return lot.stages.findLast((s) => s.from <= year) ?? { from: Y0, kind: "vacant", built: Y0 };
}
export function projectAt(lot: Lot, year: number): Project | undefined {
  return lot.projects.find((p) => p.filed <= year && year < p.done);
}

/** How much of a building's cost is still standing: it wears 1.5% a year, down to a quarter; a renovation brings it back to 85%. */
export function condition(lot: Lot, year: number): number {
  const stage = stageAt(lot, year);
  const fixed = lot.renewed.findLast((r) => r <= year && r >= stage.built);
  const worn = fixed === undefined ? 1 - 0.015 * (year - stage.built) : 0.85 - 0.015 * (year - fixed);
  return Math.max(0.25, Math.min(1, worn));
}

export interface Sum {
  readonly to: Kind;
  /** What the finished building sells for; what it costs to build; what the lot costs as it stands. */
  readonly sale: number; readonly build: number; readonly buy: number;
  /** Parking the rules ask for: spaces, the ground left over (negative: it does not fit), spaces forced into a structure, their cost. */
  readonly spaces: number; readonly spare: number; readonly stacked: number; readonly parking: number;
  readonly months: number; readonly rate: number; readonly interest: number;
  /** What is left, and what the builder wants left. */
  readonly left: number; readonly want: number;
  readonly pencils: boolean;
  /** Rules that forbid it outright. */
  readonly barred: readonly string[];
}

/** The sum a builder does for turning a lot into the building `to`, at a year's prices, under the rules. `asOf` is the moment whose building stands on the lot, when that is not the start of the year. */
export function sumFor(lot: Lot, year: number, to: Kind, rules: Rules, asOf: number = year): Sum {
  const stage = stageAt(lot, asOf);
  const [old, spec] = [SPECS[stage.kind], SPECS[to]];
  const land = landValue(year) * lot.worth;
  const cost = buildCost(year);
  const build = spec.floor * cost * spec.dear;
  const sale = spec.place * land + build;
  const buy = old.place * land + old.floor * cost * old.dear * condition(lot, asOf);
  const spaces = rules.parking ? 2 * spec.homes : 0;
  const spare = USABLE - spec.footprint - spaces * SPACE;
  const stacked = spare < 0 ? Math.min(spaces, Math.ceil(-spare / SPACE)) : 0;
  const parking = stacked * STRUCTURE_SPACE;
  const months = rules.wait + spec.months;
  const rate = borrowRate(year);
  const interest = rate * (months / 12) * (buy + build / 2);
  const left = sale - build - buy - parking - interest;
  const want = WANT * (buy + build + parking);
  const detached = spec.homes <= 1;
  const barred = [
    !rules.stepUp && !detached ? "detached houses only" : "",
    rules.lotMin && spec.homes > 1 ? `${(spec.homes * LOT_AREA).toLocaleString("en-US")} sq ft of lot needed` : "",
  ].filter((b) => b !== "");
  return { to, sale, build, buy, spaces, spare, stacked, parking, months, rate, interest, left, want, pencils: left >= want, barred };
}

/** The rules a street is under in a year. */
export const rulesIn = (year: number, rules: Rules): Rules => (year < RULES_YEAR ? LOOSE : rules);

/** Whether the lot comes to a builder this year: the one thing in the model that is luck. */
export function comesUp(seed: number, index: number, year: number, kind: Kind): boolean {
  return chance(seed, index, year, 1) < (kind === "vacant" ? FILLS : SELLS);
}

function start(seed: number, index: number): Lot {
  // The corner had its shop from the start, with flats over it.
  if (index === LOTS - 1) return { stages: [{ from: Y0, kind: "shop", built: 1927 }], projects: [], renewed: [], worth: 1.25 };
  const empty = chance(seed, index, 0, 7) < 0.3;
  const built = 1922 + Math.floor(chance(seed, index, 0, 8) * 18);
  const corner = index === LOTS - 1 ? 0.25 : index === LOTS - 2 ? 0.15 : index === 0 ? 0.12 : 0;
  return {
    stages: [{ from: Y0, kind: empty ? "vacant" : "cottage", built: empty ? Y0 : built }],
    projects: [], renewed: [],
    worth: 0.92 + 0.16 * chance(seed, index, 0, 9) + corner,
  };
}

function yearOf(seed: number, index: number, lot: Lot, year: number, rules: Rules): Lot {
  const last = lot.projects.at(-1);
  if (last !== undefined && last.done > year) return lot;
  const stage = stageAt(lot, year);
  const now = rulesIn(year, rules);
  const best = SPECS[stage.kind].next
    .map((to) => sumFor(lot, year, to, now))
    .filter((s) => s.pencils && s.barred.length === 0)
    .toSorted((a, b) => (b.left - b.want) - (a.left - a.want))[0];
  if (best !== undefined && comesUp(seed, index, year, stage.kind)) {
    const filed = year + 0.9 * chance(seed, index, year, 2);
    const permit = filed + now.wait / 12;
    const done = permit + SPECS[best.to].months / 12;
    if (done > Y1) return lot;
    return {
      ...lot,
      projects: [...lot.projects, { filed, permit, done, from: stage.kind, to: best.to }],
      stages: [...lot.stages, { from: permit, kind: "vacant", built: stage.built }, { from: done, kind: best.to, built: Math.floor(done) }],
    };
  }
  // A worn building that nobody is replacing gets its new roof and kitchen sooner or later.
  if (stage.kind !== "vacant" && condition(lot, year) < 0.5 && chance(seed, index, year, 3) < 0.12) {
    return { ...lot, renewed: [...lot.renewed, year] };
  }
  return lot;
}

/** The whole eighty years of one street. The same seed and rules give the same street. */
export function simulate(seed: number, rules: Rules): Street {
  let lots: Lot[] = Array.from({ length: LOTS }, (_, i) => start(seed, i));
  for (let year = Y0; year < Y1; year++) {
    const y = year;
    lots = lots.map((lot, i) => yearOf(seed, i, lot, y, rules));
  }
  return { lots };
}

export const homesAt = (street: Street, year: number): number =>
  street.lots.reduce((n, lot) => n + SPECS[stageAt(lot, year).kind].homes, 0);

/** What one home in the lot's building would sell for. */
export function homePrice(lot: Lot, year: number): number {
  const spec = SPECS[stageAt(lot, year).kind];
  if (spec.homes === 0) return Infinity;
  // A shop's own share of the place is left out of its flats.
  const place = stageAt(lot, year).kind === "shop" ? 3.6 : spec.place;
  const floor = stageAt(lot, year).kind === "shop" ? 5100 : spec.floor;
  return (place * landValue(year) * lot.worth + floor * buildCost(year) * spec.dear * condition(lot, year)) / spec.homes;
}
export const cheapest = (street: Street, year: number): number =>
  Math.min(...street.lots.map((lot) => homePrice(lot, Math.floor(year))));

// The street's own bills. Both are per 1,000 feet of street, whoever lives on it.
export const STREET_FEET = 1000;
export interface Works { readonly name: string; readonly laid: number; readonly life: number; readonly cost: number }
/** A cast-iron water main laid in 1920 with a hundred years in it; replacing one runs about $1.5 million a mile. */
export const MAIN: Works = { name: "water main", laid: 1920, life: 100, cost: 284_000 };
/** The asphalt, two lanes, last laid in 1938: milled and laid again every twenty years at $320,000 a lane-mile in 2016. */
export const PAVING: Works = { name: "paving", laid: 1938, life: 20, cost: 158_000 };
/** The year the work was last done, as of a year, and the year it is next due. */
export function worksAt(w: Works, year: number): { readonly last: number; readonly due: number } {
  const done = Math.max(0, Math.floor((year - w.laid) / w.life));
  return { last: w.laid + done * w.life, due: w.laid + (done + 1) * w.life };
}

/** Median family income, United States, 2025 dollars, 1947 to 2025 (Census table F-7). 1945 and 1946 take 1947's. */
const INCOME = [
  35870, 35870, 35870, 34730, 34270, 36160, 37450, 38620, 41880, 40690, 43380, 46170, 46460, 46380, 48890, 49960, 50480, 51920, 53690, 55900, 58090, 61180, 62450, 65360, 68520, 68340, 68320, 71450, 73000, 71160, 69850, 72050, 72430, 74700, 75760, 73230, 71190, 70260, 70730, 73010, 74080, 77410, 78720, 78910, 80340, 79170, 77660, 77070, 76000, 78040, 79840, 81020, 83570, 86460, 88500, 88880, 88080, 87450, 87330, 87430, 88320, 89210, 91370, 88370, 86660, 85700, 84140, 84260, 87570, 87880, 93310, 95120, 97880, 99110, 106800, 103700, 104200, 101300, 106000, 107900, 110500
];
export const familyIncome = (year: number): number => at(INCOME, year, 110500);
