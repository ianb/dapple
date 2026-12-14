---
name: dapple
description: Use when writing, changing, debugging, previewing or embedding a drawing made with @ianb/dapple, including an illustration, map, simulation or interactive figure.
---

# Drawing with dapple

Read `node_modules/@ianb/dapple/docs/start.md` whole first. Open the topic
it names for each feature. The entry module exports `init`, `update` and
`draw`. Use `d` in `draw`.

Run `pnpm dapple run <entry.ts> --out out` and inspect the snapshots in
`out/transcript.md`. Add `--inputs inputs.json --ticks 41` to replay inputs
over ticks 0 through 40. For the inputs file format or to embed the figure
in HTML or React, read `node_modules/@ianb/dapple/USING.md`.

If the package lives elsewhere, run `dapple agent-setup` for the installed
paths. In a checkout, read `docs/start.md` and `USING.md` at its root and
run `pnpm cli` there.
