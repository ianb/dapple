[Sketch index](start.md#index) · [Sketch contract](start.md#the-contract)

# The sketch contract
<!-- Produced from dapple/facts/contract.yaml at threshold topic; edit the base, not this file. -->

Covers `u.record(keys, value)` for id-keyed state; `u.random()`, `u.randomChoice` in `update`; `u.clock.date` (the date); one example per technique, `src/examples/<name>-tea.ts`.

## Running a sketch

```sh
pnpm cli run src/examples/orbit-tea.ts \
  --inputs src/examples/orbit-tea-inputs.json --out out
```

1. Write the sketch.
2. Render it from the repo root: `pnpm cli run <sketch.ts> --inputs <inputs.json> --out out [--seed 42] [--ticks 120]`.
   Use a dedicated output directory. Each run empties `--out` before checking
   the sketch. Setup and type errors go in the transcript and exit 1.
3. Read `out/transcript.md` and inspect its snapshots. Check warnings even on exit 0.
4. Fix and re-run with the same inputs to compare snapshots.

## Contract details

Keep the literal declaration with `as const satisfies InputsDecl`. Use
`UpdateTools<typeof inputs>` even without settings and omit `p` in that
case. Use a local `params` constant for a long record. Export it via `inputs`.
Unknown fields, duplicate or empty lists, conflicting press kinds and
mixing the old exports with the new one are errors.

With `motion: true`, `u.reducedMotion` is the preference at mount, false
by default headless. With `clock: "date"`, read `u.clock.date`. Wall-clock
updates are in progress. The declaration accepts `"hour"`, `"minute"` and
`"second"`, adding the corresponding numeric fields in order, but a run
with these grains is refused for now.

`cli manifest sketch-tea.ts` generates the versioned `inputs` mirror,
size, image names, sound and summary flags and revision digest in
`dapple.json` beside the figure. It preserves authored fields.
Use `--check` to detect stale fields and `--out` to choose another file.

`cli run` type-checks the sketch and the files it imports, and checks its
exports against this contract, before it runs: `update` and `draw` must take
the model `init` returns, and `draw` must return a drawing. A type error stops
the run and is listed in the transcript.

The recommended sketch plugin has no parameter count limit. The repository's
two-parameter rule exempts examples, gallery sketches and GPU fixtures.

Every param may also carry `label` (the words its control shows; default: the
param's name) and `hint` (a short line shown with it).

`UpdateTools` also has `record(keys, value)`: `u.record(IDS, () => 0)` builds a
`Record<Id, number>` for id-keyed state without casts. `DeepReadonly` keeps
tuples as tuples, so `Vec2` points can live in a `Model`.

Use `u.log(...args)` in `init` or `update` for a tick-tagged transcript line.
With `seed: true`, `u.random()` draws in [0, 1), `u.random(max)` in [0, max) and
`u.random(min, max)` in [min, max) for increasing bounds. `u.randomChoice(items)`
picks uniformly and throws on an empty array or a selected `undefined`.

`u.clock.date` is today's date as `"YYYY-MM-DD"`, in `init` and `update`.
Headless guards block ambient time, including `Date.now()` and
argumentless `new Date()`, during sketch calls. Explicit date arguments
work. Module import runs before the guards. `draw` has no `u`, so keep the date in
the model. In a browser it is the viewer's local date when the figure
mounts, fixed for the figure's life: it does not change at midnight, and
a restart keeps it. A host may pin it with `mountFigure`'s `today`.
Headless, `cli run --date YYYY-MM-DD` sets it (default `2026-01-01`), so
a transcript does not change from day to day; the transcript header names
it. A browser recording's first line, `{ "type": "today", "date": "…" }`,
is the date it ran on: a replay uses it, and a `--date` that differs is an
error.

## Time and sequences

Choose time according to what happens if the person does nothing.

- A still or a map that moves only under a drag uses `time: "none"` (the
  default in `inputs`). `init` gives the first drawing. Each action draws its
  result. No ticks arrive, even during a drag.
- A pendulum that keeps swinging uses `time: "always"`.
- A button that dips briefly after a press uses `time: "request"`. Export
  `wake` only in this mode. Keep the ticks left in the model. Here a second
  press starts another dip. In `draw`, lower the button by
  `Math.min(left, 8 - left)` pixels.

```ts
import type { InputsDecl, Msg, Wake } from "@ianb/dapple";

export const inputs = {
  time: "request", params: { dip: { type: "button" } },
} as const satisfies InputsDecl;

export function init() { return 0; }

export function update(left: number, msg: Msg<typeof inputs>) {
  return msg.type === "button" ? 8 : Math.max(0, left - 1);
}

export function wake(left: number): Wake {
  return left > 0 ? "next" : "never";
}
```

`wake(model, params)` is pure. The runtime asks at initialization and when
the model or params change identity, including a setting edit without a
`param` message. `"never"` means wait for input. `"next"` requests the next
available tick, which can be the current position after an input.

For an alarm, start with `armed` true. Return `armed ? { at: 36000 } : "never"`
from `wake`. Set `armed` false on the tick or a cancel press. At 60 ticks
per second this delivers just tick 36000 with `t` equal to 600. A press at
that position can cancel it first. The number is an absolute safe integer.
A spent alarm must be cleared or replaced, even if the drawing stays the same.
Simulated time passes during visible sleep and freezes while paused or off
screen. Sleeping consumes no random numbers.

An inputs file is one JSON array. Give every action a `tick` for a timeline
or omit them all for a sequence. A leading `today` line is metadata in either.
This sequence shows the middle of the dip, presses again and waits for rest.

```json
[
  { "type": "button", "name": "dip" },
  { "type": "advance", "ticks": 4, "label": "halfway" },
  { "type": "button", "name": "dip" },
  { "type": "snapshot", "label": "back up" }
]
```

Normally a request sequence waits for rest after each action. An immediate
`advance` instead runs that many positions including the action's own, then
captures. Here the first capture is at tick 3 and the second press at tick 4.
A separate `advance` adds more positions. `rest` waits explicitly and captures.
`snapshot` observes the current result. All three take an optional `label`.
Without time, use only actions and snapshots.

A request run ends at rest, including after the last timeline entry.
`--rest-limit` bounds each wait at 36000 deliveries by default. Headless
jumps straight to alarms. For ongoing motion use `--ticks N` to run exactly
positions 0 through N−1 and disable implicit waits. Use a timeline to share
a position or control overlapping actions. Always runs default to at least
120 positions and extend to fit the script. Untimed runs reject `--ticks`.

At a timed position N the headless runtime

1. applies scripted inputs for tick N **in file order**
   (a `param` input changes its value and with `notify: true` sends a `param`
   message, and a `button` input becomes a `button` message),
2. sends `{ type: "tick", tick: N, t: N / tickRate }` only if due,
3. folds each message through `update` in that order,
4. draws after inputs or a delivered tick and holds the image during sleep.

Later inputs at N see earlier changes to the model. All hit the same preceding
drawing, starting with the result of `init` at tick 0.
A scripted `snapshot` requests capture and sends no message. A browser draws
after `init`, may take several ticks between draws and skips unchanged draws.

Example: [`pendulum`](../src/examples/pendulum-tea.ts) — physics advanced in `update` at a fixed tick rate.

## Inputs file

The format is in [USING.md](../USING.md#inputs-file). A mouse, wheel or pinch entry can aim
at a named drawing with `"target": "pan-left"` instead of `x` and `y`.

## The discipline

- **All state in `Model`.** No module-level `let`/`var`; `const` for fixed
  data/functions only.
- **State changes only by `update` returning a new `Model`.** Never mutate
  `model` (assignment, `delete`, `push`/`splice`/`sort`/…).
- **`draw` returns its drawing.** Every node it makes goes into the list it
  returns.
- **Modes as a discriminated-union field** on the model
  (`mode: { type: "idle" } | { type: "dragging"; index: number }`) + exhaustive
  switch — a statechart's modal part, zero machinery.
- **No async.** No `async`/`await`/`.then`/`new Promise`; runs are synchronous.
- **Switching on `msg.type`.** Lint checks existing switches for every kind.
  A `default` is allowed alongside all cases. Group ignored cases and return the model.
- **Import only `@ianb/dapple`** (types only), its pure helper
  modules (`/motion`, `/random`, `/geometry`, `/color`, `/creature`, `/pixel`, `/regions`), and
  sibling images and `./<name>-tea.js` helpers.

Lint enforces most of it on `*-tea.ts` (`tea/no-module-state`,
`tea/no-model-mutation`, `tea/no-async-sketch`, `tea/no-classes`,
`no-restricted-imports`, and type-aware `switch-exhaustiveness-check`).
All are in the plugin's `configs.recommended`; the last needs a type-aware
typescript-eslint setup, and a sketch must be in a tsconfig project.

## Worked example

[`src/examples/orbit-tea.ts`](../src/examples/orbit-tea.ts) +
[`src/examples/orbit-tea-inputs.json`](../src/examples/orbit-tea-inputs.json): a sun with
three orbiting planets. It declares every param type but `text` (`speed-scale` number,
`show-orbits` boolean, `focus` select, `reset` button), keeps a mode union
(`{ type: "idle" } | { type: "selected"; name }`), and names each planet, so
a click on a *moving* planet selects it by name with no position math in
`update`; ArrowUp and ArrowDown change the selected planet's speed. The
inputs file aims its clicks with `"target": "planet-Venus"`.

`draw` returns one list: a `.map` over the planets, `&&` for what a param or
the mode turns on, and a small component per planet:

```ts
return [
  d.background("#0b1020"),
  p["show-orbits"] && model.planets.map((pl) => d.circle(SUN.x, SUN.y, pl.orbit, { stroke: "#26324f", strokeWidth: 1 })),
  d.circle(SUN.x, SUN.y, 20, { fill: "#fcd34d", effects: { glow: { blur: 18, color: "#f59e0b", strength: 2 } } }),
  model.planets.map((pl) => drawPlanet(d, { planet: pl, at: position(pl), selected: pl.name === selected })),
  d.column({ x: 12, y: 12, gap: 4 }, [ /* the readout */ ]),
];
```

```ts
case "pointer": {
  if (msg.phase !== "down") return model;
  const hit = model.planets.find((p) => msg.targets.includes(`planet-${p.name}`));
  if (hit !== undefined) {
    u.handled(`select ${hit.name}`);
    return { ...model, mode: { type: "selected", name: hit.name } };
  }
  …
}
```

Note the boundary: `reset` restores the *model* (planets, selection) but leaves
the *params* (`speed-scale`, `show-orbits`) at their current values — params are
the runtime's store, model is the sketch's.

## Types to import

- `@ianb/dapple` (types only, `import type`) exports the
  contract types (`DrawTools`, `UpdateTools`, `InputsDecl`, `Msg`, `DeepReadonly`, `ParamsDecl`,
  `ParamValues`, `RootDrawing`, `Drawing`), the drawing data types (`Vec2`,
  `PathCommand`, `ClipShape`, `ColorStop`, `Style`, `Paint`, `Effects`, `Material`,
  `Lighting`, `DrawingSymbol`, `TextOptions`, `TextRun`, `Bounds`), sound
  (`Voice`, `NoteVoice`, `Instrument`, `SampleName`, `ScaleName`) and
  `EaseName`. Type a helper file's arguments with these rather than
  redeclaring them.
