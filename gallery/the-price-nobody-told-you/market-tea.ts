// The market rules for "The price nobody told you", kept apart from the drawing so a script can check them against
// the closed forms. Money is in whole cents. No imports: the dice come in as a function.
//
// What comes from where. The 1980s manual this figure answers (MECC, The Market Place) prints no demand formula
// for its first program: it says only that a hidden "best price" is set and that a high price sells few and a low
// price sells many. So every number here is THIS FIGURE'S ASSUMPTION, chosen to be the plainest model that has the
// manual's four ideas in it: a crowd of people who each have a most-they-would-pay, spread evenly, which gives the
// textbook straight-line demand curve.

/** ASSUMED: people who walk past in a day with no signs out. */
export const CROWD = 60;
/** ASSUMED: each passer-by's most-they-would-pay is drawn evenly from 0 up to this many cents. */
export const TOP = 240;
/** ASSUMED: what a bag costs the stall, from the second stall on. Bought as sold, so none is wasted. */
export const COST = 80;
/** ASSUMED: a sign costs this much for a day. */
export const SIGN_COST = 150;
/** ASSUMED: people passing with 0 to 4 signs out. Each sign adds half what the one before added: 16, 8, 4, 2. */
export const CROWDS = [60, 76, 84, 88, 90] as const;
/** ASSUMED: how far a passer-by leans to one stall, in cents, drawn evenly from minus this to plus this. */
export const LEAN = 30;
/** ASSUMED: the rival opens this far under the learner's price of the day before, and never under COST. */
export const UNDERCUT = 10;
/** ASSUMED: the rival's price on the first day, before it has seen any price. */
export const RIVAL_OPENS = 150;

/** The four stalls: price only; a cost; signs; a rival. */
export const STALLS = 4;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** What a bag costs at a stall: nothing at the first. */
export const costAt = (stall: number): number => (stall === 0 ? 0 : COST);

/** The share of passers-by who would pay a price: the demand curve, as a fraction of the crowd. */
export const willing = (price: number): number => clamp01(1 - price / TOP);

/** The share of passers-by who try this stall first when it is `gap` cents dearer than the rival. */
export const leaning = (gap: number): number => clamp01((LEAN - gap) / (2 * LEAN));

/** How many pass with this many signs out. */
export const crowdWith = (signs: number): number => CROWDS[Math.min(CROWDS.length - 1, Math.max(0, signs))] ?? CROWD;

/** The rival's rule. `yesterday` is the learner's last price, or -1 before the first day. */
export const rivalPrice = (yesterday: number): number => (yesterday < 0 ? RIVAL_OPENS : Math.max(COST, yesterday - UNDERCUT));

export interface Terms {
  readonly stall: number;
  readonly price: number;
  /** Signs out; counted only at the third stall. */
  readonly signs: number;
  /** The rival's price; counted only at the fourth stall. */
  readonly rival: number;
}

/**
 * The chance one passer-by buys here. With a rival, a passer-by tries the stall they lean to (after the price gap)
 * and, if that price is more than they would pay, tries the other.
 */
export function buyChance(t: Terms): number {
  if (t.stall !== 3) return willing(t.price);
  const first = leaning(t.price - t.rival);
  return first * willing(t.price) + (1 - first) * Math.max(0, willing(t.price) - willing(t.rival));
}

/** The chance one passer-by buys from the rival instead. */
export function rivalChance(t: Terms): number {
  if (t.stall !== 3) return 0;
  const first = leaning(t.price - t.rival);
  return (1 - first) * willing(t.rival) + first * Math.max(0, willing(t.rival) - willing(t.price));
}

const signsAt = (t: Terms): number => (t.stall === 2 ? t.signs : 0);

/** Bags sold on an average day. */
export const expectedSales = (t: Terms): number => crowdWith(signsAt(t)) * buyChance(t);

/** Profit on an average day, in cents. */
export const expectedProfit = (t: Terms): number => (t.price - costAt(t.stall)) * expectedSales(t) - signsAt(t) * SIGN_COST;

/** A day's profit in cents from what was sold. */
export const profitOf = (t: Terms, sold: number): number => (t.price - costAt(t.stall)) * sold - signsAt(t) * SIGN_COST;

/** The same terms with the rival where it settles if the price is held day after day. */
export const settled = (t: Terms): Terms => ({ ...t, rival: rivalPrice(t.price) });

export interface Best { readonly price: number; readonly signs: number; readonly profit: number }

/**
 * The best price by calculus. Profit per passer-by is (p - c)(1 - p/TOP), whose slope is zero at p = (TOP + c) / 2.
 * Signs multiply the crowd and the settled rival takes a fixed share, so neither moves that price; the best number
 * of signs is found by trying all five.
 */
export function best(stall: number): Best {
  const price = (TOP + costAt(stall)) / 2;
  const options = CROWDS.map((_, signs): Best => {
    const t = settled({ stall, price, signs, rival: 0 });
    return { price, signs: signsAt(t), profit: expectedProfit(t) };
  });
  return options.reduce((a, b) => (b.profit > a.profit ? b : a));
}

export interface DayOut {
  readonly sold: number;
  readonly theirs: number;
  /** One entry per passer-by, in walking order: 0 walked past, 1 bought here, 2 bought from the rival. */
  readonly crowd: readonly number[];
}

/** One day: a fresh crowd, each person with a private most-they-would-pay (and, with a rival, a lean). */
export function runDay(t: Terms, random: () => number): DayOut {
  const crowd: number[] = [];
  let [sold, theirs] = [0, 0];
  for (let i = 0; i < crowdWith(signsAt(t)); i++) {
    const most = random() * TOP;
    let choice = most >= t.price ? 1 : 0;
    if (t.stall === 3) {
      const lean = (random() * 2 - 1) * LEAN;
      const [first, second, firstPrice, secondPrice] = lean >= t.price - t.rival ? [1, 2, t.price, t.rival] : [2, 1, t.rival, t.price];
      choice = most >= firstPrice ? first : most >= secondPrice ? second : 0;
    }
    if (choice === 1) sold++;
    if (choice === 2) theirs++;
    crowd.push(choice);
  }
  return { sold, theirs, crowd };
}

export interface Line { readonly at0: number; readonly slope: number; readonly points: number; readonly prices: number }

/** The straight line closest to the points by least squares: sold = at0 + slope x price. Needs three different prices. */
export function fitLine(points: readonly (readonly [number, number])[]): Line | undefined {
  const prices = new Set(points.map(([x]) => x)).size;
  if (prices < 3) return undefined;
  const n = points.length;
  const mx = points.reduce((s, [x]) => s + x, 0) / n;
  const my = points.reduce((s, [, y]) => s + y, 0) / n;
  const sxx = points.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  const sxy = points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
  const slope = sxy / sxx;
  return { at0: my - slope * mx, slope, points: n, prices };
}

/** Where profit drawn from a fitted line peaks: the top of (p - c)(at0 + slope p). Undefined unless the line slopes down. */
export const peakOf = (line: Line, cost: number): number | undefined => (line.slope < 0 ? (cost * line.slope - line.at0) / (2 * line.slope) : undefined);
