This piece shows one street at three times of day. The street (in the style of Busy Town, the gallery's market square) is painted once for each time. At dusk and night a light field, a small shader, shades it: dim blue everywhere, a cool wash near the moon, and warm pools around each lit window, the bakery's shop window and the street lamp. The lit glass is painted last, over that shade, so the window bars stand in front of the light. The townspeople take the same light, so the baker glows warm in front of his shop window. The lamp, lanterns and the bus's lit windows go on over everything. Rain is a wash and falling streaks over the top; streaks in the lamp's beam shine warm. The townspeople still do their acts: click anyone, and some acts set off a neighbor. After dark their acts change: the baker carries a lantern to bake tomorrow's bread, the mail carrier is off duty in a scarf, the grocer packs up the fruit, the painter has gone home and leans out of her window when someone shakes her ladder, the duck dozes on the bench, and the pigeons sleep.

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

### A second round for the night
The owner found the first night flat. The bakery window held one small point of light, the glows were not cozy, the window bars sat under their own glow, the moon was a plain disk that lit nothing, the street lamp was weak, the crosswalk was a row of crude rectangles, the children on the bus were circles with dots for eyes, two pigeons' beaks crossed, and everyone kept doing their daytime jobs in the dark. A second agent took that list through about eight render rounds:
- The flat shade and screen-blended glows became the light field above, so walls, sidewalk and people are lit by the windows and lamp near them, and the lit glass is painted over the shade.
- The bakery's shop window became a lit room: shelves of loaves, baguettes in a basket, croissants, a cake under a dome and a hanging lamp, with its light thrown across the sidewalk.
- The moon became a waxing gibbous moon with gray seas, craters, a bright ray crater, an earthshine edge and a halo; the sky brightens around it, and pale rims of moonlight run along the roofs and cornices.
- The lamp got a bright core, a wide bloom, a soft beam and a pool on the sidewalk.
- The crosswalk became zebra bars that run along the road, deepen toward the viewer and slant like the sidewalk's joints, with stop lines.
- The children became four drawn children, each a different animal with its own hat, bow, tuft or glasses; at dusk and night the bus is lit inside.
- The pigeons sit back to back.

## What it uses
- `v.picture`: the whole still town is one picture per time of day (morning, dusk, night), painted once and reused; every character pose and prop is a sprite (a small picture) painted once and placed each frame with `v.place`.
- `effects: { shader }`: a WGSL function that multiplies each pixel by a light field: an ambient color, a moonlight term, and a soft elliptical glow per light (windows, the shop's spill on the sidewalk, the lamp's pool, the lanterns). The town's picture bakes it once; the moving townspeople are one group that runs it each frame, with the lamp's flicker and the goat's open window as `inputs` (numbers the shader reads). Dapple's own lighting (`v.light` in a lit group) was tried first; it lit well but redrew the brushed town every frame, about four times the cost.
- Blend modes: window and lamp glows are radial gradients placed with `screen` (which only lightens), and the lamp's core with `add`; the lamp's beam and the bus's headlamp are gradient polygons with a small `blur`.
- Brush presets (`ink`, `wash`, `pencil`, `chalk`, `bristle`) for outlines, clapboards, stone blocks, clouds, hatching on clothes and grass, and the moonlit rims on the roofs; `v.tube` for limbs and scarves.
- `effects: { paper }` for the paper grain over the town.
- `v.clip`: the children on the bus are drawn chest-up and clipped to the windows; the moon's seas and craters are clipped to its lit part.
- `v.buttons`: Morning, Dusk, Night and a Rain toggle over the drawing; each press arrives in `update` as an `html` message, and the time and rain live in the model.
- `params`: a `trigger` that resets everyone.
- `u.handled` and `v.debugBox`: each clickable has a hit box that the agent could see in the render.
- `events.json`: a scripted run that sets the still's time and weather.
