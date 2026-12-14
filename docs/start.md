# Writing a dapple figure
<!-- Produced from dapple/facts/ at threshold topic; edit the base, not this file. -->

Read this file whole before writing a figure; the [Index](#index) lists the rest.

## Figures

Commands here use `dapple`. In a project with `@ianb/dapple` installed, run
`npx dapple` or `pnpm dapple` from the project root. In a checkout, run
`pnpm cli` from the repository root. For installed examples, prefix
`src/examples/` with `node_modules/@ianb/dapple/` in command arguments.

A still illustration needs only `draw`. Add `init` for a model and `update`
for messages. A figure with state follows The Elm Architecture (TEA).
It computes the model with a pure fold,
`model = msgs.reduce(update, init())`, then `draw` returns the drawing of the
model. State changes only when `update` returns a new `Model`. Types, deep-freezing
and lint help enforce this. `dapple run` runs once. The examples checker
runs twice and compares the results.

Search docs/ and USING.md for figure guidance and src/examples/ for working code.
Put `figure.ts` in its own directory with assets and inputs files. The TEA purity lint
covers that entry and `*-tea.ts` helpers. Run `dapple manifest <figure-dir>`
to create or refresh `dapple.json`. Pass the directory to all CLI commands.
[USING.md](../USING.md) covers running, the inputs file and the capture policy.

Use an ordered sequence without tick numbers for an untimed figure. For timed runs,
`--ticks N` runs ticks 0 through N−1. With `--ticks 41`, tick 40 is last.
Its inputs precede any tick message and its snapshot follows it. See [time and sequences](contract.md#time-and-sequences).

## Two complete figures

Start with `lamp/figure.ts`. The manifest command below adds the second file.

```text
lamp/
  figure.ts
  dapple.json
```

Draw a lamp and its label.
`accepts` declares the inputs a figure accepts; it receives no others.
For a still figure, omit `accepts` as here or write `export const accepts = {}`.
The group positions both parts together. The circle takes positional
coordinates and a style. Text takes a box and options.

```ts
import type { DrawTools } from "@ianb/dapple";

export function draw(d: DrawTools) {
  return d.group({ translate: [d.width / 2, d.height / 2 - 10] }, [
    d.circle(0, 0, 22, { fill: "#e89c19" }),
    d.text("Lamp", { x: 0, y: 26 }, { align: "center", fontSize: 16, fill: "#263047" }),
  ]);
}
```

Run `dapple manifest lamp`, then
`dapple run lamp --out out`. Give each run a dedicated output directory.
The command empties it first. Read `out/transcript.md` and inspect the PNG
snapshots it links. For another directory use `dapple run <dir> --out out`.

Replace `figure.ts` with this version to add a panel button. A press starts
an eight-tick dip. At four ticks left the lamp is four pixels lower.
At zero it is back home and `wake` stops requesting ticks.

```ts
import type { DrawTools, AcceptsDecl, Msg, Wake } from "@ianb/dapple";

export const accepts = {
  time: "request", params: { dip: { type: "button", label: "Dip" } },
} as const satisfies AcceptsDecl;
export const size = { width: 160, height: 96 };

export function init() { return 0; }

export function update(left: number, msg: Msg<typeof accepts>) {
  return msg.type === "button" ? 8 : Math.max(0, left - 1);
}

export function wake(left: number): Wake {
  return left > 0 ? "next" : "never";
}

export function draw(d: DrawTools<typeof accepts>, left: number) {
  const y = Math.min(left, 8 - left);
  return d.group({ translate: [80, 38 + y] }, [
    d.circle(0, 0, 22, { fill: "#e89c19" }),
    d.text("Lamp", { x: 0, y: 26 }, { align: "center", fontSize: 16, fill: "#263047" }),
  ]);
}
```

Refresh with `dapple manifest lamp`. To see the dip, save this array as
`lamp/inputs.json` and run `dapple run lamp --inputs lamp/inputs.json --out out`.

```json
[{"type":"button","name":"dip"},{"type":"advance","ticks":4,"label":"Low"},{"type":"rest","label":"Home"}]
```

## The contract

A TEA figure imports **only** `@ianb/dapple` (types only), the
pure helper modules `@ianb/dapple/motion`, `/random`,
`/geometry`, `/color`, `/creature`, `/pixel` and `/regions` (values, see
[Motion helpers](motion.md), [Helpers](helpers.md) and [Regions](regions.md)), sibling images (see [Images](draw-images.md)) and helper
files named `<name>-tea.ts` (imported as `./<name>-tea.js`; the TEA lint
applies to them too).

Export `draw` in every figure. Without `init`, the model is `undefined`.
Write `draw(d)` or, for settings, `draw(d, _model: undefined, p)`.
Export `update` when the figure can receive messages from `time` (except
`"none"`), `pointer`, `keys`, `wheel`, `pinch`, `html`, `clock`, a button or a
setting with `notify: true`. Other settings, `seed` and `motion` need no
`update`.

Here are the signatures for a figure with a model, ticks and a speed setting.
Write the setting inside `accepts.params`.

```ts
import type { DeepReadonly, AcceptsDecl, Msg, ParamValues, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";

export const accepts = {
  time: "always",
  params: { speed: { type: "number", min: 0, max: 5, default: 1 } },
} as const satisfies AcceptsDecl;
export const size = { width: 500, height: 400 };                   // optional logical size (default 400×300)

export type Model = { /* your state */ };                          // figure-defined

export declare function init(u: UpdateTools<typeof accepts>): Model;
export declare function update(model: DeepReadonly<Model>, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model;
export declare function draw(d: DrawTools<typeof accepts>, model: DeepReadonly<Model>, p: ParamValues<typeof accepts.params>): RootDrawing;
```

Injected `UpdateTools` gives `update` declared randomness,
params, log, `warn` and `handled`. `DrawTools` gives `draw` drawing, log,
`warn` and snapshot.

- **`init`** runs once, before tick 0, returning the initial `Model`.
- **`update`** folds one `Msg` into a new `Model`. Pure: same inputs → same
  output. Return a *new* value — never mutate `model` (it is deep-frozen; a
  mutation throws).
- **`draw`** returns the drawing of the `Model`. It has no randomness and no
  state store beyond the `p` argument. It cannot change the world.

A browser draws after initialization, input, model or param changes,
and repaints for resize and font changes.
So `draw` must read only `model` and `p`: a value from anywhere else (a module
`let`, the clock) would go stale. To animate, change the model on `tick`. A
figure scrolled off screen sleeps: its ticks stop until it is back, as when
paused, and a sound playing when it left is cut off.

## Messages

`Msg<typeof accepts>` narrows to declared messages or `never`. Lint checks
`msg.type` switches.
An empty or omitted `accepts` means a still figure with no inputs.

- Omit `time` or use `"none"` for no ticks. `"always"` delivers every `tick`.
  With `time: "request"`, export `wake(model, params)` returning `"never"`,
  `"next"` or an absolute tick such as `{ at: 120 }`.
- `pointer: ["down", "up"]` delivers presses and releases, including
  cancelled releases. Use `["down"]` for presses alone or `["up"]` for
  releases alone. Use `["drag"]` for both plus moves while pressed,
  or `["click"]` for completed activations. Add `"hover"` to any of
  these for move and leave.
- `wheel: true`, `pinch: true` and `html: ["press", "link", "close"]`
  opt into gestures and HTML actions.
- Put settings and buttons in `accepts.params`. Add `notify: true` to a
  setting for a `param` message after the edit. A button has no value
  in `params`. Pressing it sends a `button` message.
- `seed: true` enables `u.random`, `u.randomChoice` and `d.noise`.
  `motion: true` enables `u.reducedMotion`. Use `clock: "date"`, `"hour"`, `"minute"` or
  `"second"` for [wall time](contract.md#wall-clock). A `clock` message signals a new reading.

A `key` `down` is one per press: a held key does not repeat. For a held action,
keep the key down from `down` to `up` and act on tick.
An inputs file sends exactly the `keydown` lines it lists.

Declare exact keys with `keys: [" ", "ArrowUp"], hint: "Hold Space to fly"`
inside `accepts`. A page sends them while engaged. An inputs file that
sends an undeclared action fails the run.

`msg.tick` is the zero-based tick number. `msg.t` is seconds
since the run began (`tick / 60` in a browser; `tick / tickRate` headless, so a
`--tick-rate 30` run plays motion at real speed). Write durations, periods and
speeds in seconds and px per second, and store `t` in the model on each tick
while something moves (once nothing moves, return the same model).
Per-tick simulation (`vy += GRAVITY` each tick) stays per tick;
`TICKS_PER_SECOND` converts.

## Drawing

Each drawing call on `d` returns a node and draws nothing by itself. `draw`
returns the drawing, and the renderer draws it on a clear canvas.
Later items draw over earlier ones. Nothing on `DrawTools` sets state that a later
call reads: each call says how it paints. Drawing names follow SVG. Angles are in
degrees, clockwise from +x on screen. JavaScript’s `Math` uses radians.
Convert an `atan2` result with `Math.atan2(dy, dx) * 180 / Math.PI`.

- A **`Drawing`** is a node, a list of drawings (nested lists are flattened),
  or `null`, `undefined` or `false` for nothing. A component is a function
  that returns one. `draw` returns a **`RootDrawing`**: the same without
  `undefined`. An empty drawing returns `null` or `[]`.

## Symbols

Record a drawing once as a symbol and use it any number of times. Use one
for anything that does not change every draw: a background, a character
drawn in a few poses, a sign. Reusing the recording saves work in `draw`.
It takes memory, and each use can still cost time each tick.

- `d.symbol({ key, width?, height?, deps?, paper? }, body)` returns a
  `DrawingSymbol`. `body` returns the symbol's drawing in the symbol's own
  coordinates. `d.use(symbol, x, y, { opacity?, blend?, erase?,
  material?, tint?, multiply? }?)` puts the body's (0, 0) at (x, y), under
  the containers around it.
- Call `d.symbol` in every `draw` that uses it: it returns the kept
  version. Headless audits may rerun `body` or a pixel fill to check it. A `DrawingSymbol` from an earlier draw is
  refused at `d.use`. Versions not asked for stay kept for a while (within a
  memory budget), so poses that come back are not recorded again.

## Performance

[perf.md](perf.md) has the rest.

- Return the same `model` from `tick` once nothing moves (snap an ease to its
  target when it is close). Otherwise the browser draws the unchanged image
  every tick: an idle worksheet spent 13 ms a tick in `draw` (headless).
  `dapple run` warns after 10 redraws for new models or params with the same
  drawing, naming the model fields that changed; a development page after 60.
- Keep static art in a [symbol](#symbols): otherwise it is rebuilt and
  redrawn every tick. Two fixed paragraphs in one symbol cut a worksheet's
  `draw` from 13 to 8 ms a tick; a glowing sun in a symbol cut a drawing's
  GPU time from 2.5 to 1.4 ms a tick, because its glow is drawn once.
  `dapple run` warns when parts of 100 nodes, glyphs and points stay the same for
  30 redraws while the rest moves; a development page at 400 for 60.

## Names and hits

Give a drawing a `name`, and a `pointer` message says when the pointer is on it.
`update` reads the name instead of repeating `draw`'s position math. `name`
goes in a shape's style and in the options of `d.text`, `d.group`,
`d.use`, boxed `d.image`, `d.row` and `d.column`; it adds no drawing of its own.

## Index

Topic files sit beside start.md in docs/. For React and DappleFigure, see
[USING.md](../USING.md#react-figure-react).

- **contract**: manifests, moments, time, lint, `import type` from `@ianb/dapple` (`DrawTools`, `UpdateTools`, `AcceptsDecl`, `Msg`, `DeepReadonly`, `ParamValues`, `RootDrawing`, `Drawing`, `Vec2`, `PathCommand`, `ClipShape`, `ColorStop`, `Style`, `Paint`, `Effects`, `Material`, `Lighting`, `DrawingSymbol`, `TextOptions`, `TextRun`, `Bounds`, `Voice`, `NoteVoice`, `Instrument`, `SampleName`, `ScaleName`, `EaseName`). Names: `u.record(keys, value)`, `u.random()`, `u.randomChoice` in `update`, `u.clock.date`, `src/examples/<name>/figure.ts` → [contract.md](contract.md), [Examples](../USING.md#examples)
- **input-messages**: drag, hover, pan, zoom, gestures, summary and engagement. Names: `accepts.wheel`, `accepts.pinch`; `wheel` and `pinch` messages; `u.handled(name)`, `summary(model)` → [input-messages.md](input-messages.md)
- **input-params**: params and canvas controls. Names: `params` kinds `number`, `boolean`, `select`, `text`, `button`; `panel: false`; `u.params`; `d.control` → [input-params.md](input-params.md)
- **input-hits**: click targets, clips and replay. Names: `msg.targets`, where a shape hits, `hitPad`, names from model ids, `d.clip` and `d.mask` named through `d.group`, `--scene` names, `--hits` → [input-hits.md](input-hits.md)
- **embed-html**: default export, mounting, controls, logs and keys. Names: `mountFigure(mount, opts)` from `@ianb/dapple/browser` (`panel`, `initialParams`, `onParamsChange`, `inspect`, `engage`); the figure's `setParam(name, value)`, `press(name)`; the `accepts.keys` and `accepts.wheel` engagement cues → [embed-html.md](embed-html.md)
- **html-layer**: Markdown popups, buttons and messages. Names: `d.popup`, `d.buttons`; `html` messages; `#msg:` links → [html-layer.md](html-layer.md)
- **draw-basics**: drawing rules and mistakes. Names: `d.tween`, `d.ease`, `d.noise`, `d.toCanvas`, `d.cursor`, `d.debugBox`, `d.log` → [draw-basics.md](draw-basics.md)
- **draw-styles**: color, gradients and transforms. Names: `Style` keys `opacity`, `fill`, `fillRule`, `stroke`, `strokeWidth`, `strokeDasharray`, `blend`, `brush`, `effects`, `material`; CSS colors with `oklch()` and `color-mix()` → [draw-styles.md](draw-styles.md)
- **draw-shapes**: shapes, paths, gradient stops, marks and outlines. Names: `d.background`, `d.rect`, `d.roundRect`, `d.circle`, `d.ellipse`, `d.arc`, `d.line`, `d.polyline`, `d.polygon`, `d.path`, `d.curve`; `d.linearGradient`, `d.radialGradient` → [draw-shapes.md](draw-shapes.md)
- **draw-text**: width `w`, measuring, overlaps, runs. Names: `d.text`, `d.textBounds`, `u.textWidth`; `wrap`, `fit`, `halo`, `keepInside`; runs with `sub` and `sup` → [draw-text.md](draw-text.md)
- **callouts**: diagram labels, leader lines, pinned positions and boxes to avoid. Names: `d.callouts`, `d.placeLabels`, `u.placeLabels` → [callouts.md](callouts.md)
- **draw-layout**: rotate, scale, clip, groups, masks, `ClipShape`; layout boxes, rows, columns. Names: containers `d.group` with `isolate`, `d.mask`, `d.clip`, `d.paper`; layout `d.bounds(drawing)`, `d.row`, `d.column` → [draw-layout.md](draw-layout.md)
- **draw-symbols**: size, versions, animation and warnings. Names: `tint` and `multiply` on `d.use`, `d.pixels` for raw RGBA, `figure.surface.symbolCosts()` → [draw-symbols.md](draw-symbols.md)
- **regions**: pan and zoom, detail by width, order, bounds. Names: `@ianb/dapple/regions` exports `regions`, types `Region` and `Detail` → [regions.md](regions.md)
- **draw-images**: image formats and limits. Names: `import photo from "./photo.png"`, `export const images = { photo }`, `d.image(name)`, `preserveAspectRatio` → [draw-images.md](draw-images.md)
- **motion**: motion in seconds, springs, easing and clicks. Names: `@ianb/dapple/motion`: `series`, `progress`, `envelope`, `cycle`, `wave`, `jiggle`, `walk`, `spring`, `springStep`, `smoothstep`, `lerp`, `clamp`, `ease`, `emit`, `poseTo` → [motion.md](motion.md)
- **animation-principles**: motion, settles, hops and loops. Names: `dapple sheet`; the liveliness rubric → [animation-principles.md](animation-principles.md)
- **helpers**: value modules and signatures. Names: `/random`: `rng(seed)`, `hash`, `noise1`; `/geometry`: `polar`, `ring`, `wobble`, `twoBone`, vectors, point-in-shape tests, `segmentIntersection`, `fitCurve`, `poseRig`; `/color`: `oklch`, `mix`, `shift`, `toSrgb`; `/creature`: `gait`, `blink`, `breath`, `strike`, `trail` → [helpers.md](helpers.md)
- **references**: drawing characters from images. Names: `dapple partmap` (pieces, outlines and a rig from a part map); prompts for the image model → [references.md](references.md)
- **sound-voices**: choosing sounds, voices and instruments. Names: an optional `sound(model, p)` export returning voices; `note` voices on `marimba`, `bell`, `kalimba`, `epiano`, `pad`; `u.scaleNote(step, { root, scale })`; `pluck`, `tone`, `noise` → [sound-voices.md](sound-voices.md)
- **sound-samples**: recorded sound names; voice rules: ids, start ticks, the budget, headless `sound.wav`. Names: `sample` voices by `name` (`ding`, `click`, `open`, `knock`, about 30 more); voice `id` and `at` → [sound-samples.md](sound-samples.md)
- **perf**: debugging tools, slow runs, cost warnings, faint marks. Names: `--timing --ratio 2`, `--tiles`, `--scene`, `--detail`, `--outline`, `--zoom`, `dapple diff`, `dapple perf` → [perf.md](perf.md)
- **brush-strokes**: presets, variation and trails. Names: `brush`: `ink`, `marker`, `pencil`, `chalk`, `airbrush`, `wash`, `bristle`, `oil`, `acrylic`, `gouache`, `smudge`, `wet` → [brush-strokes.md](brush-strokes.md)
- **brush-gestures**: paper grain and repeatable marks. Names: `gesture: { pressure, wobble, seed }`, `d.paper` → [brush-gestures.md](brush-gestures.md)
- **svg**: CPU export, renderer coverage, visual differences and missing features. Names: `dapple svg`, `--moment`, `run --svg`, `renderers.checked`, `renderers.accepted` → [svg.md](svg.md)
- **effects**: each effect's options, their cost at scale. Names: `effects`: `blur`, `glow`, `shadow`, `saturation`, `wash`, `hatching`, `paper`, `shader`; group `opacity`, `blend`; shape `erase` → [effects.md](effects.md)
- **effect-shader**: a WGSL effect, its inputs and limits. Names: `effects: { shader }`: your own WGSL per pixel → [effect-shader.md](effect-shader.md)
- **pixel-art**: pixel art; any run as an animated WebP. Names: `/pixel`: `ramp`, `rampShader`, `snapShader`; `dapple animate` → [pixel-art.md](pixel-art.md)
- **print-styles**: printed looks: screen print, risograph, offset. Names: one `effects: { shader }` for worn ink and paper → [print-styles.md](print-styles.md)
- **effect-glow**: which tool makes a glow, its strength, a lit lamp. Names: `effects: { glow }`, `material: { emissive: 1 }`, `d.light` → [effect-glow.md](effect-glow.md)
- **light**: lit groups, light kinds and starting values, materials. Names: `lighting` on a group, `d.light`, `material` (`bevel`, `shine`, `castsShadow`) → [light.md](light.md)
