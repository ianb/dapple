// Sprites: every character, pose and prop, painted once and placed every tick.
import type { Drawing, DrawingSymbol, DrawTools } from "@ianb/dapple";
import type { Folk, Topper } from "./paint-tea.js";
import {
  FOLK_H,
  FOLK_W,
  INK,
  ellipsePts,
  ink,
  inked,
  label,
  paintBust,
  paintCat,
  paintDog,
  paintFolk,
  paintMole,
  paintOwlWindow,
  paintPigeon,
  paintSnail,
} from "./paint-tea.js";

const BAKER: Folk = {
  species: "bear",
  fur: "#a8784e",
  muzzle: "#ecd3ad",
  shirt: "#9cc0e0",
  trim: "#d8443a",
  hat: "chef",
  arms: { l: [14, 84], r: [50, 84] },
};
const MAIL: Folk = {
  species: "rabbit",
  fur: "#f3eee6",
  muzzle: "#ffffff",
  shirt: "#4a7ab8",
  trim: "#2f5d8a",
  hat: "cap",
  arms: { l: [16, 84], r: [48, 80] },
};
const PAINTER: Folk = {
  species: "fox",
  fur: "#e07a3a",
  muzzle: "#fff4e6",
  shirt: "#f6f6f0",
  trim: "#c23b3b",
  hat: "beret",
  arms: { l: [10, 72], r: [56, 34] },
};
const GOAT: Folk = {
  species: "goat",
  fur: "#f4f1ea",
  muzzle: "#e4dccd",
  shirt: "#e88aa8",
  trim: "#c95a7a",
  hat: "none",
  arms: { l: [54, 66], r: [58, 58] },
};
const GROCER: Folk = {
  species: "pig",
  fur: "#f4b6b4",
  muzzle: "#f4b6b4",
  shirt: "#7ab86a",
  trim: "#3f7a3a",
  hat: "cap",
  arms: { l: [12, 80], r: [18, 88] },
};
const DUCK: Folk = {
  species: "duck",
  fur: "#f7e27a",
  muzzle: "#f7e27a",
  shirt: "#6a8fd0",
  trim: "#7a4ab0",
  hat: "beret",
  arms: { l: [22, 70], r: [42, 70] },
};
const DRIVER: Folk = {
  species: "hippo",
  fur: "#9a8fb4",
  muzzle: "#b9aecf",
  shirt: "#3a5a9a",
  trim: "#3a5a9a",
  hat: "cap",
  arms: { l: [10, 66], r: [54, 66] },
};

export type Pose =
  | "baker-lantern"
  | "mail-night"
  | "mail-night-up"
  | "grocer-crate"
  | "duck-sleep"
  | "baker-idle"
  | "baker-reach"
  | "baker-up"
  | "mail-idle"
  | "mail-toss"
  | "painter-paint"
  | "painter-hang"
  | "goat-water"
  | "grocer-sweep"
  | "grocer-juggle"
  | "duck-read"
  | "duck-quack";

function bag(d: DrawTools): Drawing {
  return [
    d.curve(
      [
        [8, 70],
        [26, 72],
        [28, 90],
        [10, 92],
        [6, 80],
      ],
      true,
      inked("#a0703e", 1.8),
    ),
    d.rect(12, 64, 12, 8, inked("#ffffff", 1.2)),
    d.line(22, 58, 14, 72, ink(1.6)),
  ];
}

function newspaper(d: DrawTools): Drawing {
  const out: Drawing[] = [];
  out.push(d.polygon(
    [
      [12, 52],
      [52, 50],
      [54, 82],
      [10, 84],
    ],
    inked("#f3efe2", 1.6),
  ));
  for (let i = 0; i < 5; i += 1)
    out.push(d.line(16, 62 + i * 4, 30, 62 + i * 4, ink(0.9)));
  for (let i = 0; i < 6; i += 1)
    out.push(d.line(34, 58 + i * 4, 49, 58 + i * 4, ink(0.9)));
  out.push(label(d, "NEWS", 22, 56, 6));
  return out;
}

/** The mail carrier off duty: cap off, a scarf on. */
const MAIL_HOME: Folk = { ...MAIL, hat: "none", shirt: "#8a6ab0", trim: "#6a4a90", scarf: "#e8a03a" };

function poseBody(d: DrawTools, pose: Pose): Drawing {
  const out: Drawing[] = [];
  switch (pose) {
    case "baker-lantern":
      out.push(paintFolk(d, { ...BAKER, arms: { l: [14, 84], r: [54, 74] }, scarf: "#d8443a" }));
      return out;
    case "mail-night":
      out.push(paintFolk(d, { ...MAIL_HOME, arms: { l: [16, 84], r: [54, 74] } }));
      return out;
    case "mail-night-up":
      out.push(paintFolk(d, { ...MAIL_HOME, arms: { l: [8, 44], r: [56, 40] }, eyes: "happy" }));
      return out;
    case "grocer-crate":
      out.push(paintFolk(d, { ...GROCER, arms: { l: [18, 76], r: [46, 76] } }));
      return out;
    case "duck-sleep":
      out.push(paintFolk(d, { ...DUCK, arms: { l: [22, 80], r: [42, 80] }, eyes: "happy" }));
      out.push(d.group({ translate: [4, 22] }, newspaper(d)));
      return out;
    case "baker-idle":
      out.push(paintFolk(d, BAKER));
      return out;
    case "baker-reach":
      out.push(paintFolk(d, { ...BAKER, arms: { l: [56, 72], r: [60, 78] } }));
      return out;
    case "baker-up":
      out.push(paintFolk(d, {
        ...BAKER,
        arms: { l: [12, 24], r: [52, 24] },
        eyes: "happy",
      }));
      return out;
    case "mail-idle":
      out.push(paintFolk(d, MAIL));
      out.push(bag(d));
      return out;
    case "mail-toss":
      out.push(paintFolk(d, {
        ...MAIL,
        arms: { l: [16, 84], r: [58, 36] },
        eyes: "happy",
      }));
      out.push(bag(d));
      return out;
    case "painter-paint":
      out.push(paintFolk(d, PAINTER));
      return out;
    case "painter-hang":
      out.push(paintFolk(d, {
        ...PAINTER,
        arms: { l: [12, 30], r: [52, 30] },
        eyes: "wide",
      }));
      return out;
    case "goat-water":
      out.push(paintFolk(d, GOAT));
      return out;
    case "grocer-sweep":
      out.push(paintFolk(d, GROCER));
      return out;
    case "grocer-juggle":
      out.push(paintFolk(d, {
        ...GROCER,
        arms: { l: [10, 34], r: [54, 34] },
        eyes: "happy",
      }));
      return out;
    case "duck-read":
      out.push(paintFolk(d, DUCK));
      out.push(newspaper(d));
      return out;
    case "duck-quack":
      out.push(paintFolk(d, {
        ...DUCK,
        arms: { l: [8, 40], r: [56, 40] },
        eyes: "wide",
      }));
      return out;
  }
  return out;
}

export function folk(d: DrawTools, pose: Pose): DrawingSymbol {
  return d.symbol({ key: pose, width: FOLK_W, height: FOLK_H }, () =>
    poseBody(d, pose),
  );
}

export function loaf(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "loaf", width: 44, height: 26 }, () => {
    const out: Drawing[] = [];
    out.push(d.curve(ellipsePts(22, 14, 18, 9, 10), true, inked("#d58b42", 1.8)));
    for (const x of [14, 22, 30])
      out.push(d.line(x - 3, 9, x + 3, 18, { ...ink(1.4), stroke: "#9a5a26" }));
    return out;
  });
}

/** Watering can, 30×22; handle (the pivot) at (6, 10), spout tip at (29, 2). */
export function wateringCan(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "can", width: 30, height: 22 }, () => {
    return [
      d.polygon(
        [
          [18, 12],
          [22, 10],
          [29, 2],
          [25, 14],
        ],
        inked("#6fa8c8", 1.4),
      ),
      d.rect(4, 8, 16, 13, inked("#6fa8c8", 1.6)),
      d.curve(
        [
          [4, 12],
          [1, 6],
          [8, 4],
          [12, 8],
        ],
        false,
        ink(2),
      ),
    ];
  });
}

export function chimney(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "chimney", width: 34, height: 56 }, () => {
    const out: Drawing[] = [];
    out.push(d.rect(4, 8, 26, 46, inked("#b85a40", 2)));
    out.push(d.rect(1, 3, 32, 9, inked("#8a3b2a", 2)));
    for (let r = 0; r < 4; r += 1)
      out.push(d.line(4, 20 + r * 10, 30, 20 + r * 10, ink(1)));
    return out;
  });
}

/** The goat's window: shutters shut, or flung open on a dark room. 80×86, sill at y 66. */
export function windowSprite(d: DrawTools, open: boolean): DrawingSymbol {
  return d.symbol(
    { key: open ? "window-open" : "window-shut", width: 80, height: 86 },
    () => {
      const out: Drawing[] = [];
      if (open) {
        out.push(d.rect(16, 6, 48, 60, inked("#5a4a6a", 2.4)));
        for (const x of [2, 64]) out.push(d.rect(x, 4, 14, 62, inked("#4a8fb8", 2)));
      } else {
        out.push(d.rect(16, 6, 48, 60, inked("#cfe7f2", 2.4)));
        for (const x of [16, 40]) {
          out.push(d.rect(x, 6, 24, 60, inked("#4a8fb8", 2)));
          for (let i = 0; i < 6; i += 1)
            out.push(d.line(x + 3, 14 + i * 8, x + 21, 14 + i * 8, ink(1)));
        }
      }
      out.push(d.rect(10, 66, 60, 14, inked("#a0603a", 2)));
      return out;
    },
  );
}

export function cat(d: DrawTools, mode: "sit" | "arch"): DrawingSymbol {
  return d.symbol({ key: `cat-${mode}`, width: 50, height: 56 }, () =>
    paintCat(d, mode),
  );
}

export function mailbox(d: DrawTools, open: boolean): DrawingSymbol {
  return d.symbol(
    { key: open ? "mailbox-open" : "mailbox", width: 40, height: 66 },
    () => {
      const out: Drawing[] = [];
      out.push(d.line(20, 40, 20, 64, ink(3)));
      out.push(d.path(
        [
          ["M", 4, 42],
          ["L", 4, 18],
          ["Q", 20, 2, 36, 18],
          ["L", 36, 42],
          ["Z"],
        ],
        inked("#3a6fc0", 2.2),
      ));
      if (open) {
        out.push(d.polygon(
          [
            [6, 22],
            [34, 22],
            [38, 8],
            [10, 4],
          ],
          inked("#2a4f90", 1.6),
        ));
        out.push(d.rect(8, 22, 24, 5, { fill: INK }));
      } else {
        out.push(d.rect(8, 22, 24, 6, inked("#2a4f90", 1.6)));
      }
      out.push(label(d, "mail", 20, 36, 9, "#ffffff"));
      return out;
    },
  );
}

/** Ladder with the fox on it (painting, or hanging on), or left for the night; 80×240, foot pivot at (16, 236). */
export function ladder(d: DrawTools, mode: "paint" | "hang" | "empty"): DrawingSymbol {
  const hang = mode === "hang";
  return d.symbol(
    { key: `ladder-${mode}`, width: 80, height: 240 },
    () => {
      const out: Drawing[] = [];
      const rail = { ...ink(3), stroke: "#8a5a3a" };
      out.push(d.line(10, 238, 40, 6, rail));
      out.push(d.line(34, 238, 64, 6, rail));
      for (let i = 1; i < 12; i += 1) {
        const k = i / 12;
        out.push(d.line(10 + k * 30, 238 - k * 232, 34 + k * 30, 238 - k * 232, rail));
      }
      if (mode === "empty") return out;
      out.push(d.group({ translate: [14, hang ? 18 : 56] }, poseBody(d, hang ? "painter-hang" : "painter-paint"),
      ));
      if (!hang) {
        // brush
        out.push(d.line(70, 92, 72, 72, ink(2.4)));
        out.push(d.rect(68, 64, 8, 9, inked("#f7d65c", 1.4)));
      }
      return out;
    },
  );
}

export function bucket(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "bucket", width: 32, height: 34 }, () => {
    return [
      d.polygon(
        [
          [3, 8],
          [29, 8],
          [26, 32],
          [6, 32],
        ],
        inked("#d6d6dc", 1.8),
      ),
      d.ellipse(16, 9, 13, 3.5, inked("#f7d65c", 1.4)),
      d.rect(5, 12, 7, 10, { fill: "#f7d65c" }),
      label(d, "PAINT", 16, 24, 6.5),
    ];
  });
}

export function owl(d: DrawTools, awake: boolean): DrawingSymbol {
  return d.symbol(
    { key: awake ? "owl-awake" : "owl-asleep", width: 54, height: 60 },
    () => paintOwlWindow(d, awake),
  );
}

export function hydrant(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "hydrant", width: 28, height: 44 }, () => {
    return [
      d.path(
        [
          ["M", 6, 42],
          ["L", 6, 14],
          ["Q", 14, 2, 22, 14],
          ["L", 22, 42],
          ["Z"],
        ],
        inked("#d8443a", 2),
      ),
      d.rect(1, 20, 26, 7, inked("#d8443a", 1.6)),
      d.rect(3, 38, 22, 5, inked("#b8302a", 1.4)),
      d.rect(9, 14, 3, 20, { fill: "#f6c7b8" }),
    ];
  });
}

export function dog(d: DrawTools, mode: "stand" | "wet"): DrawingSymbol {
  return d.symbol({ key: `dog-${mode}`, width: 74, height: 52 }, () =>
    paintDog(d, mode),
  );
}

/** Lamp post, 30×190, bulb center at (15, 16). */
export function lamp(d: DrawTools, on: boolean): DrawingSymbol {
  return d.symbol(
    { key: on ? "lamp-on" : "lamp-off", width: 30, height: 190 },
    () => {
      return [
        d.line(15, 30, 15, 186, { ...ink(4), stroke: "#2f3a4a" }),
        d.rect(9, 176, 12, 12, inked("#2f3a4a", 1.6)),
        d.polygon(
          [
            [6, 8],
            [24, 8],
            [21, 28],
            [9, 28],
          ],
          inked(on ? "#fff3b0" : "#dfe8ee", 2),
        ),
        d.polygon(
          [
            [3, 8],
            [27, 8],
            [15, 1],
          ],
          inked("#2f3a4a", 1.6),
        ),
      ];
    },
  );
}

export function apple(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "apple", width: 14, height: 15 }, () => {
    return [
      d.circle(7, 9, 5.5, inked("#d8443a", 1.2)),
      d.ellipse(9, 2.5, 2.5, 1.5, { fill: "#3f7a3a" }),
    ];
  });
}

export function pigeon(d: DrawTools, mode: "stand" | "flap" | "sleep"): DrawingSymbol {
  return d.symbol(
    { key: `pigeon-${mode}`, width: 26, height: 22 },
    () => paintPigeon(d, mode),
  );
}

/** A hand lantern, 16×26; the handle (the pivot) at (8, 0), the flame at (8, 15). */
export function lantern(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "lantern", width: 16, height: 26 }, () => [
    d.path(
      [
        ["M", 3, 6],
        ["Q", 8, -4, 13, 6],
      ],
      ink(1.4),
    ),
    d.rect(3, 7, 10, 15, inked("#ffe3a0", 1.4)),
    d.polygon(
      [
        [1, 7],
        [15, 7],
        [8, 3],
      ],
      inked("#3a3a44", 1.2),
    ),
    d.rect(1, 21, 14, 3, inked("#3a3a44", 1.2)),
    d.line(8, 7, 8, 22, ink(0.9)),
  ]);
}

/** A crate of apples, 34×22, carried in front. */
export function crate(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "crate", width: 34, height: 24 }, () => {
    const out: Drawing[] = [];
    for (let i = 0; i < 4; i += 1) out.push(d.circle(6 + i * 7, 8, 4.5, inked(i % 2 === 0 ? "#d8443a" : "#f29a2e", 1)));
    out.push(d.rect(1, 9, 32, 13, inked("#c9a06a", 1.6)));
    out.push(d.line(2, 15, 32, 15, ink(1)));
    return out;
  });
}

export function snail(d: DrawTools, tucked: boolean): DrawingSymbol {
  return d.symbol(
    { key: tucked ? "snail-tucked" : "snail", width: 36, height: 24 },
    () => paintSnail(d, tucked),
  );
}

export function mole(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "mole", width: 40, height: 40 }, () => paintMole(d));
}

export function manhole(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "manhole", width: 62, height: 20 }, () => {
    return [
      d.ellipse(31, 10, 29, 8, inked("#55545e", 1.8)),
      d.ellipse(31, 10, 21, 5, ink(1)),
      d.line(14, 10, 48, 10, ink(1)),
    ];
  });
}

export function letter(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "letter", width: 18, height: 13 }, () => {
    return [
      d.rect(1, 1, 16, 11, inked("#ffffff", 1.2)),
      d.line(1, 1, 9, 7, ink(0.9)),
      d.line(17, 1, 9, 7, ink(0.9)),
      d.rect(12, 3, 3, 3, { fill: "#d8443a" }),
    ];
  });
}

export function wheel(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "wheel", width: 30, height: 30 }, () => {
    return [
      d.circle(15, 15, 13.5, inked("#2b2b33", 1.8)),
      d.circle(15, 15, 6, inked("#c9c9d2", 1.2)),
      d.rect(14, 9, 2, 12, { fill: "#2b2b33" }),
    ];
  });
}

/** The children on the bus, one to a window: who, what they wear on top, where. */
const KIDS: readonly { readonly f: Folk; readonly top: Topper; readonly x: number; readonly lift: number }[] = [
  {
    f: { species: "rabbit", fur: "#f3eee6", muzzle: "#ffffff", shirt: "#f2a7c0", trim: "#d86a8a", hat: "none", arms: { l: [0, 0], r: [0, 0] }, eyes: "happy" },
    top: "bow",
    x: 34,
    lift: 0,
  },
  {
    f: { species: "bear", fur: "#a8784e", muzzle: "#ecd3ad", shirt: "#d8443a", trim: "#f6efe0", hat: "none", arms: { l: [0, 0], r: [0, 0] } },
    top: "tuft",
    x: 76,
    lift: 2,
  },
  {
    f: { species: "pig", fur: "#f4b6b4", muzzle: "#f4b6b4", shirt: "#f2c84b", trim: "#3a6fc0", hat: "none", arms: { l: [0, 0], r: [0, 0] }, eyes: "wide" },
    top: "beanie",
    x: 115,
    lift: 1,
  },
  {
    f: { species: "fox", fur: "#e07a3a", muzzle: "#fff4e6", shirt: "#4aa0a0", trim: "#2f6a6a", hat: "none", arms: { l: [0, 0], r: [0, 0] } },
    top: "glasses",
    x: 151,
    lift: 3,
  },
];

/** The bus windows, left edges and right edges, between the posts. */
const PANES: readonly (readonly [number, number])[] = [
  [12, 56],
  [56, 96],
  [96, 134],
  [134, 168],
  [168, 208],
];

/** The glass, the children and the driver, cut to the windows; lit is the bus at night, its lights on inside. */
function busWindows(d: DrawTools, lit: boolean): Drawing {
  const out: Drawing[] = [];
  const glass = lit
    ? d.linearGradient(0, 14, 0, 48, [
        [0, "#fff0c0"],
        [1, "#ffc874"],
      ])
    : d.linearGradient(0, 14, 0, 48, [
        [0, "#d8eff6"],
        [1, "#bfe2ee"],
      ]);
  const people: Drawing[] = [d.rect(12, 14, 196, 34, { fill: glass })];
  if (lit)
    for (const [a, b] of PANES) people.push(d.rect(a + (b - a) / 2 - 3, 15, 6, 3, { fill: "#fffbe8" }));
  for (const k of KIDS)
    people.push(d.group({ translate: [k.x - 32 * 0.56, 33 - k.lift - 42 * 0.56], scale: 0.56 }, paintBust(d, k.f, k.top)));
  people.push(d.group({ translate: [176, 8], scale: 0.55 }, paintFolk(d, { ...DRIVER, plain: true })));
  if (!lit)
    for (const [a] of PANES)
      people.push(d.line(a + 6, 44, a + 16, 18, { stroke: "rgba(255,255,255,0.55)", strokeWidth: 2 }));
  out.push(d.clip(
    [
      [12, 14],
      [208, 14],
      [208, 48],
      [12, 48],
    ],
    people,
  ));
  for (const [, b] of PANES.slice(0, -1)) out.push(d.line(b, 14, b, 48, ink(1.6)));
  out.push(d.rect(12, 14, 196, 34, ink(2)));
  return out;
}

/** The number 5 bus, 220×100 body (wheels drawn separately), facing right. */
export function bus(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "bus", width: 220, height: 100 }, () => {
    const out: Drawing[] = [];
    // body with window cut-outs: paint the body as four bands around the glass
    out.push(d.rect(2, 2, 216, 12, { fill: "#f2b134" }));
    out.push(d.rect(2, 48, 216, 46, { fill: "#f2b134" }));
    out.push(d.rect(2, 2, 10, 92, { fill: "#f2b134" }));
    out.push(d.rect(208, 2, 10, 92, { fill: "#f2b134" }));
    out.push(busWindows(d, false));
    out.push(d.path(
      [
        ["M", 8, 2],
        ["L", 210, 2],
        ["Q", 218, 2, 218, 12],
        ["L", 218, 94],
        ["L", 2, 94],
        ["L", 2, 8],
        ["Q", 2, 2, 8, 2],
      ],
      ink(2.6),
    ));
    out.push(d.rect(2, 60, 216, 8, inked("#3a5a9a", 1.4)));
    out.push(label(d, "5  ACORN LANE", 92, 80, 11, "#7a3b1a"));
    out.push(d.circle(212, 78, 5, inked("#fff3b0", 1.4)));
    out.push(d.rect(2, 72, 6, 10, inked("#d8443a", 1.2)));
    return out;
  });
}

/** The bus's windows lit from inside, placed over the bus at dusk and night. */
export function busLit(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "bus-lit", width: 220, height: 100 }, () => busWindows(d, true));
}

/** The bench's seat plank, 96×10, drawn over a sitting duck. */
export function benchSeat(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "bench-seat", width: 98, height: 12 }, () =>
    d.rect(1, 2, 96, 8, inked("#8a5a3a", 1.8)),
  );
}

/** A soft glint star for hover cues. */
export function glint(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "glint", width: 24, height: 24 }, () => {
    return [
      d.circle(12, 12, 12, {
        fill: d.radialGradient(12, 12, 12, [
          [0, "rgba(255,255,220,0.95)"],
          [1, "rgba(255,255,220,0)"],
        ]),
      }),
      d.polygon(
        [
          [12, 0],
          [14, 10],
          [24, 12],
          [14, 14],
          [12, 24],
          [10, 14],
          [0, 12],
          [10, 10],
        ],
        { fill: "#fffbe0" },
      ),
    ];
  });
}

/** A warm glow for lamps and windows, drawn with a screen blend. */
export function glow(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "glow", width: 160, height: 160 }, () => {
    return d.circle(80, 80, 80, {
      fill: d.radialGradient(80, 80, 80, [
        [0, "rgba(255,226,140,0.9)"],
        [0.4, "rgba(255,210,120,0.35)"],
        [1, "rgba(255,200,120,0)"],
      ]),
    });
  });
}

const POSES: readonly Pose[] = [
  "baker-lantern",
  "mail-night",
  "mail-night-up",
  "grocer-crate",
  "duck-sleep",
  "baker-idle",
  "baker-reach",
  "baker-up",
  "mail-idle",
  "mail-toss",
  "painter-paint",
  "painter-hang",
  "goat-water",
  "grocer-sweep",
  "grocer-juggle",
  "duck-read",
  "duck-quack",
];

/**
 * Paint every sprite up front. Sprites paint on first use, so without this the
 * first click on each thing pays for its poses mid-animation (a 70 ms hitch).
 * After tick 0 each call is only a lookup.
 */
export function warm(d: DrawTools): void {
  for (const pose of POSES) folk(d, pose);
  for (const b of [false, true]) {
    windowSprite(d, b);
    mailbox(d, b);
    owl(d, b);
    lamp(d, b);
    snail(d, b);
  }
  for (const m of ["paint", "hang", "empty"] as const) ladder(d, m);
  for (const m of ["stand", "flap", "sleep"] as const) pigeon(d, m);
  cat(d, "sit");
  cat(d, "arch");
  dog(d, "stand");
  dog(d, "wet");
  for (const f of [
    loaf,
    wateringCan,
    chimney,
    bucket,
    hydrant,
    apple,
    mole,
    manhole,
    letter,
    wheel,
    bus,
    busLit,
    lantern,
    crate,
    benchSeat,
    glint,
    glow,
  ])
    f(d);
}
