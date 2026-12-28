Four short poems that write themselves in ink, one pen stroke after another, hold for a few seconds and dry away. Each poem is about one of the other four figures made in the same sitting.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback. It was also a test of two things dapple gained that week: stroke fonts and `pathPoints`.

### What the agent got right on its own
- Writing at one pen speed along the real strokes, with a short pause for each lift and a longer one for each new line, which is what makes it read as a hand.
- Recording each finished line as a symbol, so only the line under the pen is redrawn.

### What is weaker
- The poems are the agent's own and nobody has edited them.
- While a page is held, the model still counts ticks, so a run warns of idle redraws.
- A second agent, shown only stills, said the even line read as a font, not ink. The pen now presses and lifts along each stroke, and the ink brush thins more with low pressure.
- The owner asked on 27 December 2026: "I'm curious if you can make it look like handwriting, and not a handwriting font. So if there is 'oo' the two o's shouldn't match each other". Each line is now set a letter at a time. Every letter gets its own size, lean and height above the line, the gaps are uneven, and a smooth wander bends each stroke by where on the page it falls, so the same letter is never the same shape twice.

## What it uses
- `strokeText` with the `emsAllure` font from `@ianb/dapple/lettering`, which gives each letter as open lines.
- `pathPoints` from `@ianb/dapple/geometry` to turn those lines into points, so a stroke can be drawn part of the way and each letter can be bent.
- `hash` and `noise1` from `@ianb/dapple/random` for the differences between letters.
- `d.polyline` with `brush: "ink"` and a seeded `gesture`; `d.symbol` with `deps`; a group's `opacity` for the drying.

## Terms
- **Stroke font**: a font whose letters are the lines a pen would draw, not filled outlines.
- **Pen lift**: the move between the end of one stroke and the start of the next, when nothing is drawn.
