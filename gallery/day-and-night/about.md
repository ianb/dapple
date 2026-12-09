This piece shows one drawing at different times of day. The street (in the style of Busy Town, the gallery's market square) is drawn once; dusk and night are a colored shade multiplied over it, and the lamps, windows and night sky are added with a screen blend so they glow through the shade. Rain is a wash and falling streaks over the top. The townspeople still do their acts: click anyone, and some acts set off a neighbor.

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

## What it uses
- `v.cache`: the whole still town (sky, five buildings, signs, road) is painted once and reused.
- `v.picture`: every character pose and prop is a sprite (a small picture) painted once and placed each frame with `v.place`; a frame costs about 2 to 3 ms.
- Brush presets (`ink`, `wash`, `pencil`, `chalk`, `bristle`) for outlines, clapboards, stone blocks, hatching on clothes and grass; `v.tube` for limbs.
- `effects: { paper }` for the paper grain over the town.
- Blend modes: a full-canvas `multiply` rectangle makes dusk and night, and lamp and window glows are placed with `screen` so they light through it.
- `v.buttons`: Morning, Dusk, Night and a Rain toggle over the drawing; each press arrives in `update` as an `html` message, and the time and rain live in the model.
- `params`: a `trigger` that resets everyone.
- `u.handled` and `v.debugBox`: each clickable has a hit box that the agent could see in the render.
- `events.json`: a scripted run that clicks every thing, used to check that each click lands on the right object.
