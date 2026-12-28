A maze with no edge, and a dot walking it with its right hand on the wall. It is not looking for anything. Pressing a room leaves a red mark, and the dot goes to it by the only way there is, which can lead far off the page before it comes back. A dead end sounds a quiet note; a found mark sounds three.

## How it was made
The owner saw the first five figures on 27 December 2026 and replied with directions: "One thing I think about is like Marble Madness, or the old POV raytracer and 2000s ray tracing, and kind of that aesthetic, and what could be done in terms of movement or music alongside it. I like searches too, not necessarily a search for something that exists... What other ways are there to think about a maze?" An agent made this in the same sitting, while the owner was away. Nobody but the agent had seen it when this was written.

### What the agent got right on its own
- A maze that is never stored: each room opens north or east by a hash of its place, which is enough to make one way between any two rooms, however far the walk goes.
- Finding the way to a mark by following both rooms' open walls until the two trails meet.
- Fading the rooms into the paper at the edge.

### What is weaker
- Every passage in this kind of maze leads north or east in the end, so it has a grain: long corridors run those ways.
- The only way to a mark a few rooms off is often thousands of rooms long (in a test of 300 marks: 59 rooms at the middle, 1,371 for one in ten). The walker hurries by how far it has to go, so a search takes about ten seconds at most; a long one is a blur off the page and back.
- With its hand on the wall the walker goes round the same few rooms for a long time before it gets anywhere new.

- The owner found the first version "a little jarring having the maze move around and the dots stay in place... It feels a little swimmy". The maze now holds still, the dot walks across it, and the page turns when the dot comes within a few rooms of an edge.

## What it uses
- `hash` from `@ianb/dapple/random` for the maze; `d.symbol` with `deps` and a fixed size for blocks of walls, placed with `d.use` as the page scrolls.
- `sound(model)` with `kalimba` notes from `u.scaleNote`; `u.handled` and `summary` for the count of marks found.
- `d.radialGradient` for the soft edge.

## Terms
- **Hash**: a fixed scramble of numbers: the same place always gives the same answer, with no pattern from one place to the next.
- **Wall following**: walking a maze with one hand kept on the wall.
