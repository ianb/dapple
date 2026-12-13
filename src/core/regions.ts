// A spatial index over a fixed paint order. No drawing or frame handle lives
// here. The recorder owns all memory of what has already been drawn.
import type { Drawing, Picture, PlaceOptions, RootDrawing, View } from "./tea.js";
import { SketchUsageError } from "./errors.js";
import { rectUnion, type Rect } from "./point-tests.js";

interface Art<D extends readonly unknown[]> {
  readonly key: string;
  readonly draw: (v: View, ...deps: D) => Drawing;
}

export interface Detail<D extends readonly unknown[] = []> extends Art<D> {
  /** Part of the region occupied by this addition. Defaults to the whole region. */
  readonly box?: Rect;
  /** Start at this many canvas pixels across the subject. */
  readonly minPx: number;
  /** Fade in over this many more pixels of subject width. */
  readonly fadePx?: number;
}

export interface Region<D extends readonly unknown[] = []> extends Art<D> {
  /** All the ink, including all levels of detail, in world coordinates. */
  readonly box: Rect;
  /** Width to measure for detail, in world units. Defaults to box.w. */
  readonly width?: number;
  readonly details?: readonly Detail<D>[];
}

interface Camera {
  readonly view: Rect;
  readonly scale: number;
  readonly place?: Omit<PlaceOptions, "under"> | undefined;
}

// Optional recorder hook, private to dapple. The helper also works with
// ordinary Views, including a host with no testing mode.
export type RegionAudit = (drawing: Drawing, declaration: { key: string; box: Rect }) => void;
type RegionPicture = (options: { kind: "regions" | "detail"; deps: readonly unknown[] }, body: () => Drawing) => Picture;
export type RegionLayer = (options: { key: string; declaration: object; hazard: boolean }) => RegionPicture;
type RegionView = View & {
  readonly auditRegion?: RegionAudit;
  readonly regionLayer?: RegionLayer;
};

function positive(n: number, what: string): void {
  if (!Number.isFinite(n) || n <= 0) throw new SketchUsageError({ detail: `${what} must be finite and positive, got ${n}` });
}

function checkBox(b: Rect, what: string): void {
  positive(b.w, `${what}.w`);
  positive(b.h, `${what}.h`);
  if (!Number.isFinite(b.x + b.w) || !Number.isFinite(b.y + b.h)) throw new SketchUsageError({ detail: `${what} needs finite coordinates` });
}

function checkKeys(items: readonly { key: string }[], where: string): void {
  const seen = new Set<string>();
  for (const { key } of items) {
    if (typeof key !== "string" || key === "" || seen.has(key)) throw new SketchUsageError({ detail: `${where} needs unique non-empty keys, got "${key}"` });
    seen.add(key);
  }
}

function checkRegion<D extends readonly unknown[]>(r: Region<D>, layer: string): void {
  const name = `regions "${layer}" / "${r.key}"`;
  const b = r.box;
  checkBox(b, `${name} box`);
  positive(r.width ?? b.w, `${name} width`);
  checkKeys(r.details ?? [], name);
  for (const d of r.details ?? []) {
    const label = `${name} detail "${d.key}"`;
    positive(d.minPx, `${label} minPx`);
    if (d.fadePx !== undefined) positive(d.fadePx, `${label} fadePx`);
    const q = d.box ?? b;
    checkBox(q, `${label} box`);
    if (q.x < b.x || q.y < b.y || q.x + q.w > b.x + b.w || q.y + q.h > b.y + b.h) {
      throw new SketchUsageError({ detail: `${label} extends outside its region. Enlarge the region box to include all detail.` });
    }
  }
}

const meets = (a: Rect, b: Rect): boolean => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

interface Batch<D extends readonly unknown[]> {
  box: Rect;
  items: Region<D>[];
  order: number;
}

// Only cross disjoint boxes. A detailed subject always gets its own
// recording, so there is a place for additions before the next subject.
function batches<D extends readonly unknown[]>(items: readonly Region<D>[], span: number): Batch<D>[] {
  const out: Batch<D>[] = [];
  for (const r of items) {
    let found = false;
    if (span > 0 && !r.details?.length) {
      // Bound construction cost even for a long strip of disjoint regions.
      for (let i = out.length - 1; i >= 0 && i >= out.length - 24; i--) {
        const b = out[i];
        if (!b) continue;
        const box = rectUnion(b.box, r.box);
        if (!b.items[0]?.details?.length && box.w <= span && box.h <= span) {
          b.items.push(r);
          b.box = box;
          found = true;
          break;
        }
        if (meets(b.box, r.box)) break;
      }
    }
    if (!found) out.push({ box: r.box, items: [r], order: out.length });
  }
  return out;
}

// Split on the longer axis. Return hits in paint order, independent of
// which side of a split the camera approached from.
function index<T extends { box: Rect }>(items: T[]): (view: Rect, hits: T[]) => void {
  if (items.length <= 6) return (view, hits) => {
    for (const b of items) if (meets(b.box, view)) hits.push(b);
  };
  const box = items.map((b) => b.box).reduce(rectUnion);
  const mid = ({ box: b }: T): number => box.w > box.h ? b.x + b.w / 2 : b.y + b.h / 2;
  items.sort((a, b) => mid(a) - mid(b));
  const half = Math.floor(items.length / 2);
  const left = index(items.slice(0, half));
  const right = index(items.slice(half));
  return (view, hits) => {
    if (!meets(box, view)) return;
    left(view, hits);
    right(view, hits);
  };
}

interface Frame<D extends readonly unknown[]> extends Camera {
  v: RegionView;
  deps: D;
  layer: string;
  picture: RegionPicture;
}

function additions<D extends readonly unknown[]>(r: Region<D>, frame: Frame<D>): Drawing {
  const { v, view, scale, deps, place, layer } = frame;
  const px = (r.width ?? r.box.w) * scale;
  return r.details?.map((d) => {
    const box = d.box ?? r.box;
    if (px < d.minPx || !meets(box, view)) return null;
    const fade = d.fadePx === undefined ? 1 : Math.min(1, (px - d.minPx) / d.fadePx);
    if (fade === 0) return null;
    const picture = frame.picture({ kind: "detail", deps: [r.key, d.key, ...deps] }, () => {
      const drawing = d.draw(v, ...deps);
      v.auditRegion?.(drawing, { key: `detail:${JSON.stringify([layer, r.key, d.key])}`, box });
      return drawing;
    });
    return v.place(picture, 0, 0, fade === 1 ? place : { ...place, opacity: fade * (place?.opacity ?? 1) });
  });
}

/** Build once in back-to-front order. Call the result under the camera's v.at each frame. */
export function regions<D extends readonly unknown[] = []>(
  options: { key: string; maxSpan?: number },
  items: readonly Region<D>[],
): (...args: [v: View, camera: Camera, ...deps: D]) => RootDrawing {
  const { key: layer, maxSpan } = options;
  checkKeys([options], "regions");
  if (maxSpan !== undefined) positive(maxSpan, `regions "${layer}" maxSpan`);
  checkKeys(items, `regions "${layer}"`);
  for (const r of items) checkRegion(r, layer);
  // Keep the recorder key count proportional to layers. Put batch
  // membership in deps, encoded once and unambiguous even for keys with
  // punctuation. No camera input belongs to the picture version.
  const entries = batches(items, maxSpan ?? 0).map((b) => ({
    ...b, id: JSON.stringify(b.items.map((r) => r.key)),
  }));
  const visit = index(entries);
  const declaration = {};
  const grouped = entries.some((b) => b.items.length > 1);
  return (...[v, camera, ...deps]: [RegionView, Camera, ...D]) => {
    checkBox(camera.view, "regions view");
    positive(camera.scale, "regions scale");
    const hits: typeof entries = [];
    visit(camera.view, hits);
    const p = camera.place;
    const hazard = grouped && p !== undefined && ((p.opacity ?? 1) < 1 || (p.blend ?? "normal") !== "normal" || p.erase === true || (p.hitPad ?? 0) > 0);
    const make: RegionPicture = v.regionLayer?.({ key: layer, declaration, hazard }) ??
      (({ kind, deps: values }, body) => v.picture({ key: `${kind}:${layer}`, deps: values }, body));
    const frame = { ...camera, v, deps, layer, picture: make };
    return hits.toSorted((a, b) => a.order - b.order).map(({ items: group, id }) => {
      const picture = make({ kind: "regions", deps: [id, ...deps] }, () => group.map((r) => {
        const drawing = r.draw(v, ...deps);
        v.auditRegion?.(drawing, { key: `regions:${JSON.stringify([layer, r.key])}`, box: r.box });
        return drawing;
      }));
      const base = v.place(picture, 0, 0, camera.place);
      const first = group[0];
      return first?.details?.length ? [base, additions(first, frame)] : base;
    });
  };
}
