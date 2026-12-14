[Figure index](start.md#index) · [Figure contract](start.md#the-contract)

# The figure contract
<!-- Produced from dapple/facts/contract.yaml at threshold topic; edit the base, not this file. -->

Covers `u.record(keys, value)` for id-keyed state; `u.random()`, `u.randomChoice` in `update`; `u.clock.date` (the date); one example per technique, `src/examples/<name>/figure.ts`.

## Running a figure

```sh
dapple run src/examples/orbit \
  --inputs src/examples/orbit/inputs.json --ticks 120 --out out
```

1. Write the figure.
2. Generate or refresh `dapple.json` with `dapple manifest <figure-dir>`.
3. Render it with `dapple run <figure-dir> --inputs <inputs.json> --out out [--seed 42] [--ticks 120]`.
   Use a dedicated output directory. Each run empties `--out` before checking
   the figure. Setup and type errors go in the transcript and exit 1.
4. Read `out/transcript.md` and inspect its snapshots. The run prints image paths
   in write order, showing the first and last four and the count above 12 images.
   The transcript names every image. Check warnings even on exit 0.
5. Fix and re-run with the same inputs to compare snapshots.

## Contract details

Keep the literal declaration with `as const satisfies AcceptsDecl`. Use
`UpdateTools<typeof accepts>` even without settings and omit `p` in that
case.
Unknown fields, duplicate or empty lists, conflicting press kinds and
separate exports for settings, keys or gestures are errors.

With `motion: true`, `u.reducedMotion` is the preference at mount, false
by default headless. For civil time see [Wall clock](contract.md#wall-clock).

## Manifest and moments

`dapple manifest <figure-dir>` copies the figure’s `accepts` declaration
to the top level of `dapple.json`. It also writes the version, size,
image names, sound and summary flags and revision digest.
It preserves your `title`, `description`, lists of strings
`credits` and `sources`, `presentation` (boolean `panel` and `autoplay`),
`moments`, `preview`, `renderers` and host-specific data under `hosts`.
Unknown top-level fields fail validation.

Each moment is a recipe a host can replay. A moment’s `inputs` field names
the script file. The figure’s `accepts` declaration says which inputs the
script may send.
For example, add these fields to the manifest.

```json
{
  "moments": {
    "dusk": {
      "inputs": "tour.json", "at": 60, "seed": 7,
      "clock": { "date": "2026-12-14" },
      "params": { "light": 0.2 }, "reducedMotion": true
    }
  },
  "preview": "dusk",
  "renderers": { "checked": ["gpu", "svg"], "preferred": "gpu" }
}
```

All recipe fields are optional. The inputs file is a sibling. Initial params
apply before `init`. A timed `at` includes that tick. Without ticks it counts
actions, with zero for the initial drawing. Omit it for the full run.
Try `dapple run src/examples/lamps --moment warming --out out`.
Use `dapple manifest <figure-dir> --check` to verify the generated fields
and render every moment on each checked renderer. SVG reports unsupported
features and fails the check unless their kinds appear in `renderers.accepted`
(see [renderer coverage](svg.md#renderer-coverage) for the recognized kinds).

`dapple run` type-checks the figure and the files it imports, and checks its
exports against this contract before it runs. The model passed to `update` and
`draw` is what `init` returns, or `undefined` if omitted. The figure must
export `draw` and return a drawing from it. A type error stops
the run and is listed in the transcript.

The recommended figure plugin has no parameter count limit.

Every param may also carry `label` (the words its control shows; default: the
param's name) and `hint` (a short line shown with it).

`UpdateTools` also has `record(keys, value)`: `u.record(IDS, () => 0)` builds a
`Record<Id, number>` for id-keyed state without casts. `DeepReadonly` keeps
tuples as tuples, so `Vec2` points can live in a `Model`.

Use `u.log(...args)` in `init` or `update` for a tick-tagged transcript line.
With `seed: true`, `u.random()` draws in [0, 1), `u.random(max)` in [0, max) and
`u.random(min, max)` in [min, max) for increasing bounds. `u.randomChoice(items)`
picks uniformly and throws on an empty array or a selected `undefined`.

## Wall clock

Declare `clock` in `accepts`. In `init` and `update`, `u.clock` is immutable.
Each grain includes the previous fields.

| Grain | Adds |
| --- | --- |
| `"date"` | `u.clock.date`, Gregorian `"YYYY-MM-DD"` |
| `"hour"` | `u.clock.hour`, 0–23 |
| `"minute"` | `u.clock.minute`, 0–59 |
| `"second"` | `u.clock.second`, 0–59 |

Copy what `draw` needs into the model. Headless guards block `Date.now()`
and argumentless `new Date()` during figure calls. Explicit date arguments
work. Module import runs before the guards.

A browser uses the viewer's zone at mount unless the host gives an IANA
`zone`. At the next civil boundary the host replaces the reading, sends one
`{ type: "clock" }` and redraws if the visible fields changed. A repeated
hour can look identical. A late timer or a resume reports the latest change
once. This works even with `time: "none"`. A wall change consumes no tick.
A model change can change `wake`. Restart begins with the original reading.

For a fixed reading, pass `clock` as an ISO instant and optionally `zone` to
`mountFigure`, or use `today` alone for UTC midnight. Headless runs freeze
time at `2026-01-01T00:00:00Z` in UTC by default. Use
`--clock 2026-01-01T05:59:59Z --zone America/Chicago` to start one second
before local midnight. Supply Z or a numeric offset. Use `--date YYYY-MM-DD`
alone for midnight UTC. A moment accepts `"clock": {"date":"2026-01-01"}`
or `"clock": {"instant":"2026-01-01T05:59:59Z","zone":"America/Chicago"}`.

Add `{"type":"clock","instant":"2026-01-01T06:00:00Z"}` to an inputs
sequence to cross midnight in that example. On a timeline include `tick`.
Simulated ticks alone never move the wall clock. A recording supplies
`clock-start` metadata with the initial instant, zone and reading, then
ordered changes with their readings. Replay uses those readings even if zone
rules differ. Omit clock flags when replaying. Older `today` lines still work.
For a declared clock each snapshot in `captures.json` has a `history` digest
of the starting settings, zone, readings and inputs through that position.

## Time and sequences

Choose time according to what happens if the person does nothing.

- A static illustration or a map that moves only under a drag uses `time: "none"` (the
  default in `accepts`). The runtime draws once at the start and again after
  each action. No ticks arrive, even during a drag.
- A pendulum that keeps swinging uses `time: "always"`.
- A button that dips briefly after a press uses `time: "request"`. Export
  `wake` only in this mode. Keep the ticks left in the model. Here a second
  press starts another dip. In `draw`, lower the button by
  `Math.min(left, 8 - left)` pixels.

```ts
import type { AcceptsDecl, Msg, Wake } from "@ianb/dapple";

export const accepts = {
  time: "request", params: { dip: { type: "button" } },
} as const satisfies AcceptsDecl;

export function init() { return 0; }

export function update(left: number, msg: Msg<typeof accepts>) {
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
or omit them all for a sequence. The `clock-start`, `today` and `motion` lines are metadata in either.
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
Without time, `rest` captures like `snapshot` with no wait. Omit `advance`.

A request run ends at rest, including after the last timeline entry.
`--rest-limit` bounds each wait at 36000 deliveries by default. Headless
jumps straight to alarms. `--ticks N` runs ticks 0 through N−1 and disables
implicit waits. Use a timeline to share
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

Example: [`pendulum`](../src/examples/pendulum/figure.ts) — physics advanced in `update` at a fixed tick rate.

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

Lint enforces most of it on `figure.ts` and `*-tea.ts` (`tea/no-module-state`,
`tea/no-model-mutation`, `tea/no-async-sketch`, `tea/no-classes`,
`no-restricted-imports`, and type-aware `switch-exhaustiveness-check`).
All are in the plugin's `configs.recommended`; the last needs a type-aware
typescript-eslint setup, and a figure must be in a tsconfig project.

## Worked example

[`src/examples/orbit/figure.ts`](../src/examples/orbit/figure.ts) +
[`src/examples/orbit/inputs.json`](../src/examples/orbit/inputs.json): a sun with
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
the runtime's store, model is the figure's.

## Types to import

- `@ianb/dapple` (types only, `import type`) exports the
  contract types (`DrawTools`, `UpdateTools`, `AcceptsDecl`, `Msg`, `DeepReadonly`,
  `ParamValues`, `RootDrawing`, `Drawing`), the drawing data types (`Vec2`,
  `PathCommand`, `ClipShape`, `ColorStop`, `Style`, `Paint`, `Effects`, `Material`,
  `Lighting`, `DrawingSymbol`, `TextOptions`, `TextRun`, `Bounds`), sound
  (`Voice`, `NoteVoice`, `Instrument`, `SampleName`, `ScaleName`) and
  `EaseName`. Type a helper file's arguments with these rather than
  redeclaring them.
