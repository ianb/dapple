// The drawings: fourteen lake creatures in side view, each about 100 units long, facing right, drawn around its
// middle. The scene and the web both place these through symbols. Also the five signs a hunter from above gives
// before it is seen: a shadow, a hull, two legs, a trail of bubbles, a paddling oval.
import type { Drawing, DrawTools, Vec2 } from "@ianb/dapple";

export type Id =
  | "algae" | "zoop" | "mayfly" | "cray" | "minnow" | "gill" | "perch" | "walleye" | "pike"
  | "loon" | "osprey" | "heron" | "otter" | "angler";

const DARK = "#1d2a2c";

interface Fish {
  readonly len: number;
  readonly h: number;
  readonly back: string;
  readonly belly: string;
  readonly fin: string;
  /** Fins as polygons, drawn behind the body. */
  readonly fins: readonly (readonly Vec2[])[];
  readonly eye: Vec2;
  readonly eyeR: number;
  readonly eyeFill?: string;
  readonly outline?: readonly Vec2[];
}

function fishOutline(len: number, h: number): Vec2[] {
  return [
    [len * 0.5, 1], [len * 0.36, -h * 0.62], [len * 0.1, -h], [-len * 0.2, -h * 0.8], [-len * 0.4, -h * 0.26],
    [-len * 0.4, h * 0.26], [-len * 0.2, h * 0.75], [len * 0.1, h], [len * 0.36, h * 0.62],
  ];
}

/** A fish: fins, tail, a body in two tones, then whatever marks it, clipped to the body. */
function fish(d: DrawTools, f: Fish, marks: Drawing): Drawing {
  const pts = f.outline ?? fishOutline(f.len, f.h);
  const body = d.curvePath(pts, true);
  const tx = -f.len * 0.38;
  return [
    f.fins.map((fin) => d.polygon(fin, { fill: f.fin })),
    d.polygon([[tx, -f.h * 0.22], [tx - f.len * 0.16, -f.h * 0.85], [tx - f.len * 0.1, 0], [tx - f.len * 0.16, f.h * 0.85], [tx, f.h * 0.22]], { fill: f.fin }),
    d.path(body, { fill: f.back }),
    d.clip(body, [
      d.ellipse(0, f.h * 1.05, f.len * 0.6, f.h * 0.85, { fill: f.belly }),
      marks,
    ]),
    d.circle(f.eye[0], f.eye[1], f.eyeR, { fill: f.eyeFill ?? "#e9e4c8" }),
    d.circle(f.eye[0] + f.eyeR * 0.15, f.eye[1], f.eyeR * 0.55, { fill: DARK }),
  ];
}

function minnow(d: DrawTools): Drawing {
  return fish(d, {
    len: 100, h: 15, back: "#6f7a62", belly: "#d9d6c0", fin: "#8b927c", eye: [36, -3], eyeR: 3.6,
    fins: [[[8, -13], [-4, -27], [-16, -24], [-16, -11]], [[-12, 11], [-20, 22], [-28, 18], [-26, 8]], [[22, 9], [14, 20], [8, 10]]],
    outline: [[50, 0], [42, -10], [14, -15], [-20, -12], [-40, -4], [-40, 4], [-20, 11], [14, 15], [42, 10]],
  }, [
    d.line(-40, 0, 34, 0, { stroke: "#3d4638", strokeWidth: 3.5, opacity: 0.8 }),
  ]);
}

function gill(d: DrawTools): Drawing {
  return [
    fish(d, {
      len: 100, h: 34, back: "#59694f", belly: "#d08a4a", fin: "#55604c", eye: [33, -8], eyeR: 4.6,
      fins: [[[24, -26], [14, -42], [-6, -46], [-26, -40], [-34, -20], [-20, -26]], [[-4, 30], [-16, 44], [-32, 34], [-34, 16]], [[18, 22], [8, 40], [0, 26]]],
      outline: [[50, 0], [40, -16], [16, -33], [-14, -31], [-38, -9], [-38, 9], [-14, 31], [16, 33], [40, 14]],
    }, [
      [-22, -8, 6, 20].map((x) => d.line(x, -34, x - 3, 22, { stroke: "#3c4a3a", strokeWidth: 5, opacity: 0.45 })),
      d.ellipse(34, 6, 13, 9, { fill: "#5f86a6", opacity: 0.75 }),
    ]),
    // The dark ear flap that names the fish's cousins, and a pectoral fin.
    d.ellipse(19, -7, 5, 6.5, { fill: "#14191c" }),
    d.polygon([[12, 6], [-6, 14], [10, 15]], { fill: "#8d9a7a", opacity: 0.9 }),
  ];
}

function perch(d: DrawTools): Drawing {
  return [
    fish(d, {
      len: 100, h: 19, back: "#8c8a3c", belly: "#e8dfae", fin: "#7c7a44", eye: [36, -5], eyeR: 4,
      fins: [[[22, -14], [14, -34], [2, -30], [-6, -17]], [[-8, -16], [-14, -28], [-28, -24], [-30, -12]]],
      outline: [[50, 1], [40, -9], [18, -19], [-12, -17], [-40, -5], [-40, 5], [-14, 14], [14, 18], [40, 9]],
    }, [
      [-30, -18, -6, 6, 18, 29].map((x) => d.polygon([[x - 4, -22], [x + 4, -22], [x + 1, 7], [x - 1, 7]], { fill: "#3b4024", opacity: 0.85 })),
    ]),
    // Orange lower fins.
    d.polygon([[18, 12], [10, 28], [2, 14]], { fill: "#d9772e" }),
    d.polygon([[-12, 12], [-20, 25], [-28, 10]], { fill: "#d9772e" }),
  ];
}

function walleye(d: DrawTools): Drawing {
  return [
    fish(d, {
      len: 100, h: 14.5, back: "#6f6a3e", belly: "#e6e1c4", fin: "#77734a", eye: [36, -4], eyeR: 5, eyeFill: "#f3f2e6",
      fins: [[[20, -11], [10, -29], [-2, -25], [-6, -13]], [[-10, -12], [-16, -24], [-30, -19], [-32, -9]], [[-14, 10], [-22, 21], [-30, 8]], [[14, 11], [6, 22], [0, 12]]],
      outline: [[50, 1], [40, -8], [16, -14.5], [-14, -13], [-40, -4], [-40, 4], [-14, 11], [14, 13], [40, 8]],
    }, [
      [-28, -10, 8].map((x) => d.ellipse(x, -13, 9, 7, { fill: "#3f3d27", opacity: 0.6 })),
    ]),
    // The white tip of the lower tail, the mark anglers look for.
    d.polygon([[-51, 6], [-54, 12.5], [-47, 8]], { fill: "#f7f5ea" }),
  ];
}

function pike(d: DrawTools): Drawing {
  const spots: Vec2[] = [];
  for (let i = 0; i < 16; i++) spots.push([-36 + i * 4.6 + (i % 2) * 1.5, -4 + ((i * 7) % 3) * 4]);
  return fish(d, {
    len: 100, h: 10, back: "#56683f", belly: "#dfe0bf", fin: "#6f7446", eye: [33, -3], eyeR: 3,
    fins: [[[-20, -8], [-28, -20], [-38, -17], [-38, -5]], [[-20, 8], [-29, 19], [-38, 15], [-38, 5]], [[14, 7], [4, 16], [0, 8]]],
    // A long flat snout like a duck's bill.
    outline: [[52, 2], [42, -3], [28, -8], [0, -10], [-28, -9], [-40, -4.5], [-40, 4.5], [-28, 8.5], [0, 9.5], [28, 7.5], [44, 5]],
  }, spots.map(([x, y]) => d.ellipse(x, y, 2.4, 1.3, { fill: "#d8dba6", opacity: 0.85 })));
}

function cray(d: DrawTools): Drawing {
  const shell = "#8a4a2e";
  const dark = "#5e2f1e";
  return [
    // Walking legs and feelers behind the shell.
    [-6, 4, 14, 22].map((x) => d.polyline([[x, 6], [x + 4, 16], [x + 1, 24]], { stroke: dark, strokeWidth: 2.5 })),
    d.curve([[40, -8], [58, -22], [70, -40]], false, { stroke: dark, strokeWidth: 1.5 }),
    d.curve([[40, -6], [62, -12], [78, -24]], false, { stroke: dark, strokeWidth: 1.5 }),
    // The tail: five plates and a fan.
    [0, 1, 2, 3, 4].map((i) => d.ellipse(-12 - i * 8, -2 + i * 1.6, 7, 9.5 - i * 0.8, { fill: i % 2 === 0 ? shell : "#9a5636" })),
    d.polygon([[-46, 0], [-62, -6], [-64, 6], [-58, 12], [-46, 10]], { fill: dark }),
    d.curve([[-6, -13], [16, -15], [36, -10], [44, -3], [34, 5], [10, 8], [-6, 7]], true, { fill: shell }),
    d.circle(38, -8, 2.3, { fill: "#16100c" }),
    // The claw arm and claw, held out in front.
    d.polyline([[26, 4], [40, 13], [52, 8]], { stroke: dark, strokeWidth: 4.5, strokeLinejoin: "round" }),
    d.curve([[50, 2], [64, -2], [80, 2], [66, 8], [52, 12]], true, { fill: "#9a5636" }),
    d.polygon([[60, 9], [78, 8], [64, 14]], { fill: dark }),
  ];
}

function mayfly(d: DrawTools): Drawing {
  const tan = "#b59a62";
  const dark = "#6d5a32";
  return [
    // Three tails and feathery gills along the back.
    [-9, 0, 9].map((dy) => d.line(-30, 0, -54, dy, { stroke: dark, strokeWidth: 1.6 })),
    [-24, -17, -10, -3, 4].map((x) => d.line(x, -5, x - 6, -15, { stroke: "#cdbd92", strokeWidth: 3 })),
    [8, 18, 28].map((x) => d.polyline([[x, 4], [x + 3, 13], [x - 2, 19]], { stroke: dark, strokeWidth: 2.2 })),
    d.curve([[-32, 0], [-10, -6], [20, -8], [38, -5], [44, 0], [38, 5], [20, 7], [-10, 5]], true, { fill: tan }),
    [-20, -11, -2, 7].map((x) => d.line(x, -6, x, 5, { stroke: dark, strokeWidth: 1.2, opacity: 0.7 })),
    d.circle(38, -2, 2.2, { fill: "#1b1710" }),
    // Tusks, for digging its burrow.
    d.line(42, 2, 54, -1, { stroke: dark, strokeWidth: 2 }),
    d.line(42, 4, 53, 6, { stroke: dark, strokeWidth: 2 }),
  ];
}

function flea(d: DrawTools, x: number, y: number, s: number): Drawing {
  return d.group({ translate: [x, y], scale: s }, [
    d.ellipse(0, 0, 9, 11, { fill: "#f1efe2", stroke: "#7f8b88", strokeWidth: 1.4, opacity: 0.92 }),
    d.ellipse(-1, 2, 4, 6, { fill: "#9db47a", opacity: 0.8 }),
    d.circle(4, -8, 2, { fill: DARK }),
    d.polyline([[2, -10], [10, -18], [16, -15]], { stroke: "#7f8b88", strokeWidth: 1.3 }),
    d.line(10, -18, 13, -24, { stroke: "#7f8b88", strokeWidth: 1.3 }),
    d.line(-2, 11, -4, 18, { stroke: "#7f8b88", strokeWidth: 1.3 }),
  ]);
}

function zoop(d: DrawTools): Drawing {
  return [flea(d, -28, 8, 1.1), flea(d, 4, -12, 1.35), flea(d, 30, 12, 0.95), flea(d, -6, 24, 0.7), flea(d, 34, -20, 0.7)];
}

function algae(d: DrawTools): Drawing {
  const greens = ["#5f8f3e", "#7ba646", "#4c7a3a"];
  const strands: readonly (readonly Vec2[])[] = [
    [[-34, 26], [-40, 4], [-30, -14], [-36, -30]],
    [[-16, 26], [-12, 6], [-20, -12], [-12, -34]],
    [[2, 26], [-2, 8], [8, -8], [2, -26]],
    [[20, 26], [26, 8], [16, -10], [24, -32]],
    [[36, 26], [34, 10], [42, -4], [36, -20]],
  ];
  return [
    strands.map((s, i) => d.curve(s, false, { stroke: greens[i % 3] ?? "#5f8f3e", strokeWidth: 5, strokeLinecap: "round" })),
    [[-26, -4], [-4, -18], [12, 4], [30, -14], [-12, 12], [28, 14]].map(([x, y]) => d.circle(x ?? 0, y ?? 0, 3.2, { fill: "#9cc45a" })),
  ];
}

function loon(d: DrawTools): Drawing {
  const black = "#1c2224";
  const spots: Vec2[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) spots.push([-36 + c * 8 + r * 3, -11 + r * 5.5]);
  return [
    d.curve([[-52, -3], [-30, -15], [6, -18], [28, -10], [34, 3], [10, 10], [-30, 8]], true, { fill: black }),
    d.clip(d.curvePath([[-52, -3], [-30, -15], [6, -18], [28, -10], [34, 3], [10, 10], [-30, 8]], true), [
      spots.map(([x, y]) => d.rect(x, y, 3.4, 2.6, { fill: "#f2f2ec" })),
      d.ellipse(22, 9, 20, 7, { fill: "#f2f2ec" }),
    ]),
    // Neck and head.
    d.curve([[18, -10], [26, -30], [40, -37], [48, -30], [42, -20], [36, -6]], true, { fill: black }),
    [0, 1, 2, 3].map((i) => d.line(25 + i * 3.2, -17, 25.5 + i * 3.2, -10, { stroke: "#f2f2ec", strokeWidth: 1.5 })),
    d.polygon([[46, -34], [70, -29], [46, -25]], { fill: "#2f3a3d" }),
    d.circle(42, -31, 2.1, { fill: "#b3261e" }),
  ];
}

function osprey(d: DrawTools): Drawing {
  const brown = "#4f3d2c";
  return [
    // Two long wings, bent at the wrist.
    d.polygon([[-6, -6], [-34, -34], [-64, -30], [-52, -20], [-30, -14], [-10, 4]], { fill: brown }),
    d.polygon([[8, -8], [34, -40], [66, -40], [54, -28], [32, -18], [12, 2]], { fill: brown }),
    // Tail, pale body, legs with the feet held open.
    d.polygon([[-12, 4], [-34, 16], [-28, 24], [-6, 12]], { fill: "#6b5540" }),
    d.curve([[-14, -4], [4, -12], [20, -8], [22, 4], [6, 12], [-10, 8]], true, { fill: "#f1eee2" }),
    d.polyline([[2, 10], [4, 26]], { stroke: "#c9b98a", strokeWidth: 3.5 }),
    d.polyline([[10, 9], [14, 24]], { stroke: "#c9b98a", strokeWidth: 3.5 }),
    [[4, 26], [14, 24]].map(([x, y]) => [-5, 0, 5].map((k) => d.line(x ?? 0, y ?? 0, (x ?? 0) + k, (y ?? 0) + 8, { stroke: DARK, strokeWidth: 1.8 }))),
    // White head with the dark stripe through the eye, and a hooked bill.
    d.circle(26, -8, 8.5, { fill: "#f1eee2" }),
    d.line(19, -10, 34, -8, { stroke: brown, strokeWidth: 3.2 }),
    d.circle(28, -9.5, 1.8, { fill: "#e0b021" }),
    d.polygon([[33, -7], [41, -3], [36, 0], [33, -2]], { fill: DARK }),
  ];
}

function heron(d: DrawTools): Drawing {
  const slate = "#6f8494";
  return [
    d.line(-4, 6, -8, 50, { stroke: "#5b5a48", strokeWidth: 2.6 }),
    d.line(4, 6, 6, 50, { stroke: "#5b5a48", strokeWidth: 2.6 }),
    d.curve([[-34, 0], [-18, -14], [6, -16], [18, -6], [10, 8], [-12, 10]], true, { fill: slate }),
    d.polygon([[-34, 0], [-46, 12], [-22, 8]], { fill: "#566a78" }),
    // The neck, an S.
    d.curve([[12, -8], [22, -22], [10, -34], [16, -48]], false, { stroke: "#8fa2ae", strokeWidth: 6.5, strokeLinecap: "round" }),
    d.ellipse(19, -50, 7, 5, { fill: "#eef0ee" }),
    d.curve([[14, -53], [4, -55], [-6, -50]], false, { stroke: DARK, strokeWidth: 2.4 }),
    d.polygon([[24, -53], [48, -48], [24, -47]], { fill: "#d9a334" }),
    d.circle(21, -51, 1.4, { fill: "#d9c21a" }),
  ];
}

function otter(d: DrawTools): Drawing {
  const brown = "#5a4332";
  return [
    d.curve([[54, -3], [46, -11], [30, -11], [0, -12], [-30, -8], [-58, -4], [-86, 1], [-58, 5], [-30, 8], [0, 10], [30, 8], [48, 6]], true, { fill: brown }),
    d.curve([[52, 1], [44, 7], [26, 9], [12, 6], [30, 2]], true, { fill: "#c9b79b" }),
    // Paws, ear, eye, nose, whiskers.
    d.polygon([[14, 8], [8, 20], [18, 18], [22, 8]], { fill: "#463325" }),
    d.polygon([[-36, 7], [-46, 18], [-36, 17], [-28, 8]], { fill: "#463325" }),
    d.circle(36, -11, 3, { fill: "#463325" }),
    d.circle(44, -5, 1.8, { fill: "#120d09" }),
    d.circle(54, -2, 2.4, { fill: "#120d09" }),
    [-3, 2, 7].map((dy) => d.line(50, 2, 62, 2 + dy, { stroke: "#e8e2d4", strokeWidth: 1 })),
  ];
}

function angler(d: DrawTools): Drawing {
  return [
    // A rod and its line.
    d.line(4, -18, 46, -44, { stroke: "#3b332a", strokeWidth: 2 }),
    d.line(46, -44, 50, 22, { stroke: "#6f7b7d", strokeWidth: 1 }),
    // The seated figure: coat, head, cap.
    d.roundRect(-14, -26, 18, 24, 5, { fill: "#7a3e36" }),
    d.circle(-5, -33, 6.5, { fill: "#d7b592" }),
    d.polygon([[-12, -36], [4, -36], [10, -33], [-12, -33]], { fill: "#39424a" }),
    d.line(-2, -18, 8, -16, { stroke: "#7a3e36", strokeWidth: 4, strokeLinecap: "round" }),
    // The boat.
    d.polygon([[-50, -4], [50, -4], [40, 12], [-40, 12]], { fill: "#5d6f5a" }),
    d.line(-50, -4, 50, -4, { stroke: "#3f4c3d", strokeWidth: 2.5 }),
  ];
}

export function creatureArt(d: DrawTools, id: Id): Drawing {
  switch (id) {
    case "algae": return algae(d);
    case "zoop": return zoop(d);
    case "mayfly": return mayfly(d);
    case "cray": return cray(d);
    case "minnow": return minnow(d);
    case "gill": return gill(d);
    case "perch": return perch(d);
    case "walleye": return walleye(d);
    case "pike": return pike(d);
    case "loon": return loon(d);
    case "osprey": return osprey(d);
    case "heron": return heron(d);
    case "otter": return otter(d);
    case "angler": return angler(d);
  }
}

export type Sign = "shadow" | "hull" | "legs" | "bubbles" | "paddler";

const SHADE = "#1f3438";

/** What a hunter from above shows before it is seen. Drawn around a point on the surface, which is y = 0. */
export function signArt(d: DrawTools, sign: Sign): Drawing {
  switch (sign) {
    case "shadow":
      // A winged darkness on the bright surface, and the dimmer water under it.
      return [
        d.polygon([[-60, 0], [60, 0], [120, 300], [-120, 300]], { fill: d.linearGradient(0, 0, 0, 300, [[0, "rgba(20,40,46,0.30)"], [1, "rgba(20,40,46,0)"]]) }),
        d.polygon([[-70, 0], [-30, -5], [0, -2], [30, -5], [70, 0], [30, 5], [0, 3], [-30, 5]], { fill: SHADE, opacity: 0.8 }),
      ];
    case "hull":
      // A boat from below, a line, and a minnow that hangs too still.
      return [
        d.curve([[-90, 0], [-60, 9], [0, 13], [60, 9], [90, 0]], false, { fill: SHADE, opacity: 0.85 }),
        d.line(30, 10, 30, 146, { stroke: "#dfe8e4", strokeWidth: 1, opacity: 0.8 }),
      ];
    case "legs":
      return [
        d.line(-7, -10, -9, 190, { stroke: "#4b4a3a", strokeWidth: 3 }),
        d.line(9, -10, 12, 196, { stroke: "#4b4a3a", strokeWidth: 3 }),
        [-8, 10].map((x) => d.ellipse(x, 0, 16, 2.5, { stroke: "#eef5f2", strokeWidth: 1.2, opacity: 0.8 })),
      ];
    case "bubbles":
      return [
        d.ellipse(0, 0, 26, 3, { stroke: "#eef5f2", strokeWidth: 1.4, opacity: 0.8 }),
        [[2, 14, 4], [8, 30, 3], [18, 44, 4.5], [30, 56, 3], [44, 64, 4], [60, 70, 2.5], [74, 72, 3.5]].map(([x, y, r]) =>
          d.circle(x ?? 0, y ?? 0, r ?? 3, { stroke: "#eef5f2", strokeWidth: 1.2, fill: "rgba(238,245,242,0.25)" })),
      ];
    case "paddler":
      // A floating bird seen from underneath: an oval and two feet set far back.
      return [
        d.ellipse(0, 3, 46, 9, { fill: SHADE, opacity: 0.85 }),
        d.polygon([[-30, 10], [-42, 30], [-30, 34], [-24, 14]], { fill: SHADE, opacity: 0.85 }),
        d.polygon([[-20, 11], [-26, 32], [-14, 33], [-13, 13]], { fill: SHADE, opacity: 0.85 }),
      ];
  }
}
