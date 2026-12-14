// The map's events (the MayDay Parade, the Art Fair, ...). Each is a folder in
// _content/map/events/ holding its content (event.json) and a module that
// default-exports a MapEvent; map-build lists them, in their `order`, in
// generated/events.ts. street-tea.ts drives every event through this contract
// alone: a button each, a start time and a stop time in the model, and the
// hooks below. events/AGENTS.md says how to add one.
import type { Drawing, DrawTools } from "@ianb/dapple";

/** the view, in map px */
export interface EventView { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/**
 * s: seconds since the start. stopS: seconds since the stop was pressed, -1
 * while running. stopAt: the value of s when the stop was pressed, Infinity
 * while running.
 */
export interface EventClock { readonly s: number; readonly stopS: number; readonly stopAt: number }
export interface EventCard { readonly title: string; readonly lines: readonly string[] }
/** road closures: edges and nodes of the street graph (street-sim-logic-tea.ts), and where buses stop short */
export interface EventTraffic { readonly edges: readonly boolean[]; readonly nodes: readonly boolean[]; readonly busBlocked: (x: number, y: number) => boolean }
/** a moving thing under the pointer: its bubble text and place (map px), and its card (an index for `card`) or null */
export interface EventHover { readonly say: string; readonly x: number; readonly y: number; readonly card: number | null }
/**
 * view: the part of the map on screen (draw only what is in it, with a
 * margin); z: the zoom; mul: the night tint to multiply by, or null; calm:
 * zoomed all the way out, when the map draws no people, birds or games (an
 * event leaves out its small figures too).
 * Note: /_content/map/notes/Performance.doc.card
 */
export interface EventDrawCtx { readonly view: EventView; readonly z: number; readonly mul: string | null; readonly calm: boolean }

export interface MapEvent {
  /** the button key and the summary key */
  readonly id: string;
  /** drawn under the animated shop extras (layerLive) or over them */
  readonly layer: "under-live" | "over-live";
  /** seconds to start ahead, so motion shows at once in this view */
  startSkip(view: EventView): number;
  /** the button: c is null when the event is not running */
  button(c: EventClock | null): { readonly label: string; readonly pressed: boolean; readonly disabled: boolean };
  /** a press while running: end it now, start winding down (sets stopS), or nothing */
  onStop(c: EventClock): "end" | "wind-down" | "ignore";
  /** true once it is over; the driver then removes it */
  over(c: EventClock): boolean;
  draw(d: DrawTools, c: EventClock, ctx: EventDrawCtx): Drawing;
  /** road closures while running, or null */
  traffic?(c: EventClock): EventTraffic | null;
  /** a hit target the event placed (d.place name), at hover point (hx, hy) */
  hover?(target: string, c: EventClock, hx: number, hy: number): EventHover | null;
  /** the card for a hover's card index */
  card?(i: number): EventCard | null;
  /** a fixed thing at map point (x, y) */
  at?(x: number, y: number, c: EventClock): EventCard | null;
  /** the value under summary()[id] */
  summary?(c: EventClock | null): unknown;
  /**
   * The seasons it happens in (street-season-tea.ts: 0 spring, 1 summer,
   * 2 fall, 3 winter); left out, every season. Out of its seasons its button
   * is not shown, it cannot start, and a running one stops when the season
   * changes away. A winter event (the Art Sled rally, to come) declares [3].
   * Note: /_content/map/notes/Seasons.doc.card
   */
  readonly seasons?: readonly number[];
}
export const inSeason = (ev: MapEvent, season: number): boolean => ev.seasons === undefined || ev.seasons.includes(season);

/** a running event in the model: its start time, and its stop time (-1 while running) */
export interface EventRun { readonly t0: number; readonly stop: number }

export const clockOf = (r: EventRun, t: number): EventClock => ({ s: t - r.t0, stopS: r.stop < 0 ? -1 : t - r.stop, stopAt: r.stop < 0 ? Infinity : r.stop - r.t0 });

/** the closures of several events together (one event's pass through as they are) */
export function mergeTraffic(list: readonly EventTraffic[]): EventTraffic | null {
  const [first, ...rest] = list;
  if (!first) return null;
  if (rest.length === 0) return first;
  return {
    edges: first.edges.map((e, i) => e || rest.some((r) => r.edges[i] === true)),
    nodes: first.nodes.map((n, i) => n || rest.some((r) => r.nodes[i] === true)),
    busBlocked: (x, y) => list.some((r) => r.busBlocked(x, y)),
  };
}
