Chapter one of Lovecraft's story as a reading page. The further you read, the more the desk behind the paper changes: the lamp gutters, damp spreads, and at the end something opens an eye.

## How it was made
The request was for a Cthulhu reading experience that feels like the material itself, with an HTML page and dapple figures, driven by vibe: growing insanity and the reading medium breaking down. A standalone page was built, then revised from reading notes in the chat.

### What the agent got right on its own
- Driving everything from one progress value.
- The voice, which the reader liked from the first pass, and some text movement on the last page.

### What took pushback
- The stains looked like ovals, the paper edges looked computer-made, and the tentacles' pauses read as a loading glitch, so they were redesigned to move slowly and never stop.
- Audio was added after the first pass, and stereo placement was asked for; speech started before the lamp was lit and was fixed.

## What it uses
The page is ordinary HTML with dapple canvases mounted in it.
- `attachFigure` mounts three dapple figures in canvases: the desk behind the pages, the same desk again in front of them late in the story, and a clay bas-relief tablet.
- The page passes reading progress to the figures as `progress` and pointer coordinates to the main figure as `px` and `py`. The tentacles slow while you move and bend toward where you rest.
- The tablet receives pointer messages directly. Its raking light follows the pointer, and its feelers stop moving while you hover over it.
- `effects: { wash }` and `d.radialGradient`: stains and damp patches look like soaked paper.
- Stains are rendered once by `stains/figure.ts` to six transparent PNGs (one per variant setting); the page prints them over the text with CSS `mix-blend-mode`, more the further in you are.
- Seeded `hash` and `noise1` give motion that is repeatable.
- Sound (`sound.ts`, Web Audio): oscillators, filtered noise and a convolver (a room reverb) make a drone, sea, heartbeat and chant. One-shot sounds (scuttling, knocks, drips, breathing) are placed with a `PannerNode` using `panningModel = "HRTF"` so they seem to come from a point around the listener's head.
- `speechSynthesis` (the browser's speech engine): a slow, low-pitched voice reads back lines you have already read, out of order, and at the end lines you have not.

## Terms
- **HRTF**: head-related transfer function, a model of how ears and head filter sound by direction, used for 3D audio on headphones.
- **Convolver**: an audio node that applies a recorded or generated room response.
