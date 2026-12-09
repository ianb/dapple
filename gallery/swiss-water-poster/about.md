A Swiss-style (International Typographic Style) poster of the yearly water cycle. Arc thickness is the size of each flow, and a View control morphs the arcs into squares that show how much water each place holds.

## What it uses
- `params` with a `select` and `v.control("view", ...)`: the Flows/Stores switch is a native control placed inside the drawing.
- `update` on `param` and `tick` messages: a model value `t` moves toward 0 (Flows) or 1 (Stores) a little each tick, so the morph is deterministic and can be run backward.
- `@ianb/dapple/motion` (`clamp`, `ease`, `lerp`): easing for each stage of the morph.
- `v.arc`, `v.rect`, `v.triangle`, `v.text`, `v.background`: all drawing is flat shapes on one six-column grid with one sans-serif. There are no brushes, effects or pictures.

## How it was made
The request was an open brief: try a Swiss-style poster that explains something. The flows are from Trenberth et al. 2007 (thousands of km³ a year). The stores are from Shiklomanov 1993. One agent worked through four drafts (`water-v1` to `water-v4` in its scratch directory) before the final version.

### What the agent got right on its own
- Making the thin ring carry 40 units inland over the top and back under the ground, so the nested loops read correctly.
- The Stores view: the ring shrinks to a small circle around the air's store, to show that 486,000 km³ a year pass through 13,000 km³.

### What took pushback
- The author saw the first poster and asked for a control that morphs into a second view, and for the agent to work out what that morph would look like. The Stores view and its morph came from that request.

## Terms
- **Swiss / International Typographic Style**: a grid layout with one typeface and few colors.
- **Morph**: an animated change from one drawing to another by moving the shapes' sizes and positions.
