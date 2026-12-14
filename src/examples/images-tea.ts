// An image file beside the sketch, drawn (docs/draw-images.md):
//
//   - `import badge from "./images-badge.png"` is the file's bytes, and
//     `export const images = { badge }` declares it; the runtime decodes it
//     once, before `init`.
//   - `d.image("badge")` is the decoded image as a Picture: its `width` and
//     `height` are the file's, and `place` sets it down like any picture, at
//     any scale or angle inside `d.group`, tinted or faded with `place`'s options.
//   - the big badge is named `badge`; a click on it spins it once.
import type { DeepReadonly, Msg, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import badge from "./images-badge.png";

export const size = { width: 360, height: 220 };

export const images = { badge };

export interface Model {
  /** A click on the badge asked for a spin; the next `tick` starts it at its `t`. */
  pending: boolean;
  /** When the last spin started, in seconds; undefined before any. */
  spunAt: number | undefined;
  /** Seconds into the last spin, up to `SPIN`: once it gets there, `tick` returns the same model. */
  spun: number;
}

const SPIN = 0.8;
const BIG = 2;
const CENTER = { x: 110, y: 110 } as const;

export function init(): Model {
  return { pending: false, spunAt: undefined, spun: 0 };
}

export function update(model: DeepReadonly<Model>, msg: Msg, u: UpdateTools): Model {
  switch (msg.type) {
    case "tick":
      if (model.pending) return { pending: false, spunAt: msg.t, spun: 0 };
      if (model.spunAt === undefined || model.spun >= SPIN) return model;
      return { ...model, spun: Math.min(SPIN, msg.t - model.spunAt) };
    case "pointer":
      if (msg.phase !== "down") return model;
      if (!msg.targets.includes("badge")) return model;
      u.handled("spin");
      return { ...model, pending: true };
    case "param":
    case "key":
    case "wheel":
    case "pinch":
    case "html":
    case "button":
      return model;
  }
}

/** The big badge's turn: one full turn over `SPIN` seconds after a click, eased out. */
function turn(d: DrawTools, model: DeepReadonly<Model>): number {
  if (model.spunAt === undefined) return 0;
  return d.ease("out-cubic", model.spun / SPIN) * 360;
}

export function draw(d: DrawTools, model: DeepReadonly<Model>): RootDrawing {
  const pic = d.image("badge");
  const [w, h] = [pic.width, pic.height];
  return [
    d.background("#f1ede4"),
    d.group({ translate: [CENTER.x, CENTER.y], rotate: turn(d, model), scale: BIG, name: "badge" }, [d.place(pic, -w / 2, -h / 2)]),
    d.column({ x: 230, y: 40, gap: 14 }, [1, 0.75, 0.5].map((s, i) => d.group({ scale: s }, [d.place(pic, 0, 0, { opacity: 1 - i * 0.3 })]))),
    d.place(pic, 300, 150, { tint: "oklch(0.55 0.15 250 / 0.6)" }),
    d.text(`${w}×${h} px, drawn at ${BIG}×`, { x: CENTER.x, y: 200 }, { fontSize: 12, fill: "#57534e", align: "center" }),
  ];
}
