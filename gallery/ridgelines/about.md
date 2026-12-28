Six mountain ridges, each one brushed ink line with mist beneath it, a red sun and three birds. Distance is shown only by tone and line weight. Moving the pointer across slides the near ridges past the far ones.

## How it was made
The request, on 27 December 2026, was open: "try something creative and exciting with dapple, something that contains both elegance, minimalism, and depth", in more than one direction if time allowed. An agent made five figures in one sitting while the owner was away; this is one of them. Nobody but the agent had seen it when this was written, so nothing here took pushback.

### What the agent got right on its own
- One line and one fading fill per ridge, with the same recipe for all six and only "how near" changing.
- Keeping each ridge in a symbol once a run warned that the same 565 points were rebuilt on every tick of the slide.

### What is weaker
- It is the most conventional of the five: a pleasant poster more than a surprise.
- The brush's wobble moves the line off the edge of its fill, so the wobble is kept small.
- A second agent, shown only stills, said the lines were uniform, the near hills looked hollow where they faded to paper, and one view left a bare corner. The pressure now swings wider, the mist keeps some tone at its foot, and the near ridges were lowered to cover the bottom edge. It still called the piece generic, which is fair.
- The owner saw it on 27 December 2026 and said: "Ridge lines is really quite lovely. I'd love to see that enriched. Not necessarily complexified visually, but maybe ways to navigate the space of different shapes, tones, kinds of variation". A range became five numbers (hills, sharpness, height, mist, hour), and a press now shows it among eight neighbors, each one named step away. The picture itself is no busier.

## What it uses
- `brush: "ink"` with a `gesture` of pressure keyframes and a `seed`.
- `d.linearGradient` with an `oklch()` color that fades to clear, over a paper-colored fill that hides the ridges behind.
- `d.paper`, `effects: { paper }` on the sun, `noise1` for the ridge shapes, `d.symbol` with `deps`, `time: "request"` with `wake` so it ticks only while sliding.
- `mix` and `oklch` from `@ianb/dapple/color` for the light at each hour; `d.clip` and a scaled group for each of the nine tiles; named groups as press targets.

## Terms
- **Parallax**: near things appear to move farther than distant ones when the viewer moves sideways.
- **Gesture**: how the hand moves along a brushed mark: its pressure, wobble and seed.
- **Symbol**: a drawing recorded once and placed any number of times.
