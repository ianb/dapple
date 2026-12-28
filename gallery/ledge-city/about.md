A rock with no top or bottom, crowded with round shelves. Each shelf has a dark underside, drips hanging from its rim and sometimes a cluster of thin spires. Pressing the top or bottom of the page, or the up and down arrows, climbs or goes down, and the page turns.

## How it was made
The owner, on 27 December 2026: "Some of Worlds Next Door is kind of cute. But it is definitely not that Secret City aesthetic. Here is a not great example of his... it is not the whimsy of your drawings, which is much more modern." An agent made this in the same sitting. Nobody but the agent had seen it when this was written. The owner attached a blurred frame from the program: stacked ledges with heavy shadow under them, drips, tall thin shapes above, in dark marker and grey on orange-yellow paper. This figure was made from that frame and from what the agent knows of Mark Kistler's *Secret City* lessons. It copies no drawing of his.

### What it takes from the frame
- Ledges and more ledges, overlapping, the nearer over the farther.
- The weight under each ledge: a grey shadow, a darker one inside it, and black drips.
- One paper color, one lighter tone for lit tops, one rock tone, a blue-grey for shade, and black line.

### What is weaker
- It is cleaner than the original: the line is even, and the shading is flat shapes where his was scribbled marker.
- The spires are all one kind. His cities had stairs, doors, pipes and creatures.
- The far-off rocks are only pale wedges.

## What it uses
- Flat fills with `brush: "ink"` outlines on a seeded `gesture`; translucent fills for shade.
- `hash` and `noise1` from `@ianb/dapple/random` for where every shelf is, so the city is the same however far you travel and is never stored.
- `d.clip` round each page, `d.symbol` with `deps` and a fixed size, two pages sliding during a turn; `keys`; `time: "request"` with `wake`.

## Terms
- **Overlapping**: drawing a nearer thing over a farther one, which is what says it is nearer.
- **Foreshortening**: drawing a circle seen at a slant as a flattened one, so that it lies flat.
