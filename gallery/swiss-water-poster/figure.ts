// The water cycle as a Swiss poster: one grid, one sans-serif, black and one blue on paper. Two views,
// with a morph between them. Flows: the yearly flows (Trenberth et al. 2007, thousands of km³) as arcs
// whose thickness is the flow: the sea's own loop, the land's own loop, and one thin ring that carries
// water inland over the top and back to the sea underneath. Stores: how much water each place holds
// (Shiklomanov 1993) as squares whose area is the volume. In the morph the sea's ruled block grows into
// its square, the land line drops into the ground-water square, and every flow arc shrinks into the
// speck that is the air: all of that flow passes through a store that small.
import type { Wake, AcceptsDecl, DeepReadonly, Msg, ParamValues, ParamsDecl, RootDrawing, DrawTools } from "@ianb/dapple";
import { clamp, ease, lerp } from "@ianb/dapple/motion";

const params = {
  view: { notify: true, type: "select", options: ["Flows", "Stores"] as const, default: "Flows", label: "View" },
} as const satisfies ParamsDecl;

export const accepts = { time: "request", params } as const satisfies AcceptsDecl;
type Params = ParamValues<typeof params>;
export const size = { width: 1000, height: 1414 };
/** t runs 0 (flows) to 1 (stores); it moves toward the chosen view a little each tick */
export interface Model { readonly t: number; readonly target: number }
export function init(): Model { return { t: 0, target: 0 }; }
const STEP = 1 / 84;
export function wake(model: DeepReadonly<Model>): Wake {
  return model.t === model.target ? "never" : "next";
}

export function update(m: DeepReadonly<Model>, msg: Msg<typeof accepts>): Model {
  if (msg.type === "param" && msg.name === "view") return { ...m, target: msg.value === "Stores" ? 1 : 0 };
  if (msg.type === "tick" && m.t !== m.target) return { ...m, t: m.t < m.target ? Math.min(m.target, m.t + STEP) : Math.max(m.target, m.t - STEP) };
  return m;
}

const PAPER = "#f1eee6", INK = "#141414", BLUE = "#1f45d0";
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";
// grid: 64 px margins, six columns, 16 px gutters
const M = 64, G = 16, COL = (1000 - 2 * M - 5 * G) / 6;
const colX = (i: number): number => M + i * (COL + G);
const span = (n: number): number => n * COL + (n - 1) * G;
// the flows, in thousands of km³ a year, and px per thousand km³
const K = 0.24;
const SEA_LOOP = 373, INLAND = 40, LAND_LOOP = 73, BACK = 40;
const BASE = 905, COAST = 500, R = 340;
// the two loops nest inside the ring: the sea's on the sea side, the land's on the land side
const seaLoop = { x: COAST - 150, r: 118 }, landLoop = { x: COAST + 160, r: 82 };
// the stores, in thousands of km³, as squares: px² per thousand km³
const SEA_SIDE = 640, KA = SEA_SIDE * SEA_SIDE / 1338000;
const side = (vol: number): number => Math.max(1, Math.sqrt(vol * KA));
const FLOOR = BASE + R;
const SEA_SQ = { x: 0, y: FLOOR - SEA_SIDE, w: SEA_SIDE, h: SEA_SIDE };
const GROUND = { vol: 23400, x: 668 }, ICE = { vol: 24064, x: 770 };
const SMALL = [
  { name: "Lakes", vol: 176, y: 930 },
  { name: "Soil", vol: 16.5, y: 970 },
  { name: "Air", vol: 12.9, y: 1010 },
  { name: "Rivers", vol: 2.1, y: 1050 },
] as const;
const AIR = { x: colX(5) + 1, y: 1010 };
// a stretch of the morph, eased: 0 before a, 1 after b
const seg = (t: number, a: number, b: number): number => ease("in-out", clamp((t - a) / (b - a), 0, 1));
const alpha = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a.toFixed(3)})`;

export function draw(d: DrawTools, model: DeepReadonly<Model>, p: Params): RootDrawing {
  void p;
  // the stretches below all end by 0.8
  const t = model.t * 0.8;
  const T = (s: string, x: number, y: number, fontSize: number, o: { fontWeight?: number | "bold"; fill?: string; w?: number; align?: "left" | "center" | "right"; valign?: "top" | "baseline"; lineHeight?: number; a?: number } = {}) =>
    (o.a ?? 1) < 0.01 ? null : d.text(s, o.w ? { x, y, w: o.w } : { x, y }, { fontSize: fontSize, fontFamily: FONT, fontWeight: o.fontWeight ?? 400, fill: alpha(o.fill ?? INK, o.a ?? 1), overlay: (o.a ?? 1) < 1, align: o.align ?? "left", valign: o.valign ?? "baseline", lineHeight: o.lineHeight ?? 1.25 });
  // the flows shrink into the air: each arc's center, base and radius go to the air's speck
  const fl = seg(t, 0, 0.55), flowA = 1 - seg(t, 0, 0.25), storeA = seg(t, 0.45, 0.8);
  // the ring stays, small, as a circle round the air's speck
  const arc = (cx: number, r: number, flow: number, top: boolean, color: string, end = 0) => {
    const rr = lerp(r, end, fl), x = lerp(cx, AIR.x, fl), y = lerp(BASE, AIR.y, fl), w = lerp(flow * K, 1.5, fl);
    if (rr < 1.5) return null;
    if (end && fl > 0.999) color = BLUE;
    return d.arc(x, y, rr, top ? 180 : 0, top ? 360 : 180, { stroke: color, strokeWidth: Math.min(w, rr * 2), strokeLinecap: "butt" });
  };
  // the sea: a ruled block that grows from the strip below the waterline into its square
  const sg = seg(t, 0.15, 0.7);
  const sx1 = lerp(COAST, SEA_SQ.x + SEA_SQ.w, sg), sy0 = lerp(BASE + 6, SEA_SQ.y, sg);
  const sea = Array.from({ length: Math.floor((FLOOR - sy0) / 9) + 1 }, (_, i) => FLOOR - 2.5 - i * 9).filter((y) => y >= sy0 - 1).map((y) => d.rect(0, y, sx1, 2.5, { fill: BLUE }));
  // the land line drops into the ground-water square; the ice square grows beside it
  const gl = seg(t, 0.25, 0.75), gs = side(GROUND.vol), is = side(ICE.vol) * seg(t, 0.4, 0.8);
  const land = { x: lerp(COAST, GROUND.x, gl), y: lerp(BASE, FLOOR - gs, gl), w: lerp(M + span(6) - COAST, gs, gl), h: lerp(6, gs, gl) };
  const ringA = 1 - seg(t, 0, 0.15);
  d.control("view", { x: colX(4), y: 470, w: span(1), h: 30, fontSize: 15 });
  return [
    d.background(PAPER),
    // title block
    T("Water", M - 8, 262, 252, { fontWeight: "bold" }),
    T("goes round.", M, 352, 60, { fontWeight: "bold", fill: BLUE, a: 1 - seg(t, 0.1, 0.35) }),
    T("stays put.", M, 352, 60, { fontWeight: "bold", fill: BLUE, a: seg(t, 0.35, 0.6) }),
    T("Every year about 486 000 km³ of water evaporates from the sea and the land. All of it falls again as rain or snow. Most of it never leaves the place it rose from.", colX(4), 318, 17, { w: span(2), lineHeight: 1.35, valign: "top", a: 1 - seg(t, 0.05, 0.3) }),
    T("Almost all of it sits in the sea. The air holds only 13 000 km³ at a time, about nine days of rain, yet all 486 000 km³ a year pass through it.", colX(4), 318, 17, { w: span(2), lineHeight: 1.35, valign: "top", a: seg(t, 0.3, 0.6) }),
    sea,
    d.rect(land.x, land.y, land.w, land.h, { fill: INK }),
    is > 1 ? d.rect(ICE.x + (side(ICE.vol) - is) / 2, FLOOR - is, is, is, { stroke: BLUE, strokeWidth: 2 }) : null,
    // the flows
    arc(seaLoop.x, seaLoop.r, SEA_LOOP, true, BLUE),
    arc(landLoop.x, landLoop.r, LAND_LOOP, true, INK),
    arc(COAST, R, INLAND, true, BLUE, 14),
    arc(COAST, R, BACK, false, INK, 14),
    // which way the ring turns: down onto the land, up out of the ground into the sea
    ringA > 0.01 ? [
      d.polygon([[COAST + R - 13, BASE - 30], [COAST + R + 13, BASE - 30], [COAST + R, BASE - 6]], { fill: alpha(BLUE, ringA) }),
      d.polygon([[COAST - R - 13, BASE + 30], [COAST - R + 13, BASE + 30], [COAST - R, BASE + 8]], { fill: alpha(INK, ringA) }),
    ] : null,
    // the numbers on the flows
    T("373", seaLoop.x, BASE - 26, 46, { fontWeight: "bold", fill: BLUE, align: "center", a: flowA }),
    T("73", landLoop.x, BASE - 18, 32, { fontWeight: "bold", align: "center", a: flowA }),
    T("40", COAST, BASE - R - 28, 46, { fontWeight: "bold", fill: BLUE, align: "center", a: flowA }),
    T("40", COAST + 170, BASE + R - 70, 46, { fontWeight: "bold", align: "center", a: flowA }),
    // the captions, in the outer columns
    T("40 is carried inland by the wind.", colX(0), BASE - R - 34, 15, { w: COL, valign: "top", lineHeight: 1.3, a: flowA }),
    T("373 rises from the sea and falls back into it.", colX(0), BASE - 300, 15, { w: COL, valign: "top", lineHeight: 1.3, a: flowA }),
    T("73 rises from soil, lakes and leaves, and falls on land again.", colX(5), BASE - 300, 15, { w: COL, valign: "top", lineHeight: 1.3, a: flowA }),
    T("40 goes back to the sea by river and under the ground.", colX(5), BASE + 230, 15, { w: COL, valign: "top", lineHeight: 1.3, a: flowA }),
    // the stores' labels
    T("1 338 000", M, SEA_SQ.y - 18, 46, { fontWeight: "bold", fill: BLUE, a: storeA }),
    T("in the sea", M + 230, SEA_SQ.y - 18, 15, { a: storeA }),
    T("23 400", GROUND.x, FLOOR - gs - 30, 15, { fontWeight: "bold", a: storeA }),
    T("ground", GROUND.x, FLOOR - gs - 12, 13, { a: storeA }),
    T("24 100", ICE.x, FLOOR - side(ICE.vol) - 30, 15, { fontWeight: "bold", fill: BLUE, a: storeA }),
    T("ice, snow", ICE.x, FLOOR - side(ICE.vol) - 12, 13, { a: storeA }),
    T("Each square's area is the water it holds, in thousands of km³.", colX(5), 836, 13, { w: COL, valign: "top", lineHeight: 1.35, a: storeA }),
    SMALL.map((it) => {
      const s2 = side(it.vol), a = it.name === "Air" ? seg(t, 0.35, 0.55) : storeA;
      return a < 0.01 ? null : [
        d.rect(colX(5), it.y - s2 / 2, s2, s2, { fill: alpha(it.name === "Air" ? BLUE : INK, a) }),
        T(`${it.name} ${it.vol < 10 ? it.vol.toFixed(1) : Math.round(it.vol)}`, colX(5) + 24, it.y + 5, 13, { a: storeA }),
      ];
    }),
    // footer: three columns of facts on the grid
    d.rect(M, 1268, span(6), 2, { fill: INK }),
    T("Where the water is", colX(0), 1294, 13, { fontWeight: "bold", valign: "top" }),
    T("Sea 96.5 %\nIce and snow 1.7 %\nUnder the ground 1.7 %\nLakes, rivers, air 0.1 %", colX(0), 1314, 13, { w: span(2), valign: "top", lineHeight: 1.35 }),
    T("How long a drop stays", colX(2), 1294, 13, { fontWeight: "bold", valign: "top" }),
    T("In the air 9 days\nIn a river a few months\nIn the sea 3 000 years", colX(2), 1314, 13, { w: span(2), valign: "top", lineHeight: 1.35 }),
    T("Figures", colX(4), 1294, 13, { fontWeight: "bold", valign: "top" }),
    T("Thousands of km³ a year, rounded. Flows after Trenberth et al. 2007; stores after Shiklomanov 1993.", colX(4), 1314, 13, { w: span(2), valign: "top", lineHeight: 1.35 }),
  ];
}
