// The four worlds: one dot, one course, four answers to "what will it obey?". Everything here is pure, so the figure
// and a script outside it can play the same runs. Velocities are kept in kick units: one kick is one unit.
import type { Vec2 } from "@ianb/dapple";

export type World = "point" | "velocity" | "newton" | "friction";
export type Dir = "up" | "down" | "left" | "right";

export const UNIT: Record<Dir, Vec2> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

/** Pixels a tick that one kick's worth of speed covers. */
export const KICK = 1.5;
/** Pixels one press moves the dot in the first world. */
export const HOP = 50;
/** With friction, the share of its speed the dot keeps each tick. One kick then carries it KICK / (1 - DRAG) = 100 px. */
export const DRAG = 0.985;
/** With friction, the speed (in kicks) under which the dot is taken to have stopped. */
const STILL = 0.04;
/** Ticks between wake dots. */
export const WAKE = 12;
/** Ticks in two seconds: how long the dot must be left alone to show what it does when left alone. */
export const ALONE = 120;

export const ARENA = { x: 24, y: 96, w: 580, h: 400 };
/** The wall that makes the corner: the course runs along under it and then up beside it. */
export const BLOCK = { x: 24, y: 96, w: 380, h: 300 };
export const START: Vec2 = [104, 446];
export const TARGET: Vec2 = [504, 146];
export const TARGET_R = 36;
export const DOT_R = 8;

export interface KickRec {
  /** Run ticks when the kick landed. */
  readonly t: number;
  readonly dir: Dir;
  readonly before: Vec2;
  readonly after: Vec2;
  readonly at: Vec2;
}
/** A wake dot: where the dot was, and how it was moving, at one of the equal time steps. */
export interface Mark { readonly t: number; readonly p: Vec2; readonly v: Vec2 }

export interface Run {
  readonly world: World;
  readonly pos: Vec2;
  readonly vel: Vec2;
  /** Ticks since the first kick. */
  readonly ticks: number;
  readonly end: "live" | "crash";
  readonly kicks: readonly KickRec[];
  readonly wake: readonly Mark[];
  /** Presses that a wall refused (first world) or that stopped the dot (second world). */
  readonly presses: number;
  /** Run ticks when it first came to rest in the target; -1 until then. */
  readonly arrived: number;
}

export function fresh(world: World, at: Vec2 = START): Run {
  return { world, pos: at, vel: [0, 0], ticks: 0, end: "live", kicks: [], wake: [{ t: 0, p: at, v: [0, 0] }], presses: 0, arrived: -1 };
}

/** Whether the dot fits at a point: inside the arena and clear of the block. */
export function free(p: Vec2): boolean {
  const [x, y] = p;
  if (x < ARENA.x + DOT_R || x > ARENA.x + ARENA.w - DOT_R || y < ARENA.y + DOT_R || y > ARENA.y + ARENA.h - DOT_R) return false;
  return !(x < BLOCK.x + BLOCK.w + DOT_R && y < BLOCK.y + BLOCK.h + DOT_R);
}

export const speed = (v: Vec2): number => Math.hypot(v[0], v[1]);
export const resting = (run: Run): boolean => speed(run.vel) === 0;
export const inTarget = (p: Vec2): boolean => Math.hypot(p[0] - TARGET[0], p[1] - TARGET[1]) <= TARGET_R - DOT_R;

function settle(run: Run): Run {
  if (run.arrived >= 0 || run.kicks.length === 0 || !resting(run) || !inTarget(run.pos)) return run;
  return { ...run, arrived: run.ticks };
}

/** One press of a direction: what it does is the whole difference between the worlds. */
export function kick(run: Run, dir: Dir): Run {
  if (run.end !== "live") return run;
  const [ux, uy] = UNIT[dir];
  const record = (after: Vec2, at: Vec2): KickRec => ({ t: run.ticks, dir, before: run.vel, after, at });
  switch (run.world) {
    case "point": {
      const to: Vec2 = [run.pos[0] + ux * HOP, run.pos[1] + uy * HOP];
      if (!free(to)) return { ...run, presses: run.presses + 1 };
      const kicks = [...run.kicks, record([0, 0], to)];
      const mark: Mark = { t: kicks.length, p: to, v: [0, 0] };
      return settle({ ...run, pos: to, kicks, wake: [...run.wake, mark].slice(-400) });
    }
    case "velocity": {
      const after: Vec2 = [ux, uy];
      return { ...run, vel: after, kicks: [...run.kicks, record(after, run.pos)] };
    }
    case "newton":
    case "friction": {
      const after: Vec2 = [run.vel[0] + ux, run.vel[1] + uy];
      return settle({ ...run, vel: after, kicks: [...run.kicks, record(after, run.pos)] });
    }
  }
}

/** The second world's only other order: stop. */
export function halt(run: Run): Run {
  if (run.end !== "live" || run.world !== "velocity" || resting(run)) return run;
  return settle({ ...run, vel: [0, 0], presses: run.presses + 1 });
}

/** One tick of the dot doing what it does when nobody is pressing anything. */
export function step(run: Run): Run {
  if (run.end !== "live" || run.kicks.length === 0 || run.world === "point") return run;
  // Home and still: nothing more happens until the next kick, so time stops too.
  if (run.arrived >= 0 && resting(run) && inTarget(run.pos)) return run;
  let vel = run.vel;
  if (run.world === "friction") {
    const slowed: Vec2 = [vel[0] * DRAG, vel[1] * DRAG];
    vel = speed(slowed) < STILL ? [0, 0] : slowed;
  }
  const pos: Vec2 = [run.pos[0] + vel[0] * KICK, run.pos[1] + vel[1] * KICK];
  const ticks = run.ticks + 1;
  if (!free(pos)) return { ...run, ticks, vel: [0, 0], end: "crash" };
  const last = run.wake.at(-1);
  const moved = last === undefined || last.p[0] !== pos[0] || last.p[1] !== pos[1];
  const wake = ticks % WAKE === 0 && moved ? [...run.wake, { t: ticks, p: pos, v: vel }].slice(-400) : run.wake;
  return settle({ ...run, pos, vel, ticks, wake });
}
