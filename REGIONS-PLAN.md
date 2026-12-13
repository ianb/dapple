# Drawing a place at many scales

A house on the Powderhorn map is 6.65 map units wide. At the old closest
view it gets 38 pixels. A little farther in, the painted faces could have
expressions. By 300 pixels there is room for a story about the people who
left their coffees on the patio.

The extra work should start when someone goes there. The person drawing the
house should be able to add a painting without finding out which squares of
the map it crosses or which renderer the reader uses.

## What the experiment bought

See [Regions instead of tiles](SVG-PLAN.md#stage-4-layers) in the SVG plan
for the headed runs. The trial replaced clipped squares with local groups
of whole subjects and a few map-wide pictures. After the standard script,
live SVG held 72,601 elements against 122,988. Wheel pan went from 19 to
29 frames shown a second. Drag went from 32 to 29. On the GPU steady
animation fell from 26 to 19 and the approach to the mural took a frame
of 1,558 ms. Keeping ground and top tiles got that frame down to 692 ms.

Those are measurements of the experiment. The implementation below changes
the grouping rules, bounds and transitions. Measure it again before deciding
which version to publish. A drawing that costs nothing to record at a
distance still costs source bytes, declarations and an entry in an index.
After a visit it may occupy space in a cache.

## Stage 1, the sketch

One import, [regions](docs/regions.md). Here the lettering and the bird
appear when the house is large enough to read them. The tree in front
always has the last word.

```ts
import { regions } from "@ianb/dapple/regions";

const block = regions<[Season]>({ key: "block" }, [
  {
    key: "house", box: { x: 20, y: 10, w: 32, h: 40 }, width: 24,
    draw: house,
    details: [
      { key: "letters", minPx: 60, draw: letters },
      { key: "bird", minPx: 120, fadePx: 40,
        box: { x: 24, y: 14, w: 8, h: 8 }, draw: bird },
    ],
  },
  { key: "elm", box: { x: 36, y: 16, w: 24, h: 36 }, draw: elm },
]);

// Inside draw. The camera's top left is (x, y) in world units.
const view = { x, y, w: v.width / zoom, h: v.height / zoom };
return v.at({ translate: [-x * zoom, -y * zoom], scale: zoom },
  block(v, { view, scale: zoom }, model.season));
```

Build the layer at module scope. The sketch owns pan, pinch, easing,
viewport cropping, the camera transform and any outer clip. The helper
sees a world rectangle and one positive uniform scale in logical canvas
pixels per world unit. No dependence on pixel density, CSS layout or
renderer scale steps. With a rotated camera supply a rectangle around
the visible corners. For unequal scales the sketch must choose the scale
that measures the subject.

**Width.** The box covers everything that could paint, even a patio or
a tall sign. Use its width by default, or give the width of the part
that matters. The whole subject counts even at the edge of the screen.
A detail starts at `width * scale >= minPx`. With `fadePx`, opacity
rises linearly from zero there to one at `minPx + fadePx`. At zero we
request nothing. Turning around retraces exactly the same sequence.
There is no previous zoom in the helper and no extra tick to settle.
A jump can still cross an entire fade in one frame.

**Paint order.** Base, its additions in declaration order, the next base.
A threshold controls visibility only. Overlap is ordinary and useful.
A later region can cover an earlier detail exactly as it covers the base.
The experiment let a group paint additions last and skipped one when that
would put it over a later subject. Here every detailed subject gets its
own picture and its additions go immediately after it. An author never
has to discover a "solo" flag to get a drawing back.

**Selection and grouping.** An index splits a list by the centers of its
boxes along the longer axis. A query skips whole branches and sorts hits
back into paint order. Boxes that touch count. Nothing is clipped to a
box. Detail can give a smaller box for a second test.

By default every base has a picture. For many small static drawings,
`maxSpan` allows a shared recording up to that width and height in world
units. Consider the last 24 groups, nearest in paint order first. Append
if the union fits and neither side has detail. Stop at the first group
that touches the new item and cannot take it. Thus the only subjects that
can trade places have disjoint ink. A large subject stays whole. One
visible corner can bring in every base in a group. Use this for ordinary
painting, leaving it off where hit padding, lights, erasure or compositing
make a picture boundary significant. A large number of detailed subjects
would give up much of this saving. Measure a forest before extending the
rule to pack around insertion points.

**Identity.** No sketch export or renderer primitive. The helper returns a
function of the supplied View, the current view and explicit dependencies.
Each call asks for self-sizing `v.picture` handles and returns ordinary
`v.place` nodes at (0, 0) in world coordinates. It keeps no handles, clocks
or cache. `place` options apply per placement, including to detail. A fade
multiplies that opacity. Use an enclosing group to fade a composite once.

- Give each layer a unique key. Leave `regions:<layer>` and
  `detail:<layer>` for its pictures. One key per subject would trip the
  GPU warning for a run that uses over 400 keys.
- Base identity in `deps` starts with the ordered list of member keys,
  serialized as JSON. Detail identity starts with the subject and detail
  keys. Reordering unrelated items or using punctuation in a key cannot
  substitute another subject's drawing.
- The remaining dependencies are the arguments after the camera. The
  helper passes them to every body as `draw(v, ...deps)`. Keep them plain
  and small. Split layers when their dependencies differ. Do expensive
  work inside a body. A pan, a fade or a night tint needs no new version.
  The usual eviction, renderer holds and stale capture checks apply.

**Checks.** Reject duplicate or empty keys within a declaration, invalid
rectangles, nonpositive or nonfinite widths, thresholds, fades and scales,
and detail boxes outside their region. There is no global registry to
detect a repeated layer key. Testing mode compares the recorder's
conservative ink bounds to each declared box when the body runs, including
each member of a group. It reports the keys and the measured extent.
The estimate includes strokes and effects, can overestimate text and
ignores clips. It cannot prove absence of occlusion or catch ink in a body
that was never visited. Ordering prevents the late-detail error by
construction. Test overlapping subjects on both sides of a threshold,
including a return visit. Equal or decreasing thresholds are valid.

## Looking at one spot

Use a **CLI contact sheet**. A sketch helper that draws the scene six
times on one canvas changes the camera, label layout, culling, hit tests
and picture costs. Enlarging a saved crop with `cli zoom` cannot ask for
more detail. Today, send a sequence of camera params, pin a snapshot at
each, and use `cli sheet`. The [example events](src/examples/regions-tea-events.json)
show the zoom-only case. Powderhorn takes `view` as "scale centerX centerY".

Proposed convenience, still open: a `cli run` option that expands a spot
and list of scales into those ordinary events and calls the sheet maker.
Require an explicit mapping to a sketch's camera param. Label each cell
with the requested scale and active detail keys from the placements. Sample
just below and above each threshold and halfway through a fade. Include
the same scales on the way out. Decide whether to run each at the same
simulation tick before making a general command. A single sequence lets
traffic move, which is useful for testing reuse and less useful for art
comparison. No compulsory camera export.

## Stage 2, Powderhorn

The migration keeps the old zoom range first. Buildings, park extras and
trees sort by their feet. Roof decorations come next. Vehicles and people
still pass behind that layer. Masked highlights ask for the same pictures
twice. Roads, fixtures and signs can survive a change of season. The map
clip stays outside everything. Its source polygons and relief extend well
past that clip. Allow for those extents, the reach of joins on roofs,
shifted lettering and the winter hay. Use the experiment's 164-unit
grouping limit for the standing layer.

Then extend the camera to 32√2. Four additions use the mural facade's
width. Faces start at 54 px, courtyard at 96, pond at 120 and coffee and
sketchbook at 205. The pond gets 110 px to come up over the dark roof.
Reverie's board and posts fade between the old limit and twice that
limit, in their original slot in the roof pass. Its awning stays. Other
signs are unchanged. Decide whether map lettering in general should
give way on close approach. The imagined painting needs the owner's
approval before publication.

**Checks here.** Node recorder and SVG lowering, 1440 × 900, seed 42,
rasterized with Sharp. At opening, fit, the old mural limit, the northwest
corner, winter park and winter highlight, the largest mean absolute RGB
difference from the tiled version was 0.016% of full scale. Inspect the
pictures too, since a missing small subject could pass that comparison.
A whole-map audit with lights in all four seasons and a mural visit caught
undersized boxes. A separate approach recorded no detail at the old limit
or far away at 45×, four additions in all and none anew on immediate return.
This checks neither browser composition nor GPU output.

## Stage 3, work for the renderers

**GPU, split before compiling.** `src/gpu/mesh-compile.ts` already gives
runs of nodes an ink box when possible. `MeshPlacer.#program` tests that
box before asking the cache for triangles. Serial and count boundaries can
put distant streets in one run. Text, placements and backgrounds can leave
a whole run unbounded. One road path can span the map on its own. First
count these cases separately in the streets and parking picture.

1. Keep a version's program in its own coordinates. Split long runs of
   bounded nodes by spatial extent as well as count. Isolate unbounded
   entries. Keep a conservative bound for each slice and an index of
   ranges in paint order. Start with contiguous runs. For interleaved
   geography try a tree over small runs with original ordinals. Query
   under the actual transform and active clip, with the existing device
   padding. Emit each matching range once in order, even if several
   cells hit it.
2. Cache compiled geometry by stable slice and flattening step. Keep the
   picture identity, outer composite and eviction accounting intact.
   Re-enter scopes around their original children. Preserve clip
   eligibility across the whole program at a step. Audit both `#fits`
   and `#leaves` for work they force on hidden slices. A change in
   visibility must never switch the rendering path for the same scale.
3. For a single huge path start with independent subpaths only where
   winding, stroke joins, dash phase and translucent overlap are preserved.
   Leave uncertain cases whole. Avoid cutting a stroke or filling the
   same antialiased edge twice. Keep masks, filters, lights and destination
   reads together. The raster fallback can later query the same bounds
   per tile with its effect margins.
4. Compare old and new pixels at fractional pans, scale boundaries,
   translucent overlaps, holes, clips, text, highlights and night.
   Measure cold and warm prepares, triangles, uploads, cache bytes,
   evictions and worst frame time on the headed approach, return and
   whole-map runs. Watch for a regression at fit from too many small
   batches. Defer scheduling or progressive display until this is measured.

**SVG, keep fewer definitions.** Keep one definition per picture version.
The helper already avoids copying a crossing house into several tiles or
making a new base for every threshold. Keep GPU slices private. Live SVG
currently ages definitions after 600 frames and the recorder can recover
what the renderer holds. Measure retained elements and heap after a tour
through seasons and deep spots. Try an element budget in addition to age,
protecting the current frame and every definition transitively referenced
by a live use. Release lookup entries and recorder holds together. Test
return trips for duplicate definitions, broken links and time spent
rebuilding evicted art. Pick the budget from those measurements.

**Decision before shipping.** Compare the pure region map and the hybrid
with the same headed scripts as stage 4 of the SVG plan. If the GPU stalls
remain, keep the gallery change pending or retain ground and top tiles
until subdivision earns their removal. The helper and example can ship
independently.
