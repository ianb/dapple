[Sketch index](start.md#index) · [Sketch contract](start.md#the-contract)

# Regions
<!-- Produced from dapple/facts/regions.yaml at threshold topic; edit the base, not this file. -->

`@ianb/dapple/regions` exports `regions`, types `Region` and `Detail`.

## The camera

Build a layer once from fixed declarations in back-to-front order. Each
`box` is a world rectangle `{ x, y, w, h }` around **all** the ink, including
detail. It selects drawings and never clips them. Give the layer a unique
`key`, each region a key within the layer and each detail a key within
its region. Use stable, non-empty strings. Reuse the same declaration
across frames. A second declaration with that key in one recorder is
an error. Picture and pixel keys starting with “regions:” or “detail:”
belong to the helper.

```ts
import { regions } from "@ianb/dapple/regions";

const dial = regions({ key: "watch" }, [{
  key: "face", box: { x: -10, y: -10, w: 20, h: 20 },
  draw: v => v.circle(0, 0, 10, { fill: "#173345" }),
  details: [{
    key: "ticks", minPx: 80, fadePx: 20,
    draw: v => Array.from({ length: 12 }, (_, i) =>
      v.group({ rotate: i * 30 }, v.line(0, -9, 0, -7, { stroke: "white" }))),
  }],
}]);

// In draw, with zoom from the model or a param, centered on (0, 0)
const w = v.width / zoom, h = v.height / zoom;
const view = { x: -w / 2, y: -h / 2, w, h };
return v.group({ translate: [v.width / 2, v.height / 2], scale: zoom },
  dial(v, { view, scale: zoom }));
```

Supply the visible world rectangle as `view` and the number of logical
canvas pixels per world unit as `scale`. The sketch owns the camera
transform. For a pan, move the view by the same world distance as the
camera. A box touching the view counts.

## Detail by width

The subject is `width * scale` pixels across. Set `width` on the region
when the subject is narrower than its ink box (a house with a patio).
It defaults to `box.w`. At `minPx` a detail joins the drawing. With
`fadePx`, it starts invisible and reaches full opacity that many pixels
later. A detail can have its own smaller `box` inside the region. Its
body runs only when needed to record or check a visible addition.
Put expensive work inside `draw`. See the
[ladybird](../src/examples/regions-tea.ts) and its
[three zooms](../src/examples/regions-tea-events.json).

The base draws first, then its visible `details` in list order, then
the next region. A nearer branch can cover both the bird and its spots.
Give overlapping additions the order they need even if one starts at
a smaller size.

## Keeping pictures

The helper asks for self-sizing pictures with `v.picture` and places
each at the world origin with `v.place`. Pass placement options in
`{ view, scale, place: { multiply: nightColor } }`. A fade multiplies
the placement opacity. Camera changes reuse recorded art. Pass changing
inputs after the camera, as in `trees(v, camera, season)` for a layer
declared with `regions<[Season]>`. Each `draw(v, season)` receives
those inputs and they go in picture `deps`. Use plain data. Keep time
and moving objects outside the layer.

For many small subjects, `regions({ key, maxSpan }, items)` lets
neighbors share a picture up to `maxSpan` world units across and tall.
The whole group records if its box reaches the view. A subject with
details always stands alone. Group only ordinary opaque placements
where disjoint subjects can trade order safely. Leave grouping off for
padded hits, blending, erase or per-subject opacity. Testing mode warns
about these placements on shared pictures. For example, two opaque
squares placed separately at half opacity reach 75% opacity where they
overlap. Placed together they reach only 50%. A single large picture
can still cost time on the GPU at each new zoom.

## Checks

Use finite coordinates and positive finite sizes, scales and thresholds.
Invalid declarations fail even before a visit. In testing mode the
recorder warns when ink may escape a box, including an individual
subject inside a group. Its estimate includes strokes and effects and
can extend past a clip. Visit each detail to check it. A bad box can
hide a subject before the recorder gets to see it.
