# simkit, version 2: write a simulation as a dapple figure

`simkit-tea.ts` is one file with the plumbing a simulation needs. You write the model; it supplies the clock,
the grouped run controls, the sliders, the headline slot, the plots with their lines labelled, the big readouts,
the random numbers, the "what this assumes" card, and a way to run the model with no screen. Copy the file into
your figure's directory (a figure directory is self-contained; the name must end `-tea.ts` for dapple to let
you import it).

This README is identical in `gallery/sim-kit-lake/`, `gallery/sim-kit-streets/` and `gallery/sim-kit-ants/`, the
three worked examples: a stocks-and-flows model whose loading the model itself ramps, an agents-on-a-grid
model, and agents on a field of patches. Written by an agent, 29 December 2026; version 2 the same night.

## Read this first: a kit figure must not look like a kit figure

Version 1 was tried on fresh agents (29 December 2026): two models, each built with the kit and without. The
kit cut the plumbing about four-fold, and a blind reader preferred the figure built WITHOUT it both times. The
hand-built ones had a headline that stated the finding, were already running when they opened, wrote the names
on the plot lines, grouped and labelled their controls, and showed big plain numbers. The kit builds had blue
label text that looked like links, an unlabelled row of buttons, a dead opening waiting for Play, and plots
with a legend to look up. Version 2 makes the first list the default. The conventions, which the types now
partly enforce:

1. **A headline that states the finding.** `SimDef.headline` is required: one short sentence a stranger could
   repeat ("Nobody leads; the nearest pile goes first"), not the model's name. `explain` is two or three plain
   lines (about `w / 2.2` characters for a column `w` px wide). Draw both with `headline(d, DEF, { x, y, w })`
   at the top of a column and put nothing beside the title.
2. **Open alive.** A figure opens already running. If the bare start is empty (no ants out yet), set
   `opening: { warmup: 40 }` so the first frame is populated and the plots already have a line. If the model
   does nothing until the reader acts, give it an `open` that starts something (the lake opens with its
   loading sweeping). `opening: { paused: true }` is the exception, and needs a hint saying what to press.
3. **The touch color is for touchable things only.** The kit puts `look.touch` on a canvas slider's knob and on
   `touchFrame`, and on no words. Labels, hints and invitations are in ink. Do the same in your own drawing.
4. **Controls in labelled groups.** `simControls` draws the transport, the speeds and the card button apart,
   and your own actions in a row of their own with your label (`actions`). `paramStrip` takes a `title`.
5. **One hint, beside the control it is about.** `hint(d, { x, y }, "Press the ground to drop food.")`, placed
   just above or beside that control, with an arrow. Not by the title, not in a corner.
6. **Names on the lines.** `timePlot` writes each line's short name and value at its end; `phasePlot` writes a
   curve's `label` on it. Give every plot a `title` that names the quantity and its unit. Use `legend` only for
   the picture's own colors, and prefer writing names on the picture.
7. **Big plain readouts** for the two or three numbers that are the result: `readouts(d, { x, y, w }, […])`,
   right under the headline.
8. **Plain words.** No Greek letters or one-letter symbols in labels; no unit called "units" (say what is
   counted, "piece|pieces", or leave the unit empty and explain the scale in the card); a pale line needs an
   `ink` color for its name.
9. **Draw the world as the thing it is.** The kit paints patches and places points; the ants, daisies or
   houses are yours to draw, and a figure whose agents are recognizable reads as alive.

When it is built, show the opening screenshot to a fresh reader and ask what can be pressed and what the
figure is saying. The trial's reader found every fault above in under a minute.

## The idea in five sentences

1. You describe a model as a `SimDef`: its parameters, `init` (the world at time zero), `step` (advance the
   world by `dt`), `measure` (the numbers worth recording) and the words that explain it.
2. The kit keeps a `Sim<World>` in your dapple model: your world plus time, the random stream, the recorded
   series and whether it is playing.
3. In `update` you call `simUpdate` first; it handles ticks, the control strip and parameter changes.
4. In `draw` you call `simControls`, `paramStrip` and whichever instruments you want, and draw your world.
5. Inside `init` and `step` the world is a private copy: mutate it (`w.fish -= 3`). Everywhere else it is
   read-only (`Frozen<World>`), because dapple freezes the model.

## The smallest complete example

Slime mold cells wander, leave scent and climb it. This is a whole figure; it runs as written.

```ts
import type { AcceptsDecl, DrawTools, Msg, ParamValues, UpdateTools } from "@ianb/dapple";
import { agents, ask, diffuse, evaporate, field, forward, headline, nearby, neighbors, paintPatches, paramDecls, paramStrip, patchAt, patchXY, randRange, readouts, seedFrom, settle, shade, simControls, simInit, simUpdate, spawn, timePlot, toScreen, toward, type Agents, type ParamSpecs, type Sim, type SimDef, type Space, type StripAt, type View } from "./simkit-tea.js";

// ── The model ──────────────────────────────────────────────────────────────────
const SPACE: Space = { cols: 60, rows: 40, wrap: true };
const PARAMS = {
  evaporation: { label: "Scent fades", unit: "% a tick", min: 1, max: 30, default: 8, step: 1, meaning: "The share of the scent on every square that fades each tick." },
  wiggle: { label: "Wandering", unit: "°", min: 0, max: 90, default: 40, step: 5, meaning: "How far a cell's heading may swing at random each tick, either way." },
} as const satisfies ParamSpecs;

interface Cell { id: number; x: number; y: number; heading: number }
interface World { cells: Agents<Cell>; scent: number[] }

const MOLD: SimDef<World, typeof PARAMS> = {
  name: "Slime mold",
  headline: "Scattered cells gather with nobody calling them",
  explain: "Each cell leaves a scent where it walks and turns toward stronger scent. That is the whole rule, and it is enough to pull a scattered crowd into clusters.",
  about: "Cells wander, leave a scent, and turn toward stronger scent. Clusters form with nobody in charge.",
  unit: "tick", dt: 1, speeds: [10, 30, 60], random: true,
  opening: { warmup: 30 }, // open half a minute of model time in, already running, with scent on the ground
  params: PARAMS,
  measures: { clumped: { label: "cells in a cluster", unit: "%", step: 1 } },
  assumptions: [
    "Every cell is identical and follows the same three rules; none leads.",
    "Scent spreads to the eight squares around and fades at a fixed rate.",
    "The world wraps: a cell leaving one edge enters at the opposite one.",
    "A cell counts as in a cluster when more than five others are within two squares of it.",
  ],
  sources: ["Resnick, M. (1994). Turtles, Termites, and Traffic Jams, ch. 3. MIT Press."],
  init({ rng }) {
    const w: World = { cells: agents<Cell>(), scent: field(SPACE, 0) };
    for (let i = 0; i < 300; i++) spawn(w.cells, (id) => ({ id, x: randRange(rng, 0, SPACE.cols), y: randRange(rng, 0, SPACE.rows), heading: randRange(rng, 0, 360) }));
    settle(w.cells);
    return w;
  },
  step(w, { rng, p }) {
    ask(w.cells, rng, (c) => {
      const here = patchAt(SPACE, c.x, c.y);
      w.scent[here] = (w.scent[here] ?? 0) + 1;
      const best = neighbors(SPACE, here, 8).reduce((a, b) => ((w.scent[b] ?? 0) > (w.scent[a] ?? 0) ? b : a), here);
      if (best !== here && (w.scent[best] ?? 0) > 1) {
        const [bx, by] = patchXY(SPACE, best);
        const [dx, dy] = toward(SPACE, c, { x: bx + 0.5, y: by + 0.5 });
        c.heading = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
      c.heading += randRange(rng, -p.wiggle, p.wiggle);
      forward(SPACE, c, c.heading);
    });
    diffuse(SPACE, w.scent, 0.5);
    evaporate(w.scent, p.evaporation / 100);
  },
  measure(w) {
    const near = nearby(SPACE, w.cells.items, 2);
    return { clumped: (100 * w.cells.items.filter((c) => near.within(c.x, c.y, 2).length > 6).length) / w.cells.items.length };
  },
};

// ── The figure ─────────────────────────────────────────────────────────────────
export const size = { width: 1000, height: 540 };
export const accepts = { time: "always", seed: true, html: ["press", "close"], params: paramDecls(PARAMS) } as const satisfies AcceptsDecl;
type Model = Sim<World>;
const VIEW: View = { x: 24, y: 24, cell: 8 };
const SIDE = { x: 528, w: 448 } as const;
const RULES: StripAt = { ...SIDE, y: 184, labelW: 110, title: "Change the cells" };

export function init(u: UpdateTools<typeof accepts>): Model {
  return simInit(MOLD, u.params, seedFrom(u.random()));
}
export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  return simUpdate(MOLD, m, msg, u);
}
export function draw(d: DrawTools<typeof accepts>, m: Model, p: ParamValues<typeof accepts.params>) {
  return [
    d.background("#f5f1e8"),
    d.rect(VIEW.x, VIEW.y, SPACE.cols * VIEW.cell, SPACE.rows * VIEW.cell, { fill: "#fbf9f3" }),
    paintPatches(d, VIEW, SPACE, (i) => ((m.world.scent[i] ?? 0) > 0.2 ? `#3f8f6b${shade(m.world.scent[i] ?? 0, 6)}` : undefined)),
    m.world.cells.items.map((c) => d.circle(...toScreen(VIEW, c.x, c.y), 2.5, { fill: "#22242b" })),
    headline(d, MOLD, { ...SIDE, y: 16 }),
    readouts(d, { ...SIDE, y: 118 }, [{ label: "cells in a cluster", value: `${Math.round(m.series.v.clumped?.at(-1) ?? 0)}%` }]),
    paramStrip(d, PARAMS, p, RULES),
    timePlot(d, { ...SIDE, y: 290, h: 150 }, MOLD, m.series, [{ key: "clumped", color: "#3f8f6b", label: "in a cluster" }], { title: "Cells in a cluster (%)", y: [0, 100], labelRoom: 110 }),
    simControls(d, MOLD, m, p, { ...SIDE, y: 456 }),
  ];
}
```

Then, from the dapple repository: `pnpm cli manifest <dir>` and `pnpm cli run <dir> --ticks 300 --out <out>`.

## The wiring, which never changes

- `accepts` needs `time: "always"`, `seed: true`, `html: ["press", "close"]` and `params: paramDecls(PARAMS)`.
  Add `pointer` if your own drawing takes presses; a `driven` parameter needs `pointer: ["drag", "hover"]`.
- `init` is `simInit(DEF, u.params, seedFrom(u.random()))`.
- `update` calls `simUpdate(DEF, sim, msg, u)` first. If it returns the same `sim`, the message is yours.
  (A parameter change always returns a new `sim`.)
- Your dapple model is the `Sim<World>` itself, or an object holding it beside your own fields
  (`{ sim, picked }`). Type `update`, `draw` and `summary` with that same `Model` type: the kit's types are
  already read-only where dapple needs them to be.
- A helper that only reads the world takes `Frozen<World>`; then `step`, `measure` and `draw` can all call it.
- The world is plain data: numbers, strings, arrays, objects. No classes, Maps, Sets or typed arrays.
- Lint: no `as` casts (except `as const`), `toSorted` not `sort`, no `.forEach`, `interface` for object shapes.

## The pieces

Every exported name has a comment in `simkit-tea.ts`; this is the map.

**Parameters.** Declare once; get dapple params, on-canvas sliders and the card's table.
```ts
const PARAMS = { rate: { label: "Growth", unit: "per year", min: 0, max: 2, default: 0.5, step: 0.05, meaning: "…" } } as const satisfies ParamSpecs;
// a choice: { label: "Rule", options: ["a", "b"], default: "a", meaning: "…" }; add restart: true if a change must begin a new run
// hint: "…" puts a short line under that row; a counted unit is written "piece|pieces"
const RULES: StripAt = { x: 600, y: 20, w: 340, title: "Change the rules" }; // label above each slider, 48 px a row
const SHORT: StripAt = { x: 600, y: 20, w: 340, labelW: 120 };               // label beside it, 30 px a row
paramStrip(d, PARAMS, p, RULES) // in draw; `only: ["rate"]` places a subset; paramStripHeight(PARAMS, RULES) is its height
```

**The clock and the controls.** `dt` is simulated time per step, `unit` its name, `speeds` the choices in
units per second (`speedNames` to call them "slow", "fast").
```ts
simControls(d, DEF, sim, p, { x: 24, y: 500, w: 480, actions: { label: "Or", items: [{ key: "storm", label: "send a storm" }] } })
// row 1: Pause/Play · One step · Start again · (New run; Start again then reads "Same run again")   …time      row 2: Speed 1× 4× 16×   …What this assumes
// row 3 (with actions): your label and your buttons. Each row is CONTROL_ROW (38) px; the block needs w ≥ 450.
// finished(w, p) makes the run stop, say "settled" and grey out Play until a parameter or the world changes.
simEdit(DEF, sim, u.params, (w, rng) => { w.stocks.water += 0.4; }) // change the world by hand, from update;
// the record takes a sample at once, so a paused figure's plots and readouts show the edit.
```

**The opening.** `opening: { warmup: 40, speed: 1 }` in the SimDef: steps already run before the first frame,
and which speed it starts at. `open(w, c)` changes the opening world beyond `init` (which stays the bare time
zero that checks use). Start again reopens the same way.

**A parameter the model moves (a ramp), and hearing about changes.**
```ts
// in PARAMS:  loading: { …, driven: true }      the kit draws this slider on the canvas, so its knob can follow
// in the SimDef:
ramp: (w, c) => (w.sweep === 0 ? undefined : { loading: c.p.loading + w.sweep * 0.0004 * c.dt }), // after each step
onParam(w, c) { if (c.name === "loading") w.sweep = 0; }, // a hand on any slider: w is yours to change; p has the new value
// in the figure:
const LOADING: StripAt = { x: 24, y: 388, w: 446, only: ["loading"] };
simUpdate(DEF, sim, msg, u, [LOADING])                 // the same constants draw gives paramStrip; pointer: ["drag", "hover"]
const p = simParams(sim, rawP)                         // in draw (and simParams(sim, u.params) in update): the values as they are now
paramStrip(d, PARAMS, p, LOADING, sim); d.cursor(simCursor(sim) ?? "default")
```
After any parameter change the kit calls `onParam`, wakes a settled run and records a fresh sample.

**Randomness.** One seeded stream, handed to `init` and `step` as `rng`. Reset replays; New seed draws another.
```ts
rand(rng); randRange(rng, 0, 10); randInt(rng, 6); chance(rng, 0.1)
randNormal(rng, mean, sd); randExp(rng, meanWait)
pick(rng, items); shuffled(rng, items)
```

**Stocks and flows.** Flows are declared with where they come from and go to; conservation is then automatic.
```ts
const FLOWS: Flow<"prey" | "predators", P>[] = [{ name: "births", to: "prey", unit: "per year", meaning: "…", rate: (s, p) => p.rate * s.prey }, …];
integrate(FLOWS, w.stocks, c.p, c.t, c.dt, "rk4") // in step; "euler" where flows jump
flowRates(FLOWS, sim.world.stocks, p, sim.t) // each flow's rate now, for arrows and checks
```

**Space and patches.** `Space` is `cols × rows` unit squares, wrapped or walled. A field is a `number[]`.
```ts
const scent = field(SPACE, 0); scent[patchAt(SPACE, a.x, a.y)] += 1 // the ground under an agent
neighbors(SPACE, i, 8); diffuse(SPACE, scent, 0.5); evaporate(scent, 0.1)
move(SPACE, a, dx, dy); toward(SPACE, a, b); distance(SPACE, a, b) // all respect wrap or walls
forward(SPACE, a, a.heading, 1, "refuse"); patchAhead(SPACE, a, a.heading + 45) // headings in degrees; "refuse" is NetLogo's fd at a wall, "stop" (default) slides to it
```

**Agents.** Stable ids; turns in random order; births and deaths wait until everyone has had a turn.
```ts
const flock = agents<Bird>(); spawn(flock, (id) => ({ id, x, y })); settle(flock) // settle after spawning in init
ask(flock, rng, (b) => { …; if (starved) kill(flock, b); }) // `where` is flock.items.filter(…)
const near = nearby(SPACE, flock.items, 3); near.within(x, y, 3); near.nearest(x, y, (b) => b.id !== me.id)
```

**Events.** A priority queue in the world, for things that happen at times rather than every step.
```ts
const w = { queue: eventQueue<Ev>() }; schedule(w.queue, at, { kind: "arrive" })
drain(w.queue, c.t + c.dt, (e, at) => { …; schedule(w.queue, at + randExp(c.rng, 2), e); }) // in step
nextEventTime(w.queue)
```

**Recorder.** The kit records `measure` every step into `sim.series`, which never grows past 480 samples.
`measure` may return NaN for "not there yet" (a pile nobody has dropped): plots leave a gap and no name.
```ts
latest(sim.series, "alike") // the newest value
trail(sim.series, "loading", "water") // two measures paired, for a phase plot
seriesAdd(mySeries, t, { x: 1 }) // a recorder of your own
```

**Words and instruments.** Each draws inside the box you give and never shifts as values change. None looks
like a control, and none uses the touch color for words.
```ts
headline(d, DEF, { x, y, w })                       // the finding, large, and `explain` under it: HEADLINE_H (96) px tall
hint(d, { x, y }, "Press the ground to drop food.") // "↓ …" in bold ink; put it just above the control; 4th argument "right" | "up" | "left"
readouts(d, { x, y, w }, [{ label: "food brought home", value: "225 of 309", unit: "pieces" }, …]) // READOUTS_H (52) px
timePlot(d, box, DEF, sim.series, [{ key: "a", color: "#d2892b", label: "A", endsAtZero: true }], { title: "Food left in each pile (pieces)", labelRoom: 84 })
//   each line's name and value at its end; style: "dash" | "thin"; ink for a pale line's name; y: [0, 100] fixes the range
phasePlot(d, box, { title, x: [0, 1], y: [0, 2], xName, yName, curves: () => […], curvesDeps: [p.b], trail: trail(…), now: [p.a, w.x], color })
//   a curve's `label` is written on it at `labelAt`; `curves` as a function is computed only when a dep changes; `now` follows a paused edit
histogram(d, box, values, { title, range: [0, 100], bins: 10, xName, color })
inspector(d, box, { title: "One ant", text: "Ant 12, carrying food.", rows: [["trips", "3"]], empty: "Choose … then press near an ant." })
legend(d, { x, y }, [["#c9bfa6", "nest"], ["#17595c", "path", "line"], ["#888", "limit", "dash"]]) // a caption line, small and italic
touchFrame(d, viewBox(VIEW, SPACE), hot)            // the touch-colored frame of a part of the picture that takes presses
plotArea(box, top, right)                           // where a plot's axes sit, to draw your own marks over one
```

**Drawing a world.** A `View` says where the space sits and how big a patch is.
```ts
paintPatches(d, VIEW, SPACE, (i) => colorOrUndefined, gapPixels) // one path per color, however many patches
shade(v, max); shadeLog(v, min, max)                             // stepped opacity, even steps or even ratios
toScreen(VIEW, a.x, a.y); patchUnder(VIEW, SPACE, msg.x, msg.y); pointUnder(VIEW, SPACE, msg.x, msg.y) // pixels out, presses in
```

**The model card.** The "What this assumes" button opens it. It is built from the `SimDef`: `about`, every
`assumptions` sentence, every parameter with its value now and its `meaning`, the time step, `measures`,
`sources`. Write the assumptions a critic would ask about; the card is how a reader asks "what are you assuming?".

**Looks and legibility.** Everything takes an optional `look` (`PAPER_LOOK` by default; use `look.paper` as
your background so label halos match). `look.touch` is the one color for things that take a press or a drag:
the kit uses it for a canvas slider and `touchFrame` only. Use it for your own touchables and for nothing else.

## Experiments without a screen

Put the model (`PARAMS`, the `World` types, the `SimDef`) in its own `<name>-tea.ts` and export it; a Node
script can then import it, with no dapple running:

```ts
// npx tsx check.ts
import { runHeadless, sweep, latest } from "./simkit-tea.ts";
import { STREETS } from "./streets-tea.ts";

const sim = runHeadless(STREETS, 200, { seed: 1, params: { want: 50 } }); // sim.world, sim.series, sim.step
const rows = sweep(STREETS, [{ want: 30 }, { want: 50 }], { steps: 300, seeds: [1, 2, 3], outcome: (s) => latest(s.series, "alike") });
```

Check what must be true: a total that is conserved, a closed form, the same seed giving the same run. To change
parameters mid-run, call `simAdvance(DEF, sim, params, steps)` again with new ones. `runHeadless` starts from
the bare `init`: no `open`, no warm-up.

## Faithfulness

Passing your own check is not matching the paper. A check you derive from your reading of the equations tests
that the code does what you think the model is; it cannot tell you that what you think is what the authors ran.

The trial's Daisyworld is the case. The kit build matched closed forms its builder derived from the paper's
equations: daisies fail at luminosity 1.54, checked to several figures, all green. The builder without the kit
got 1.54 too on its first attempt, then measured the paper's Figure 1d on a 300-dpi render and found the
published curves fail at about 1.56 to 1.58: the figures were made with the paper's linear equation 7 and
q′ = 20, and with a reseeding procedure, not the form the text suggests. Both builds "passed"; one matched the paper.

So, for a model taken from a publication:

1. **Find a published number or picture and reproduce it.** A figure in the paper, a table, the default run
   of a reference implementation (NetLogo's model library, the authors' code). Measure the figure if you must:
   render the PDF page large, read off where a curve crosses an axis or turns, and compare with
   `runHeadless` or `sweep` at the caption's parameters.
2. **Compare against something you did not derive.** If your only reference is algebra you did from the same
   equations you coded, say so: that is a consistency check.
3. **When they disagree, find out which variant the authors ran** (which equation, which constants, what
   happens at the boundaries, how the run was started and restarted) before changing your code to fit.
4. **Write down what was matched and what was not** in `about.md`: "matches Figure 1d's failure point to
   within 0.02", or "checked against closed forms from equations 1 to 6 only; not compared with any published
   figure". A reader should never have to guess which.
5. Put anything you could not match, and every place you chose between readings, in `assumptions`: the card
   is where a critic looks.

## What the kit does not do

- Draw your world. It gives `paintPatches` and `toScreen`; the picture is yours, and it is most of what makes a
  figure feel alive.
- Lay the figure out. It gives blocks of known height (`HEADLINE_H`, `READOUTS_H`, `CONTROL_ROW`,
  `paramStripHeight`); placing them, and checking the real browser's button widths, is yours.
- Adaptive or implicit integration, delays, or units arithmetic. Units are labels.
- Networks (links between agents). Keep neighbour ids in the agents.
- Save a run, or compare two runs on one plot.

## What version 2 changed

From the trial's friction lists (ants builder, then Daisyworld builder):
- `timePlot`: names and values at the line ends instead of a 64 px-per-line heading; `title`, `yName`; an
  all-zero series ranges 0 to 1; about five ticks and grid lines; `endsAtZero`; NaN gaps.
- `simControls` takes its width and has fixed rows, so its size is known; it no longer overlaps what is beside it.
- `move(…, "refuse")`, `forward`, `patchAhead` for NetLogo's wall rule.
- `simEdit` and every parameter change record a sample; `seriesTouch`.
- `withUnit` takes "piece|pieces"; `shadeLog`; `diffuse` builds no lists; number arrays are copied with `slice`.
- A model can move its own parameter (`ramp`, `driven`, `simParams`); `onParam` hears a change.
- `phasePlot` takes `now`, so the cross is the present state; `curves` may be a function, computed only when
  `curvesDeps` change; curve labels; `legend` draws lines and dots as well as squares.
- `plotArea` is exported (it was the private `inner`); a pale line's name takes `ink`.
- `paramStrip` rows take a `hint`, a `title`, and a one-line layout (`labelW`).

Not done: a choice parameter cannot be `driven` (its native buttons cannot follow the model); `paramStrip`
still gives sliders and choices rows of one height each.

Changed names: `autoplay` is gone (running is the default; `opening: { paused: true }` for the old behavior);
`simEdit` takes `u.params` as its third argument; `simControls` needs `w`; `Look` has `paper`; the button keys
are unchanged (`sim-play`, `sim-step`, `sim-reset`, `sim-seed`, `sim-card`, `sim-speed-N`).
