// The Daisyworld model of Watson & Lovelock (1983), Tellus 35B, 284-289: equations (1) to (5) and the linear form (7)
// of the local temperature, which is the form the paper's own figures were made with (q' = 20). No drawing here.

/** Stefan's constant, W m^-2 K^-4. */
export const SIGMA = 5.67e-8;
/** The paper's flux constant S: 9.17e5 erg cm^-2 s^-1, which is 917 W m^-2. */
export const FLUX = 917;
/** Albedo (the share of sunlight a surface reflects) of bare ground. */
export const GROUND = 0.5;
/** The temperature daisies grow best at, in degrees C, and the curvature of the growth parabola (zero at 5 and 40). */
export const BEST = 22.5;
export const CURVE = 0.003265;
/** The share of the planet each colour is reseeded to when it has died out (the paper's 0.01). */
export const SEED = 0.01;

/** What can be changed about the world. The paper's values: death 0.3, share 20, contrast 0.25, both colours. */
export interface World {
  /** Death rate, per unit of time: the paper's gamma. */
  readonly death: number;
  /** The paper's q': degrees a patch is warmer than the planet for each unit its albedo is lower. */
  readonly share: number;
  /** How far each daisy's albedo is from the ground's 0.5: black is 0.5 - contrast, white 0.5 + contrast. */
  readonly contrast: number;
  readonly black: boolean;
  readonly white: boolean;
}

/** Shares of the planet's surface under each colour of daisy. */
export interface Cover { readonly black: number; readonly white: number }

export const PAPER_WORLD: World = { death: 0.3, share: 20, contrast: 0.25, black: true, white: true };

/** Eq. (5): the planet's albedo is the area-weighted mean of its three surfaces. */
export const albedo = (w: World, c: Cover): number => GROUND + w.contrast * (c.white - c.black);

/** Eq. (4): the temperature, in degrees C, at which a planet of this albedo radiates what it absorbs. */
export const planetTemp = (sun: number, a: number): number => ((FLUX * sun * (1 - a)) / SIGMA) ** 0.25 - 273;

/** Eq. (3): growth rate per unit time at a local temperature; zero outside 5 to 40 degrees C. */
export const growth = (t: number): number => Math.max(0, 1 - CURVE * (BEST - t) ** 2);

export interface Temps { readonly planet: number; readonly black: number; readonly white: number }

/** Eq. (7): each patch is warmer or cooler than the planet in proportion to how its albedo differs from the mean. */
export function temps(w: World, sun: number, c: Cover): Temps {
  const a = albedo(w, c);
  const planet = planetTemp(sun, a);
  return { planet, black: planet + w.share * (a - (GROUND - w.contrast)), white: planet + w.share * (a - (GROUND + w.contrast)) };
}

/** Eq. (1) and (2): the rate of change of each cover, per unit of cover. All ground is fertile (p = 1). */
function rates(w: World, sun: number, c: Cover): Cover {
  const t = temps(w, sun, c);
  const bare = 1 - c.black - c.white;
  return { black: bare * growth(t.black) - w.death, white: bare * growth(t.white) - w.death };
}

/** Below this a cover counts as none. */
const GONE = 1e-6;

/**
 * The paper puts a colour that has died out back at 0.01 before each run to steady state, and lets it die again
 * if it cannot grow. Here time is continuous, so a colour below its seed is put back at 0.01 whenever it could
 * grow from there, and otherwise left to dwindle. A colour that is removed is gone.
 */
export function seeded(w: World, sun: number, c: Cover): Cover {
  const r = rates(w, sun, c);
  const one = (on: boolean, cover: number, rate: number): number => (!on ? 0 : cover < SEED && rate > 0 ? SEED : cover < GONE ? 0 : cover);
  return { black: one(w.black, c.black, r.black), white: one(w.white, c.white, r.white) };
}

/** One step of time by the midpoint rule, reseeding after it. */
export function step(w: World, sun: number, c: Cover, dt: number): Cover {
  const k1 = rates(w, sun, c);
  const half = { black: c.black * (1 + (k1.black * dt) / 2), white: c.white * (1 + (k1.white * dt) / 2) };
  const k2 = rates(w, sun, half);
  return seeded(w, sun, { black: c.black + half.black * k2.black * dt, white: c.white + half.white * k2.white * dt });
}

/** Run forward at a fixed sun until nothing changes: the steady state reached from this start. */
export function settle(w: World, sun: number, start: Cover): Cover {
  let c = seeded(w, sun, start);
  for (let i = 0; i < 40000; i++) {
    const next = step(w, sun, c, 0.25);
    const moved = Math.abs(next.black - c.black) + Math.abs(next.white - c.white);
    c = next;
    if (moved < 1e-11) break;
  }
  return c;
}

export interface Point { readonly sun: number; readonly planet: number; readonly black: number; readonly white: number }

/** The paper's procedure for its Fig. 1: move the sun in small steps, settling at each from the state before. */
export function sweep(w: World, from: number, to: number, count: number): Point[] {
  const out: Point[] = [];
  let c: Cover = { black: 0, white: 0 };
  for (let i = 0; i <= count; i++) {
    const sun = from + ((to - from) * i) / count;
    c = settle(w, sun, c);
    out.push({ sun, planet: temps(w, sun, c).planet, black: c.black, white: c.white });
  }
  return out;
}
