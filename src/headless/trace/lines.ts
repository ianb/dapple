// `cli trace --lines`: the strokes of an ink drawing as center lines. The ink is thinned to a skeleton
// (thin.ts); the skeleton is followed from each end or junction to the next; short spurs, which thinning
// leaves at a stroke's blunt ends and bumps, are cut; and what is left is fitted with curves.
import type { PathCommand, Vec2 } from "../../core/paint.js";
import type { Grid } from "../partmap/pixels.js";
import { fitApart, owners } from "./owners.js";
import { depth, thin } from "./thin.js";

export interface Line {
  /** One open or closed curve in the picture's pixels. */
  readonly path: readonly PathCommand[];
  /** The stroke's mean width, in pixels. */
  readonly width: number;
  /** Its length along the skeleton, in pixels. */
  readonly length: number;
  readonly closed: boolean;
}

export interface Dot {
  readonly x: number;
  readonly y: number;
  /** Half the dot's width. */
  readonly r: number;
}

/** A skeleton chain between two nodes (ends or junctions); a closed loop has no nodes. */
interface Chain {
  pixels: number[];
  /** Node id at each end; -1 at a free end. */
  ends: [number, number];
  closed: boolean;
  dead: boolean;
}

/** A spur shorter than this many of its own widths is cut, and never one longer than MAX_SPUR pixels. */
const SPUR_WIDTHS = 1.6;
const MAX_SPUR = 24;

function neighbors(...args: [skel: Uint8Array, at: { grid: Grid; i: number }]): number[] {
  const [skel, { grid: { w, h }, i }] = args;
  const x = i % w, y = Math.floor(i / w), out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const n = i + dy * w + dx;
      if ((dx !== 0 || dy !== 0) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && skel[n] === 1) out.push(n);
    }
  }
  return out;
}

/** Junction pixels (three or more neighbors) grouped into nodes where they touch; ends are nodes of one pixel. Returns each skeleton pixel's node id, or -1. */
function findNodes(...args: [skel: Uint8Array, grid: Grid]): { nodeOf: Int32Array; centers: Vec2[]; firstPixel: number[] } {
  const [skel, grid] = args;
  const nodeOf = new Int32Array(skel.length).fill(-1), centers: Vec2[] = [], firstPixel: number[] = [];
  const degree = (i: number): number => neighbors(skel, { grid, i }).length;
  for (let start = 0; start < skel.length; start++) {
    if (skel[start] !== 1 || nodeOf[start] !== -1) continue;
    const deg = degree(start);
    if (deg === 2) continue;
    const id = centers.length, members: number[] = [], stack = [start];
    nodeOf[start] = id;
    for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
      members.push(i);
      if (deg < 3) continue;
      for (const n of neighbors(skel, { grid, i })) {
        if (nodeOf[n] === -1 && degree(n) >= 3) {
          nodeOf[n] = id;
          stack.push(n);
        }
      }
    }
    firstPixel.push(start);
    centers.push([members.reduce((a, i) => a + (i % grid.w), 0) / members.length + 0.5, members.reduce((a, i) => a + Math.floor(i / grid.w), 0) / members.length + 0.5]);
  }
  return { nodeOf, centers, firstPixel };
}

/** Follow the skeleton from `first` (a neighbor of node `from`, or any pixel of a loop when `from` is -1) to the next node. Every pixel on the way has two neighbors. */
function follow(...args: [skel: Uint8Array, walk: { grid: Grid; nodeOf: Int32Array; seen: Uint8Array; from: number; first: number }]): Chain {
  const [skel, { grid, nodeOf, seen, from, first }] = args;
  const pixels: number[] = [];
  for (let cur = first; ; ) {
    seen[cur] = 1;
    pixels.push(cur);
    const around = neighbors(skel, { grid, i: cur });
    const onward = around.find((n) => nodeOf[n] === -1 && seen[n] === 0);
    if (onward === undefined) {
      // The node this chain ends on; the one it left only once it has gone somewhere.
      const end = around.map((n) => nodeOf[n] ?? -1).find((id) => id !== -1 && (id !== from || pixels.length > 1));
      return { pixels, ends: [from, end ?? -1], closed: from === -1, dead: false };
    }
    cur = onward;
  }
}

/** Every chain of the skeleton: from each node along each way out of it, then the loops no node touches. */
function findChains(...args: [skel: Uint8Array, input: { grid: Grid; nodeOf: Int32Array }]): Chain[] {
  const [skel, { grid, nodeOf }] = args;
  const seen = new Uint8Array(skel.length), chains: Chain[] = [];
  for (let i = 0; i < skel.length; i++) {
    const from = nodeOf[i] ?? -1;
    if (skel[i] !== 1 || from === -1) continue;
    for (const n of neighbors(skel, { grid, i })) {
      const other = nodeOf[n] ?? -1;
      if (other === from || seen[n] === 1) continue;
      // Two nodes side by side: a chain with no pixels of its own, kept once.
      if (other !== -1) {
        if (from < other) chains.push({ pixels: [], ends: [from, other], closed: false, dead: false });
        continue;
      }
      chains.push(follow(skel, { grid, nodeOf, seen, from, first: n }));
    }
  }
  for (let i = 0; i < skel.length; i++) {
    if (skel[i] === 1 && seen[i] === 0 && nodeOf[i] === -1) chains.push(follow(skel, { grid, nodeOf, seen, from: -1, first: i }));
  }
  return chains;
}

const live = (chains: readonly Chain[], node: number): Chain[] => chains.filter((c) => !c.dead && (c.ends[0] === node || c.ends[1] === node));

/** Cut the spurs: a short chain from a junction to a free end. Repeats, since cutting one can leave another. */
function cutSpurs(...args: [chains: Chain[], input: { degrees: readonly number[]; widthOf: (c: Chain) => number }]): void {
  const [chains, { degrees, widthOf }] = args;
  for (let cut = true; cut; ) {
    cut = false;
    for (const c of chains) {
      if (c.dead || c.closed) continue;
      const [a, b] = c.ends;
      const freeA = a === -1 || (degrees[a] ?? 0) < 3, freeB = b === -1 || (degrees[b] ?? 0) < 3;
      const junction = freeA === freeB ? -1 : freeA ? b : a;
      if (junction === -1 || live(chains, junction).length < 3) continue;
      if (c.pixels.length <= Math.min(MAX_SPUR, Math.max(3, SPUR_WIDTHS * widthOf(c)))) {
        c.dead = true;
        cut = true;
      }
    }
  }
}

/** How far along a chain its heading at a node is read, in pixels. */
const REACH = 7;
/** Two chains meeting at a junction are one stroke when they continue each other within this angle (radians). */
const STRAIGHT_ON = 0.6;

/** The chain's pixels in order away from `node`, and the node at its far end. */
function leaving(...args: [c: Chain, node: number]): { pixels: number[]; far: number } {
  const [c, node] = args;
  return c.ends[0] === node ? { pixels: c.pixels, far: c.ends[1] } : { pixels: c.pixels.toReversed(), far: c.ends[0] };
}

/**
 * Join chains through the junctions so a stroke is one line: where only two chains are left at a node
 * they are joined, and where more meet, each pair that continues nearly straight through is. What
 * cannot be paired ends at the junction.
 */
function joinThrough(...args: [chains: Chain[], input: { centers: readonly Vec2[]; w: number }]): void {
  const [chains, { centers, w }] = args;
  const heading = (c: Chain, node: number): Vec2 => {
    const { pixels, far } = leaving(c, node), from = centers[node] ?? [0, 0];
    const i = pixels[Math.min(REACH, pixels.length) - 1];
    const to: Vec2 = i === undefined ? (centers[far] ?? from) : [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
  };
  for (let node = 0; node < centers.length; node++) {
    for (;;) {
      const here = live(chains, node).filter((c) => c.ends[0] !== c.ends[1]);
      let best: [Chain, Chain] | undefined, bestBend = here.length === 2 ? Infinity : STRAIGHT_ON;
      for (const [x, p] of here.entries()) {
        for (const q of here.slice(x + 1)) {
          const [a, b] = [heading(p, node), heading(q, node)];
          const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
          if (bend < bestBend) [best, bestBend] = [[p, q], bend];
        }
      }
      if (best === undefined) break;
      const [p, q] = best, head = leaving(p, node), tail = leaving(q, node);
      q.dead = true;
      p.pixels = [...head.pixels.toReversed(), ...tail.pixels];
      p.ends = [head.far, tail.far];
    }
  }
}

/** The lines and dots of an ink mask. Lines come longest first. A dot is a mark about as long as it is wide. */
export function traceLines(...args: [mask: Uint8Array, input: { grid: Grid; fit: number }]): { lines: Line[]; dots: Dot[] } {
  const [mask, { grid, fit }] = args;
  const skel = thin(mask, grid), deep = depth(mask, grid);
  const { nodeOf, centers, firstPixel } = findNodes(skel, grid);
  const chains = findChains(skel, { grid, nodeOf });
  const degrees = centers.map((_, id) => chains.filter((c) => c.ends[0] === id).length + chains.filter((c) => c.ends[1] === id).length);
  const widthAt = (i: number): number => 2 * (deep[i] ?? 0.5);
  // A chain with no pixels of its own (two nodes side by side) is as wide as the ink at its nodes.
  const measured = (c: Chain): number[] => (c.pixels.length > 0 ? c.pixels : c.ends.flatMap((id) => (id === -1 ? [] : [firstPixel[id] ?? 0])));
  const widthOf = (c: Chain): number => measured(c).reduce((a, i) => a + widthAt(i), 0) / Math.max(1, measured(c).length);
  cutSpurs(chains, { degrees, widthOf });
  joinThrough(chains, { centers, w: grid.w });
  const point = (i: number): Vec2 => [(i % grid.w) + 0.5, Math.floor(i / grid.w) + 0.5];
  // Whose ground each pixel is, so a loosely fitted line is kept off its neighbors (owners.ts).
  const owner = owners(chains.map((c) => (c.dead ? [] : c.pixels)), { grid, reach: Math.ceil(fit * 2) + 4 });
  const lines: Line[] = [];
  // A node no chain leaves is a mark that thinned to one pixel.
  const dots: Dot[] = centers.flatMap((c, id) => ((degrees[id] ?? 0) === 0 ? [{ x: c[0], y: c[1], r: Math.max(0.5, widthAt(firstPixel[id] ?? 0) / 2) }] : []));
  for (const [id, c] of chains.entries()) {
    if (c.dead) continue;
    const ends = c.ends.map((node) => (node === -1 ? undefined : centers[node]));
    const points: Vec2[] = [...(ends[0] === undefined ? [] : [ends[0]]), ...c.pixels.map((i) => point(i)), ...(ends[1] === undefined || c.closed ? [] : [ends[1]])];
    const width = Math.round(widthOf(c) * 10) / 10;
    const loose = c.ends.every((node) => node === -1 || live(chains, node).length === 1);
    if (!c.closed && loose && points.length <= Math.max(3, 1.5 * width)) {
      dots.push({ x: points.reduce((a, q) => a + q[0], 0) / points.length, y: points.reduce((a, q) => a + q[1], 0) / points.length, r: Math.max(0.5, width / 2) });
      continue;
    }
    const path = points.length < 2 ? [] : fitApart(points, { closed: c.closed, fit, id, owner, w: grid.w }).path;
    if (path.length > 0) lines.push({ path, width, length: points.length, closed: c.closed });
  }
  return { lines: lines.toSorted((a, b) => b.length - a.length), dots };
}
