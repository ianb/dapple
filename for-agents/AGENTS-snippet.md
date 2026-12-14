## Drawings with dapple

This project's drawings are made with `@ianb/dapple`; each one is a figure.
Before writing or changing a figure, or answering a question about how to
draw something, read `node_modules/@ianb/dapple/docs/start.md` whole. Its
index names a topic file for each feature (shapes, text, input, symbols,
regions, sound and the rest): open the topic before using the feature,
rather than guessing from SVG, Canvas or p5 or searching this project. To
create or refresh `dapple.json`, run `pnpm dapple manifest <figure-dir>`
after editing `figure.ts`. Its `accepts` export declares which inputs the
figure can receive. To see what a figure draws, run
`pnpm dapple run <figure-dir> --out out` and
read `out/transcript.md`, which shows the snapshots; `pnpm dapple --help`
lists the other commands. To put a figure in a page or a React app, read
`node_modules/@ianb/dapple/USING.md`.
