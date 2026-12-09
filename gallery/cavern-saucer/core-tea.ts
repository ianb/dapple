// The rules of a run, shared by the sketch and the autopilot: flight, the
// hull, impacts, recovery, and scooping glowing plants. No randomness and no
// drawing; the sketch adds sparks, sound and pictures on top of the events.
import { CW, DT, HEAL, clamp, flightStep, glowsIn, safeY, scoops, sputtering, type Flight, type GlowKind } from "./terrain-tea.js";

export const FULL = 100;
/** After a hard hit, or when pushed this deep into rock, the saucer is knocked toward the middle of the passage. */
const DEEP = 12;
/** Seconds of recovery: no control, steered toward the middle, and no damage. */
const RECOVER_S = 0.45;
/** Seconds after any impact when further contact slides instead of hurting (a hard hit: longer). */
const SHIELD_S = 0.3;
const SHIELD_HARD_S = 1.0;

export interface Core extends Flight {
  /** Hull, 0..100. */
  readonly hull: number;
  /** Glowing plants scooped, by id (only the recent ones are kept). */
  readonly got: readonly number[];
  readonly recover: number;
  readonly shield: number;
}

export type CoreEvent =
  | { readonly kind: "graze"; readonly at: readonly [number, number] }
  | { readonly kind: "impact"; readonly at: readonly [number, number]; readonly damage: number; readonly hard: boolean }
  | { readonly kind: "wreck"; readonly at: readonly [number, number] }
  | { readonly kind: "scoop"; readonly id: number; readonly glow: GlowKind; readonly at: readonly [number, number]; readonly heal: number }
  | { readonly kind: "sputter" };

/** Missing hull as wear, 0..3: it sets how wonky the saucer flies. */
export const wearOf = (hull: number): number => ((FULL - hull) / FULL) * 3;
/** Missing hull as a damage picture level, 0..3. */
export const levelOf = (hull: number): number => (hull >= 75 ? 0 : hull >= 50 ? 1 : hull >= 25 ? 2 : 3);

export function freshCore(x: number, y: number): Core {
  return { x, y, vy: 0, pt: 0, drag: 0, grazeT: 9, bonus: 0, thr: 0, hull: FULL, got: [], recover: 0, shield: 0 };
}

export function coreStep(c: Core, hold: boolean, seed: number): { c: Core; evs: CoreEvent[] } {
  const evs: CoreEvent[] = [];
  const wear = wearOf(c.hull);
  const control = c.recover <= 0 && hold;
  const { f, ev } = flightStep(c, control, seed, wear, c.shield > 0);
  let n: Core = { ...c, ...f, recover: Math.max(0, c.recover - DT), shield: Math.max(0, c.shield - DT) };
  // while recovering, the saucer is steered back toward the middle of the passage
  if (c.recover > 0) n = { ...n, vy: clamp((safeY(n.x, seed) - n.y) * 4, -260, 260) };
  if (control && sputtering(c.pt, seed, wear) && !sputtering(c.pt - DT, seed, wear)) evs.push({ kind: "sputter" });
  if (ev.kind === "graze") evs.push({ kind: "graze", at: ev.at });
  if (ev.kind === "impact") {
    const hull = Math.max(0, n.hull - ev.damage);
    if (hull <= 0) {
      evs.push({ kind: "wreck", at: ev.at });
      return { c: { ...n, hull: 0 }, evs };
    }
    const knock = ev.hard || ev.pen > DEEP;
    evs.push({ kind: "impact", at: ev.at, damage: ev.damage, hard: ev.hard });
    n = { ...n, hull, recover: knock ? RECOVER_S : 0, shield: knock ? SHIELD_HARD_S : SHIELD_S };
  }
  // scoop the glow in reach
  const i0 = Math.floor((n.x - 140) / CW), i1 = Math.floor((n.x + 140) / CW);
  for (let i = i0; i <= i1; i++) {
    for (const g of glowsIn(i, seed)) {
      if (n.got.includes(g.id) || !scoops(n.x, n.y, control, g)) continue;
      const heal = Math.min(HEAL[g.kind], FULL - n.hull);
      evs.push({ kind: "scoop", id: g.id, glow: g.kind, at: [g.x, g.y], heal });
      n = { ...n, hull: n.hull + heal, got: [...n.got.filter((id) => id >= (i0 - 8) * 4), g.id] };
    }
  }
  return { c: n, evs };
}
