# Writing a dapple sketch
<!-- Produced from dapple/facts/ at threshold topic; edit the base, not this file. -->

Read this file whole before writing a sketch; the [Index](#index) lists the rest.

## Sketches

A dapple sketch follows The Elm Architecture (TEA). It is a pure fold:
`model = msgs.reduce(update, init())`, then `draw` returns the drawing of the
model. State changes only when `update` returns a new `Model`. Types, deep-freezing
and lint help enforce this. `cli run` runs once. The examples checker
runs twice and compares the results.

Search docs/ and USING.md for sketch guidance and src/examples/ for working code.
Name sketch files `*-tea.ts`. The TEA lint applies to that suffix.
[USING.md](../USING.md) covers running, the inputs file and the capture policy.

`--ticks 41` runs ticks 0 through 40. Inputs at tick 40 arrive before tick 40.
Its snapshot shows the result after that tick. In a browser the first image
shows the starting state, before tick 0.

## The contract

A TEA sketch imports **only** `@ianb/dapple` (types only), the
pure helper modules `@ianb/dapple/motion`, `/random`,
`/geometry`, `/color`, `/creature`, `/pixel` and `/regions` (values, see
[Motion helpers](motion.md), [Helpers](helpers.md) and [Regions](regions.md)), sibling images (see [Images](draw-images.md)) and helper
files named `<name>-tea.ts` (imported as `./<name>-tea.js`; the TEA lint
applies to them too). Export these functions with bodies matching the signatures below.

```ts
import type { DeepReadonly, Msg, ParamsDecl, ParamValues, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";

export const params = { /* … */ } as const satisfies ParamsDecl;   // optional
export const size = { width: 500, height: 400 };                   // optional logical size (default 400×300)

export type Model = { /* your state */ };                          // sketch-defined

export declare function init(u: UpdateTools<typeof params>): Model;
export declare function update(model: DeepReadonly<Model>, msg: Msg, u: UpdateTools<typeof params>): Model;
export declare function draw(d: DrawTools, model: DeepReadonly<Model>, p: ParamValues<typeof params>): RootDrawing;
```

Capabilities are injected, not ambient — `update` gets `UpdateTools` (randomness,
params, log, `warn`, `handled`) and no drawing; `draw` gets `DrawTools` (drawing, log,
`warn`, snapshot) and no randomness. That withholding *is* the enforcement.

- **`init`** runs once, before tick 0, returning the initial `Model`.
- **`update`** folds one `Msg` into a new `Model`. Pure: same inputs → same
  output. Return a *new* value — never mutate `model` (it is deep-frozen; a
  mutation throws).
- **`draw`** returns the drawing of the `Model`. It has no randomness and no
  state store beyond the `p` argument. It cannot change the world.

In a browser, `draw` runs only when the model is a new object, a
param changed, or input arrived; otherwise the canvas keeps the last image.
So `draw` must read only `model` and `p`: a value from anywhere else (a module
`let`, the clock) would go stale. To animate, change the model on `tick`. A
figure scrolled off screen sleeps: its ticks stop until it is back, as when
paused, and a sound playing when it left is cut off.

## Messages

Switch on `msg.type` and group ignored cases. Lint checks switches for
exhaustiveness. `pointer` and `key` have a `phase`. `PointerMsg` includes
modifiers, pointer type, button and click count. Skip clicks on a `pointer`
release with `cancelled: true` (for example when a pinch starts).

```ts
import type { PointerMsg } from "@ianb/dapple";
type Msg =
  | { type: "tick"; tick: number; t: number }
  | PointerMsg
  | { type: "key"; phase: "down" | "up"; key: string }
  | { type: "wheel"; x: number; y: number; target: string | undefined; targets: readonly string[]; dx: number; dy: number }
  | { type: "pinch"; x: number; y: number; target: string | undefined; targets: readonly string[]; scale: number }
  | { type: "param"; name: string; value: number | boolean | string }
  | { type: "button"; name: string }
  | { type: "html"; event: "press" | "close"; key: string }
  | { type: "html"; event: "link"; key: string; msg: string };
```

A `key` `down` is one per press: a held key does not repeat. For a held action,
keep the key down from `down` to `up` and act on tick.
An inputs file sends exactly the `keydown` lines it lists.

A sketch that reads keys exports them:
`export const keys: KeysDecl = { use: [" ", "ArrowUp"], hint: "Hold Space to fly" }`.
In a page only these reach `update`, while its figure is engaged; `cli
run` warns about others.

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

## Pictures

A picture records a drawing once and places it any number of times. Use one
for anything that does not change every draw: a background, a character
drawn in a few poses, a sign. Reusing the recording saves work in `draw`.
It takes memory, and placing it can still cost time each tick.

- `d.picture({ key, width?, height?, deps?, paper? }, body)` returns a
  `Picture`. `body` returns the picture's drawing in the picture's own
  coordinates. `d.place(picture, x, y, { opacity?, blend?, erase?,
  material?, tint?, multiply? }?)` puts the body's (0, 0) at (x, y), under
  the containers around it.
- Call `d.picture` in every `draw` that places it: it returns the kept
  version. Headless audits may rerun `body` or a pixel fill to check it. A `Picture` from an earlier draw is
  refused at `place`. Versions not asked for stay kept for a while (within a
  memory budget), so poses that come back are not recorded again.

## Performance

[perf.md](perf.md) has the rest.

- Return the same `model` from `tick` once nothing moves (snap an ease to its
  target when it is close). Otherwise the browser draws the unchanged image
  every tick: an idle worksheet spent 13 ms a tick in `draw` (headless).
  `cli run` warns after 10 redraws for new models or params with the same
  drawing, naming the model fields that changed; a development page after 60.
- Keep static art in a [picture](#pictures): otherwise it is rebuilt and
  redrawn every tick. Two fixed paragraphs in one picture cut a worksheet's
  `draw` from 13 to 8 ms a tick; a glowing sun in a picture cut a drawing's
  GPU time from 2.5 to 1.4 ms a tick, because its glow is drawn once.
  `cli run` warns when parts of 100 nodes, glyphs and points stay the same for
  30 redraws while the rest moves; a development page at 400 for 60.

## Names and hits

Give a drawing a `name`, and a `pointer` message says when the pointer is on it.
`update` reads the name instead of repeating `draw`'s position math. `name`
goes in a shape's style and in the options of `d.text`, `d.group`,
`d.place`, boxed `d.image`, `d.row` and `d.column`; it adds no drawing of its own.

## Index

Topic files sit beside start.md in docs/. For React and DappleFigure, see
[USING.md](../USING.md#react-figure-react).

- **contract**: checks, ticks, inputs, lint, `import type` from `@ianb/dapple` (`DrawTools`, `UpdateTools`, `Msg`, `DeepReadonly`, `ParamsDecl`, `ParamValues`, `RootDrawing`, `Drawing`, `Vec2`, `PathCommand`, `ClipShape`, `ColorStop`, `Style`, `Paint`, `Effects`, `Material`, `Lighting`, `Picture`, `TextOptions`, `TextRun`, `Bounds`, `Voice`, `NoteVoice`, `Instrument`, `SampleName`, `ScaleName`, `EaseName`). Names: `u.record(keys, value)`, `u.random()`, `u.randomChoice` in `update`, `u.today`, `src/examples/<name>-tea.ts` → [contract.md](contract.md), [Examples](../USING.md#examples)
- **input-messages**: drag, hover, pan, zoom, gestures, summary and engagement. Names: `gestures` export (`use: ["wheel", "pinch"]`); `wheel` and `pinch` messages; `u.handled(name)`, `summary(model)` → [input-messages.md](input-messages.md)
- **input-params**: param options and controls on the canvas. Names: `params` kinds `number`, `boolean`, `select`, `text`, `button`; `panel: false`; `u.params`; `d.control` → [input-params.md](input-params.md)
- **input-hits**: click targets, clips and replay. Names: `msg.targets`, where a shape hits, `hitPad`, names from model ids, `d.clip` and `d.mask` named through `d.group`, `--scene` names, `--hits` → [input-hits.md](input-hits.md)
- **embed-html**: default export, mounting, controls, logs and keys. Names: `mountFigure(mount, opts)` from `@ianb/dapple/browser` (`panel`, `initialParams`, `onParamsChange`, `inspect`, `engage`); the figure's `setParam(name, value)`, `press(name)`; the `keys` and `gestures` engagement cues → [embed-html.md](embed-html.md)
- **html-layer**: Markdown popups and buttons, their messages, headless readout. Names: `d.popup`, `d.buttons`; `html` messages; `#msg:` links → [html-layer.md](html-layer.md)
- **draw-basics**: drawing rules and mistakes. Names: `d.tween`, `d.ease`, `d.noise`, `d.toCanvas`, `d.cursor`, `d.debugBox`, `d.log` → [draw-basics.md](draw-basics.md)
- **draw-styles**: the `Style` keys, color strings, gradients and transforms. Names: `Style` keys `fill`, `fillRule`, `stroke`, `strokeWidth`, `strokeDasharray`, `blend`, `brush`, `effects`, `material`; CSS colors with `oklch()` and `color-mix()` → [draw-styles.md](draw-styles.md)
- **draw-shapes**: shape signatures, path commands, gradient stops, marks, outlines with `d.tube` and `d.offset`. Names: `d.background`, `d.rect`, `d.roundRect`, `d.circle`, `d.ellipse`, `d.arc`, `d.line`, `d.polyline`, `d.polygon`, `d.path`, `d.curve`; `d.linearGradient`, `d.radialGradient` → [draw-shapes.md](draw-shapes.md)
- **draw-text**: width `w`, measuring, overlaps, runs. Names: `d.text`, `d.textBounds`, `u.textWidth`; `wrap`, `fit`, `halo`, `keepInside`; runs with `sub` and `sup` → [draw-text.md](draw-text.md)
- **draw-layout**: rotate, scale, clip, groups, masks, `ClipShape`; layout boxes, rows, columns. Names: containers `d.group` with `isolate`, `d.mask`, `d.clip`, `d.paper`; layout `d.bounds(drawing)`, `d.row`, `d.column` → [draw-layout.md](draw-layout.md)
- **draw-pictures**: size, versions, animation and warnings. Names: `tint` and `multiply` on `d.place`, `d.pixels` for raw RGBA, `figure.surface.pictureCosts()` → [draw-pictures.md](draw-pictures.md)
- **regions**: pan and zoom, detail by width, order, bounds. Names: `@ianb/dapple/regions` exports `regions`, types `Region` and `Detail` → [regions.md](regions.md)
- **draw-images**: image files beside the sketch: formats and limits. Names: `import photo from "./photo.png"`, `export const images = { photo }`, `d.image(name)`, `preserveAspectRatio` → [draw-images.md](draw-images.md)
- **motion**: closed-form motion in seconds, springs, `TICKS_PER_SECOND`, easing names, animating from a click. Names: `@ianb/dapple/motion`: `series`, `progress`, `envelope`, `cycle`, `wave`, `jiggle`, `walk`, `spring`, `springStep`, `smoothstep`, `lerp`, `clamp`, `ease`, `emit`, `poseTo` → [motion.md](motion.md)
- **animation-principles**: motion, settles, hops and loops. Names: `cli sheet`; the liveliness rubric → [animation-principles.md](animation-principles.md)
- **helpers**: value modules and signatures. Names: `/random`: `rng(seed)`, `hash`, `noise1`; `/geometry`: `polar`, `ring`, `wobble`, `twoBone`, vectors, point-in-shape tests, `segmentIntersection`, `fitCurve`, `poseRig`; `/color`: `oklch`, `mix`, `shift`, `toSrgb`; `/creature`: `gait`, `blink`, `breath`, `strike`, `trail` → [helpers.md](helpers.md)
- **references**: drawing and posing familiar characters from images. Names: `cli partmap` (pieces, outlines and a rig from a part map); prompts for the image model → [references.md](references.md)
- **sound-voices**: choosing sounds, voices and instruments. Names: an optional `sound(model, p)` export returning voices; `note` voices on `marimba`, `bell`, `kalimba`, `epiano`, `pad`; `u.scaleNote(step, { root, scale })`; `pluck`, `tone`, `noise` → [sound-voices.md](sound-voices.md)
- **sound-samples**: recorded sound names; voice rules: ids, start ticks, the budget, headless `sound.wav`. Names: `sample` voices by `name` (`ding`, `click`, `open`, `knock`, about 30 more); voice `id` and `at` → [sound-samples.md](sound-samples.md)
- **perf**: debugging tools, slow runs, cost warnings, faint marks. Names: `--timing --ratio 2`, `--tiles`, `--scene`, `--detail`, `--outline`, `--zoom`, `cli diff`, `cli perf` → [perf.md](perf.md)
- **brush-strokes**: presets, variation and trails. Names: `brush`: `ink`, `marker`, `pencil`, `chalk`, `airbrush`, `wash`, `bristle`, `oil`, `acrylic`, `gouache`, `smudge`, `wet` → [brush-strokes.md](brush-strokes.md)
- **brush-gestures**: paper grain; what keeps marks identical across runs. Names: `gesture: { pressure, wobble, seed }`, `d.paper` → [brush-gestures.md](brush-gestures.md)
- **effects**: each effect's options, their cost at scale. Names: `effects`: `blur`, `glow`, `shadow`, `saturation`, `wash`, `hatching`, `paper`, `shader`; group `opacity`, `blend`; shape `erase` → [effects.md](effects.md)
- **effect-shader**: a WGSL effect, its inputs and limits. Names: `effects: { shader }`: your own WGSL per pixel → [effect-shader.md](effect-shader.md)
- **pixel-art**: pixel art; any run as an animated WebP. Names: `/pixel`: `ramp`, `rampShader`, `snapShader`; `cli animate` → [pixel-art.md](pixel-art.md)
- **print-styles**: printed looks: screen print, risograph, offset. Names: one `effects: { shader }` for worn ink and paper → [print-styles.md](print-styles.md)
- **effect-glow**: which tool makes a glow, its strength, a lit lamp. Names: `effects: { glow }`, `material: { emissive: 1 }`, `d.light` → [effect-glow.md](effect-glow.md)
- **light**: lit groups, light kinds and starting values, materials. Names: `lighting` on a group, `d.light`, `material` (`bevel`, `shine`, `castsShadow`) → [light.md](light.md)
