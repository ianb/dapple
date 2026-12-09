A canal town with shops, a tram, boats, a clock tower and townsfolk. The day passes, and nearly everything answers a click.

## What it uses
- `v.picture`: the sky, hills, shop row, street and canal are painted once; each pose of each character is its own kept picture, placed where the character is.
- Brush presets (`ink`, `wash`, `bristle`, `chalk`, `pencil`) for wobbly outlines and washes, with `v.paper` and `effects: { paper }` for grain.
- `v.light` point lights: street lamps are real lights (`kind: "point"`) that throw warm pools onto the pavement at night.
- Effects on groups: `glow` for windows, lamps, the sun and fireworks, `blur` for canal reflections, and `brightness`/`saturation` to darken moving things at night.
- Blend modes `screen`, `add` and `multiply` for window light, lightning and the night shade.
- `params`: time of day, day speed, weather (fair, rain, snow) and how many townsfolk are out.
- Sound `Voice`s, including `u.scaleNote` pitches: a bell, rain hiss and patter, thunder, and a sound for each click.
- Hit testing from the same layout functions that draw the scene, so a click lands on what the frame shows.

## How it was made
The request was an open one: make an artsy animated scene that shows off brushes, sound and other features, in the style of a busy town. One agent produced the first version, and the person then reviewed it once.

### What the agent got right on its own
- Keeping the heavy painted art in pictures and letting only the folk and weather move.
- Making the town original rather than copying a reference.

### What took pushback
- Rain was too faint, and rain needed clouds that rush in and sound effects.
- A released balloon passed behind windows.
- Every person needed to be clickable, with its own reaction and sound.
- Night window light washed over an awning in a bad way, and the hover hint needed fixing.
- A hot-air balloon was added with its height kept as continuous state (each burn closes part of the gap to a soft ceiling).
