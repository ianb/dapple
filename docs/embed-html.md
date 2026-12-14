[Figure index](start.md#index) · [Figure contract](start.md#the-contract)

# Embedding a figure in a page
<!-- Produced from dapple/facts/embed-html.yaml at threshold topic; edit the base, not this file. -->

Covers `mountFigure(mount, opts)` from `@ianb/dapple/browser` (`panel`, `initialParams`, `onParamsChange`, `inspect`, `engage`); the figure's `setParam(name, value)`, `press(name)`; the `accepts.keys` and `accepts.wheel` engagement cues.

## The default export

A TEA module may ALSO carry a `default` export — a host-specific figure
factory that hands the named exports to the imperative browser API:

```ts
type FigureParams = Record<string, string | number | boolean>;
type Host<Mount, Result> = {
  mountFigure(mount: Mount, options: { module: object; initialParams: FigureParams }): Result;
};
export default <Mount, Result>(cl: Host<Mount, Result>,
  { mount, figure }: { mount: Mount; figure: { params: FigureParams } }) =>
  cl.mountFigure(mount, { module: { accepts, size, init, update, draw }, initialParams: figure.params });
```

The CLI type-checks the whole file, including the factory. A run calls
the named figure exports and ignores `default`.

## mountFigure

A mount is one running instance of a figure. To use an existing canvas,
call `attachFigure(canvas, opts)`. It returns a `FigureAttachment` with
`ready`, `runtime` and `teardown()`.

`mountFigure(mount, opts)` lives at `@ianb/dapple/browser` — the
React-free twin of `<DappleFigure>` (which delegates to the same runtime
attach). Its opts: `module` (validated TEA module object), `seed?`,
`clock?` (a pinned ISO instant), `zone?` (default local), or `today?` alone (UTC midnight),
`autoplay?`, `panel?` (declaration-generated controls; default on when the
module declares params), `transport?` (play/pause/restart; default off —
embeds are frameless), `initialParams?` (validated against the declaration;
unknown names or mismatched types warn and fall back to defaults),
`onParamsChange?`, `onEvent?`, `onError?`. Pass `manifest` for the accessible
description, presentation defaults and renderer preference. An explicit
`renderer` (`"gpu"` or `"svg"`) takes precedence over `renderers.preferred`.
Otherwise an untimed figure starts in SVG if the first drawing is supported.
Timed figures and those needing GPU features use WebGPU. Declare keys to
make the figure keyboard focusable. Named SVG drawings have a title and
an accessible label. With `motion: true`, the host can set `reducedMotion`
or let the browser supply the viewer's preference at mount. With WebGPU, a browser
without it reports `NoWebGpuError` through `onError`, and one with no GPU
adapter `NoGpuAdapterError`. It injects no styles — hosts import
`@ianb/dapple/browser/figure.css` (CSP-clean by construction).

In a TypeScript host such as `src/main.ts`, use
`import * as figure from "../figure/figure.js"` for `figure/figure.ts`.
TypeScript resolves the source file. A literal `.ts` import can cause
TS5097 unless the host enables `allowImportingTsExtensions`. Run the
host's type check from its project root with the DOM library enabled.
The package declares `import "@ianb/dapple/browser/figure.css"` for
side effects. The host bundler must load CSS.

If the GPU device is lost, the figure tries to get a new one when it
comes back into view. If a shader had run on the page, shader effects
stay off until you reload the page.

On a live page use `?renderer=svg&s=<figure-key>` to choose live SVG and
a figure. See [renderer coverage](svg.md#renderer-coverage) for supported
filters, brush differences and the omissions reported in SVG.
Compare renderers with `dapple perf --renderer gpu` or `dapple perf --renderer svg`.

## Controls from the page

`mountFigure` returns a `MountHandle`. Read its `accepts` property for the input declaration.
Once running, `nextWake` is `"never"`, `"next"` or an alarm. `asleepUntil`
gives the absolute tick for an alarm and otherwise `undefined`. `atRest`
means no pending inputs or model wake. Audio can still play at rest.
`suspended` reports pause or off-screen suspension. A suspended figure can
still have a pending alarm. Before startup `nextWake` is `undefined` and
`atRest` is false. `clockExpiresAt` gives the next observable live wall change
in milliseconds since the Unix epoch. It is `undefined` with no clock or a
pinned one. Recheck after resume before reusing a live preview.

Call the handle to tear down the mount, or call
`dispose()`. To edit a param or press a button, use
`setParam(name, value)` or `press(name)`. Each call counts as
a user gesture (it unlocks sound) and is checked like a panel edit: an
unknown name, a mismatched value or a number off a whole-number `step` warns
and is ignored, an out-of-range number is clamped. A call before the figure runs applies when it starts, but
cannot unlock sound. `onParamsChange` reports every applied change, the
host's and a restart's included, so a page can push values in and hear them
out:

```ts
const handle = mountFigure(el, {
  module: figure,
  panel: false,
  onParamsChange: (values) => (slider.value = String(values.size)),
});
slider.addEventListener("input", () => handle.setParam("size", slider.valueAsNumber));
chime.addEventListener("click", () => handle.press("ring")); // a button outside the figure plays the figure's sound
```

## Controls from a live page's script

The controls and diagnostics on a `dapple page` preview can make the document
taller than the viewport. For a fixed size use `mountFigure` in your own layout.
On a preview, script added to the page drives the figure through
the `.dapple-figure` element's `dappleHandle` property: a frozen object with that
figure's `setParam(name, value)` and `press(name)`, checked as above, and
no `dispose`. It is set as the figure mounts, before it runs, and the
element then dispatches a bubbling `dapple-handle-ready` event whose `detail`
is the same object. Both say the handle exists, not that the figure runs:
a figure that fails to start ignores the calls. A call that passes the
checks is recorded as a `param` or `button` input in order, with a tick
only for timed figures. An inputs file of the recorded session
replays it. Do not drive the param panel's inputs: their markup is not an
interface.

```js
const use = (figure) => button.addEventListener("click", () => figure.setParam("camera", "2 120 80"));
const el = document.querySelector(".dapple-figure");
if (el?.dappleHandle) use(el.dappleHandle);
else document.addEventListener("dapple-handle-ready", (e) => use(e.detail), { once: true });
```

## Log and layout

A figure's log (`d.log`, `u.warn`/`d.warn` and warnings) goes to the browser
console as `[dapple] tick N: …` or `[dapple] input N: …` for untimed figures. The figure shrinks to fit a narrow column; the
canvas keeps its aspect ratio and pointer input stays accurate.

## Keys

- `accepts.keys` accepts `"all"` or a nonempty array of exact `KeyboardEvent.key`
  values. Each entry is one Unicode code point or one of ArrowUp, ArrowDown,
  ArrowLeft, ArrowRight, Enter, Backspace, Delete, Home, End, PageUp,
  PageDown, Shift, Alt and F1 through F12. For example, space is `" "`, and
  `"r"` and `"R"` are different keys. Esc, Tab, Control and Meta belong to
  the page and cannot be declared. `hint` (at most 48 characters) shows
  over the canvas while engaged; `hintCorner` (`"bottom-left"` by default,
  or `"bottom-right"`, `"top-left"`, `"top-right"`) moves it off a
  `d.control` input in that corner.
- A figure with no `accepts.keys` or `accepts.wheel` gets no key or
  wheel input, no tab stop and no engagement state: a press or Tab does
  nothing keyboard-related.
- A figure with `accepts.keys` or `accepts.wheel`, shows one of two
  states over its canvas (`data-dapple-keys`): `"wants"` (thin, dim corner
  brackets and a pill with a keyboard icon and a cue; a press on the pill
  engages) or `"engaged"` (bright, longer brackets; the pill shows the hint
  and an Esc keycap; a press on the pill leaves, as Esc does). The overlay
  otherwise takes no pointer input and does not move the canvas. Its
  declared keys reach `update`, and are kept from the page (space does not
  scroll, repeats included), only while engaged; so does the wheel, for a
  figure that declares `"wheel"`.
- The cue says what engaging gives: keys only "Click to use keys", wheel
  only "Click to scroll the figure", both "Click to use keys and scroll"
  ("Tap" on a coarse pointer, a finger). Engaged without a hint, the pill
  says "Keys on", "Scroll on" or "Keys and scroll on". The hint and its
  corner are written once, in `accepts`.
- A figure that takes only the wheel is focusable by a press but is not a
  tab stop. A pinch needs no engagement: it goes to a figure that declares
  `"pinch"` whenever it runs, and shows no overlay when that is all the
  figure takes.
- It engages when pressed, tapped or tabbed to, a press on its own
  buttons and cards included; Esc, Tab, a click elsewhere, scrolling it
  mostly out of view, or a failure leave, and each held key gets its
  `keyup`. With a card that has a close button open, Esc closes it first
  ([html-layer.md](html-layer.md)). Ctrl and Meta combinations stay with the
  browser.
- A figure with `keys: "all"` in `accepts` engages only by a press or Enter.
  The pill says "Enter to start" when tabbed to, the brackets have their
  own color, and Esc stops engagement while keeping focus.
- `mountFigure(mount, { module: figure, engage: "page" })` engages once at
  start for a figure that is the whole page (`dapple page` does this).
  Anything the person does first cancels it.
- Theme the states with CSS variables: colors `--dapple-keys-wants`,
  `--dapple-keys-ring`, `--dapple-keys-ring-all`, `--dapple-keys-pill-ink`,
  `--dapple-keys-pill-paper`; sizes `--dapple-keys-bracket`,
  `--dapple-keys-bracket-engaged`, `--dapple-keys-bracket-width`,
  `--dapple-keys-bracket-width-engaged`, `--dapple-keys-pill-inset`. The brackets
  ease between states, except under reduced motion.
