## Drawings with dapple

Before writing or changing a figure with `@ianb/dapple`, read
`node_modules/@ianb/dapple/docs/start.md` whole. Open the topic it names for
each feature. The entry module exports `init`, `update` and `draw`. Use `d`
in `draw`. To see what the figure draws, run `pnpm dapple run <entry.ts> --out out`
and inspect the snapshots in `out/transcript.md`. To replay inputs, add
`--inputs inputs.json --ticks 41` for ticks 0 through 40. For the inputs file
format or to embed a figure in HTML or React, read `node_modules/@ianb/dapple/USING.md`.
