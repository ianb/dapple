// A curve or a path as points: what a figure needs to treat an outline as geometry (cut lines against it, test
// points, measure it) and still draw the same outline with `d.curve` or `d.path` (docs/helpers.md).
import { curveCommands, pathContours } from "./contours.js";
import { SketchUsageError } from "./errors.js";
import type { PathCommand, Vec2 } from "./paint.js";
import { parsePath } from "./svg-path.js";

const DEFAULT_STEP = 2;

function stepOf(...args: [options: { step?: number } | undefined, call: string]): number {
  const step = args[0]?.step ?? DEFAULT_STEP;
  if (!(step > 0) || !Number.isFinite(step)) throw new SketchUsageError({ detail: `${args[1]}: step must be a positive number, got ${String(step)}` });
  return step;
}

/** A closed run of points without its first point repeated at the end. */
const unclosed = (points: readonly Vec2[]): Vec2[] => {
  const [first, last] = [points[0], points.at(-1)];
  return points.length > 1 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : [...points];
};

/**
 * Points along a path, one list per subpath: SVG path data, or path commands such as `d.curvePath` returns.
 * `step` is about the gap between neighboring points on a curved part (default 2). A closed subpath does not
 * repeat its first point.
 */
export function pathPoints(...args: [path: string | readonly PathCommand[], options?: { step?: number }]): Vec2[][] {
  const [path, options] = args;
  const commands = typeof path === "string" ? parsePath(path, "pathPoints") : path;
  return pathContours(commands, stepOf(options, "pathPoints")).map((c) => (c.closed ? unclosed(c.points) : [...c.points]));
}

/**
 * Points along the smooth curve `d.curve(points, closed)` draws through `points`. `step` is about the gap
 * between neighbors (default 2). A closed curve does not repeat its first point.
 */
export function curvePoints(...args: [points: readonly Vec2[], options?: { closed?: boolean; step?: number }]): Vec2[] {
  const [points, options] = args;
  const closed = options?.closed === true;
  const [contour] = pathContours(curveCommands(points, closed), stepOf(options, "curvePoints"));
  if (contour === undefined) return [];
  return closed ? unclosed(contour.points) : [...contour.points];
}
