// The health and river rules for "What the trail counted", kept apart from the drawing so a script can check them
// against hand calculation. Each constant says whether the 1985 manual prints it (Appendix B, "Summary of the
// underlying model") or whether it is this figure's assumption. No imports: the dice come in as a function.

/** PRINTED: "General health is a numeric value from 0 to 140, where 0 is ideal health and 140 is the threshold of death". */
export const DEATH = 140;
/** PRINTED: "Each day, the general health value (or illness value) is decremented by 10%". */
export const KEPT = 0.9;
/** PRINTED: the odds of someone falling ill "ranges from 0% to 40%, depending upon the general health of the party". */
export const MOST_CHANCE = 0.4;
/** PRINTED: "Ten days are required to recover from illness". (Injuries, thirty days, are left out.) */
export const SICK_DAYS = 10;
/** PRINTED: 0-34 good, 35-69 fair, 70-104 poor, 105-139 very poor. */
export const BANDS = [[0, "good"], [35, "fair"], [70, "poor"], [105, "very poor"]] as const;
/** PRINTED: fording is "low risk when river is below 3 feet; wagon swamps past 3 feet"; "between 2.5 and 3 feet, goods get wet". */
export const WET = 2.5;
export const SWAMP = 3;

/** ASSUMED: the game's party is five people; the manual's model summary does not give the number. */
export const PARTY = 5;
/** ASSUMED sizes. The manual lists what is added each day (pace or resting, rations, weather, illnesses) but no amounts. */
export const PACE_COST = [0, 2, 4, 6] as const;
export const PACES = ["rest", "steady", "strenuous", "grueling"] as const;
export const RATION_COST = [0, 2, 4] as const;
export const RATIONS = ["filling", "meager", "bare bones"] as const;
export const SICK_COST = 1;
/** ASSUMED: where the number starts. The manual does not say. */
export const START = 0;
/** ASSUMED river: a low-water depth in feet, the share of ground water left after a day, and feet of river per inch of it. */
export const RIVER_LOW = 2;
export const WATER_KEPT = 0.75;
export const FEET_PER_INCH = 0.8;
export const WATER_START = 0.4;

export const DAYS = 60;

export type Sky = "fair" | "hot" | "very hot" | "rain";
/** ASSUMED: what a day's weather adds. */
export const SKY_COST: Readonly<Record<Sky, number>> = { fair: 0, hot: 1, "very hot": 2, rain: 1 };

export interface Weather { readonly sky: Sky; readonly inches: number }
export interface Day {
  /** The number that morning, and what the day's tenth took off it. */
  readonly before: number; readonly recovered: number;
  readonly pace: number; readonly rations: number; readonly weather: number; readonly sick: number;
  /** The number that evening. */
  readonly health: number;
  readonly chance: number;
  readonly event: "none" | "ill" | "death" | "lost";
  readonly alive: number; readonly ill: number;
  /** True once nobody is left: later days are empty. */
  readonly over: boolean;
}

/** A 0..1 draw for a day; `k` tells the day's separate draws apart. */
export type Roll = (day: number, k: number) => number;

/** ASSUMED: the chance rises in a straight line from 0 at a number of 0 to 40% at 140. */
export const chanceAt = (health: number): number => MOST_CHANCE * Math.min(1, Math.max(0, health) / DEATH);

export const bandOf = (health: number): string => (health >= DEATH ? "dead" : BANDS.findLast(([from]) => health >= from)?.[1] ?? "good");

/** INVENTED weather: the game drew from climate tables its manual names but does not print. */
export function makeWeather(roll: Roll): Weather[] {
  return Array.from({ length: DAYS }, (_, day): Weather => {
    const heat = roll(day, 1);
    if (roll(day, 0) < 0.18) return { sky: "rain", inches: 0.2 + 1.4 * roll(day, 2) ** 2 };
    return { sky: heat < 0.55 ? "fair" : heat < 0.87 ? "hot" : "very hot", inches: 0 };
  });
}

/** Depth in feet each evening. Each day a quarter of the ground water goes, so recent rain counts for more. */
export function riverDepths(weather: readonly Weather[]): number[] {
  let water = WATER_START;
  return weather.map((w) => {
    water = water * WATER_KEPT + w.inches;
    return RIVER_LOW + FEET_PER_INCH * water;
  });
}

const EMPTY: Day = { before: 0, recovered: 0, pace: 0, rations: 0, weather: 0, sick: 0, health: DEATH, chance: 0, event: "none", alive: 0, ill: 0, over: true };

/** What the traveller chose for each day, and the weather each day brought. */
export interface Plan { readonly pace: readonly number[]; readonly rations: readonly number[]; readonly weather: readonly Weather[] }

/** One run of the printed rule: lose a tenth, add today's costs, then roll for illness at the chance the new number gives. */
export function runTrail(plan: Plan, roll: Roll): Day[] {
  const { weather } = plan;
  let health = START;
  /** Days of illness left for each living person. */
  let party: number[] = Array.from({ length: PARTY }, () => 0);
  return Array.from({ length: DAYS }, (_, day): Day => {
    if (party.length === 0) return EMPTY;
    const before = health;
    const recovered = before * (1 - KEPT);
    const costs = {
      pace: PACE_COST[plan.pace[day] ?? 1] ?? 0,
      rations: RATION_COST[plan.rations[day] ?? 0] ?? 0,
      weather: SKY_COST[weather[day]?.sky ?? "fair"],
      sick: SICK_COST * party.filter((left) => left > 0).length,
    };
    health = before - recovered + costs.pace + costs.rations + costs.weather + costs.sick;
    const chance = chanceAt(health);
    let event: Day["event"] = "none";
    if (health >= DEATH) {
      // PRINTED: at 140 or more the "remaining party members all die within a few days". ASSUMED: that day.
      party = [];
      event = "lost";
    } else if (roll(day, 0) < chance) {
      // PRINTED: the person is chosen at random; "If the person is already sick or injured, then that person dies."
      const who = Math.min(party.length - 1, Math.floor(roll(day, 1) * party.length));
      if ((party[who] ?? 0) > 0) { party = party.filter((_left, i) => i !== who); event = "death"; }
      else { party = party.map((left, i) => (i === who ? SICK_DAYS + 1 : left)); event = "ill"; }
    }
    party = party.map((left) => Math.max(0, left - 1));
    return { before, recovered, ...costs, health, chance, event, alive: party.length, ill: party.filter((left) => left > 0).length, over: false };
  });
}

/** How many of `runs` throws of the dice end with 0, 1, … 5 people alive. */
export function spread(plan: Plan, dice: { readonly rolls: (run: number) => Roll; readonly runs: number }): number[] {
  const counts = Array.from({ length: PARTY + 1 }, () => 0);
  for (let run = 0; run < dice.runs; run++) {
    const alive = runTrail(plan, dice.rolls(run)).at(-1)?.alive ?? 0;
    counts[alive] = (counts[alive] ?? 0) + 1;
  }
  return counts;
}

/** How much of the number on `day` was added `ago` or more days earlier: each day's cost fades by a tenth a day. */
export function leftOver(days: readonly Day[], when: { readonly day: number; readonly ago: number }): number {
  const { day, ago } = when;
  let sum = START * KEPT ** (day + 1);
  for (let s = 0; s <= day - ago; s++) {
    const d = days[s];
    if (d !== undefined) sum += (d.pace + d.rations + d.weather + d.sick) * KEPT ** (day - s);
  }
  return sum;
}
