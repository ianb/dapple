// The debugging page's domain check: a ball dropped on a floor, stepped with
// a simple integrator that loses energy as it falls. `draw` checks the energy
// against the start and raises a warning while it has drifted.
import type { DeepReadonly, Msg, RootDrawing, DrawTools } from "@ianb/dapple";

export const size = { width: 200, height: 200 };

const GRAVITY = 900;
const FLOOR = 180;
const RADIUS = 12;
const DT = 1 / 60;

interface Model {
  y: number;
  vy: number;
}

export function init(): Model {
  return { y: 40, vy: 0 };
}

/** Energy per unit mass: height above the floor plus speed. */
function energy(m: DeepReadonly<Model>): number {
  return GRAVITY * (FLOOR - RADIUS - m.y) + (m.vy * m.vy) / 2;
}

const START = energy(init());

export function update(model: DeepReadonly<Model>, msg: Msg): Model {
  switch (msg.type) {
    case "tick": {
      // The bug: position moves by the new speed, so energy leaks each step.
      const vy = model.vy + GRAVITY * DT;
      let y = model.y + vy * DT;
      let next = vy;
      if (y > FLOOR - RADIUS) {
        y = FLOOR - RADIUS;
        next = -vy;
      }
      return { y, vy: next };
    }
    case "pointer":
    case "key":
    case "wheel":
    case "pinch":
    case "param":
    case "button":
    case "html":
      return model;
  }
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const drift = energy(model) / START - 1;
  if (Math.abs(drift) > 0.02) d.warn("energy", `energy is ${(drift * 100).toFixed(1)}% off its start`);
  return [
    d.background("#f4efe2"),
    d.line(10, FLOOR, 190, FLOOR, { stroke: "#1d2a44", strokeWidth: 2 }),
    d.circle(100, model.y, RADIUS, { fill: "#b0563a" }),
  ];
}
