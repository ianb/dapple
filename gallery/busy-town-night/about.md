A picture-book street where twenty townspeople and objects can be clicked. Each does a short act, and some acts set off a neighbor.

## What it uses
- `v.cache`: the whole still town (sky, five buildings, signs, road) is painted once and reused.
- `v.picture`: every character pose and prop is a sprite (a small picture) painted once and placed each frame with `v.place`; a frame costs about 2 to 3 ms.
- Brush presets (`ink`, `wash`, `pencil`, `chalk`, `bristle`) for outlines, clapboards, stone blocks, hatching on clothes and grass; `v.tube` for limbs.
- `effects: { paper }` for the paper grain over the town.
- Blend modes: a full-canvas `multiply` rectangle makes dusk and night, and lamp and window glows are placed with `screen` so they light through it.
- `params`: a `select` for time of day, a `boolean` for rain and a `trigger` that resets everyone.
- `u.handled` and `v.debugBox`: each clickable has a hit box that the agent could see in the render.
- `events.json`: a scripted run that clicks every thing, used to check that each click lands on the right object.

## How it was made
One agent was given an open brief for a busy picture-book street, in a round where a second agent drew its own version. It worked through 12 render-and-look cycles and kept notes after each.

### What the agent got right on its own
- Sprites plus one cache, so the street stayed cheap with 20 acts running.
- Chain reactions through a queue of cues (the window's drips set off the cat; the clock wakes the owl; the bus coming back makes the duck scold it).
- Context-dependent lines, such as an owl that is awake at night.

### What needed fixing across cycles
- A hit box 24 px off the street lamp, found only because its click was reported unhandled.
- Juggled apples floating above the grocer's hands, a goat whose horns were clipped by the window, and rain that was invisible because it was drawn before the night shade.
- Faint brush texture at full size, so alphas were raised until the marks showed.
