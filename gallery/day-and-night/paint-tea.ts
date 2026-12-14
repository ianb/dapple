// Shared brush helpers and the townsfolk painter. Everything here paints in
// sprite-local coordinates; nothing here keeps state.
import type { Drawing, Style, Vec2, DrawTools } from "@ianb/dapple";

export const INK = "#3b2a24";

/** A deterministic 0..1 hash of an integer, for scattering marks in draw (which has no randomness). */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return s - Math.floor(s);
}

/** Ink outline style: brushed ink, even pressure, a little hand wobble. No fill. */
export function ink(strokeWidth = 2.2, seed?: number): Style {
  return {
    stroke: INK,
    strokeWidth,
    brush: { preset: "ink", thinning: 0.35 },
    gesture:
      seed === undefined
        ? { pressure: "even", wobble: 0.7 }
        : { pressure: "even", wobble: 0.7, seed },
  };
}

/** A flat fill outlined in ink. */
export function inked(fill: string, strokeWidth = 2.2): Style {
  return { fill, ...ink(strokeWidth) };
}

/** A soft wash shadow inside a closed outline. */
export function shadeInside(
  d: DrawTools,
  pts: readonly Vec2[],
  shade: string,
  shift: Vec2 = [6, 6],
): Drawing {
  return d.clip(d.curvePath(pts, true), [
    d.curve(
      d.offset(pts, 2).map(([x, y]): Vec2 => [x + shift[0], y + shift[1]]),
      true,
      { fill: shade },
    ),
  ]);
}

/** An ellipse as points, for curve/clip/offset. */
export function ellipsePts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n = 10,
): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/** Plain text label in ink. */
export function label(
  d: DrawTools,
  text: string,
  x: number,
  y: number,
  size = 12,
  color = INK,
): Drawing {
  return d.text(
    text,
    { x, y },
    {
      fontSize: size,
      fontFamily: '"Trebuchet MS", Verdana, sans-serif',
      fontWeight: "bold",
      fill: color,
      align: "center",
      valign: "middle",
    },
  );
}

// ── Townsfolk (standing, 64×100 sprite, feet at (32, 96)) ─────────────

export type Species =
  | "bear"
  | "rabbit"
  | "fox"
  | "pig"
  | "goat"
  | "duck"
  | "hippo";

export interface Arms {
  readonly l: Vec2;
  readonly r: Vec2;
}

export interface Folk {
  readonly species: Species;
  readonly fur: string;
  readonly muzzle: string;
  readonly shirt: string;
  readonly trim: string;
  readonly hat: "chef" | "cap" | "beret" | "none";
  readonly arms: Arms;
  /** Skip the pencil hatching (for tiny folk, where it is too faint to see). */
  readonly plain?: boolean;
  /** Eyes: open dots, or happy closed arcs. */
  readonly eyes?: "open" | "happy" | "wide";
  /** A knitted scarf, for the evening. */
  readonly scarf?: string;
}

export const FOLK_W = 64;
export const FOLK_H = 100;
const HEAD: Vec2 = [32, 42];
const HEAD_R = 15;
const SHOULDER_L: Vec2 = [21, 62];
const SHOULDER_R: Vec2 = [43, 62];

const BODY: readonly Vec2[] = [
  [32, 55],
  [44, 60],
  [47, 76],
  [44, 90],
  [32, 92],
  [20, 90],
  [17, 76],
  [20, 60],
];

const HATCH: Style = {
  stroke: "rgba(40,20,40,0.6)",
  strokeWidth: 1.6,
  brush: { preset: "pencil", opacity: 0.8 },
  gesture: { pressure: "taper", wobble: 0.4 },
};

function arm(d: DrawTools, f: Folk, from: Vec2, to: Vec2): Drawing {
  const mid: Vec2 = [
    (from[0] + to[0]) / 2 + (to[0] < from[0] ? -2 : 2),
    (from[1] + to[1]) / 2 + 2,
  ];
  return [
    d.path(
      d.tube([from, mid, to], {
        width: 8,
        profile: [
          [0, 1],
          [1, 0.8],
        ],
      }),
      inked(f.shirt, 1.8),
    ),
    d.circle(to[0], to[1], 4, inked(f.fur, 1.6)),
  ];
}

function ears(d: DrawTools, f: Folk): Drawing {
  const out: Drawing[] = [];
  const [hx, hy] = HEAD;
  switch (f.species) {
    case "bear":
    case "hippo": {
      const r = f.species === "bear" ? 6 : 4;
      for (const dx of [-11, 11]) {
        out.push(d.circle(hx + dx, hy - 12, r, inked(f.fur)));
        out.push(d.circle(hx + dx, hy - 12, r / 2, { fill: f.muzzle }));
      }
      return out;
    }
    case "rabbit": {
      for (const dx of [-6, 6]) {
        const pts = ellipsePts(hx + dx, hy - 25, 5, 15);
        out.push(d.curve(pts, true, inked(f.fur)));
        out.push(d.ellipse(hx + dx, hy - 24, 2, 10, { fill: "#f2a7b8" }));
      }
      return out;
    }
    case "fox": {
      for (const s of [-1, 1]) {
        const pts: Vec2[] = [
          [hx + s * 5, hy - 12],
          [hx + s * 15, hy - 27],
          [hx + s * 15, hy - 6],
        ];
        out.push(d.polygon(pts, inked(f.fur)));
        out.push(d.polygon(
          [
            [hx + s * 12, hy - 18],
            [hx + s * 15, hy - 26],
            [hx + s * 15, hy - 16],
          ],
          { fill: INK },
        ));
      }
      return out;
    }
    case "pig": {
      for (const s of [-1, 1]) {
        out.push(d.polygon(
          [
            [hx + s * 5, hy - 13],
            [hx + s * 17, hy - 18],
            [hx + s * 13, hy - 5],
          ],
          inked(f.fur),
        ));
      }
      return out;
    }
    case "goat": {
      for (const s of [-1, 1])
        out.push(d.curve(
          ellipsePts(hx + s * 16, hy - 6, 7, 3.5, 8),
          true,
          inked(f.fur, 1.6),
        ));
      return out;
    }
    case "duck":
      out.push(d.curve(
        [
          [hx - 2, hy - 13],
          [hx + 2, hy - 22],
          [hx + 5, hy - 14],
        ],
        false,
        inked(f.fur, 1.6),
      ));
      return out;
  }
  return out;
}

function face(d: DrawTools, f: Folk): Drawing {
  const out: Drawing[] = [];
  const [hx, hy] = HEAD;
  if (f.species === "duck") {
    out.push(d.curve(ellipsePts(hx, hy + 6, 10, 4.5, 10), true, inked("#f29a2e", 1.8)));
    out.push(d.line(hx - 8, hy + 6, hx + 8, hy + 6, ink(1.2)));
  } else if (f.species === "pig") {
    out.push(d.ellipse(hx, hy + 5, 6.5, 4.5, inked("#f0a2a8", 1.8)));
    out.push(d.ellipse(hx - 2.5, hy + 5, 1.1, 1.5, { fill: INK }));
    out.push(d.ellipse(hx + 2.5, hy + 5, 1.1, 1.5, { fill: INK }));
  } else {
    const long = f.species === "fox" || f.species === "goat";
    out.push(d.ellipse(hx, hy + 6, (long ? 14 : 16) / 2, (long ? 12 : 11) / 2, { fill: f.muzzle }));
    out.push(d.ellipse(hx, hy + 2.5, 2.5, 1.75, { fill: INK }));
    out.push(d.curve(
      [
        [hx - 3.5, hy + 7],
        [hx, hy + 8.5],
        [hx + 3.5, hy + 7],
      ],
      false,
      ink(1.3),
    ));
  }
  if (f.species === "goat") {
    out.push(d.polygon(
      [
        [hx - 3, hy + 11],
        [hx + 3, hy + 11],
        [hx, hy + 20],
      ],
      inked(f.muzzle, 1.4),
    ));
  }
  const eyes = f.eyes ?? "open";
  if (eyes === "happy") {
    out.push(d.curve(
      [
        [hx - 8, hy - 2],
        [hx - 5.5, hy - 4.5],
        [hx - 3, hy - 2],
      ],
      false,
      ink(1.6),
    ));
    out.push(d.curve(
      [
        [hx + 3, hy - 2],
        [hx + 5.5, hy - 4.5],
        [hx + 8, hy - 2],
      ],
      false,
      ink(1.6),
    ));
  } else {
    const r = eyes === "wide" ? 4.5 : 3;
    if (eyes === "wide") {
      out.push(d.circle(hx - 5.5, hy - 3, 4.5, { fill: "#ffffff" }));
      out.push(d.circle(hx + 5.5, hy - 3, 4.5, { fill: "#ffffff" }));
    }
    out.push(d.ellipse(hx - 5.5, hy - 3, r / 2, (r * 1.3) / 2, { fill: INK }));
    out.push(d.ellipse(hx + 5.5, hy - 3, r / 2, (r * 1.3) / 2, { fill: INK }));
    out.push(d.circle(hx - 5, hy - 4, 0.7, { fill: "#ffffff" }));
    out.push(d.circle(hx + 6, hy - 4, 0.7, { fill: "#ffffff" }));
  }
  out.push(d.circle(hx - 10, hy + 4, 2.5, { fill: "rgba(240,120,120,0.45)" }));
  out.push(d.circle(hx + 10, hy + 4, 2.5, { fill: "rgba(240,120,120,0.45)" }));
  return out;
}

function hat(d: DrawTools, f: Folk): Drawing {
  const out: Drawing[] = [];
  const [hx, hy] = HEAD;
  if (f.species === "goat") {
    // horns sit on top of the head, curling back
    for (const s of [-1, 1]) {
      out.push(d.path(
        d.tube(
          [
            [hx + s * 4, hy - 11],
            [hx + s * 8, hy - 20],
            [hx + s * 14, hy - 21],
          ],
          {
            width: 5,
            profile: [
              [0, 1],
              [1, 0.4],
            ],
          },
        ),
        inked("#c9b48e", 1.4),
      ));
    }
  }
  switch (f.hat) {
    case "chef":
      out.push(d.curve(
        [
          [hx - 11, hy - 12],
          [hx - 15, hy - 24],
          [hx - 6, hy - 32],
          [hx + 6, hy - 32],
          [hx + 15, hy - 24],
          [hx + 11, hy - 12],
        ],
        true,
        inked("#ffffff", 1.8),
      ));
      out.push(d.rect(hx - 11, hy - 15, 22, 5, inked("#f3eee4", 1.6)));
      return out;
    case "cap":
      out.push(d.path(
        [
          ["M", hx - 13, hy - 9],
          ["Q", hx, hy - 26, hx + 13, hy - 9],
          ["Z"],
        ],
        inked(f.trim, 1.8),
      ));
      out.push(d.rect(hx + 4, hy - 11, 15, 4, inked(f.trim, 1.6)));
      return out;
    case "beret":
      out.push(d.curve(ellipsePts(hx - 2, hy - 13, 15, 6, 10), true, inked(f.trim, 1.8)));
      out.push(d.rect(hx - 3, hy - 22, 3, 5, { fill: f.trim }));
      return out;
    case "none":
      return out;
  }
  return out;
}

/** Paint a standing townsperson into a 64×100 sprite. */
export function paintFolk(d: DrawTools, f: Folk): Drawing {
  const out: Drawing[] = [];
  // legs and feet
  out.push(d.ellipse(32, 96, 20, 3.5, { fill: "rgba(60,40,30,0.18)" }));
  out.push(d.rect(23, 86, 7, 8, inked(f.fur, 1.6)));
  out.push(d.rect(34, 86, 7, 8, inked(f.fur, 1.6)));
  const footColor = f.species === "duck" ? "#f29a2e" : INK;
  out.push(d.ellipse(25, 95, 6, 2.5, { fill: footColor }));
  out.push(d.ellipse(39, 95, 6, 2.5, { fill: footColor }));
  // body
  out.push(d.curve(BODY, true, inked(f.shirt)));
  out.push(shadeInside(d, BODY, "rgba(40,20,40,0.18)", [7, 5]));
  if (f.plain !== true)
    out.push(d.clip(d.curvePath(BODY, true), ((): Drawing => {
      const drawn: Drawing[] = [];
      for (let i = 0; i < 7; i += 1)
        drawn.push(d.line(30 + i * 4, 92, 46 + i * 4, 60, HATCH));
      return drawn;
    })()));
  out.push(d.rect(18, 80, 28, 4, { fill: f.trim }));
  if (f.hat === "chef") {
    // apron
    out.push(d.curve(
      [
        [24, 66],
        [40, 66],
        [42, 88],
        [32, 90],
        [22, 88],
      ],
      true,
      inked("#ffffff", 1.6),
    ));
  }
  out.push(arm(d, f, SHOULDER_L, f.arms.l));
  out.push(arm(d, f, SHOULDER_R, f.arms.r));
  if (f.scarf !== undefined) out.push(scarf(d, f.scarf));
  out.push(ears(d, f));
  const head = ellipsePts(HEAD[0], HEAD[1], HEAD_R, HEAD_R - 1, 12);
  out.push(d.curve(head, true, inked(f.fur)));
  out.push(shadeInside(d, head, "rgba(60,30,20,0.16)", [5, 5]));
  out.push(face(d, f));
  out.push(hat(d, f));
  return out;
}

function scarf(d: DrawTools, color: string): Drawing {
  return [
    d.path(
      d.tube(
        [
          [37, 60],
          [40, 70],
          [38, 80],
        ],
        { width: 7 },
      ),
      inked(color, 1.4),
    ),
    d.path(
      d.tube(
        [
          [18, 57],
          [32, 61],
          [46, 57],
        ],
        { width: 8 },
      ),
      inked(color, 1.6),
    ),
    d.line(36, 76, 41, 76, { stroke: "rgba(255,255,255,0.7)", strokeWidth: 1.4 }),
  ];
}

/** What a child on the bus wears on its head. */
export type Topper = "bow" | "tuft" | "beanie" | "glasses" | "none";

/**
 * A child seen from the chest up, in the townsfolk's coordinates (head at
 * (32, 42)), for the bus windows: shoulders, ears, a head a little larger
 * than a grown-up's, a face and something on top.
 */
export function paintBust(d: DrawTools, f: Folk, top: Topper): Drawing {
  const out: Drawing[] = [];
  const shoulders: Vec2[] = [
    [12, 78],
    [14, 64],
    [24, 57],
    [40, 57],
    [50, 64],
    [52, 78],
  ];
  out.push(d.curve(shoulders, true, inked(f.shirt, 1.8)));
  out.push(d.line(18, 66, 46, 66, { stroke: f.trim, strokeWidth: 4 }));
  out.push(ears(d, f));
  const head = ellipsePts(HEAD[0], HEAD[1], HEAD_R + 1, HEAD_R, 12);
  out.push(d.curve(head, true, inked(f.fur, 2)));
  out.push(shadeInside(d, head, "rgba(60,30,20,0.14)", [5, 5]));
  out.push(face(d, f));
  const [hx, hy] = HEAD;
  switch (top) {
    case "bow":
      out.push(d.polygon([[hx + 6, hy - 13], [hx + 16, hy - 20], [hx + 16, hy - 8]], inked("#e84a6a", 1.4)));
      out.push(d.polygon([[hx + 6, hy - 13], [hx - 4, hy - 20], [hx - 4, hy - 8]], inked("#e84a6a", 1.4)));
      out.push(d.circle(hx + 6, hy - 14, 2.5, inked("#ff8aa0", 1.2)));
      break;
    case "tuft":
      out.push(d.curve(
        [
          [hx - 4, hy - 13],
          [hx - 2, hy - 22],
          [hx + 3, hy - 19],
          [hx + 1, hy - 14],
        ],
        false,
        { ...ink(2), stroke: f.fur },
      ));
      out.push(d.curve(
        [
          [hx - 4, hy - 13],
          [hx - 2, hy - 22],
          [hx + 3, hy - 19],
        ],
        false,
        ink(1.4),
      ));
      break;
    case "beanie":
      out.push(d.path(
        [
          ["M", hx - 14, hy - 10],
          ["Q", hx, hy - 33, hx + 14, hy - 10],
          ["Z"],
        ],
        inked(f.trim, 1.8),
      ));
      out.push(d.rect(hx - 14, hy - 13, 28, 5, inked("#fff6e0", 1.4)));
      out.push(d.circle(hx, hy - 24, 3.5, inked("#fff6e0", 1.2)));
      break;
    case "glasses":
      for (const dx of [-5.5, 5.5]) out.push(d.circle(hx + dx, hy - 3, 4.5, ink(1.4)));
      out.push(d.line(hx - 1, hy - 3, hx + 1, hy - 3, ink(1.2)));
      break;
    case "none":
      break;
  }
  return out;
}

// ── Other creatures ──────────────────────────────────────────────────

/** Sitting cat, 50×56, seat at bottom; the tail is drawn live. `mode` arched = leaping fright. */
export function paintCat(d: DrawTools, mode: "sit" | "arch"): Drawing {
  const out: Drawing[] = [];
  const fur = "#8e8a9a";
  if (mode === "sit") {
    const body: Vec2[] = [
      [25, 22],
      [36, 32],
      [38, 50],
      [25, 54],
      [12, 50],
      [14, 32],
    ];
    out.push(d.curve(body, true, inked(fur)));
    out.push(shadeInside(d, body, "rgba(30,20,50,0.2)", [6, 4]));
    out.push(d.ellipse(25, 44, 6, 7, inked("#e9e4ee", 1.4)));
  } else {
    const body: Vec2[] = [
      [8, 46],
      [12, 26],
      [25, 18],
      [40, 26],
      [44, 46],
      [38, 36],
      [25, 30],
      [14, 36],
    ];
    out.push(d.curve(body, true, inked(fur)));
    for (const x of [10, 16, 36, 42]) out.push(d.rect(x - 2, 40, 4, 12, inked(fur, 1.4)));
  }
  const hy = mode === "sit" ? 18 : 16;
  for (const s of [-1, 1])
    out.push(d.polygon(
      [
        [25 + s * 4, hy - 6],
        [25 + s * 11, hy - 16],
        [25 + s * 11, hy - 2],
      ],
      inked(fur, 1.6),
    ));
  out.push(d.circle(25, hy, 11, inked(fur, 1.8)));
  if (mode === "sit") {
    out.push(d.curve(
      [
        [18, hy - 1],
        [20.5, hy - 3],
        [23, hy - 1],
      ],
      false,
      ink(1.4),
    ));
    out.push(d.curve(
      [
        [27, hy - 1],
        [29.5, hy - 3],
        [32, hy - 1],
      ],
      false,
      ink(1.4),
    ));
  } else {
    out.push(d.circle(20, hy - 2, 3.5, { fill: "#ffffff" }));
    out.push(d.circle(30, hy - 2, 3.5, { fill: "#ffffff" }));
    out.push(d.circle(20, hy - 2, 1.5, { fill: INK }));
    out.push(d.circle(30, hy - 2, 1.5, { fill: INK }));
  }
  out.push(d.polygon([[23.5, hy + 3], [26.5, hy + 3], [25, hy + 5]], { fill: "#e88a9a" }));
  for (const s of [-1, 1]) {
    out.push(d.line(25 + s * 4, hy + 4, 25 + s * 13, hy + 2, ink(0.9)));
    out.push(d.line(25 + s * 4, hy + 5, 25 + s * 13, hy + 7, ink(0.9)));
  }
  return out;
}

/** Puppy on four legs, 72×52, facing right, ground at y 50; the tail is drawn live. */
export function paintDog(d: DrawTools, mode: "stand" | "wet"): Drawing {
  const out: Drawing[] = [];
  const fur = "#d9a25f";
  out.push(d.ellipse(34, 49, 27, 3, { fill: "rgba(60,40,30,0.18)" }));
  for (const x of [18, 26, 42, 50]) out.push(d.rect(x - 3, 34, 7, 14, inked(fur, 1.4)));
  const body: Vec2[] = [
    [14, 26],
    [34, 22],
    [54, 26],
    [56, 36],
    [34, 40],
    [14, 38],
  ];
  out.push(d.curve(body, true, inked(fur)));
  out.push(shadeInside(d, body, "rgba(90,40,10,0.2)", [4, 6]));
  out.push(d.ellipse(30, 28, 6, 4, { fill: "#8c5a2e" }));
  out.push(d.circle(58, 20, 12, inked(fur, 1.8)));
  out.push(d.ellipse(66, 25, 6, 4.5, inked("#f3dcb4", 1.4)));
  out.push(d.ellipse(70, 22, 2.5, 2, { fill: INK }));
  out.push(d.curve(
    [
      [50, 12],
      [47, 22],
      [50, 32],
      [54, 22],
    ],
    true,
    inked("#8c5a2e", 1.6),
  ));
  if (mode === "wet") {
    out.push(d.curve(
      [
        [57, 16],
        [60, 14],
        [63, 16],
      ],
      false,
      ink(1.4),
    ));
    for (const [x, y] of [
      [20, 18],
      [40, 15],
      [60, 6],
      [10, 30],
    ] as const)
      out.push(d.ellipse(x, y, 1.5, 2.5, { fill: "rgba(120,180,230,0.8)" }));
  } else {
    out.push(d.circle(61, 16, 2, { fill: INK }));
  }
  out.push(d.rect(46, 26, 10, 4, { fill: "#d23b3b" }));
  out.push(d.circle(51, 32, 2, { fill: "#f2c84b" }));
  return out;
}

/** An owl in a top-floor window, 54×60 including the window frame. */
export function paintOwlWindow(d: DrawTools, awake: boolean): Drawing {
  const out: Drawing[] = [];
  out.push(d.rect(4, 4, 46, 50, inked(awake ? "#fde9a8" : "#3d4a6b", 2.4)));
  const owl: Vec2[] = [
    [27, 16],
    [40, 24],
    [41, 46],
    [27, 52],
    [13, 46],
    [14, 24],
  ];
  out.push(d.curve(owl, true, inked("#9b7653", 1.8)));
  out.push(d.ellipse(27, 42, 8, 8, { fill: "#d8bf98" }));
  for (const s of [-1, 1])
    out.push(d.polygon([[27 + s * 6, 20], [27 + s * 13, 13], [27 + s * 12, 24]], {
      fill: "#9b7653",
    }));
  if (awake) {
    out.push(d.circle(21, 28, 6, { fill: "#ffffff" }));
    out.push(d.circle(33, 28, 6, { fill: "#ffffff" }));
    out.push(d.circle(21, 28, 2.5, { fill: INK }));
    out.push(d.circle(33, 28, 2.5, { fill: INK }));
  } else {
    out.push(d.curve(
      [
        [17, 28],
        [21, 30],
        [25, 28],
      ],
      false,
      ink(1.5),
    ));
    out.push(d.curve(
      [
        [29, 28],
        [33, 30],
        [37, 28],
      ],
      false,
      ink(1.5),
    ));
    // nightcap
    out.push(d.polygon(
      [
        [16, 20],
        [38, 20],
        [46, 8],
      ],
      inked("#c94f6d", 1.4),
    ));
    out.push(d.circle(46, 8, 3, { fill: "#ffffff" }));
  }
  out.push(d.polygon([[25, 32], [29, 32], [27, 37]], { fill: "#f29a2e" }));
  out.push(d.line(27, 4, 27, 54, ink(2.6)));
  out.push(d.rect(0, 52, 54, 6, inked("#b4553a", 1.8)));
  return out;
}

/** One pigeon, 26×22, facing right: standing, flapping, or asleep with its head sunk in. */
export function paintPigeon(d: DrawTools, mode: "stand" | "flap" | "sleep"): Drawing {
  const out: Drawing[] = [];
  if (mode === "sleep") {
    const puffed: Vec2[] = [
      [3, 15],
      [10, 8],
      [20, 9],
      [23, 15],
      [18, 20],
      [8, 20],
    ];
    out.push(d.curve(puffed, true, inked("#9aa3b5", 1.4)));
    out.push(d.circle(18, 10, 4.5, inked("#9aa3b5", 1.4)));
    out.push(d.ellipse(16, 14, 3.5, 2, { fill: "#7c5fa8" }));
    out.push(d.line(18, 9.5, 21, 9.5, ink(1)));
    out.push(d.polygon([[22, 10], [24.5, 11], [22, 12]], { fill: "#f29a2e" }));
    out.push(d.curve(
      [
        [6, 14],
        [13, 12],
        [15, 16],
        [7, 17],
      ],
      true,
      inked("#c3c9d6", 1.2),
    ));
    return out;
  }
  const flap = mode === "flap";
  const body: Vec2[] = [
    [4, 14],
    [12, 9],
    [22, 11],
    [20, 18],
    [10, 19],
  ];
  out.push(d.curve(body, true, inked("#9aa3b5", 1.4)));
  out.push(d.circle(20, 8, 4.5, inked("#9aa3b5", 1.4)));
  out.push(d.ellipse(18, 12, 3, 2, { fill: "#7c5fa8" }));
  out.push(d.circle(21, 7, 1, { fill: INK }));
  out.push(d.polygon([[24, 7], [26, 8.5], [24, 9.5]], { fill: "#f29a2e" }));
  if (flap) {
    out.push(d.polygon(
      [
        [9, 11],
        [4, 0],
        [16, 10],
      ],
      inked("#c3c9d6", 1.2),
    ));
  } else {
    out.push(d.curve(
      [
        [7, 12],
        [14, 11],
        [16, 15],
        [8, 16],
      ],
      true,
      inked("#c3c9d6", 1.2),
    ));
  }
  return out;
}

/** A snail, 34×24, facing right; shell or tucked in. */
export function paintSnail(d: DrawTools, tucked: boolean): Drawing {
  const out: Drawing[] = [];
  if (!tucked) {
    out.push(d.curve(
      [
        [2, 21],
        [20, 20],
        [30, 14],
        [32, 21],
        [18, 23],
      ],
      true,
      inked("#cfd98a", 1.3),
    ));
    out.push(d.line(29, 15, 31, 7, ink(1.2)));
    out.push(d.line(31, 15, 34, 8, ink(1.2)));
    out.push(d.circle(31, 7, 1.25, { fill: INK }));
    out.push(d.circle(34, 8, 1.25, { fill: INK }));
  }
  out.push(d.circle(14, 13, 10, inked("#c8814a", 1.6)));
  out.push(d.curve(
    [
      [14, 13],
      [17, 11],
      [18, 15],
      [13, 18],
      [8, 13],
      [12, 6],
      [20, 7],
    ],
    false,
    ink(1.2),
  ));
  return out;
}

/** A mole in a hard hat, 40×40; head and shoulders only. */
export function paintMole(d: DrawTools): Drawing {
  return [
    d.curve(
      [
        [6, 40],
        [6, 22],
        [20, 12],
        [34, 22],
        [34, 40],
      ],
      true,
      inked("#5d5468", 1.8),
    ),
    d.ellipse(20, 26, 5, 3.5, inked("#f3a6b4", 1.4)),
    d.circle(15, 20, 1.5, { fill: INK }),
    d.circle(25, 20, 1.5, { fill: INK }),
    d.path(
      [["M", 6, 15], ["Q", 20, -2, 34, 15], ["Z"]],
      inked("#f2c84b", 1.8),
    ),
    d.rect(3, 13, 34, 4, inked("#f2c84b", 1.4)),
    d.circle(20, 8, 2.5, { fill: "#ffffff" }),
    d.circle(4, 32, 4, inked("#8fb3d9", 1.2)),
    d.circle(36, 32, 4, inked("#8fb3d9", 1.2)),
  ];
}
