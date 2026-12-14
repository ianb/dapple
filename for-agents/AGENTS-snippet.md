## Drawings with dapple

Before writing or changing a figure with `@ianb/dapple`, read
`node_modules/@ianb/dapple/docs/start.md` whole. Open the topic it names for
each feature. Give each figure a directory. Write `figure.ts` with
`init`, `update` and `draw`. Use `d` in `draw`. Declare `inputs`. Omission means
no inputs. Run `pnpm dapple manifest <figure-dir>` to refresh `dapple.json`, then
`pnpm dapple run <figure-dir> --out out`. Inspect the snapshots in
`out/transcript.md`. Add `--inputs inputs.json` for a sequence, `--ticks 41`
only for timed figures (ticks 0 through 40), or `--moment name` to replay a
manifest moment. For the inputs file format or to embed a figure in HTML or React, read `node_modules/@ianb/dapple/USING.md`.
