// Murals on the map (street-murals-tea.ts, from murals.json). By default each
// mural is a short band of its colours along the top edge of the wall it is
// painted on, which shows from above even on a wall facing away. With the
// "murals" highlight each one also stands off its wall as a small framed tile
// (its photo, or its colours) on a leader line, kept clear of the others, the
// same size at every zoom.
import type { Drawing, Vec2, View } from "@ianb/dapple";
import { GREENWAY_TRAIL } from "./powderhorn-data-tea.js";
import { BLDS, LINE, STREET_PX, meets, toPx } from "./street-art-tea.js";
import type { Box } from "./street-art-tea.js";
import type { Bld } from "./street-art-tea.js";
import { MURALS } from "./street-murals-tea.js";
import type { Mural } from "./street-murals-tea.js";

export { MURAL_IMAGES } from "./street-murals-tea.js";

const BLD_BY = new Map(BLDS.map((b) => [b.i, b]));
const segDist = (p: Vec2, a: Vec2, b: Vec2): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u);
};
const streetD = (p: Vec2, name: string | null): number => {
  let d = Infinity;
  for (const s of STREET_PX) {
    if (name !== null ? s.n !== name : s.c > 2) continue;
    for (let j = 0; j + 1 < s.pts.length; j++) d = Math.min(d, segDist(p, s.pts[j] ?? p, s.pts[j + 1] ?? p));
  }
  return d;
};
const COMPASS: Record<string, Vec2> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** A mural's wall: the painted edge at roof level (a to c), its outward normal, and the building. */
export interface Wall { readonly m: Mural; readonly a: Vec2; readonly c: Vec2; readonly n: Vec2 }
function wallOf(m: Mural, b: Bld): Wall | null {
  let best: { a: Vec2; c: Vec2; n: Vec2; s: number } | null = null;
  const dir = m.faces !== null ? COMPASS[m.faces] : undefined;
  for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + 1) % b.ring.length] ?? a;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 2.5) continue;
    const n: Vec2 = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len]; // outward for a clockwise ring
    const mid: Vec2 = [(a[0] + c[0]) / 2 + n[0] * 3, (a[1] + c[1]) / 2 + n[1] * 3];
    const s = dir ? -(n[0] * dir[0] + n[1] * dir[1]) * 10 - len * 0.02 : streetD(mid, m.faces) - len * 0.05;
    if (!best || s < best.s) best = { a, c, n, s };
  }
  const w = best;
  if (!w) return null;
  const up = (p: Vec2): Vec2 => [p[0], p[1] - b.h];
  return { m, a: up(w.a), c: up(w.c), n: w.n };
}
// a Greenway bridge: where the street crosses the trail, a parapet across it
function bridgeOf(m: Mural): Wall | null {
  const trail = GREENWAY_TRAIL.map((f) => Array.from({ length: f.length >> 1 }, (_, k) => toPx((f[k * 2] ?? 0) / 2, (f[k * 2 + 1] ?? 0) / 2)));
  for (const s of STREET_PX) {
    if (s.n !== m.street) continue;
    for (let j = 0; j + 1 < s.pts.length; j++) {
      const a = s.pts[j] ?? [0, 0], c = s.pts[j + 1] ?? a;
      for (const t of trail) for (let k = 0; k + 1 < t.length; k++) {
        const p = t[k] ?? [0, 0], q = t[k + 1] ?? p;
        const d = (c[0] - a[0]) * (q[1] - p[1]) - (c[1] - a[1]) * (q[0] - p[0]);
        if (Math.abs(d) < 1e-9) continue;
        const u = ((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) / d;
        const v2 = ((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])) / d;
        if (u < 0 || u > 1 || v2 < 0 || v2 > 1) continue;
        const x: Vec2 = [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L;
        // the bridge's south parapet, along the street
        const off = 6;
        return { m, a: [x[0] - ux * 6 + uy * off, x[1] - uy * 6 - ux * off], c: [x[0] + ux * 6 + uy * off, x[1] + uy * 6 - ux * off], n: [0, 1] };
      }
    }
  }
  return null;
}
export const WALLS: Wall[] = MURALS.flatMap((m) => {
  const b = BLD_BY.get(m.bld);
  const w = m.place === "bridge" ? bridgeOf(m) : b ? wallOf(m, b) : null;
  return w ? [w] : [];
});
export const muralsOf = (bld: number): Mural[] => MURALS.filter((m) => m.bld === bld && m.place === "bld");
export const muralById = (id: string): Mural | undefined => MURALS.find((m) => m.id === id);

// The subtle view: a band of the mural's colours along its wall's top edge.
// Two murals on one wall share it, side by side.
// Note: /_content/map/notes/Murals.doc.card
// `box`: only the walls that reach into it (a tile)
export function muralBands(v: View, box?: Box): Drawing {
  const byWall = new Map<string, Wall[]>();
  for (const w of WALLS) {
    if (!meets([Math.min(w.a[0], w.c[0]), Math.min(w.a[1], w.c[1]), Math.max(w.a[0], w.c[0]), Math.max(w.a[1], w.c[1])], box, 4)) continue;
    const k = `${w.a.join(",")}|${w.c.join(",")}`;
    byWall.set(k, [...(byWall.get(k) ?? []), w]);
  }
  const out: Drawing[] = [];
  for (const ws of byWall.values()) {
    for (const [j, w] of ws.entries()) {
      const u0 = 0.12 + (0.76 * j) / ws.length, u1 = 0.12 + (0.76 * (j + 1)) / ws.length;
      const p = (u: number): Vec2 => [w.a[0] + (w.c[0] - w.a[0]) * u + w.n[0] * 0.5, w.a[1] + (w.c[1] - w.a[1]) * u + w.n[1] * 0.5];
      const cols = w.m.cols.length > 0 ? w.m.cols : ["#e63946", "#f6c445", "#2ea3db"];
      const n = Math.max(3, Math.round(Math.hypot(w.c[0] - w.a[0], w.c[1] - w.a[1]) * (u1 - u0) / 1.6));
      out.push(v.line(...p(u0), ...p(u1), { stroke: LINE, weight: 2.1, cap: "round" }));
      for (let k = 0; k < n; k++) {
        const a = p(u0 + ((u1 - u0) * k) / n), b = p(u0 + ((u1 - u0) * (k + 1)) / n);
        out.push(v.line(a[0], a[1], b[0], b[1], { stroke: cols[k % cols.length] ?? "#e63946", weight: 1.3 }));
      }
    }
  }
  return out;
}

// The highlight: a framed tile for each mural in view, in screen pixels, on a
// leader from its wall. Tiles try spots out from the wall, then to the sides
// and further out, skipping any that would cover another tile or leave the view.
export const TILE = 42;
export interface TileAt { readonly m: Mural; readonly x: number; readonly y: number; readonly ax: number; readonly ay: number }
export function placeTiles(toScr: (x: number, y: number) => Vec2, vw: number, vh: number, keepOut: readonly [number, number, number, number][]): TileAt[] {
  const placed: [number, number, number, number][] = [...keepOut];
  const out: TileAt[] = [];
  for (const w of WALLS) {
    const mid: Vec2 = [(w.a[0] + w.c[0]) / 2, (w.a[1] + w.c[1]) / 2];
    const [ax, ay] = toScr(mid[0], mid[1]);
    if (ax < -40 || ax > vw + 40 || ay < -40 || ay > vh + 40) continue;
    const base = Math.atan2(w.n[1], w.n[0]);
    let got: TileAt | null = null;
    for (const r of [40, 62, 90]) {
      for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const x = ax + Math.cos(base + da) * r - TILE / 2, y = ay + Math.sin(base + da) * r - TILE / 2;
        const box: [number, number, number, number] = [x - 3, y - 3, x + TILE + 3, y + TILE + 14];
        if (x < 4 || y < 40 || x + TILE > vw - 4 || y + TILE + 12 > vh - 4) continue;
        if (placed.some((q) => box[0] < q[2] && q[0] < box[2] && box[1] < q[3] && q[1] < box[3])) continue;
        placed.push(box);
        got = { m: w.m, x, y, ax, ay };
        break;
      }
      if (got) break;
    }
    if (got) out.push(got);
  }
  return out;
}
export function muralTiles(v: View, tiles: readonly TileAt[]): Drawing {
  return tiles.map((t) => {
    const cx = t.x + TILE / 2, cy = t.y + TILE / 2;
    const cols = t.m.cols.length > 0 ? t.m.cols : ["#e63946", "#f6c445", "#2ea3db"];
    const img = t.m.img !== null ? v.image(t.m.img) : null;
    const s = img ? Math.max(TILE / img.width, TILE / img.height) : 1;
    return [
      v.line(t.ax, t.ay, cx, cy, { stroke: LINE, weight: 1.4 }),
      v.circle(t.ax, t.ay, 2.6, { fill: "#ffd23f", stroke: LINE, weight: 1 }),
      v.roundRect(t.x - 3, t.y - 3, TILE + 6, TILE + 6, 5, { fill: "#fffdf2", stroke: LINE, weight: 1.6, name: `mural-${t.m.id}` }),
      img
        ? v.clip([[t.x, t.y], [t.x + TILE, t.y], [t.x + TILE, t.y + TILE], [t.x, t.y + TILE]], v.at({ translate: [cx - (img.width * s) / 2, cy - (img.height * s) / 2], scale: s }, v.place(img, 0, 0)))
        : cols.map((c, k) => v.rect(t.x + (TILE * k) / cols.length, t.y, TILE / cols.length + 0.5, TILE, { fill: c })),
      !img && v.text("mural", { x: cx, y: cy }, { size: 10, font: "'Arial Rounded MT Bold', sans-serif", fill: "#ffffff", align: "center", valign: "middle", halo: LINE, overlay: true }),
    ];
  });
}

/** A mural's card, as Markdown. */
export function muralMd(v: View, m: Mural, heading = "###"): string {
  const by = [m.artist !== "unknown" ? v.escapeMarkdown(m.artist) : "", m.year !== null ? String(m.year) : ""].filter((x) => x !== "").join(", ");
  const img = m.img !== null ? `![${v.escapeMarkdown(m.title)}](${m.img})\n\n` : "";
  const credit = m.credit !== null && m.image !== null ? ` · [${v.escapeMarkdown(m.credit)}](${m.image})` : "";
  return `${heading} ${v.escapeMarkdown(m.title)}\n\n${img}${by !== "" ? `*${by}*  \n` : ""}${v.escapeMarkdown(m.desc)}\n\n[Source](${m.source})${credit}`;
}
