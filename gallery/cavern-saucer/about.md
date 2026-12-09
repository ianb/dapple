A one-button cave flyer. Hold the mouse, a finger or Space to rise, let go to sink, skim the rock to slide, and scoop glowing plants to repair the hull.

## What it uses
- Terrain as pure functions of (seed, world x) in `terrain-tea.ts`: the painting and the collision test read the same ceiling and floor lines, so what you see is what you hit. It uses `hash` and `noise1` from `@ianb/dapple/random`.
- `v.picture`: the rock is painted in 160 px chunks, each a kept picture placed with a scroll offset. Only the saucer, its light and the sparks are drawn fresh.
- Brush presets (`gouache`, `ink`) on `v.curve` strokes for rock and engraved plants; plant labels use `text` with a halo.
- `effects: { glow }` and `v.glow` for the plants, lanterns, sparks and the saucer's beam; `overlay` blending places light pools on the rock.
- `v.noise` for flicker.
- Sound `Voice`s of several kinds: `noise` (ambience, scrape, crash), `sample` (thud, metal), `tone`, `pluck` and `note` (a bell). Each plant type has its own scoop sound, and the lift tune is generated from a few opening motifs.
- `params` (`seed`, `sound`) and `keys` (Space, Up, W to rise; M to mute).
- `core-tea.ts` holds the rules of a run (flight, damage, scooping), shared by the sketch and an autopilot that flew each version headlessly during development.

## How it was made
The request was a one-button game in the style of Flappy Bird with a random underground cavern, a classic saucer ship, and the project's painted art styles. An agent built a first version and then revised it in five more rounds, each driven by notes from playing it.

### What the agent got right on its own
- Making the terrain deterministic and sharing flight physics with the autopilot, so each round could be checked headlessly by flying it.
- Folding spikes into the ceiling and floor lines so collision and painting stayed in agreement.

### What took pushback
- Feel: a faster climb than fall, grazing the rock as a slide, and one hull meter with damage by severity instead of lives.
- Variety: wider openings, split caves and varied back walls.
- Balance: fungus was too plentiful, ceiling plants could not be picked, and the scoop target was too big; plants now differ in reach and sound.
- Audio: the first hum was too deep, and the lift song needed to be tonal and less repetitive.
- Mushrooms on sloped rock had flat bases that floated or sank; each stem now finds the ground under its own foot.
