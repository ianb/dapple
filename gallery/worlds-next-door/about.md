An endless maze in which every room is a little floating world drawn in marker, joined to its neighbors by tubes. Pressing a tube, or an arrow key, travels down it and the page turns to the next world. Each world has a name.

## How it was made
The owner, on 27 December 2026, about a maze figure made the same day: "I do like the idea of like traveling. Oh, I know what I was thinking of now. Maybe this is like a new take on the maze one, kind of. But there was this guy who taught drawing in the 80s on a PBS show. He was like command or something or another. And he would make all these kinds of fantastical often space worlds and stuff. And it had its and it had specific aesthetic, and it'd be cool to see something that drew from that specifically." The agent took this to be Mark Kistler, who taught as "Commander Mark" on *The Secret City* (public television, 1980s). That reading is the agent's, not confirmed by the owner. Nobody but the agent had seen the figure when this was written.

### What it takes from those lessons
- The manner, not any drawing: nothing here copies a picture of his. The worlds, names and layout are generated.
- The lessons built everything from a few ideas, which are the rules of this figure: circles seen from above are flattened; nearer things overlap farther ones; far things are smaller and higher on the page; one side of everything is shaded; everything throws a shadow the same way; contour lines round a form say it is round.
- Black marker line on plain paper, with a few bright felt-tip colors.

### What the agent got right on its own
- Making the maze the map: each world opens north or east by a hash of its place, so the tubes on a page are that room's doors, and the worlds go on for ever without being stored.
- Drawing a tube as a fat black line with a slightly thinner paper-colored line on top, which gives an outlined pipe that can bend any way.
- Turning the page (the owner found a moving maze under a fixed dot "swimmy").

### What is weaker
- The agent has not seen the lessons; it worked from what it knows of them. Someone who watched them may find it only loosely like.
- There is nothing living in the worlds yet, and nothing to do but travel.
- A tube to the north starts behind the island and reads less clearly than the others.
- The owner saw it the same day: "Some of Worlds Next Door is kind of cute. But it's definitely not that Secret City aesthetic... it's not the whimsy of your drawings, which is much more modern." A second figure, Ledge city, was made from a frame of the program the owner sent.

## What it uses
- `brush: "ink"` with a seeded `gesture` for every outline, over flat fills; translucent fills for the shading and shadows.
- `curvePoints` from `@ianb/dapple/geometry` for the tubes and their rings; `hash` and `rng` from `@ianb/dapple/random` for the maze and each world.
- `strokeText` with `emsTech` for the hand-lettered names.
- `d.symbol` with `deps` and a fixed size for each page, two of them sliding during a turn; named groups with `hitPad` as press targets; `keys`; `time: "request"` with `wake`; two recorded samples for a trip and a bump.

## Terms
- **Foreshortening**: drawing a circle seen at a slant as a flattened one, so that it looks like it lies flat.
- **Contour lines**: lines drawn round a form that show which way its surface curves.
- **Hash**: a fixed scramble of numbers: the same place always gives the same answer.
