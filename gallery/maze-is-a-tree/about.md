A maze with one way between any two rooms has no loops, so its passages are the branches of a tree, and any room can be the root. Pointing at a room colors every passage by its distance from there. Pressing lets the maze go from its grid and hang from that room on rings; nothing is cut or added.

## How it was made
The owner saw the first five figures on 27 December 2026 and replied with directions: "One thing I think about is like Marble Madness, or the old POV raytracer and 2000s ray tracing, and kind of that aesthetic, and what could be done in terms of movement or music alongside it. I like searches too, not necessarily a search for something that exists... What other ways are there to think about a maze?" An agent made this in the same sitting, while the owner was away. Nobody but the agent had seen it when this was written.

### What the agent got right on its own
- Keeping each room's place in the model and easing it toward where it should be, so the grid, the tree and a tree hung from another room are all one motion.
- Drawing a branch round its parent's ring and then straight out, bent in gradually as the rooms leave the grid. Straight branches crossed each other.
- Giving each room a share of the circle by its count of dead ends, so the twigs are evenly spread.

### What is weaker
- Some branches still pass close where a room sits at the middle of a wide share.
- It answers "a maze is a tree" and no more of the owner's question; other answers (a maze as one folded line, as its walls, as a landscape of distances) were thought of and not made.

## What it uses
- `d.polyline` and `d.path` only, with `oklch()` colors by distance; `effects: { glow }` on the root.
- `seed: true` and `u.random` to dig the maze in `init`; `time: "request"` with `wake`, so it ticks only while rooms are moving.
- `pointer: ["hover", "down"]`, with the room found by distance, not by named targets.

## Terms
- **Perfect maze**: a maze with exactly one way between any two rooms.
- **Tree**: a set of points joined so that there is one way between any two; the root is the one it is drawn from.
- **Dead end**: a room with one door; in the tree, a leaf.
