// An estimate of the memory a picture version's recording holds, for the
// picture table's and the raster cache's idle budgets.
import type { PictureVersion, PixelsVersion, SceneNode } from "./nodes.js";

type Version = PictureVersion | PixelsVersion;

/** A rough size of one recorded node in bytes. */
const NODE_BYTES = 512;

function nodeCount(nodes: readonly SceneNode[], nested: Set<Version>): number {
  let n = nodes.length;
  for (const node of nodes) {
    if (node.kind === "mask") n += nodeCount(node.mask, nested) + nodeCount(node.body, nested);
    else if (node.kind === "place") nested.add(node.picture);
    else if ("children" in node) n += nodeCount(node.children, nested);
  }
  return n;
}

interface Recording {
  readonly weight: number;
  readonly nested: readonly Version[];
}

const weights = new WeakMap<Version, Recording>();

/** An estimate of the bytes a version's recording holds: its deps and its pixels, or its nodes at `NODE_BYTES` each. Kept per version. */
export function recordingOf(v: Version): Recording {
  const known = weights.get(v);
  if (known !== undefined) return known;
  const deps = v.deps === undefined ? 0 : JSON.stringify(v.deps).length * 2;
  const nested = new Set<Version>();
  const weight = deps + (v.kind === "pixels" ? v.data.byteLength : Math.max(1, nodeCount(v.children, nested)) * NODE_BYTES);
  const recording = { weight, nested: [...nested] };
  weights.set(v, recording);
  return recording;
}

export function weightOf(v: Version): number {
  return recordingOf(v).weight;
}
