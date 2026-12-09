A spring wood of oaks, birches, firs, beeches and blossom. Trees near the pointer drop their leaves and shrink back into grass, then grow again after it leaves.

## How it was made

The request was for a forest that avoids the pointer: trees die back when it arrives and grow back when it leaves. It started as a stretch piece for finding gaps in the library, and the agent kept a friction log. Fixes that came out of it include a `mouseleave` message, faster headless renders and `oklch()` colors.

### What the agent got right on its own

- A working scene of five tree kinds, sound and 53-60 fps in a browser on the first build.
- Saying the first version did not read as fractal, since only the trunks branched.

### What took pushback

- The first pass scaled trees up. Later passes rebuilt growth so a tree gains trunk, limbs, twigs and leaves with age: a birch is a bare whip first, a fir adds a ring of branches at its top.
- Birches became clumps of 2-4 stems, and beech became a smooth gray trunk under a dome so the two differ.
- Growth looked choppy because each tree showed one of 16 stages at a time. The fix fades each stage in over the last.
- The crowns looked sparse and a cherry mixed flowers with leaves. It became an all-blossom tree, and the count rose from 60 to 70 trees.
- A gold tint near the pointer was removed.

## What it uses

- `v.picture` (a drawing recorded once and placed each frame): each tree is three kept pictures (wood, shaded crown, lit crown) at 16 ages. Growth fades between neighboring ages, so a frame mostly places pictures.
- `v.path`, `v.tube`, `v.curve` with `gesture` for limbs and twigs, and `v.ellipseGradient`, `v.radialGradient` and `v.linearGradient` for leaf clumps and sky.
- `effects: { wash }` and `v.paper` for the soft painted land.
- `tint` on placed pictures for distance haze.
- Sound `Voice` values: rustles when trees move, and a note from `u.scaleNote` when one reaches full size. At most three rustles start within a quarter second.
- `u.random` (seeded, so runs repeat exactly), the `pointer` message, and `params`.
- Colors are OKLCH (a color space where equal numeric steps look like equal changes in lightness and hue).
- The land is recursive: clouds with smaller puffs on each crown, ridges made by midpoint displacement (split a line, shift the midpoint at random, repeat on each half), and ferns made of fronds of fronds.
