// The pieces of a scene outline line (`run --scene`, outline.ts): paints with their gradient stops, shapes' points
// and path commands (the first few, then a count and a short hash of all, so a change anywhere shows in a diff),
// stroke and text details, and the sketch line a node came from. A default stays out of the line.
import type { Paint } from "../core/paint.js";
import type { CallSite } from "./call-site.js";
import type { Geom, SceneNode, ShapeStyle, TextNode } from "./nodes.js";

export const r = (n: number): string => String(Math.round(n * 100) / 100);

/** How many points or commands a line lists before it gives a hash of the rest. */
const LISTED = 3;

/** Eight hex digits of FNV-1a over `text`: the same data gives the same digits, any change gives other ones. */
export function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ (text.codePointAt(i) ?? 0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Numbers to two places, as the outline prints them, so what the hash covers is what a line could show. */
const rounded = (_key: string, value: unknown): unknown => (typeof value === "number" ? Math.round(value * 100) / 100 : value);

/** `items` as text: all when few, else the first few, an ellipsis, and a hash of every one. */
function listed(items: readonly string[], separator?: string): string {
  const sep = separator ?? " ";
  if (items.length <= LISTED + 1) return items.join(sep);
  return `${items.slice(0, LISTED).join(sep)} … #${shortHash(items.join("|"))}`;
}

/** `[0 #fff, 1 #000]` for a gradient's stops. */
const stopsText = (stops: readonly (readonly [number, string])[]): string => `[${stops.map(([at, color]) => `${r(at)} ${color}`).join(", ")}]`;

export function paintText(p: Paint | undefined): string {
  if (p === undefined) return "none";
  if (typeof p === "string") return p;
  if (p.kind === "linear-gradient") return `linear-gradient (${r(p.x1)},${r(p.y1)})→(${r(p.x2)},${r(p.y2)}) ${stopsText(p.stops)}`;
  const squash = p.scaleY === undefined ? "" : ` scaleY ${r(p.scaleY)}`;
  return `radial-gradient (${r(p.x1)},${r(p.y1)}) r ${r(p.r1)}→(${r(p.x2)},${r(p.y2)}) r ${r(p.r2)}${squash} ${stopsText(p.stops)}`;
}

export function geomText(g: Geom): string {
  switch (g.kind) {
    case "rect":
      return `(${r(g.x)},${r(g.y)}) ${r(g.w)}×${r(g.h)}`;
    case "ellipse":
      return `(${r(g.x)},${r(g.y)}) r ${r(g.rx)}×${r(g.ry)}`;
    case "arc":
      return `(${r(g.x)},${r(g.y)}) r ${r(g.r)} ${r(g.start)}..${r(g.end)}`;
    case "poly":
      return `${g.points.length} points${g.closed ? "" : " open"} ${listed(g.points.map(([x, y]) => `(${r(x)},${r(y)})`))}`;
    case "path":
      return `${g.commands.length} commands ${listed(g.commands.map(([op, ...v]) => `${op} ${v.map(r).join(" ")}`.trim()))}`;
  }
}

/** `2 shapes circle (0,0) r 3×3; …` for a clip's shapes. */
export const shapesText = (shapes: readonly Geom[]): string => `${shapes.length} shape${shapes.length === 1 ? "" : "s"} ${listed(shapes.map((g) => `${g.kind} ${geomText(g)}`), "; ")}`;

/** `key=value` for each field of `o`, a long value as a hash. */
export function fieldsText(o: object): string {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      const json = JSON.stringify(v, rounded);
      return json.length > 48 ? `${k}=#${shortHash(json)}` : `${k}=${json}`;
    })
    .join(",");
}

/** The stroke's weight, and its cap, join, miter limit and dash when not the defaults: ` 5px round-cap …`; "" without a stroke. */
export function strokeDetail(s: ShapeStyle): string {
  if (s.stroke === undefined) return "";
  const parts = [`${r(s.weight)}px`];
  if (s.cap !== "butt") parts.push(`${s.cap}-cap`);
  if (s.join !== "miter") parts.push(`${s.join}-join`);
  if (s.miterLimit !== 10) parts.push(`miter-limit ${r(s.miterLimit)}`);
  return ` ${parts.join(" ")}`;
}

/** What else a shape's style puts on the pixels: blend, erase, effects and material with their values, brush, dash. */
export function styleExtra(s: ShapeStyle): string {
  const out: string[] = [];
  if (s.blend !== "normal") out.push(`blend ${s.blend}`);
  if (s.erase) out.push("erase");
  if (s.effects !== undefined) out.push(`effects ${fieldsText(s.effects)}`);
  if (s.brush !== undefined) out.push(`brush ${s.brush.brush.kind} blend ${s.brush.blend} #${shortHash(JSON.stringify([s.brush.brush, s.brush.gesture], rounded))}`);
  if (s.material !== undefined) out.push(`material ${fieldsText(s.material)}`);
  if (s.dash !== undefined) out.push(`dash ${s.dash.map(r).join(",")}${s.dashOffset === 0 ? "" : ` offset ${r(s.dashOffset)}`}`);
  return out.map((p) => ` ${p}`).join("");
}

/** A text node's position, alignment (where its first line starts), style and halo. */
export function textDetail(n: TextNode): string {
  const out = [`${n.size}px ${n.family}`];
  if (n.style !== "normal") out.push(n.style);
  out.push(`fill ${paintText(n.fill)}`);
  out.push(`at (${r(n.box.x)},${r(n.box.y)}) ${r(n.box.w)}×${r(n.box.h)} ${n.baseline} line 1 starts x ${r(n.lines[0]?.xs[0] ?? n.box.x)}`);
  if (n.lines.length > 1) out.push(`${n.lines.length} lines`);
  if (n.runs !== undefined) out.push(`${n.runs.length} runs #${shortHash(JSON.stringify(n.runs, rounded))}`);
  if (n.halo !== undefined) out.push(`halo ${paintText(n.halo.paint)} ${r(n.halo.width)}px`);
  if (n.blend !== "normal") out.push(`blend ${n.blend}`);
  if (n.erase) out.push("erase");
  return out.join(" ");
}

/** ` @sketch.ts:42`: the file and line the node's call was made at, or "" when unknown. `sites` is the frame's map from nodes. */
export function siteText(n: SceneNode, sites: WeakMap<SceneNode, CallSite> | undefined): string {
  const line = sites?.get(n)?.line;
  const m = line === undefined ? null : /([^/]+):(\d+):\d+$/.exec(line);
  return m === null ? "" : `  @${m[1] ?? ""}:${m[2] ?? ""}`;
}
