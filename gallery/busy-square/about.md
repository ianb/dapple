Five crowded scenes of one day in a small town, seen from a high window. The same invented characters turn up in each scene, and you find them by clicking.

## How it was made
The request was a find-the-people picture-book scene from above, with characters acting out small stories. An agent first drew one small scene for review, then extended it over several rounds: more physical layout, more stories, a harbor, a park, a cutaway apartment building at night, a house with one resident you can poke at, and a telescope on the roof that opens a scrolling sky with moving things in it.

### What the agent got right on its own
- Choosing keyframe tracks instead of a simulation, which keeps every scene deterministic and cheap.
- Giving the characters linked stories that run across scenes (a delivery, a lost key, a runaway dog).
- Keeping all still art in symbols under one wash.

### What took pushback
- The first scene read as too round and computer-made; it needed more painterly texture, more background and a larger size.
- Placement errors found by looking: a juggler standing behind a pole, stall sellers hidden behind their counters, and juggling that needed to look like a cascade.
- The first house scene was not appealing: the resident needed hair, moods and a stronger sense of place, and several lighting and animation details were redone.

## What it uses
- `d.symbol`: the buildings, stalls, fountain and each character pose are recorded once and placed every frame, so only the moving characters are redrawn.
- Brush presets (`ink`, `wash`, `bristle`) with `gesture` (wobble, pressure, seed): outlines and tinted washes that look hand-drawn but repeat exactly.
- `effects: { wash, paper }` on a group: a watercolor wash (pigment pooling at edges, granulation) and paper grain over the still town.
- Keyframe tracks (`track-tea.ts`): each character's position is a pure function of the frame, looping every 2,400 frames, so scenes need no simulation and replay identically.
- `@ianb/dapple/creature` (`blink`, `breath`) for the idle motion of the main characters, plus `@ianb/dapple/motion`, `/random`, `/geometry` and `/color`.
- OKLCH colors (a color model where equal steps look equally different) for every palette.
- `accepts.keys` lists the arrow keys and digits 1–5. Left and right step through scenes, and the digits select a scene directly. In the telescope view all four arrows pan.
- Sound `Voice`s: a `pop` sample for page turns and a kalimba `note` sequence, pitched with `u.scaleNote`, when you find someone.
- `overlay` text for speech bubbles and the find list.

## Terms
- **OKLCH**: a color space with lightness, chroma and hue channels, used so palettes stay even.
- **Keyframe track**: a list of (frame, x, y) points a character is interpolated through.
