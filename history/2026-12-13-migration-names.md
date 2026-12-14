# Migrating drawing and program names, 13 December 2026

These are breaking renames. Update a sketch, its event files and its host
together. There are no aliases. The [vocabulary record](2026-12-13-vocabulary/README.md)
gives the reasoning. I chose `button` for the kind of input and `press` for
the action a host takes. The mount names use the provisional word *figure*.

## Drawing and regions

| Before | After |
| --- | --- |
| `View` | `DrawTools` |
| `draw(v, model, p)`, drawing helpers receiving `v` | `draw(d, model, p)`, helpers receiving `d` |
| `Util`, `Util<typeof params>` | `UpdateTools`, `UpdateTools<typeof params>` (still `u`) |
| `Region.box`, `Detail.box` | `Region.cullBox`, `Detail.cullBox` |
| `Region.width` | `Region.referenceWidth` (defaults to `cullBox.w`) |
| `Detail.minPx` | `Detail.minWidthPx` |
| `Detail.fadePx` | `Detail.fadeOverPx` |

Rename the drawing parameter and its references together. The letter is
conventional. Leave velocities, matrix coefficients and unrelated variables
alone. The camera still takes `view` and `scale`.

The cull box must contain everything the region paints. It controls when
dapple can skip drawing. It does not clip, and it is not a click target.
Batched neighbours can be drawn together. The detail thresholds use
`referenceWidth * scale` in logical pixels.

## Program and recorded events

| Before | After |
| --- | --- |
| `export const canvas`, `module.canvas` | `export const size`, `module.size` (logical size) |
| `DEFAULT_CANVAS` | `DEFAULT_SIZE` |
| Transcript header `canvas` | `logical size` |
| `TriggerParam` | `ButtonParam` |
| Param declaration `{ type: "trigger" }` | `{ type: "button" }` |
| Message `{ type: "trigger", name }` | `{ type: "button", name }` |
| Event `{ "frame": 12, "type": "trigger", "name": "reset" }` | `{ "frame": 12, "type": "button", "name": "reset" }` |
| Transcript input `trigger reset` | `button reset` |
| Performance script `{ "do": "trigger", "name": "reset" }` | `{ "do": "press", "name": "reset" }` |
| `export function activity(model)` | `export function summary(model)` |
| `event.activity`, transcript `activity {…}` | `event.summary`, transcript `summary {…}` |

The logical size still has `width` and `height`. The HTML canvas, its backing
store, `d.width` and `d.height` work as before. A button carries no value.
Keep `u.handled` and the separate HTML button message unchanged.

## Hosts

| Before | After |
| --- | --- |
| `mountSketch`, `MountSketchOptions` | `mountFigure`, `MountFigureOptions` |
| `MountedSketch` | `MountHandle` |
| `attachSketch`, `AttachSketchOptions` | `attachFigure`, `AttachFigureOptions` |
| `AttachedSketch` | `FigureAttachment` |
| `<SketchFigure>`, `SketchFigureProps` | `<DappleFigure>`, `DappleFigureProps` |
| `handle.trigger(name)`, `runtime.trigger(name)` | `handle.press(name)`, `runtime.press(name)` |
| Live page `element.figure` | `element.dappleHandle` |
| `dapple-figure-ready` | `dapple-handle-ready` |
| Panel classes `.dapple-trigger-row`, `.dapple-trigger-btn` | `.dapple-button-row`, `.dapple-param-button` |

The live page still dispatches the bubbling event from `.dapple-figure`.
Its `detail` is the same handle as `element.dappleHandle`.

## Reading the docs

| Before | After |
| --- | --- |
| Drawing scope | Container |
| Region layer | Region set |
| Subject width | Reference width |
| Picture on screen | Image |
| Figure depicted in a drawing | Character |

`picture` and `place` still record and reuse artwork. File names, frame
numbers and CLI flags stay the same.
