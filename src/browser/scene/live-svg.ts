// A live SVG on the page: each frame's scene lowered into <svg> elements that
// are kept, not rebuilt: a stack of layers, the parts that move apart from the
// parts that hold still (svg/layers.ts). Definitions (pictures, gradients, clips, masks,
// filters) are found again by key across frames (svg/defs.ts), so a picture
// version is built into the DOM once and every later frame refers to it. The
// body (the scene outside picture definitions: for a map, its placements and
// what moves) is lowered each frame and patched into the DOM element by
// element against the last frame's, so a moving car changes one transform.
// A definition no frame has used for `KEEP_FRAMES` frames is removed.
//
// Hit testing and the HTML layer stay dapple's (the runtime's own walk of the
// scene); the <svg> takes no pointer events. SVG-PLAN.md, stage 3; the lowering is svg/lower.ts.
import type { Scene } from "../../scene/nodes.js";
import { Lowering } from "../../svg/lower.js";
import type { SvgDeps } from "../../svg/lower.js";
import type { El } from "../../svg/el.js";
import { countEls, num } from "../../svg/el.js";
import { blends, Heat, layered, listAt, runsOf, splitPath } from "../../svg/layers.js";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Frames a definition stays in the DOM after the last frame that used it (a toggled layer comes back at once). */
const KEEP_FRAMES = 600;
/** How often (in frames) unused definitions are looked for. */
const SWEEP_EVERY = 60;

/** One frame's work. */
export interface LiveFrame {
  /** Lowering the body and the new definitions, in ms. */
  readonly lowerMs: number;
  /** Building new definitions and patching the body in the DOM, in ms. */
  readonly patchMs: number;
  /** Definitions made this frame, and removed this frame. */
  readonly made: number;
  readonly dropped: number;
  /** DOM elements changed in the body: attributes set or removed, text changed, elements added, replaced or removed. */
  readonly changes: number;
  /** The <svg> layers the body is split into (svg/layers.ts). */
  readonly layers: number;
}

/** What the live SVG holds. */
export interface LiveHeld {
  readonly defs: number;
  /** Elements in the body (outside definitions), and in all. */
  readonly bodyElements: number;
  readonly elements: number;
  readonly layers: number;
}

interface Kept {
  readonly node: Element;
  /** Definitions this one refers to. */
  readonly refs: readonly string[];
  used: number;
}

const REF = /url\(#([^)]+)\)/g;

/** Add to `out` the ids `e` and its children refer to (`url(#…)` and `href="#…"`); returns `out`. */
function refsInto(...[e, out]: [e: El | string, out: Set<string>]): Set<string> {
  if (typeof e === "string") return out;
  for (const [k, v] of Object.entries(e.attrs)) {
    if (k === "href" && v.startsWith("#")) out.add(v.slice(1));
    else for (const m of v.matchAll(REF)) if (m[1] !== undefined) out.add(m[1]);
  }
  for (const c of e.children) refsInto(c, out);
  return out;
}

function build(e: El | string): Node {
  if (typeof e === "string") return document.createTextNode(e);
  const node = document.createElementNS(SVG_NS, e.tag);
  for (const [k, v] of Object.entries(e.attrs)) if (k !== "xmlns") node.setAttribute(k, v);
  for (const c of e.children) node.append(build(c));
  return node;
}

export class LiveSvg {
  /** The element the layers are stacked in. */
  readonly host: Element;
  readonly #lowering: Lowering;
  readonly #defs: SVGDefsElement;
  /** The stacked <svg>s, bottom first; the first holds the definitions. */
  readonly #layers: SVGSVGElement[] = [];
  /** Each layer's top-level elements last frame. */
  #prev: (El | string)[][] = [];
  readonly #heat = new Heat();
  readonly #kept = new Map<string, Kept>();
  #frame = 0;
  #changes = 0;
  #size = "";
  #bodyElements = 0;

  constructor(...[host, d]: [host: Element, d: SvgDeps]) {
    this.host = host;
    this.#lowering = new Lowering(d);
    this.#defs = document.createElementNS(SVG_NS, "defs");
    host.replaceChildren();
  }

  /** The stacked <svg>s, bottom first. */
  get layers(): readonly SVGSVGElement[] {
    return this.#layers;
  }

  /** What was skipped so far, one line per kind (with where the sketch first made one). */
  get skipped(): readonly string[] {
    return this.#lowering.skipped;
  }

  get held(): LiveHeld {
    let all = 0;
    for (const k of this.#kept.values()) all += 1 + k.node.getElementsByTagName("*").length;
    return { defs: this.#kept.size, bodyElements: this.#bodyElements, elements: all + this.#bodyElements, layers: this.#layers.length };
  }

  /** Show `scene`: new definitions added, the body split into layers and each patched to match, old definitions swept. */
  show(scene: Scene): LiveFrame {
    this.#frame++;
    const size = `${num(scene.width)} ${num(scene.height)}`;
    const t0 = performance.now();
    const body = this.#lowering.body(scene);
    const made = this.#lowering.defs.take();
    const t1 = performance.now();
    for (const e of made) {
      const id = e.attrs["id"];
      if (id === undefined) continue;
      const node = build(e);
      if (!(node instanceof Element)) continue;
      this.#defs.append(node);
      this.#kept.set(id, { node, refs: [...refsInto(e, new Set())].filter((r) => r !== id), used: this.#frame });
    }
    const layers = this.#split(body);
    this.#changes = 0;
    this.#stack(layers.length, size);
    for (const [i, next] of layers.entries()) {
      const svg = this.#layers[i];
      if (svg === undefined) continue;
      // The first layer's first child is the definitions.
      this.#patchChildren(svg, i === 0 ? 1 : 0, this.#prev[i] ?? [], next);
    }
    this.#prev = layers;
    this.#bodyElements = body.reduce((n, e) => n + (typeof e === "string" ? 0 : countEls(e)), 0);
    this.#mark(body);
    const dropped = this.#frame % SWEEP_EVERY === 0 ? this.#sweep() : 0;
    const t2 = performance.now();
    return { lowerMs: t1 - t0, patchMs: t2 - t1, made: made.length, dropped, changes: this.#changes, layers: layers.length };
  }

  /** The body as layers: still parts and moving parts of the split list in turn (svg/layers.ts). */
  #split(body: (El | string)[]): (El | string)[][] {
    const path = splitPath(body);
    const list = listAt(body, path);
    const hot = this.#heat.update(path, list);
    if (list.some(blends)) return [body];
    return layered(body, path, runsOf(hot));
  }

  /** `n` layers, each with the scene's viewBox. */
  #stack(...[n, size]: [n: number, size: string]): void {
    const resized = size !== this.#size;
    this.#size = size;
    while (this.#layers.length < n) {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("viewBox", `0 0 ${size}`);
      // Its own composited layer: what changes in another layer does not make Chrome raster this one again.
      svg.setAttribute("style", "position:absolute;left:0;top:0;width:100%;height:100%;will-change:transform");
      if (this.#layers.length === 0) svg.append(this.#defs);
      this.host.append(svg);
      this.#layers.push(svg);
      this.#prev.push([]);
    }
    while (this.#layers.length > n && this.#layers.length > 1) {
      this.#layers.pop()?.remove();
      this.#prev.pop();
      this.#changes++;
    }
    if (resized) for (const svg of this.#layers) svg.setAttribute("viewBox", `0 0 ${size}`);
  }

  /** Mark every definition the body uses, and those they use, as used this frame. */
  #mark(body: readonly El[]): void {
    const todo = [...body.reduce((s, e) => refsInto(e, s), new Set<string>())];
    const seen = new Set<string>();
    for (let id = todo.pop(); id !== undefined; id = todo.pop()) {
      if (seen.has(id)) continue;
      seen.add(id);
      const k = this.#kept.get(id);
      if (k === undefined) continue;
      k.used = this.#frame;
      todo.push(...k.refs);
    }
  }

  #sweep(): number {
    let n = 0;
    for (const [id, k] of this.#kept) {
      if (this.#frame - k.used <= KEEP_FRAMES) continue;
      k.node.remove();
      this.#kept.delete(id);
      this.#lowering.defs.drop(id);
      n++;
    }
    return n;
  }

  /** Make `parent`'s children match `next`, given that they match `prev` now. */
  #patchChildren(...[parent, skip, prev, next]: [parent: Element, skip: number, prev: readonly (El | string)[], next: readonly (El | string)[]]): void {
    const nodes = parent.childNodes;
    for (const [i, n] of next.entries()) {
      const p = prev[i];
      const node = nodes[i + skip];
      if (node === undefined || p === undefined) {
        parent.append(build(n));
        this.#changes++;
      } else if (typeof n === "string" || typeof p === "string") {
        if (typeof n === "string" && typeof p === "string") {
          if (n !== p) {
            node.textContent = n;
            this.#changes++;
          }
        } else {
          node.replaceWith(build(n));
          this.#changes++;
        }
      } else if (n.tag !== p.tag || !(node instanceof Element)) {
        node.replaceWith(build(n));
        this.#changes++;
      } else {
        this.#patch(node, p, n);
      }
    }
    // Read afresh each time: a removal must shorten what the loop reads, whether or not `childNodes` is live.
    for (let last = parent.lastChild; last !== null && parent.childNodes.length > next.length + skip; last = parent.lastChild) {
      last.remove();
      this.#changes++;
    }
  }

  #patch(...[node, prev, next]: [node: Element, prev: El, next: El]): void {
    for (const [k, v] of Object.entries(next.attrs)) {
      if (prev.attrs[k] === v || k === "xmlns") continue;
      node.setAttribute(k, v);
      this.#changes++;
    }
    for (const k of Object.keys(prev.attrs)) {
      if (k in next.attrs) continue;
      node.removeAttribute(k);
      this.#changes++;
    }
    this.#patchChildren(node, 0, prev.children, next.children);
  }

  /** Empty the layers and forget every definition. */
  clear(): void {
    for (const svg of this.#layers) svg.remove();
    this.#layers.length = 0;
    this.#prev = [];
    this.#defs.replaceChildren();
    for (const id of this.#kept.keys()) this.#lowering.defs.drop(id);
    this.#kept.clear();
    this.#size = "";
  }
}
