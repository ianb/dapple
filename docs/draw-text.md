[Figure index](start.md#index) · [Figure contract](start.md#the-contract)

# Text
<!-- Produced from dapple/facts/draw-text.yaml at threshold topic; edit the base, not this file. -->

This file covers `d.text`, `d.textBounds`, `u.textWidth`; `wrap`, `fit`, `halo`, `keepInside`; runs with `sub` and `sup`; `strokeText` for lettering a brush draws.

## Calls and options

```ts
d.text(s, { x, y, w?, h? }, options)       // a node
d.textBounds(s, { x, y, w?, h? }, options) // the bounds text draws, as data
d.textWidth(s, options)                    // width in logical pixels
u.textBounds(s, { x, y, w?, h? }, options) // in init and update: the same
u.textWidth(s, options)
```

| Option | Default |
| --- | --- |
| `fontSize` | 12 |
| `fontFamily` (CSS family, e.g. `"Georgia, serif"`) | `"sans-serif"` |
| `fontWeight` (`"bold"`, `"normal"` or a number from 1 to 1000) | 400 |
| `fontStyle` (`"italic"` or `"normal"`) | `"normal"` |
| `fill` | `"#000000"` |
| `align` (`"left"`, `"center"`, `"right"`) | `"left"` |
| `valign` (`"top"`, `"middle"`, `"bottom"`, `"baseline"`) | `"top"` |
| `halo` (a color drawn as a band around the letters, under them) | none |
| `keepInside` (slide the text back inside the canvas, or a symbol's box, 4px margin, when it would cross an edge) | off |
| `overlay` (the text floats over the drawing on purpose: the overlap check skips it) | off |
| `blend`, `erase` | as for a style |
| `wrap` | on when `w` is set |
| `fit` (shrink toward a fit, down to the smaller of 4 px and the requested size) | off |
| `lineHeight` (multiple of `fontSize`) | 1.25 |

- Without `w`, `align` anchors the text at `x` like SVG `text-anchor`.
  `valign` anchors it at `y`. `"baseline"` puts the alphabetic baseline on `y`.
- With `w`, `x` is the box's left edge. Lines wrap at word breaks to the
  box width and `align` places each line inside the box. With `h`,
  `valign` places the lines inside the box.

## Measuring and overlap

- `TextBounds` gives layout and line boxes, which can differ from visible ink.
  It returns `{ x, y, w, h, lines, fontSize, overflow }`. Even with `fit`,
  `overflow` can be true at the minimum size. Fitting and the overflow test
  precede halo expansion.
- Use `textBounds` to place a label before drawing it, for example to size a
  backing box: measure, then return the box and the text in one list.
  `textBounds` measures where no transform moves the text; inside a `d.group`,
  the bounds are in the group's coordinates.
- `u.textBounds` and `u.textWidth` measure in `init` and `update`, so a hit
  area or label box can be sized to its label instead of a guessed constant.
  Measure when you need it rather than storing widths in the model: a web
  font that loads later changes them. Headless runs and a browser can measure
  the same font slightly differently.
- Which fonts exist depends on the machine. Use common families, and end the list
  with a generic one (`"Georgia, serif"`); a list with no family the runtime
  has and no generic one gets a warning.
- Each character is drawn on its own: there are no ligatures, and scripts
  whose letters join or reorder (Arabic, Devanagari) are not shaped.
- The run warns, once per pair of texts, when two different texts overlap in
  a draw (the same text twice, as for a shadow, is not reported). A rotated
  text counts as the upright box around it. After ten pairs it stops
  reporting. A `halo` is part of the bounds; a `halo` in the background color
  keeps a label readable where it crosses a line. Text meant to float over
  other text (a tooltip, a hover hint by the pointer, a dragged label) takes
  `overlay: true`, and the check skips it; the text under it is still checked
  against the rest. Headless runs also warn when
  the font has no glyph for a character, which draws as an empty box or
  nothing; use a plain word or another character. Unicode subscript and
  superscript digits (`₂`, `⁻`) are missing in the headless fonts: write
  them as runs.

## Runs: subscripts and superscripts

Text content can be a list of runs instead of a string, for formulas,
units and exponents. A run is a string or `{ text, sub?, sup?, fontWeight?, fontStyle? }`:

```ts
const sub = (text: string) => ({ text, sub: true });
d.text(["H", sub("2"), "O"], { x: 40, y: 80 }, { fontSize: 28, valign: "baseline" }) // H₂O
d.text(["10", { text: "−3", sup: true }, " mol L", { text: "−1", sup: true }], { x: 40, y: 120 }, UNITS)
d.text(["k", { text: "obs", sub: true, fontStyle: "italic" }], { x: 40, y: 160 }, LABEL)
```

- `sub` and `sup` draw at 0.7 × `fontSize`; `sub` moves the baseline down by
  0.22 × `fontSize`, `sup` up by 0.38 × `fontSize`. A run can set `fontWeight` and
  `fontStyle` independently. Each omitted field inherits from the text.
- Runs are one line, measured and drawn as one text: one box (the line box
  at `fontSize`, which layout and `keepInside` use; a large subscript's
  descender can reach a little below it), one baseline, one `fill`, one
  `name`.
  `textWidth` and `textBounds` (on `d` and `u`) take runs too.
- A `w` box aligns the line inside it and does not wrap; `fit` shrinks every
  run together.
- These throw at the call: `\n` in a run, `wrap: true`, a run with both `sub`
  and `sup`, and any other key (a run in another color is its own `d.text`).

## Stroke lettering

`strokeText` from `@ianb/dapple/lettering` sets text in a stroke font: each
letter is a few open lines instead of a filled outline. It returns path
data, so the lettering takes any stroke or `brush` and draws the same on
every machine.

```ts
import { strokeText, emsTech } from "@ianb/dapple/lettering";

const title = strokeText("Thimble Quay, 1894", { font: emsTech, fontSize: 48, x: 40, y: 90 });
d.path(title.data, { fill: "none", brush: "ink", stroke: "#1d2a44", strokeWidth: 3 })
```

- Options: `font`, `fontSize` (capitals come to about two thirds of it),
  `x` and `y` (where the first baseline starts, default 0), `align`
  (`"start"`, `"middle"` or `"end"`: the part of each line at `x`),
  `letterSpacing` (default 0) and `lineHeight` (default 1.3, times
  `fontSize`). `\n` starts a line. Nothing wraps.
- The result is `{ data, width, lineWidths, missing }`. `width` is the
  widest line. `missing` lists each character the font has no glyph for;
  it is skipped at a space's width and no run warns, so check `missing`
  when the text is not plain ASCII.
- Draw with `fill: "none"`. Without a brush, add `strokeLinecap: "round"`
  and `strokeLinejoin: "round"`. Start `strokeWidth` near `fontSize / 16`.
  The medium, bold and gothic faces draw a stem as two or more lines side
  by side: give them a thinner stroke or a larger size.
- `d.text` rules do not apply: there is no `textBounds`, `fit`, `halo` or
  overlap check. Place it from `width`.

| Look | Fonts |
| --- | --- |
| Sans | `hersheySans`, `hersheySansMedium`, `emsReadability`, `emsReadabilityItalic`, `emsNixish`, `emsNixishItalic` |
| Serif | `hersheySerif`, `hersheySerifItalic`, `hersheySerifBold`, `hersheySerifBoldItalic` |
| Script | `hersheyScript`, `hersheyScriptMedium`, `hersheyCursive`, `emsAllure`, `emsFelix` |
| Hand lettering | `emsTech` (an architect's capitals), `emsElfin` |
| Display | `hersheyGothic` (blackletter), `emsOsmotron` (squared) |

- Every font has ASCII. All but `hersheyCursive` also have the accented
  Latin letters and signs of Latin-1 (`é`, `ü`, `ñ`, `ß`, `£`, `«`).
- Import only the fonts the figure uses: each is 15 to 66 KB of source.
- `font` takes any `StrokeFont`: `{ name, unitsPerEm, credit, glyphs }`,
  where `glyphs` maps a character to `[advance, data]` and `data` is path
  data in `M`, `L`, `C` and `Z` with absolute coordinates, y up from the
  baseline. The other Hershey sets (Greek, Cyrillic, Japanese, math, music
  and weather symbols) are in the `hersheytext` npm package;
  [the build script](../src/headless/lettering-build.ts) shows the conversion.
- Each font's `credit` names its makers and terms. The Hershey faces ask
  for that acknowledgement to stay with the data; the `ems` faces are under
  the SIL Open Font License.

Example: [`lettering`](../src/examples/lettering/figure.ts) — six faces, each under a plain stroke or a brush.
