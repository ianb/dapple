[Figure index](start.md#index) · [Figure contract](start.md#the-contract)

# Messages, summary and engagement
<!-- Produced from dapple/facts/input-messages.yaml at threshold topic; edit the base, not this file. -->

Covers `accepts.wheel`, `accepts.pinch`; `wheel` and `pinch` messages; `u.handled(name)`, `summary(model)`.

## Message types

The helper types are `PointerMsg`, `KeyMsg`, `WheelMsg` and `PinchMsg`. A
figure still written for the old `mousedown` and `keydown` names fails its
type check with a line such as `msg.type "mousedown" was removed: …`, which
points to [the migration guide](../history/2026-11-27-migration-msg-categories.md).

## Pointer messages

In a browser, mouse, touch and pen all arrive as `pointer` messages, so
one figure serves a phone too. Declare `pointer: ["down", "up"]` for press
and release. With `pointer: ["up"]` alone, the browser tracks a press on the
canvas but delivers only its release. Script just a `mouseup` in that case.
Use `["drag"]` for press, moves while pressed and release. Combining `"drag"`
with `"down"` or `"up"` is an error. Each of `"drag"` and `"click"` can combine
only with `"hover"`, which adds move and leave to any declaration.
A drag that starts on the canvas does not scroll the page. With `"up"` or
`"drag"`, the release arrives even outside the canvas. An `up` for a press that
ended without a lift (the browser took the touch, or capture was lost) has
`cancelled: true`: a figure that acts on a release does not take it for a click. A finger has no hover: a touch
figure gets `move` only while pressed. Hit areas a fingertip must land
on want to be about 40 pixels across.

Every `pointer` message but `leave` also has `shift`, `alt`, `ctrl` and
`meta` (the keys held) and `pointerType` (`"mouse"`, `"touch"` or `"pen"`);
`down` and `up` add `button` (`"left"`, `"middle"`, `"right"`, `"back"` or
`"forward"`). The runtimes always set them, and the type marks
them optional, so read them plainly: `if (msg.shift)`,
`msg.button === "right"`.

With `pointer: ["click"]`, script a `mousedown` and `mouseup`. The
`click` phase arrives on release over the same target, with the same
button and pointer type, if the pointer stayed within 6 canvas pixels
of the press and the gesture was never cancelled. No tick-based click
count is supplied. A `down` declaration alone acts immediately and
takes no release.

A declared press reaches the figure, whatever its button; `button` tells them
apart. A right press also opens the browser's menu over the figure, so put
a second action on a modifier (`msg.alt`, `msg.ctrl`), not on the right
button.

With `"hover"`, a `pointer` `leave` says the pointer is gone: the mouse moved off the canvas, or a
finger lifted (after its `up`). Clear hover state on it. A press that
slides off the canvas with `"up"` or `"drag"` keeps sending `move` until
its `up`. The `leave` comes after. An inputs file keeps the old line names: it sends
this as `{ "tick": 90, "type": "mouseleave" }`, with no position, and a
`mousedown`, `mouseup`, `mousemove`, `keydown` or `keyup` line becomes the
matching `pointer` or `key` message. A `mouseup` line may hold
`"cancelled": true`, for a press that ended without a lift.

Example: [`bounce`](../src/examples/bounce/figure.ts) — a drag as a mode on the model, from `pointer` `down` to `up`.

## Wheel and pinch

A `wheel` message has `x`, `y`, `target` and `targets` (where the
pointer is, as for a `pointer` message) and `dx`, `dy`: how far the page
would have scrolled, in canvas pixels; a positive `dy` scrolls down. A
`pinch` message has the same place fields and `scale`, the zoom factor
since the last pinch message (above 1 zooms in), about `x`, `y`. A trackpad
pinch arrives as a `pinch`. Neither moves the pointer.

Declare gestures independently in `accepts`, for example
`{ wheel: true, pinch: true, hint: "Scroll to move, pinch to zoom" }`.
Without those fields neither reaches the figure. In a page:

- A pinch goes to a figure that declares `"pinch"` whenever it runs. A
  trackpad pinch arrives as Ctrl-wheel, so Ctrl-wheel over a figure that
  does not take `"pinch"` zooms the page.
- The plain wheel goes to a figure that declares `"wheel"` only while it is
  engaged, as keys are (after a click or tap); otherwise the page scrolls.
  A figure that takes the wheel shows the same brackets and pill as one
  that takes keys; until a click its pill reads "Click to scroll the figure".
- Write `hint` and `hintCorner` once in `accepts`.

Example: [`pan-zoom`](../src/examples/pan-zoom/figure.ts) — a map panned by the wheel and zoomed by a pinch about its point.

An inputs file sends a wheel as `{ "tick": 40, "type": "wheel", "x": 400, "y": 300, "dy": 120 }`
and a pinch as `{ "tick": 60, "type": "pinch", "target": "park", "scale": 1.25 }`.
Aim with both `x` and `y`, or with a `target`; one coordinate alone, or
both forms, is an error. `dx` and `dy` are finite and default to 0, but not
both 0; `scale` is finite, above 0 and not 1. An aimed gesture does not
move the scripted pointer. An undeclared wheel, pinch or key line
fails the run. Transcript lines read `wheel (400,300) dy 120 on park → pan` and
`pinch (410,110) ×1.5 on park → zoom`.

## Summary

An optional `summary(model)` export turns the state into a small data
object, the way `draw` turns it into pixels:

```ts
export function summary(model: DeepReadonly<Model>): Record<string, unknown> {
  return { molecules: model.molecules.map(formula), openBonds: openBonds(model) };
}
```

After an input `update` handled (it called `u.handled`) or a param change,
the runtime calls it on the new model and adds the result as `summary` to
the event it streams to the host (`onEvent`). Headless transcripts show it as
a `summary {…}` line. Keep it pure and small: what the state means, not
the whole model. If it throws or returns a non-object, the event goes without
it and the console warns once; the figure keeps running. What the host does
with it is the host's business: a beebox figure logs it as the person's
actions for the chat agent.

Example: [`answer-box`](../src/examples/answer-box/figure.ts) — `summary` after each handled input.

## Engagement verdicts

Scripted pointer, key, wheel, pinch, button and HTML interactions get
engagement verdicts. Repeated unhandled inputs of the same kind and target
path fold into a summary. Check the counts when testing a sequence.

```
**[tick 30]** pointer down (180,216) on pan-left → add-weight
**[tick 40]** key down ArrowUp → Δmodel
**[tick 55]** pointer down (200,150) → (unhandled)
```

- **a name**: `update` called `u.handled("add-weight")` (several calls
  join with `, `). `on pan-left` names the [drawings hit](input-hits.md).
- **Δmodel**: no name, but `update` returned a different model reference.
- **(unhandled)**: no name and the same model. Nothing engaged.

A `tick` changes everything and handles nothing; an absorbed click (a toggle
already in its target state) handles and changes nothing. Call `u.handled`
when `Δmodel` is too coarse. A scripted click aimed at a moving target that
has drifted reads `(unhandled)`, so the miss shows in the transcript. `param`
changes keep their own `param: name → value` line. The browser runtime
streams the same signal on its `onEvent` entries as `handled?: readonly
string[]` and `changed?: boolean`.
