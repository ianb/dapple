// The whole plate: paper, ink, color, lettering, frame, rose and cartouche.
import type { Drawing, PathCommand, Style, Vec2, DrawTools } from "@ianb/dapple";
import {
  BOUND, CAPS, INK, LAKE_R, PAPER_MID, PX_PER_M, RED, SEPIA, SERIF, STREET_LINES, WINDOW, X0, X1, Y0, Y1,
  inPoly, inkPlate, lettering, paper, segDist, textAt, washes,
} from "./powderhorn-art-tea.js";
import { CEMETERY, GREENWAY, NAMED_BUILDINGS, NEIGHBORS, PARKS, RELIEF } from "./powderhorn-data-tea.js";

const MX = (X0 + X1) / 2;
const MY = (Y0 + Y1) / 2;
const yOfLat = (lat: number): number => MY - (lat - WINDOW.lat0) * WINDOW.mLat * PX_PER_M;
const xOfLon = (lon: number): number => MX + (lon - WINDOW.lon0) * WINDOW.mLon * PX_PER_M;
const S = 0.25;
const pt = (f: readonly number[], i: number): Vec2 => [MX + (f[i] ?? 0) * S, MY + (f[i + 1] ?? 0) * S];
const ringOf = (f: readonly number[]): Vec2[] => Array.from({ length: f.length >> 1 }, (_, k) => pt(f, k * 2));
const centroid = (r: readonly Vec2[]): Vec2 => {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (const [i, p] of r.entries()) {
    const q = r[(i + 1) % r.length] ?? p;
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    cx += (p[0] + q[0]) * c;
    cy += (p[1] + q[1]) * c;
  }
  return [cx / (3 * a), cy / (3 * a)];
};

// Areas the map lettering keeps clear of.
const CARTOUCHE = { x: 172, y: 1010, w: 480, h: 98 };
const ROSE: Vec2 = [790, 1052];
const ROSE_R = 52;
interface Box { x: number; y: number; w: number; h: number }
const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const KEEP_OUT: Box[] = [
  { x: CARTOUCHE.x - 6, y: CARTOUCHE.y - 6, w: CARTOUCHE.w + 12, h: CARTOUCHE.h + 12 },
  { x: ROSE[0] - ROSE_R - 6, y: ROSE[1] - ROSE_R - 6, w: 2 * ROSE_R + 12, h: 2 * ROSE_R + 12 },
];

// ── street names ─────────────────────────────────────────────────────────────

function displayName(n: string, c: number): string {
  if (c === 2) return n.replace(/ Avenue South$/, " Av. S.").replace(/^East /, "E. ").replace(/ Street$/, " St.").replace(/ Avenue$/, " Av.");
  return n;
}
const SIZE = [8.4, 7.4, 5.6];

interface Label { s: string; x: number; y: number; a: number; size: number; box: Box }

interface Cand { p: Vec2; a: number; score: number; box: Box }
interface LabelCtx { readonly tw: number; readonly size: number; readonly others: readonly (typeof STREET_LINES)[number][] }

/** How close another street's line passes to the label (capped at 40); a crossing street's mouth under the text is open paper. */
function nearOther(box: Box, e0: Vec2, e1: Vec2, p: Vec2, others: LabelCtx["others"]): number {
  let near = 40;
  for (const o2 of others) {
    if (o2.c > 2) continue;
    for (let j = 0; j + 1 < o2.pts.length; j++) {
      const q0 = o2.pts[j] ?? p;
      const q1 = o2.pts[j + 1] ?? q0;
      if (Math.max(q0[0], q1[0]) < box.x - 40 || Math.min(q0[0], q1[0]) > box.x + box.w + 40) continue;
      if (Math.max(q0[1], q1[1]) < box.y - 40 || Math.min(q0[1], q1[1]) > box.y + box.h + 40) continue;
      near = Math.min(near, segDist(e0, q0, q1), segDist(e1, q0, q1), segDist(p, q0, q1));
    }
  }
  return near;
}

/** Label spots along one straight segment of a street. */
function segmentCands(a: Vec2, b: Vec2, ctx: LabelCtx): Cand[] {
  const { tw, size, others } = ctx;
  const out: Cand[] = [];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < tw + 6) return out;
  const ux = (b[0] - a[0]) / len;
  const uy = (b[1] - a[1]) / len;
  for (let s = tw / 2 + 3; s <= len - tw / 2 - 3; s += 3) {
    const p: Vec2 = [a[0] + ux * s, a[1] + uy * s];
    const e0: Vec2 = [p[0] - (ux * tw) / 2, p[1] - (uy * tw) / 2];
    const e1: Vec2 = [p[0] + (ux * tw) / 2, p[1] + (uy * tw) / 2];
    const hw = Math.abs(ux) * tw / 2 + Math.abs(uy) * size / 2;
    const hh = Math.abs(uy) * tw / 2 + Math.abs(ux) * size / 2;
    const box = { x: p[0] - hw, y: p[1] - hh, w: hw * 2, h: hh * 2 };
    if (box.x < X0 + 6 || box.y < Y0 + 6 || box.x + box.w > X1 - 6 || box.y + box.h > Y1 - 6) continue;
    if (KEEP_OUT.some((k) => overlaps(k, box))) continue;
    // prefer mid-block anyway
    const near = nearOther(box, e0, e1, p, others);
    let ang = Math.atan2(uy, ux);
    if (ang > Math.PI / 2 - 0.01) ang -= Math.PI;
    if (ang < -Math.PI / 2 - 0.01) ang += Math.PI;
    const inside = inPoly(p, BOUND) ? 1 : 0;
    out.push({ p, a: ang, score: inside * 1000 + Math.min(near, 12) * 20 - Math.hypot(p[0] - MX, p[1] - MY) * 0.3, box });
  }
  return out;
}

function streetLabels(d: DrawTools): Label[] {
  const names = new Map<string, { c: number; runs: Vec2[][] }>();
  for (const s of STREET_LINES) {
    if (s.n === "" || s.c > 2) continue;
    const e = names.get(s.n) ?? { c: s.c, runs: [] };
    e.c = Math.min(e.c, s.c);
    e.runs.push(s.pts);
    names.set(s.n, e);
  }
  const placed: Label[] = [];
  const order = [...names.entries()].toSorted((a, b) => a[1].c - b[1].c);
  for (const [name, { c, runs }] of order) {
    const text = displayName(name, c);
    const size = SIZE[c] ?? 5;
    const tw = d.textWidth(text, lettering(size));
    const ctx: LabelCtx = { tw, size, others: STREET_LINES.filter((s) => s.n !== name) };
    const cands: Cand[] = [];
    for (const run of runs) {
      for (let i = 0; i + 1 < run.length; i++) {
        const a = run[i] ?? [0, 0];
        cands.push(...segmentCands(a, run[i + 1] ?? a, ctx));
      }
    }
    cands.sort((x, y) => y.score - x.score);
    const want = c === 0 ? 2 : c === 1 ? 2 : 1;
    const mine: Label[] = [];
    for (const k of cands) {
      if (mine.length >= want) break;
      if (mine.some((m) => Math.hypot(m.x - k.p[0], m.y - k.p[1]) < 320)) continue;
      if (placed.some((m) => overlaps(m.box, k.box))) continue;
      mine.push({ s: text, x: k.p[0], y: k.p[1], a: k.a, size, box: k.box });
    }
    placed.push(...mine);
  }
  return placed;
}

// ── area lettering ───────────────────────────────────────────────────────────

const spaced = (s: string): string => s.split("").join(" ");

function areaLetters(d: DrawTools): Drawing {
  const halo = "rgba(238,226,196,0.8)";
  const lake = centroid(LAKE_R);
  const park = PARKS.find((p) => p.name === "Powderhorn Park");
  const parkR = park ? ringOf(park.ring) : LAKE_R;
  const rec = NAMED_BUILDINGS.find((b) => b.n === "Powderhorn Recreation Center");
  const gw = GREENWAY[0] ? ringOf(GREENWAY[0]) : [];
  const gwY = gw.length > 0 ? gw.filter((p) => p[0] > 300 && p[0] < 340).reduce((a, p) => a + p[1], 0) / Math.max(1, gw.filter((p) => p[0] > 300 && p[0] < 340).length) : 0;
  const cem = CEMETERY[0] ? centroid(ringOf(CEMETERY[0].ring)) : null;
  // neighboring neighborhoods, each set in the part of the margin its boundary lines bound
  const NB: readonly [string, number, number, number][] = [
    ["Phillips West", 112, 150, 0], ["Midtown Phillips", 356, 166, 0], ["East Phillips", 690, 166, 0],
    ["Central", 110, 610, -Math.PI / 2], ["Corcoran", 810, 500, Math.PI / 2], ["Standish", 810, 900, Math.PI / 2],
    ["Bancroft", 695, 1034, 0], ["Bryant", 118, 1060, 0],
  ];
  const nbLabels = NB.filter(([n]) => NEIGHBORS.some((x) => x.name === n));
  return [
    textAt(d, "Powderhorn Lake", lake[0], lake[1] + 4, -0.08, lettering(8.5, { fill: INK, halo })),
    d.text(spaced("POWDERHORN PARK"), { x: centroid(parkR)[0], y: centroid(parkR)[1] - 52 }, { fontSize: 11, fontFamily: CAPS, fill: INK, align: "center", valign: "middle", halo }),
    rec && d.text("Recreation Center", { x: MX + rec.x * S, y: MY + rec.y * S - 9 }, lettering(5.4, { halo })),
    gw.length > 0 && d.text("Midtown Greenway", { x: 320, y: gwY }, lettering(6.8, { halo })),
    cem && d.text("Pioneers and Soldiers Cemetery", { x: Math.min(cem[0], X1 - 34) - 30, y: cem[1] - 8, w: 60, h: 16 }, lettering(6, { halo })),
    nbLabels.map(([n, x, y, a]) => textAt(d, spaced(n.toUpperCase()), x, y, a, { fontSize: 8, fontFamily: SERIF, fill: SEPIA, align: "center", valign: "middle", halo })),
  ];
}

// ── frame and graticule ──────────────────────────────────────────────────────

const dms = (deg: number, hemi: string): string => {
  const a = Math.abs(deg);
  const d = Math.floor(a + 1e-9);
  const mf = (a - d) * 60;
  const m = Math.floor(mf + 1e-6);
  const s = Math.round((mf - m) * 60);
  return s === 0 ? `${d}°${m}′ ${hemi}` : `${d}°${m}′${s}″ ${hemi}`;
};

function frame(d: DrawTools): Drawing {
  const B = 9; // graticule band
  const latTop = WINDOW.lat0 + (MY - Y0) / (WINDOW.mLat * PX_PER_M);
  const latBot = WINDOW.lat0 - (Y1 - MY) / (WINDOW.mLat * PX_PER_M);
  const lonL = WINDOW.lon0 - (MX - X0) / (WINDOW.mLon * PX_PER_M);
  const lonR = WINDOW.lon0 + (X1 - MX) / (WINDOW.mLon * PX_PER_M);
  const step = 15 / 3600;
  const lats: number[] = [];
  for (let k = Math.ceil(latBot / step); k * step <= latTop; k++) lats.push(k * step);
  const lons: number[] = [];
  for (let k = Math.ceil(lonL / step); k * step <= lonR; k++) lons.push(k * step);
  const ys = [Y1, ...lats.map(yOfLat), Y0];
  const xs = [X0, ...lons.map(xOfLon), X1];
  const blocks: Drawing[] = [];
  // alternate filled blocks, by the index of the 15-second interval
  const k0Lat = Math.floor(latBot / step);
  for (let i = 0; i + 1 < ys.length; i++) {
    if ((k0Lat + i) % 2 !== 0) continue;
    const ya = Math.min(ys[i] ?? 0, ys[i + 1] ?? 0);
    const h = Math.abs((ys[i + 1] ?? 0) - (ys[i] ?? 0));
    blocks.push(d.rect(X0 - B, ya, B, h, { fill: INK }), d.rect(X1, ya, B, h, { fill: INK }));
  }
  const k0Lon = Math.floor(lonL / step);
  for (let i = 0; i + 1 < xs.length; i++) {
    if ((k0Lon + i) % 2 !== 0) continue;
    const xa = xs[i] ?? 0;
    const w = (xs[i + 1] ?? 0) - xa;
    blocks.push(d.rect(xa, Y0 - B, w, B, { fill: INK }), d.rect(xa, Y1, w, B, { fill: INK }));
  }
  const lab = { fontSize: 8.2, fontFamily: SERIF, fontStyle: "italic" as const, fill: INK, align: "center" as const, valign: "middle" as const };
  const rule = (x: number, y: number, w: number, h: number, strokeWidth: number): Drawing =>
    d.rect(x, y, w, h, { stroke: INK, strokeWidth, fill: "transparent" });
  return [
    // a thin fill of the band so it reads as one strip
    rule(X0 - B, Y0 - B, X1 - X0 + 2 * B, Y1 - Y0 + 2 * B, 0.8),
    rule(X0, Y0, X1 - X0, Y1 - Y0, 0.9),
    blocks,
    rule(X0 - B - 13, Y0 - B - 13, X1 - X0 + 2 * B + 26, Y1 - Y0 + 2 * B + 26, 2.4),
    rule(X0 - B - 17, Y0 - B - 17, X1 - X0 + 2 * B + 34, Y1 - Y0 + 2 * B + 34, 0.6),
    // ticks into the map at each 15 seconds, labels in the margin
    lats.map((lat) => {
      const y = yOfLat(lat);
      return [
        d.line(X0, y, X0 + 5, y, { stroke: INK, strokeWidth: 0.7 }), d.line(X1 - 5, y, X1, y, { stroke: INK, strokeWidth: 0.7 }),
        textAt(d, dms(lat, "N"), X0 - B - 6.5, y, -Math.PI / 2, lab),
        textAt(d, dms(lat, "N"), X1 + B + 6.5, y, Math.PI / 2, lab),
      ];
    }),
    lons.map((lon) => {
      const x = xOfLon(lon);
      return [
        d.line(x, Y0, x, Y0 + 5, { stroke: INK, strokeWidth: 0.7 }), d.line(x, Y1 - 5, x, Y1, { stroke: INK, strokeWidth: 0.7 }),
        d.text(dms(lon, "W"), { x, y: Y0 - B - 6.5 }, lab),
        d.text(dms(lon, "W"), { x, y: Y1 + B + 6.5 }, lab),
      ];
    }),
    d.text("Data © OpenStreetMap contributors (ODbL) · Trees: Minneapolis Park & Recreation Board inventory · Elevation: USGS 3DEP", { x: X1 + B + 17, y: Y1 + B + 30 }, { fontSize: 7, fontFamily: SERIF, fontStyle: "italic", fill: SEPIA, align: "right", valign: "middle" }),
    d.text(`Longitude West of Greenwich. Hachures follow slopes steeper than 1 in 15 in the lidar ground survey; the ground lies ${Math.round(RELIEF.min)}–${Math.round(RELIEF.max)} m above sea level, and Powderhorn Lake ${Math.round(RELIEF.parkTop - RELIEF.lake)} m below the top of its park.`, { x: X0 - B - 17, y: Y1 + B + 42 }, { fontSize: 7, fontFamily: SERIF, fontStyle: "italic", fill: SEPIA, align: "left", valign: "middle" }),
  ];
}

// ── compass rose ─────────────────────────────────────────────────────────────

function rose(d: DrawTools): Drawing {
  const [cx, cy] = ROSE;
  const R = ROSE_R;
  const pts: Drawing[] = [];
  const kinds = [
    { n: 8, r: R * 0.42, w: 0.09, off: Math.PI / 8 },
    { n: 4, r: R * 0.66, w: 0.13, off: Math.PI / 4 },
    { n: 4, r: R * 0.95, w: 0.16, off: 0 },
  ];
  for (const k of kinds) {
    for (let i = 0; i < k.n; i++) {
      const a = -Math.PI / 2 + k.off + (i * Math.PI * 2) / k.n;
      const tip: Vec2 = [cx + Math.cos(a) * k.r, cy + Math.sin(a) * k.r];
      const wr = k.r * k.w * 2.2;
      const l: Vec2 = [cx + Math.cos(a - Math.PI / 2) * wr * 0.55 + Math.cos(a) * wr * 0.6, cy + Math.sin(a - Math.PI / 2) * wr * 0.55 + Math.sin(a) * wr * 0.6];
      const rr: Vec2 = [cx + Math.cos(a + Math.PI / 2) * wr * 0.55 + Math.cos(a) * wr * 0.6, cy + Math.sin(a + Math.PI / 2) * wr * 0.55 + Math.sin(a) * wr * 0.6];
      const c: Vec2 = [cx, cy];
      pts.push(
        d.polygon([c, l, tip], { fill: k.n === 4 && k.off === 0 ? RED : PAPER_MID, stroke: INK, strokeWidth: 0.6, strokeLinejoin: "round" }),
        d.polygon([c, tip, rr], { fill: INK, stroke: INK, strokeWidth: 0.6, strokeLinejoin: "round" }),
      );
    }
  }
  const ticks: PathCommand[] = [];
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const a = (degrees * Math.PI) / 180;
    const r0 = degrees % 45 === 0 ? R * 0.74 : degrees % 15 === 0 ? R * 0.78 : R * 0.8;
    ticks.push(["M", cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], ["L", cx + Math.cos(a) * R * 0.84, cy + Math.sin(a) * R * 0.84]);
  }
  // fleur-de-lis above north
  const fx = cx;
  const fy = cy - R - 8;
  const pen: Style = { stroke: INK, strokeWidth: 0.9, fill: PAPER_MID };
  return [
    d.circle(cx, cy, R * 0.9, { fill: "rgba(238,226,196,0.92)" }),
    d.circle(cx, cy, R * 0.84, { stroke: INK, strokeWidth: 0.8, fill: "transparent" }),
    d.circle(cx, cy, R * 0.74, { stroke: INK, strokeWidth: 0.5, fill: "transparent" }),
    d.path(ticks, { stroke: INK, strokeWidth: 0.45 }),
    pts,
    d.circle(cx, cy, 2.6, { fill: RED, stroke: INK, strokeWidth: 0.6 }),
    d.path([["M", fx, fy - 9], ["C", fx + 3.5, fy - 5, fx + 3, fy - 1, fx, fy + 2], ["C", fx - 3, fy - 1, fx - 3.5, fy - 5, fx, fy - 9], ["Z"]], pen),
    d.path([["M", fx - 1.5, fy + 1], ["C", fx - 4, fy - 6, fx - 9, fy - 4, fx - 7, fy + 0.5], ["C", fx - 6, fy + 2, fx - 4, fy + 1.5, fx - 3.5, fy]], { stroke: INK, strokeWidth: 0.9 }),
    d.path([["M", fx + 1.5, fy + 1], ["C", fx + 4, fy - 6, fx + 9, fy - 4, fx + 7, fy + 0.5], ["C", fx + 6, fy + 2, fx + 4, fy + 1.5, fx + 3.5, fy]], { stroke: INK, strokeWidth: 0.9 }),
    d.rect(fx - 4.5, fy + 2, 9, 1.6, { fill: INK }),
    d.line(fx, fy + 3.6, fx, fy + 7, { stroke: INK, strokeWidth: 1 }),
    d.text("E", { x: cx + R + 7, y: cy }, { fontSize: 9, fontFamily: CAPS, fill: INK, align: "center", valign: "middle" }),
    d.text("S", { x: cx, y: cy + R + 7 }, { fontSize: 9, fontFamily: CAPS, fill: INK, align: "center", valign: "middle" }),
    d.text("W", { x: cx - R - 7, y: cy }, { fontSize: 9, fontFamily: CAPS, fill: INK, align: "center", valign: "middle" }),
  ];
}

// ── cartouche: title, illuminated initial, scales ───────────────────────────

function scales(d: DrawTools, x: number, y: number): Drawing {
  const FT = 0.3048 * PX_PER_M;
  const CH = 20.1168 * PX_PER_M;
  const bar = (y0: number, unit: number, n: number, major: number, label: string, ends: string[]): Drawing => {
    const w = unit * n;
    const segs: Drawing[] = [];
    for (let i = 0; i < n; i++) if (i % 2 === 0) segs.push(d.rect(x + i * unit, y0, unit, 3.2, { fill: INK }));
    return [
      d.rect(x, y0, w, 3.2, { stroke: INK, strokeWidth: 0.6, fill: "transparent" }),
      segs,
      Array.from({ length: n / major + 1 }, (_, i) => [
        d.line(x + i * unit * major, y0 - 2, x + i * unit * major, y0 + 3.2, { stroke: INK, strokeWidth: 0.6 }),
        d.text(ends[i] ?? "", { x: x + i * unit * major, y: y0 - 5 }, { fontSize: 6.2, fontFamily: SERIF, fill: INK, align: "center", valign: "middle" }),
      ]),
      d.text(label, { x: x + w / 2, y: y0 + 10 }, { fontSize: 6.8, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center", valign: "middle" }),
    ];
  };
  return [
    bar(y, 100 * FT, 8, 4, "Scale of English Feet", ["0", "400", "800"]),
    bar(y + 34, CH, 6, 3, "Gunter’s Chains of 66 Feet", ["0", "3", "6"]),
  ];
}

function initial(d: DrawTools, x: number, y: number, s: number): Drawing {
  const vine: PathCommand[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    const cx = x + s / 2 + Math.cos(a) * s * 0.34;
    const cy = y + s / 2 + Math.sin(a) * s * 0.34;
    for (let j = 0; j <= 14; j++) {
      const t = j / 14;
      const r = s * 0.09 * (1 - t * 0.8);
      const b = a + t * 5.5;
      vine.push(j === 0 ? ["M", cx + Math.cos(b) * r, cy + Math.sin(b) * r] : ["L", cx + Math.cos(b) * r, cy + Math.sin(b) * r]);
    }
  }
  return [
    d.rect(x - 2, y - 2, s + 4, s + 4, { stroke: INK, strokeWidth: 0.8, fill: "transparent" }),
    d.rect(x, y, s, s, { fill: RED, stroke: INK, strokeWidth: 0.6 }),
    d.rect(x + 2.5, y + 2.5, s - 5, s - 5, { stroke: "#d9a441", strokeWidth: 0.9, fill: "transparent" }),
    d.path(vine, { stroke: "#f0dcae", strokeWidth: 0.7 }),
    d.text("P", { x: x + s / 2 + 1, y: y + s / 2 + 2 }, { fontSize: s * 0.82, fontFamily: CAPS, fill: "#f6ead0", align: "center", valign: "middle" }),
  ];
}

function cartouche(d: DrawTools): Drawing {
  const { x, y, w, h } = CARTOUCHE;
  const notch = 7;
  const outline: Vec2[] = [
    [x + notch, y], [x + w - notch, y], [x + w - notch, y + notch], [x + w, y + notch], [x + w, y + h - notch],
    [x + w - notch, y + h - notch], [x + w - notch, y + h], [x + notch, y + h], [x + notch, y + h - notch], [x, y + h - notch],
    [x, y + notch], [x + notch, y + notch],
  ];
  const curl = (cx: number, cy: number, dir: number): Drawing => {
    const p: PathCommand[] = [];
    for (let j = 0; j <= 24; j++) {
      const t = j / 24;
      const r = 9 * (1 - t * 0.85);
      const b = dir * (t * 9.5) + (dir > 0 ? Math.PI : 0);
      p.push(j === 0 ? ["M", cx + Math.cos(b) * r, cy + Math.sin(b) * r] : ["L", cx + Math.cos(b) * r, cy + Math.sin(b) * r]);
    }
    return d.path(p, { stroke: INK, strokeWidth: 0.9 });
  };
  const IS = 60;
  const tx = x + 22 + IS + 8;
  return [
    d.group({ effects: { shadow: { x: 2, y: 2.5, blur: 3, color: "rgba(60,40,20,0.35)" } } }, d.polygon(outline, { fill: PAPER_MID })),
    d.group({ effects: { paper: 0.4 } }, d.polygon(outline, { fill: "rgba(232,214,170,0.55)" })),
    d.polygon(outline, { stroke: INK, strokeWidth: 1.6, fill: "transparent" }),
    d.rect(x + 4, y + 4, w - 8, h - 8, { stroke: INK, strokeWidth: 0.5, fill: "transparent" }),
    curl(x + 2, y + h / 2, 1),
    curl(x + w - 2, y + h / 2, -1),
    initial(d, x + 20, y + 16, IS),
    d.text("OWDERHORN PARK", { x: tx, y: y + 40 }, { fontSize: 22, fontFamily: CAPS, fill: INK, valign: "baseline" }),
    d.text("A Neighborhood of the City of Minneapolis,", { x: tx + 2, y: y + 58 }, { fontSize: 10.5, fontFamily: SERIF, fontStyle: "italic", fill: INK, valign: "baseline" }),
    d.text("in the Community of Powderhorn.", { x: tx + 2, y: y + 72 }, { fontSize: 10.5, fontFamily: SERIF, fontStyle: "italic", fill: INK, valign: "baseline" }),
    d.text("Laid down from the OpenStreetMap survey, MMXXVI", { x: tx + 2, y: y + 88 }, { fontSize: 7, fontFamily: SERIF, fontStyle: "italic", fill: SEPIA, valign: "baseline" }),
    d.line(x + w - 150, y + 12, x + w - 150, y + h - 12, { stroke: INK, strokeWidth: 0.5 }),
    scales(d, x + w - 136, y + 24),
  ];
}

// ── the plate ────────────────────────────────────────────────────────────────

export function plate(d: DrawTools): Drawing {
  const labels = streetLabels(d);
  return [
    paper(d),
    inkPlate(d),
    washes(d),
    d.clip([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], [
      labels.map((l) => textAt(d, l.s, l.x, l.y, l.a, lettering(l.size, l.size > 7 ? { halo: "rgba(240,229,203,0.92)" } : {}))),
      areaLetters(d),
    ]),
    frame(d),
    rose(d),
    cartouche(d),
  ];
}

