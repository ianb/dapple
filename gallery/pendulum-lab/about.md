A pendulum lab for learners of about 13 to 16. Set string length, gravity (Earth, Moon, Mars or Jupiter) and release angle, time ten swings, and see the results in a table and a period-versus-length graph.

## What it uses
- `v.control`: the length, gravity, angle and speed inputs, the "Time 10 swings" button, the theory and square-root-of-length checkboxes and the clear button are native controls placed inside the drawing.
- `v.picture` with `key` and `deps`: the backdrop for each planet, the stopwatch dial, the graph and the table rows are recorded once and redrawn only when their inputs change.
- `update` on `tick`: the swing integrates the full pendulum equation with fixed substeps, so frame N is always the same.
- `v.radialGradient`, `v.linearGradient`, `v.clip`, `v.roundRect`, `v.ellipse`, `v.curve`: the backdrops (sky, ground, rocks), stage, graph and ghost-bob trail.
- `v.textWidth`: sizes the result banner to its text.
- Pointer hit tests share the graph's geometry, so a hovered dot and its tooltip agree.

## How it was made
This was the dapple side of a head-to-head test against d3, the second round. One agent had a budget of 16 render-and-look cycles, used 5, and stopped satisfied. A scripted learner session (typed lengths, five Earth trials, two angle checks, Moon and Jupiter trials, theory curves, hover) was run headless, and the transcript logged each trial, so the periods could be checked against the formula without reading pixels.

### What the agent got right on its own
- A 30-degree release comes out about 1.7% slower than a 5-degree one, as a real pendulum does.
- A release click on the bob was computed from the layout and engaged on the first try.

### What it had to fix
- Most cycles went to layout collisions found only by looking: a banner overflowing its pill, a button over a column header, a legend inside the plot. There is no overlap check. In the agent's report it asked for a dash style key, a way to measure text without drawing it, checkbox labels and overlap warnings.

## Terms
- **Small-angle approximation**: for small swings the period is T = 2π√(L/g), independent of angle. The simulation uses the full equation instead, so larger angles run slightly slower.
- **Period**: the time for one full swing and return.
