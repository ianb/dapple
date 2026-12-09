A paint program where each stroke keeps growing after you lift the pen, by a rule you pick: branch, gasket, spiral or mandala.

## What it uses

- `params` (a select for the rule, a select for the palette, and a trigger for a clean sheet) and `keys`: keys 1-4 pick the rule, `p` changes palette, `c` clears.
- `gesture` and brush presets: strokes use `bristle`, with a `wet` glaze that mixes into paint it crosses, and an `airbrush` wash on the empty sheet.
- `v.paper` and `effects: { paper }`: the sheet has grain.
- `v.picture` as a chain: each generation of each stroke is drawn once into a picture laid over the one before, so a frame places one picture plus the stroke under the pointer.
- `u.handled` (a pointer message the sketch consumes) for the drag.

## How it was made

When a stroke ends, the chosen rule builds a few maps (each a rotate, scale and move) from the stroke's own shape, and copies of the stroke grow out through those maps one generation at a time. This is the idea behind an iterated function system (a set of maps applied again and again to a shape, which produces a fractal). The branch rule sprouts copies from the middle and end of the stroke, the gasket rule shrinks copies toward its ends and bend, the spiral rule turns and shrinks each copy about a point, and the mandala mirrors the stroke six ways.

The request in the chat was for a fractal piece with lush, non-RGB colors, separate from the pointer forest. An agent built it as a stretch piece and logged what the library lacked. It found that a key cannot set a param, so the panel shows a stale value if a key changes the rule. The sketch keeps the rule in its model instead.

### What took pushback

- Fractal growth was first combined with the forest. The chat asked to split them into a hover-only forest and a separate paint program.
