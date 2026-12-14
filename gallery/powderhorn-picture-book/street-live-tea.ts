// Drawing the moving street: cars, buses, people, signal lights, and the night.
import type { Drawing, PathCommand, DrawingSymbol, Vec2, DrawTools } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";
import { ISLET, LAKE } from "./powderhorn-data-tea.js";
import { BLDS, LINE, MAP, STREET_PX, meets, toPx, windowSpots } from "./street-art-tea.js";
import type { Box } from "./street-art-tea.js";
import type { Bus, Car, Kind, Person } from "./street-sim-logic-tea.js";
import { EDGES, LINES, NODES, SIGNAL_NODES, lightAt } from "./street-sim-logic-tea.js";
import { ALLWAY_PTS, CITY_LIGHTS, LAMP_PTS } from "./street-sim-tea.js";
import { GFS } from "./street-local-tea.js";

const MEMORIAL: Vec2 = toPx((GFS.fist[0] ?? 0) / 2, (GFS.fist[1] ?? 0) / 2);

const CAR_COLS = ["#e63946", "#2ea3db", "#f6c445", "#3fb27f", "#7b61c9", "#f28f3b", "#ffffff", "#ff8fc6", "#4a4e69"];
export function carPic(d: DrawTools, col: number): DrawingSymbol {
  return d.symbol({ key: "car", deps: [col] }, () => {
    const c = CAR_COLS[col] ?? "#e63946";
    return [
      d.roundRect(-4.2, -2.3, 8.4, 4.6, 1.8, { fill: c, stroke: LINE, strokeWidth: 0.7 }),
      d.roundRect(-1.9, -1.8, 3.9, 3.6, 1.2, { fill: "rgba(255,255,255,0.35)", stroke: LINE, strokeWidth: 0.45 }),
      d.roundRect(1.9, -1.6, 1.1, 3.2, 0.5, { fill: "#bfe6fa" }),
      d.circle(4, -1.4, 0.55, { fill: "#fff6c8" }), d.circle(4, 1.4, 0.55, { fill: "#fff6c8" }),
      d.circle(-4, -1.5, 0.5, { fill: "#d7263d" }), d.circle(-4, 1.5, 0.5, { fill: "#d7263d" }),
    ];
  });
}
// Metro Transit liveries, seen from above, heading +x. Brand colours:
const MT = { blue: "#0b4ea2", deep: "#13306b", yellow: "#ffc72c", red: "#e4202e", white: "#f7f7f4", glass: "#2b3546", gray: "#8e939c" };
export function busPic(d: DrawTools, ref: string): DrawingSymbol {
  return d.symbol({ key: "bus", deps: [ref] }, () => {
    // Note: /_content/map/notes/Buses.doc.card
    const brt = ref === "B" || ref === "D";
    const badge = (x: number, ring: string, ink: string): Drawing => [
      d.circle(x, 0, 1.75, { fill: ring, stroke: LINE, strokeWidth: 0.3 }),
      d.text(ref, { x, y: 0.15 }, { fontSize: 2.6, fontFamily: "'Arial Rounded MT Bold', sans-serif", fill: ink, align: "center", valign: "middle", overlay: true }),
    ];
    if (!brt) {
      // a 40-ft city bus: a white roof with its air-conditioning pod; along each
      // side, low down, the blue band running into yellow at the front; dark
      // windscreen; yellow round the destination sign
      return [
        d.roundRect(-7.5, -2.6, 15, 5.2, 1.4, { fill: MT.white, stroke: LINE, strokeWidth: 0.7 }),
        [-1, 1].map((sd) => [
          d.rect(-7, sd * 2.6 - (sd > 0 ? 0.75 : 0), 10.5, 0.75, { fill: MT.blue }),
          d.rect(3.5, sd * 2.6 - (sd > 0 ? 0.75 : 0), 3.4, 0.75, { fill: MT.yellow }),
        ]),
        d.roundRect(5.6, -2.3, 1.6, 4.6, 0.6, { fill: MT.glass }),
        d.rect(6.9, -1.4, 0.7, 2.8, { fill: MT.yellow }),
        d.roundRect(-5.8, -1.2, 4, 2.4, 0.5, { fill: "#d7d9dd", stroke: "rgba(40,40,50,0.4)", strokeWidth: 0.25 }),
        badge(1.6, MT.blue, "#ffffff"),
      ];
    }
    // an articulated rapid bus: two sections and a gray accordion; a deep blue
    // roof over white sides (the same brand blue as the city bus's band), a red-then-yellow swoosh across the shoulders behind
    // the front and at the rear corner, and a yellow rear end
    const swoosh = (x: number, w: number): Drawing => [
      d.polygon([[x, -2.6], [x + w, -2.6], [x + w - 2.2, 2.6], [x - 2.2, 2.6]], { fill: MT.red }),
      d.polygon([[x + w, -2.6], [x + w + 1.2, -2.6], [x + w - 1, 2.6], [x + w - 2.2, 2.6]], { fill: MT.yellow }),
    ];
    return [
      d.roundRect(-12, -2.6, 9.6, 5.2, 1.2, { fill: MT.white, stroke: LINE, strokeWidth: 0.7 }), // the rear section
      d.rect(-2.6, -2.2, 1.8, 4.4, { fill: MT.gray, stroke: LINE, strokeWidth: 0.4 }),
      [-2.3, -1.7, -1.1].map((x) => d.line(x, -2.1, x, 2.1, { stroke: "#5f646d", strokeWidth: 0.25 })),
      d.roundRect(-1, -2.6, 13, 5.2, 1.4, { fill: MT.white, stroke: LINE, strokeWidth: 0.7 }), // the front section
      d.rect(-11.4, -2, 8.6, 4, { fill: MT.blue }),
      d.rect(-0.4, -2, 11.4, 4, { fill: MT.blue }),
      d.clip([[-12, -2.6], [-2.4, -2.6], [-2.4, 2.6], [-12, 2.6]], swoosh(-6.4, 1.6)),
      d.clip([[-1, -2.6], [12, -2.6], [12, 2.6], [-1, 2.6]], swoosh(6.2, 1.8)),
      d.roundRect(-12, -2.3, 1, 4.6, 0.4, { fill: MT.yellow }), // the yellow rear end
      d.roundRect(10.6, -2.3, 1.5, 4.6, 0.6, { fill: MT.glass }),
      badge(2.6, "#ffffff", MT.blue),
    ];
  });
}
const SHIRTS = ["#e63946", "#2ea3db", "#f6c445", "#7b61c9", "#3fb27f", "#ff8fc6", "#f28f3b"];
const SCARVES = ["#7b61c9", "#2ea3db", "#e05aa8", "#3fb27f", "#f28f3b", "#1d3557", "#c0392b"];
const PANTS = ["#3a4a6b", "#5a3d2b", "#2b2d3a", "#6b7a8f"];
const HAIR = ["#1e1e1e", "#3a2b3f", "#5a3a22", "#8a4b2a", "#c0502e", "#d9b26a"];
export const SKIN_TONES = ["#f6d5bd", "#eac0a0", "#d9a27c", "#b9805a", "#8d5a3b", "#6a4129", "#4a2c1c"];
export interface Look { readonly kind: Kind; readonly col: number; readonly skin: number; readonly look: number; readonly elder: boolean }
// One everyday person, feet at (0, 0), about 9 px tall at scale 1.
// Note: /_content/map/notes/People.doc.card
export function figure(d: DrawTools, p: Look, pose: number, s: number): Drawing {
  const skin = SKIN_TONES[p.skin % SKIN_TONES.length] ?? "#d9a27c";
  const shirt = SHIRTS[p.col % SHIRTS.length] ?? "#e63946";
  const hair = p.elder ? "#c9c9cf" : HAIR[(p.col + p.skin) % HAIR.length] ?? "#1e1e1e";
  const scarf = p.look === 3;
  const longGarment = scarf ? (p.col % 2 === 0) : p.col % 5 === 0;
  const legA = pose === 0 ? 0.8 : -0.8;
  const head: Drawing = (() => {
    switch (p.look % 6) {
      case 3: // head scarf / hijab, framing the face and falling to the shoulders
        return [
          d.path("M-1.9 -5.6 Q-2.3 -9.4 0 -9.1 Q2.3 -9.4 1.9 -5.6 Z", { fill: SCARVES[(p.col * 3 + p.skin) % SCARVES.length] ?? "#7b61c9", stroke: LINE, strokeWidth: 0.45 }),
          d.ellipse(0, -7.1, 1.05, 1.25, { fill: skin }),
        ];
      case 1:
        return [d.path("M-1.6 -5.9 L-1.7 -7.3 Q0 -9.3 1.7 -7.3 L1.6 -5.9", { fill: hair }), d.circle(0, -7, 1.4, { fill: skin, stroke: LINE, strokeWidth: 0.45 }), d.arc(0, -7.3, 1.5, 180, 360, { fill: hair })];
      case 2:
        return [d.circle(0, -7, 1.5, { fill: skin, stroke: LINE, strokeWidth: 0.45 }), d.arc(0, -7.3, 1.55, 180, 360, { fill: hair }), d.circle(0, -8.9, 0.8, { fill: hair })];
      case 4:
        return [d.circle(0, -7, 1.5, { fill: skin, stroke: LINE, strokeWidth: 0.45 }), d.arc(0, -7.4, 1.6, 180, 360, { fill: shirt === "#2ea3db" ? "#e63946" : "#2ea3db" }), d.rect(0, -7.6, 2.4, 0.6, { fill: shirt === "#2ea3db" ? "#e63946" : "#2ea3db" })];
      case 5:
        return [d.circle(-1.5, -8.1, 0.9, { fill: hair }), d.circle(1.5, -8.1, 0.9, { fill: hair }), d.circle(0, -7, 1.5, { fill: skin, stroke: LINE, strokeWidth: 0.45 }), d.arc(0, -7.3, 1.55, 180, 360, { fill: hair })];
      default:
        return [d.circle(0, -7, 1.5, { fill: skin, stroke: LINE, strokeWidth: 0.45 }), d.arc(0, -7.4, 1.5, 189, 351, { fill: hair })];
    }
  })();
  return d.group({ scale: s }, [
    longGarment
      ? d.polygon([[-1.5, -5.4], [1.5, -5.4], [2.1, 0], [-2.1, 0]], { fill: scarf ? SCARVES[(p.col + 2) % SCARVES.length] ?? shirt : shirt, stroke: LINE, strokeWidth: 0.45, strokeLinejoin: "round" })
      : [
        d.line(-0.5, -2.2, -0.5 + legA, 0, { stroke: PANTS[p.col % PANTS.length] ?? LINE, strokeWidth: 0.9, strokeLinecap: "round" }),
        d.line(0.5, -2.2, 0.5 - legA, 0, { stroke: PANTS[p.col % PANTS.length] ?? LINE, strokeWidth: 0.9, strokeLinecap: "round" }),
        d.roundRect(-1.5, -5.6, 3, 3.8, 1.3, { fill: shirt, stroke: LINE, strokeWidth: 0.5 }),
      ],
    head,
    p.elder && d.line(1.8, -3.2, 2.4, 0, { stroke: "#8a5a35", strokeWidth: 0.5 }),
  ]);
}
export function personPic(d: DrawTools, p: Look, pose: number, flip: boolean): DrawingSymbol {
  return d.symbol({ key: "person", deps: [p.kind, p.col, p.skin, p.look, p.elder, pose, flip] }, () => {
    const f = flip ? -1 : 1;
    const shirt = SHIRTS[p.col % SHIRTS.length] ?? "#e63946";
    if (p.kind === "bike") {
      const skin = SKIN_TONES[p.skin % SKIN_TONES.length] ?? "#d9a27c";
      return d.group({ scale: [f, 1] }, [
        d.ellipse(0, 0.3, 4, 0.9, { fill: "rgba(30,50,20,0.3)" }),
        d.circle(-2.6, -1.6, 1.6, { stroke: LINE, strokeWidth: 0.6, fill: "transparent" }),
        d.circle(2.6, -1.6, 1.6, { stroke: LINE, strokeWidth: 0.6, fill: "transparent" }),
        d.path("M-2.6 -1.6 L0 -1.6 L1.2 -3.8 L-1.4 -3.8 Z M1.2 -3.8 L2.6 -1.6", { stroke: shirt, strokeWidth: 0.6, fill: "transparent" }),
        d.roundRect(-1.6, -7.2, 2.4, 3.6, 1, { fill: shirt, stroke: LINE, strokeWidth: 0.5 }),
        p.look === 3
          ? d.path("M-1.6 -7.2 Q-2 -10.2 -0.2 -10 Q1.6 -10.2 1.2 -7.2 Z", { fill: SCARVES[(p.col * 3 + p.skin) % SCARVES.length] ?? "#7b61c9", stroke: LINE, strokeWidth: 0.4 })
          : [d.circle(-0.2, -8.4, 1.4, { fill: skin, stroke: LINE, strokeWidth: 0.5 }), d.arc(-0.2, -8.8, 1.5, 180, 360, { fill: "#3d7fd6" })],
        p.look === 3 && d.ellipse(-0.1, -8.4, 0.9, 1.05, { fill: skin }),
      ]);
    }
    return [
      d.ellipse(0.6, 0.3, p.kind === "family" ? 4 : 2.2, 0.8, { fill: "rgba(30,50,20,0.3)" }),
      figure(d, p, pose, 1),
      p.kind === "family" && d.group({ translate: [3.6 * f, 0] }, figure(d, { ...p, col: p.col + 3, look: (p.look + 2) % 6 === 3 ? 0 : (p.look + 2) % 6, elder: false }, 1 - pose, 0.62)),
      p.kind === "family" && d.line(1.4 * f, -3.6, 2.8 * f, -2.6, { stroke: SKIN_TONES[p.skin % SKIN_TONES.length] ?? "#d9a27c", strokeWidth: 0.5 }),
      p.kind === "dog" && [
        d.line(1.4, -3.8, 3.8 * f, -1.4, { stroke: LINE, strokeWidth: 0.3 }),
        d.ellipse(4.6 * f, -1.2, 1.7, 0.9, { fill: ["#a0663a", "#2b2b2b", "#e8d7b5", "#c98b4a"][p.col % 4] ?? "#a0663a", stroke: LINE, strokeWidth: 0.4 }),
        d.circle(6 * f, -1.9, 0.8, { fill: ["#a0663a", "#2b2b2b", "#e8d7b5", "#c98b4a"][p.col % 4] ?? "#a0663a", stroke: LINE, strokeWidth: 0.4 }),
        d.line(3 * f, -0.6, 3 * f + (pose === 0 ? 0.4 : -0.4), 0.2, { stroke: LINE, strokeWidth: 0.4 }),
        d.line(5.6 * f, -0.6, 5.6 * f - (pose === 0 ? 0.4 : -0.4), 0.2, { stroke: LINE, strokeWidth: 0.4 }),
      ],
    ];
  });
}
// A car's headlight beam (soft: about half strength) and its tail lights.
export function beamPic(d: DrawTools): DrawingSymbol {
  return d.symbol({ key: "beam" }, () => [
    d.polygon([[4, -2], [22, -7], [22, 7], [4, 2]], { fill: d.linearGradient(4, 0, 22, 0, [[0, "rgba(255,240,180,0.35)"], [1, "rgba(255,240,180,0)"]]) }),
    d.circle(-4.4, -1.5, 1.4, { fill: "rgba(255,60,60,0.8)" }), d.circle(-4.4, 1.5, 1.4, { fill: "rgba(255,60,60,0.8)" }),
  ]);
}

export function vehicles(d: DrawTools, cars: readonly Car[], buses: readonly Bus[], mul: string | null): Drawing {
  const o = (name: string) => (mul === null ? { name, hitPad: 3 } : { name, hitPad: 3, multiply: mul });
  return [
    cars.map((c) => d.group({ translate: [c.x, c.y], rotate: Math.atan2(c.hy, c.hx) * (180 / Math.PI) }, d.use(carPic(d, c.col), 0, 0, o(`car-${c.id}`)))),
    buses.map((b) => d.group({ translate: [b.x, b.y], rotate: Math.atan2(b.hy, b.hx) * (180 / Math.PI) }, d.use(busPic(d, LINES[b.r]?.ref ?? ""), 0, 0, o(`bus-${b.id}`)))),
  ];
}
// `riders`: only the Greenway riders (drawn over the buildings beside the trench), or everyone else
export function people(d: DrawTools, ps: readonly Person[], _active: number, mul: string | null, riders = false): Drawing {
  // everyone not yet indoors: those still out, and those walking to or from their door
  return ps.filter((p) => p.inside < 1 && p.gw === riders).map((p) => {
    const pose = p.pause > 0 ? 0 : Math.floor(p.walked / (p.kind === "bike" ? 6 : 1.6)) % 2;
    const name = `ped-${p.id}`;
    if (p.kind === "bike") {
      // Note: /_content/map/notes/Midtown_Greenway.doc.card
      // riders turn with the path, drawn along the way they travel, shadow and all
      // never upside down: a rider going left is mirrored and turned by
      // (heading − 180°); the tilt is held within ±90° of upright, so on a
      // vertical path the rider lies fully sideways, head to the side
      const pic = personPic(d, p, 0, p.fl);
      const o = mul === null ? { name, hitPad: 3 } : { name, hitPad: 3, multiply: mul };
      let r = p.fl ? p.ha - Math.PI : p.ha;
      r -= Math.round(r / (Math.PI * 2)) * Math.PI * 2;
      r = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, r));
      return d.group({ translate: [Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2], rotate: Math.round(r * 16 / Math.PI) * 11.25 }, d.use(pic, 0, 0, o));
    }
    const pic = personPic(d, p, pose, p.hx < 0);
    return d.use(pic, Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, mul === null ? { name, hitPad: 3 } : { name, hitPad: 3, multiply: mul });
  });
}
// Note: /_content/map/notes/Night.doc.card
export function headlights(d: DrawTools, cars: readonly Car[], buses: readonly Bus[], nt: number): Drawing {
  const b = beamPic(d);
  return d.group({ blend: "screen", opacity: nt, isolate: true }, [
    cars.map((c) => d.group({ translate: [c.x, c.y], rotate: Math.atan2(c.hy, c.hx) * (180 / Math.PI) }, d.use(b, 0, 0))),
    buses.map((c) => d.group({ translate: [c.x, c.y], rotate: Math.atan2(c.hy, c.hx) * (180 / Math.PI), scale: 1.4 }, d.use(b, 0, 0))),
  ]);
}

// ── signal heads ─────────────────────────────────────────────────────────────

const LIT = { g: "#3ddc84", y: "#ffd23f", r: "#ff4d4d" } as const;
export function signalState(t: number): string {
  return SIGNAL_NODES.map((n) => `${lightAt(n, true, t)}${lightAt(n, false, t)}`).join("");
}
const lampOf = (c: string | undefined): "g" | "y" | "r" => (c === "g" || c === "y" ? c : "r");
// `view`: only the corners in it are drawn
export function signals(d: DrawTools, state: string, night: boolean, view?: Box): Drawing {
  return SIGNAL_NODES.map((ni, k) => {
    const n = NODES[ni];
    if (!n || !meets([n.x, n.y, n.x, n.y], view, 30)) return null;
    const ew = lampOf(state[k * 2]);
    const ns = lampOf(state[k * 2 + 1]);
    const w = Math.max(...n.edges.map((e) => EDGES[e]?.walk ?? 15)) / 2;
    // Each head stands upright on its corner, red on top. The north-south head
    // (south-east corner) faces south, toward the viewer: its lit face shows.
    // The east-west head (north-west corner) faces west: seen in profile, a
    // thin housing with its visors pointing west. A soft beam of the lit colour
    // on the road in front of each says the same.
    const head = (x: number, y: number, L: "g" | "y" | "r", dx: number, dy: number): Drawing => {
      const slots: ("r" | "y" | "g")[] = ["r", "y", "g"];
      const bx = x + dx * 1.6, by = y + dy * 1.6; // the beam leaves the head's face
      const px = -dy, py = dx;
      return [
        d.polygon([[bx + px * 0.9, by + py * 0.9 - 2.2], [bx + dx * 7 + px * 2.6, by + dy * 7 + py * 2.6 - 2.2], [bx + dx * 7 - px * 2.6, by + dy * 7 - py * 2.6 - 2.2], [bx - px * 0.9, by - py * 0.9 - 2.2]], { fill: `${LIT[L]}${night ? "66" : "40"}` }),
        d.line(x, y - 1, x, y + 4, { stroke: "#5c5c66", strokeWidth: 0.7 }),
        dx !== 0 ? [
          // seen from the side: a thin housing with three visors sticking out
          // toward the face, and the lenses bulging out under them
          d.roundRect(x - 0.55, y - 7.6, 1.1, 6.8, 0.5, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.35 }),
          slots.map((sl, i) => {
            const cy = y - 6.4 + i * 2.2;
            return [
              // Note: /_content/map/notes/Traffic.doc.card
              // each lens bulges out of the housing's face under its visor; the lit one glows
              d.path([["M", x + dx * 0.5, cy - 0.7], ["Q", x + dx * 1.35, cy - 0.7, x + dx * 1.35, cy], ["Q", x + dx * 1.35, cy + 0.7, x + dx * 0.5, cy + 0.7], ["Z"]], { fill: sl === L ? LIT[sl] : "#4a4c5a", stroke: LINE, strokeWidth: 0.2 }),
              sl === L && d.circle(x + dx * 1.0, cy - 0.25, 0.22, { fill: "rgba(255,255,255,0.8)" }),
              d.line(x + dx * 0.55, cy - 0.8, x + dx * 1.9, cy - 0.5, { stroke: "#2b2d3a", strokeWidth: 0.45, strokeLinecap: "round" }),
              sl === L && night && d.circle(x + dx * 1.4, cy, 2.4, { fill: d.radialGradient(x + dx * 1.4, cy, 2.4, [[0, `${LIT[sl]}66`], [1, `${LIT[sl]}00`]]) }),
            ];
          }),
        ] : [
        d.roundRect(x - 1.3, y - 7.6, 2.6, 6.8, 1, { fill: "#2b2d3a", stroke: LINE, strokeWidth: 0.4 }),
        slots.map((sl, i) => {
          const cx = x, cy = y - 6.4 + i * 2.2;
          return [
            sl === L && night && d.circle(cx, cy, 4, { fill: d.radialGradient(cx, cy, 4, [[0, `${LIT[sl]}aa`], [1, `${LIT[sl]}00`]]) }),
            d.circle(cx, cy, 0.75, { fill: sl === L ? LIT[sl] : "#4a4c5a" }),
          ];
        }),
        ],
      ];
    };
    const pic = d.symbol({ key: "signal", deps: [ni, ew, ns, night] }, () => [head(-w, -w, ew, -1, 0), head(w, w, ns, 0, 1)]);
    return d.use(pic, n.x, n.y);
  });
}

// ── stop signs ───────────────────────────────────────────────────────────────

// One sign per all-way-stop intersection, on its south-east corner, in the
// middle of the sidewalk.
// The intersection nodes with an OpenStreetMap all-way stop (stop=all) near them.
const ALLWAY_NODES = new Set<number>();
for (let k = 0; k < ALLWAY_PTS.length; k += 2) {
  const p = toPx((ALLWAY_PTS[k] ?? 0) / 2, (ALLWAY_PTS[k + 1] ?? 0) / 2);
  let bi = -1, bd = 25;
  for (const [i, n] of NODES.entries()) { const d = Math.hypot(n.x - p[0], n.y - p[1]); if (d < bd && !n.signal) { bd = d; bi = i; } }
  if (bi >= 0) ALLWAY_NODES.add(bi);
}
// Note: /_content/map/notes/Traffic.doc.card
export const STOP_SIGNS: Vec2[] = [...ALLWAY_NODES].flatMap((i) => {
  const n = NODES[i];
  if (!n) return [];
  const es = n.edges.map((e) => EDGES[e]).filter((e): e is NonNullable<typeof e> => !!e);
  const o = Math.max(...es.map((e) => (e.w / 2 + e.walk / 2) / 2));
  const stop: Vec2 = [n.x + o, n.y + o];
  return [stop];
}).reduce<Vec2[]>((kept, p) => {
  if (Math.hypot(p[0] - MEMORIAL[0], p[1] - MEMORIAL[1]) < 30) return kept;
  if (kept.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 30)) return kept;
  return [...kept, p];
}, []);
export function stopSigns(d: DrawTools): Drawing {
  return STOP_SIGNS.map(([x, y]) => {
    const oct = Array.from({ length: 8 }, (_, j): Vec2 => [x + Math.cos(Math.PI / 8 + (j * Math.PI) / 4) * 2.2, y - 6 + Math.sin(Math.PI / 8 + (j * Math.PI) / 4) * 2.2]);
    return [d.line(x, y - 4, x, y + 0.5, { stroke: "#7a7a80", strokeWidth: 0.7 }), d.polygon(oct, { fill: "#d7263d", stroke: "#ffffff", strokeWidth: 0.5 })];
  });
}

// ── night ────────────────────────────────────────────────────────────────────

const lamps = (() => {
  const mapped: Vec2[] = [];
  for (let k = 0; k < CITY_LIGHTS.length; k += 2) mapped.push(toPx((CITY_LIGHTS[k] ?? 0) / 2, (CITY_LIGHTS[k + 1] ?? 0) / 2));
  for (let k = 0; k < LAMP_PTS.length; k += 2) {
    const p = toPx((LAMP_PTS[k] ?? 0) / 2, (LAMP_PTS[k + 1] ?? 0) / 2);
    if (!mapped.some((q) => Math.abs(q[0] - p[0]) < 4 && Math.abs(q[1] - p[1]) < 4)) mapped.push(p);
  }
  const out = [...mapped];
  for (const s of STREET_PX) {
    if (s.c > 2) continue;
    const off = s.c === 0 ? 10 : 8;
    let acc = 0;
    let side = 1;
    for (let i = 0; i + 1 < s.pts.length; i++) {
      const a = s.pts[i] ?? [0, 0];
      const b = s.pts[i + 1] ?? a;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L === 0) continue;
      for (let d = (46 - acc) % 46; d < L; d += 46) {
        const p: Vec2 = [a[0] + ((b[0] - a[0]) * d) / L - ((b[1] - a[1]) / L) * off * side, a[1] + ((b[1] - a[1]) * d) / L + ((b[0] - a[0]) / L) * off * side];
        side = -side;
        if (p[0] < MAP.x || p[0] > MAP.x + MAP.w || p[1] < MAP.y || p[1] > MAP.y + MAP.h) continue;
        if (out.some((q) => Math.abs(q[0] - p[0]) < 24 && Math.abs(q[1] - p[1]) < 24)) continue;
        out.push(p);
      }
      acc = (acc + L) % 46;
    }
  }
  return out;
})();

// The night's lights: lamps, lit windows and the lamps' reflections in the lake.
// Note: /_content/map/notes/Performance.doc.card
export function nightLights(d: DrawTools): Drawing {
  const lake = Array.from({ length: LAKE.length >> 1 }, (_, k): Vec2 => toPx((LAKE[k * 2] ?? 0) / 2, (LAKE[k * 2 + 1] ?? 0) / 2));
  const islet = Array.from({ length: ISLET.length >> 1 }, (_, k): Vec2 => toPx((ISLET[k * 2] ?? 0) / 2, (ISLET[k * 2 + 1] ?? 0) / 2));
  const lakeC: Vec2 = [lake.reduce((a, p) => a + p[0], 0) / lake.length, lake.reduce((a, p) => a + p[1], 0) / lake.length];
  const shoreLights = lamps.filter((p) => Math.hypot(p[0] - lakeC[0], p[1] - lakeC[1]) < 190);
  const wins: PathCommand[] = [];
  for (const b of BLDS) {
    if (hash(b.i, 41) > (b.kind === 0 ? 0.45 : 0.7)) continue;
    for (const [x, y] of windowSpots(b)) {
      if (hash(x, y, 42) > 0.6) continue;
      wins.push(["M", x - 1, y - 1], ["L", x + 1, y - 1], ["L", x + 1, y + 1], ["L", x - 1, y + 1], ["Z"]);
    }
  }
  return [
    lamps.map(([x, y]) => d.circle(x, y, 16, { fill: d.radialGradient(x, y, 16, [[0, "rgba(255,214,140,0.55)"], [0.45, "rgba(255,190,110,0.22)"], [1, "rgba(255,190,110,0)"]]) })),
    lamps.map(([x, y]) => d.circle(x, y, 1.1, { fill: "#fff4c8" })),
    d.path(wins, { fill: "#ffd27a" }),
    // reflections of the shore lights on the lake
    d.clip(lake, [
      shoreLights.map(([x, y]) => {
        const ty = y + (lakeC[1] - y) * 0.15 + 6;
        return d.ellipse(x, ty + 8, 1.6, 9, { fill: d.linearGradient(x, ty, x, ty + 18, [[0, "rgba(255,210,130,0.6)"], [1, "rgba(255,210,130,0)"]]) });
      }),
      d.polygon(islet, { fill: "rgba(0,0,0,0)" }),
    ]),
  ];
}
