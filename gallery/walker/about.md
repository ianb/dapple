A side-view pixel-art man walks across a desert sunset while the eight frames of his walk cycle sit below him.

## How it was made

This came from a short chat test of how well an agent could do pixel art by hand. The agent was asked to draw a person walking from the side with hand-drawn pixel frames. It typed each frame as a grid of letters, one letter per palette color: a 16 by 33 pixel sprite, 8 frames (contact, down, passing and up for each leg). The head is one shared grid that moves up or down a row with the step. The near arm and leg are lighter than the far ones so the figure reads as having depth.

### What the agent got right on its own

- The first render already read as a walk cycle.
- It worked out each pose (which foot is planted, which way each arm swings) before typing pixels. The hardest frames were the passing ones, where one leg crosses behind the other.

### What it fixed after looking at renders

- A nose that stuck out like a beak (one pixel removed).
- Faint seams between enlarged pixels when the page shrank the canvas (the squares now overlap slightly).

This piece took one round in the chat.

## What it uses

- `v.rect` and `v.place`: each art pixel is a 4-screen-pixel square, drawn from a typed grid.
- `v.picture` (a drawing recorded once and placed each frame): the walker (one picture per frame and scale) and the whole backdrop are kept pictures, so a frame only places them.
- `v.background`, plus a loop driven by the `tick` message's frame number, so it runs on its own.
- No brushes, effects or sound.
