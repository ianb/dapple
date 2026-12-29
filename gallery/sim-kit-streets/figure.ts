// Schelling's checkerboard, 1971, with the rule he actually used. Two kinds of household; each is content if at
// least some share of its neighbours are its own kind, and moves if not. Nobody on the board asks to live apart,
// and the board divides anyway: by how much depends on the share asked for, the empty room, and how a mover picks
// its new square, all of which are here to change. The model lives in streets-tea.ts. This file is the picture:
// the board, the record, the spread of what households see, and an inspector for any one of them. The headline,
// clock, sliders, plots, inspector and "what this assumes" card come from simkit-tea.ts (see README.md).
// The figure opens already running, slowly, from a random board. One color, a blue, is kept for what takes a
// press: the board's frame and the native controls. No words use it.
import type { AcceptsDecl, Drawing, DrawTools, Msg, ParamValues, UpdateTools } from "@ianb/dapple";
import { around, content, likeShare, PARAMS, shares, SPACE, STREETS, type World } from "./streets-tea.js";
import { fmt, headline, hint, histogram, inspector, latest, legend, paintPatches, paramDecls, paramStrip, PAPER_LOOK, patchUnder, patchXY, readouts, seedFrom, simControls, simInit, simUpdate, timePlot, touchFrame, viewBox, type Sim, type StripAt, type View } from "./simkit-tea.js";

export const size = { width: 960, height: 686 };
export const accepts = {
  time: "always",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press", "close"],
  params: paramDecls(PARAMS),
} as const satisfies AcceptsDecl;

interface Model {
  readonly sim: Sim<World>;
  /** The id of the household being inspected, or 0; and the square under the pointer, or -1. */
  readonly picked: number;
  readonly over: number;
}

const VIEW: View = { x: 24, y: 64, cell: 16 };
const SIDE = { x: 560, w: 376 } as const;
const RULES: StripAt = { ...SIDE, y: 180, title: "Change the rules" };

export function init(u: UpdateTools<typeof accepts>): Model {
  return { sim: simInit(STREETS, u.params, seedFrom(u.random())), picked: 0, over: -1 };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  const sim = simUpdate(STREETS, m.sim, msg, u);
  // A new run (Reset, New seed, a new share of empty squares) has new households: drop the old pick.
  if (sim !== m.sim) return { ...m, sim, picked: sim.step < m.sim.step || sim.seed !== m.sim.seed ? 0 : m.picked };
  if (msg.type !== "pointer") return m;
  if (msg.phase === "leave") return m.over < 0 ? m : { ...m, over: -1 };
  const at = patchUnder(VIEW, SPACE, msg.x, msg.y);
  if (msg.phase === "move") return at === m.over ? m : { ...m, over: at };
  if (at < 0) return m;
  const id = m.sim.world.id[at] ?? 0;
  u.handled(id > 0 ? "inspect" : "put down");
  return { ...m, picked: id };
}

export function summary(m: Model) {
  const s = m.sim.series;
  return { round: m.sim.step, settled: m.sim.finished, likeNeighboursPercent: Math.round(latest(s, "alike")), noUnlikeNeighbourPercent: Math.round(latest(s, "apart")), discontentedPercent: Math.round(latest(s, "unhappy")) };
}

const PAPER = PAPER_LOOK.paper;
const LOOK = PAPER_LOOK;
const KINDS = ["", "#d2892b", "#3f6f77"] as const;
const NAMES = ["", "amber", "slate"] as const;
const LINES = [
  { key: "alike", color: "#22242b", label: "got" },
  { key: "asked", color: "#6f6d66", label: "asked", style: "dash" },
  { key: "unhappy", color: "#a8552f", label: "want to move", style: "thin" },
] as const;

/** The square of a household's outline, for the pick and the hover. */
function outline(d: DrawTools, at: number, width: number, reach: number): Drawing {
  const [cx, cy] = patchXY(SPACE, at);
  const [x0, y0] = [Math.max(0, cx - reach), Math.max(0, cy - reach)];
  const [x1, y1] = [Math.min(SPACE.cols, cx + reach + 1), Math.min(SPACE.rows, cy + reach + 1)];
  return d.rect(VIEW.x + x0 * VIEW.cell, VIEW.y + y0 * VIEW.cell, (x1 - x0) * VIEW.cell, (y1 - y0) * VIEW.cell, { stroke: LOOK.ink, strokeWidth: width });
}

function board(d: DrawTools, m: Model, want: number): Drawing {
  const w = m.sim.world;
  const picked = m.picked > 0 ? w.id.indexOf(m.picked) : -1;
  const hot = m.over >= 0;
  return [
    d.rect(VIEW.x, VIEW.y, SPACE.cols * VIEW.cell, SPACE.rows * VIEW.cell, { fill: "#fbf9f3" }),
    paintPatches(d, VIEW, SPACE, (i) => KINDS[w.kind[i] ?? 0] || undefined, 2),
    // A hollow square is a household that wants to move.
    paintPatches(d, VIEW, SPACE, (i) => ((w.kind[i] ?? 0) !== 0 && !content(w.kind, i, w.kind[i] ?? 0, want) ? "#fbf9f3" : undefined), 7),
    m.over >= 0 && (w.kind[m.over] ?? 0) !== 0 && m.over !== picked && outline(d, m.over, 1.5, 0),
    picked >= 0 && [outline(d, picked, 1, 1), outline(d, picked, 2.5, 0)],
    touchFrame(d, viewBox(VIEW, SPACE), hot),
  ];
}

/** What the picked household sees, as rows for the inspector. */
function seen(m: Model, want: number): { text?: string; rows: (readonly [string, string])[] } {
  const w = m.sim.world;
  const h = w.people.items.find((o) => o.id === m.picked);
  if (h === undefined) return { rows: [] };
  const n = around(w.kind, h.y * SPACE.cols + h.x, h.kind);
  const share = likeShare(n);
  return { text: `Household ${h.id}, ${NAMES[h.kind] ?? ""}, at column ${h.x + 1}, row ${h.y + 1} (outlined on the board).`, rows: [
    ["neighbours of its own kind", n.like + n.unlike === 0 ? "it has no neighbours" : `${n.like} of ${n.like + n.unlike} (${fmt(share, 1)}%)`],
    ["it asks for at least", `${fmt(want, 1)}%, so it ${share >= want - 1e-9 ? "is content" : "wants to move"}`],
    ["times it has moved", `${h.moves}`],
  ] };
}

export function draw(d: DrawTools<typeof accepts>, m: Model, p: ParamValues<typeof accepts.params>) {
  const s = m.sim.series;
  const overHousehold = m.over >= 0 && (m.sim.world.kind[m.over] ?? 0) !== 0;
  const below = VIEW.y + SPACE.rows * VIEW.cell;
  d.cursor(overHousehold ? "pointer" : "default");
  return [
    d.background(PAPER),
    board(d, m, p.want),
    // The words and the key never change: recorded once.
    d.use(d.symbol({ key: "words" }, () => [
      hint(d, { x: 24, y: 12 }, "Press any household to see what it sees."),
      legend(d, { x: 24, y: 40 }, [[KINDS[1], "an amber household"], [KINDS[2], "a slate household"]]),
      d.rect(272, 40, 13, 13, { fill: KINDS[1] }),
      d.rect(275.5, 43.5, 6, 6, { fill: "#fbf9f3" }),
      d.text("hollow: it wants to move", { x: 291, y: 40 }, { fontSize: 11, fontFamily: LOOK.font, fontStyle: "italic", fill: LOOK.soft }),
    ]), 0, 0),
    simControls(d, STREETS, m.sim, p, { x: 24, y: below + 16, w: 512, card: { x: 280, y: 8, maxWidth: 520 } }),
    inspector(d, { x: 24, y: below + 104, w: 512, h: 84 }, { title: "One household", ...seen(m, p.want), empty: "Press any household on the board: this corner then lists who it is, what it sees around it and whether it wants to move." }),
    headline(d, STREETS, { ...SIDE, y: 12 }),
    readouts(d, { ...SIDE, y: 118 }, [
      { label: "like neighbours asked", value: `${fmt(p.want, 1)}%` },
      { label: "like neighbours got", value: `${fmt(latest(s, "alike"), 1)}%` },
      { label: "want to move", value: `${fmt(latest(s, "unhappy"), 1)}%`, color: "#a8552f" },
    ]),
    paramStrip(d, PARAMS, p, RULES),
    timePlot(d, { ...SIDE, y: 360, h: 150 }, STREETS, s, LINES, { title: "Like neighbours: asked for, and got (%)", y: [0, 100], window: 10, labelRoom: 112 }),
    histogram(d, { ...SIDE, y: 520, h: 140 }, shares(m.sim.world), { title: "Number of households, by what each sees", range: [0, 100], bins: 10, xName: "% of its neighbours like it", color: LOOK.soft }),
  ];
}
