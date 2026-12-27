// cli trace: a picture read into a palette, outlines, center lines and pieces, from drawn images.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { Canvas } from "@napi-rs/canvas";
import type { SKRSContext2D } from "@napi-rs/canvas";
import { TraceError } from "../../../src/headless/errors.js";
import { summary, trace } from "../../../src/headless/trace/trace.js";
import type { TraceOptions, TraceResult } from "../../../src/headless/trace/trace.js";

type Draw = (ctx: SKRSContext2D) => void;
type Command = readonly [string, ...number[]];
interface Data {
  SIZE: { width: number; height: number };
  PALETTE: { color: string; share: number; background: boolean }[];
  SHAPES: { color: number; path: Command[]; box: { x: number; y: number; w: number; h: number }; area: number }[];
  LINES?: { path: Command[]; width: number; closed: boolean }[];
  DOTS?: { x: number; y: number; r: number }[];
  PIECES?: { file: string; box: { x: number; y: number; w: number; h: number }; area: number }[];
}

/** Draw a picture, trace it, and import what it wrote. `paper` undefined leaves the canvas clear. */
async function traced(...args: [picture: { size: [number, number]; paper?: string; draw: Draw }, options?: Omit<TraceOptions, "image">]): Promise<{ result: TraceResult; data: Data; dir: string }> {
  const [{ size, paper, draw }, options] = args;
  const canvas = new Canvas(size[0], size[1]), ctx = canvas.getContext("2d");
  if (paper !== undefined) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size[0], size[1]);
  }
  draw(ctx);
  const dir = mkdtempSync(join(tmpdir(), "dapple-trace-"));
  writeFileSync(join(dir, "picture.png"), canvas.encodeSync("png"));
  const result = await trace({ image: join(dir, "picture.png"), ...options });
  // eslint-disable-next-line no-restricted-syntax -- parse boundary: the module the command wrote
  const data = (await import(pathToFileURL(join(result.out, "trace-data.ts")).href)) as Data;
  return { result, data, dir };
}

const disc = (...args: [ctx: SKRSContext2D, at: { x: number; y: number; r: number; fill: string }]): void => {
  const [ctx, { x, y, r, fill }] = args;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};
const starts = (path: readonly Command[]): number => path.filter((c) => c[0] === "M").length;
const hex = (color: string): number[] => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
const near = (...args: [a: string, b: string]): boolean => hex(args[0]).every((v, i) => Math.abs(v - (hex(args[1])[i] ?? 0)) <= 6);

test("the palette is the picture's flat colors, not the blends at their edges; the border's color is the background", async () => {
  const { result, data } = await traced({ size: [240, 160], paper: "#f4efe2", draw: (ctx) => {
    disc(ctx, { x: 70, y: 80, r: 50, fill: "#b0563a" });
    disc(ctx, { x: 170, y: 80, r: 40, fill: "#1d2a44" });
  } });
  assert.equal(data.PALETTE.length, 3, result.palette.map((p) => p.hex).join(" "));
  assert.ok(near(data.PALETTE[0]?.color ?? "", "#f4efe2") && data.PALETTE[0]?.background === true);
  assert.ok(near(data.PALETTE[1]?.color ?? "", "#b0563a") && near(data.PALETTE[2]?.color ?? "", "#1d2a44"));
  assert.ok(Math.abs((data.PALETTE[1]?.share ?? 0) - (Math.PI * 2500) / 38_400) < 0.01);
  assert.deepEqual(data.SIZE, { width: 240, height: 160 });
  // Three shapes: the paper, then the two discs, and the redraw puts nearly every pixel back.
  assert.equal(data.SHAPES.length, 3);
  assert.ok(result.agreement > 0.99, String(result.agreement));
  assert.deepEqual(readdirSync(result.out).toSorted(), ["check.png", "trace-data.ts"]);
});

test("shapes stack: a hole another shape fills is left out, a hole onto clear pixels is kept, and larger shapes come first", async () => {
  const ring: Draw = (ctx) => {
    ctx.strokeStyle = "#1d2a44";
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(100, 100, 60, 0, Math.PI * 2);
    ctx.stroke();
  };
  const onPaper = await traced({ size: [200, 200], paper: "#ffffff", draw: ring });
  // The paper inside the ring is its own shape, drawn on the ring, so the ring is one loop.
  assert.equal(onPaper.data.SHAPES.length, 3);
  assert.deepEqual(onPaper.data.SHAPES.map((s) => starts(s.path)), [1, 1, 1]);
  assert.deepEqual(onPaper.data.SHAPES.map((s) => s.color), [0, 1, 0]);
  const clear = await traced({ size: [200, 200], draw: ring });
  assert.equal(clear.data.SHAPES.length, 1);
  assert.equal(starts(clear.data.SHAPES[0]?.path ?? []), 2, "the hole stays: nothing is drawn in it");
  assert.equal(clear.data.PALETTE[0]?.background, false);
});

test("--colors fixes how many colors; a gradient gets the note about flat colors", async () => {
  const picture: { size: [number, number]; draw: Draw } = { size: [200, 100], draw: (ctx: SKRSContext2D): void => {
    const g = ctx.createLinearGradient(0, 0, 200, 0);
    g.addColorStop(0, "#102040");
    g.addColorStop(1, "#f0e0a0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 200, 100);
  } };
  const four = await traced(picture, { colors: 4 });
  assert.equal(four.data.PALETTE.length, 4);
  assert.ok(Math.abs(four.data.PALETTE.reduce((a, p) => a + p.share, 0) - 1) < 0.01);
  const auto = await traced(picture);
  assert.ok(auto.data.PALETTE.length > 4 && auto.data.PALETTE.length <= 12);
});

test("--lines: a stroke is one center line of its width, a crossing is two lines that run straight through, and a spot is a dot", async () => {
  const { result, data } = await traced({ size: [300, 200], paper: "#ffffff", draw: (ctx) => {
    ctx.strokeStyle = "#111111";
    ctx.lineCap = "round";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(30, 40);
    ctx.bezierCurveTo(80, 0, 120, 90, 180, 40);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(60, 150);
    ctx.lineTo(160, 150);
    ctx.moveTo(110, 100);
    ctx.lineTo(110, 195);
    ctx.stroke();
    disc(ctx, { x: 250, y: 100, r: 4, fill: "#111111" });
  } }, { lines: "dark" });
  const lines = data.LINES ?? [];
  assert.equal(lines.length, 3, JSON.stringify(lines.map((l) => l.path[0])));
  for (const l of lines) assert.ok(Math.abs(l.width - 6) < 1.2 && !l.closed, String(l.width));
  const xy = (c: Command | undefined): number[] => (c ?? []).slice(-2).map(Number);
  const ends = lines.map((l) => [xy(l.path[0]), xy(l.path.at(-1))]);
  const spans = ends.map(([a, b]) => [Math.abs((a?.[0] ?? 0) - (b?.[0] ?? 0)), Math.abs((a?.[1] ?? 0) - (b?.[1] ?? 0))]);
  // The curve spans 150 across; the cross is one line 100 across and one 95 down, each a few pixels short at its round ends.
  assert.ok(spans.some(([dx, dy]) => (dx ?? 0) > 140 && (dy ?? 0) < 12), JSON.stringify(spans));
  assert.ok(spans.some(([dx, dy]) => (dx ?? 0) > 88 && (dx ?? 0) < 104 && (dy ?? 0) < 4), JSON.stringify(spans));
  assert.ok(spans.some(([dx, dy]) => (dy ?? 0) > 84 && (dy ?? 0) < 99 && (dx ?? 0) < 4), JSON.stringify(spans));
  assert.equal(data.DOTS?.length, 1);
  assert.ok(Math.abs((data.DOTS?.[0]?.x ?? 0) - 250) < 1.5 && Math.abs((data.DOTS?.[0]?.r ?? 0) - 4) < 1.5, JSON.stringify(data.DOTS));
  assert.ok(readdirSync(result.out).includes("check-lines.png"));
  assert.match(summary(result).join("\n"), /lines: 3, dots: 1/u);
});

test("--lines: a closed loop is one closed line", async () => {
  const { data } = await traced({ size: [200, 200], paper: "#ffffff", draw: (ctx) => {
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(100, 100, 60, 0, Math.PI * 2);
    ctx.stroke();
  } }, { lines: "all" });
  assert.equal(data.LINES?.length, 1);
  assert.equal(data.LINES?.[0]?.closed, true);
  assert.equal(data.LINES?.[0]?.path.at(-1)?.[0], "Z");
});

test("--pieces: marks within the gap are one piece, pieces come in reading order, and each is cut out with clear paper", async () => {
  const sheet: { size: [number, number]; paper: string; draw: Draw } = { size: [300, 200], paper: "#ffffff", draw: (ctx: SKRSContext2D): void => {
    disc(ctx, { x: 220, y: 50, r: 25, fill: "#2f6f4f" });
    disc(ctx, { x: 60, y: 50, r: 25, fill: "#b0563a" });
    disc(ctx, { x: 96, y: 50, r: 4, fill: "#b0563a" });
    disc(ctx, { x: 150, y: 150, r: 30, fill: "#1d2a44" });
  } };
  const { result, data } = await traced(sheet, { pieces: true });
  const pieces = data.PIECES ?? [];
  assert.deepEqual(pieces.map((p) => p.file), ["piece-1.png", "piece-2.png", "piece-3.png"]);
  // The small disc is 7 px from the red one: the same piece, so that box reaches to x = 100.
  assert.deepEqual(pieces.map((p) => Math.round(p.box.x / 10) * 10), [40, 200, 120]);
  assert.ok(Math.abs((pieces[0]?.box.w ?? 0) - 65) <= 2, String(pieces[0]?.box.w));
  const apart = await traced(sheet, { pieces: true, gap: 2 });
  assert.equal(apart.data.PIECES?.length, 4);
  assert.ok(readFileSync(join(result.out, "piece-1.png")).length > 100 && readdirSync(result.out).includes("check-pieces.png"));
});

test("a large picture is traced smaller and its coordinates come back in source pixels", async () => {
  const { result, data } = await traced({ size: [3200, 800], paper: "#ffffff", draw: (ctx) => disc(ctx, { x: 2400, y: 400, r: 300, fill: "#b0563a" }) });
  assert.equal(result.scale, 2);
  assert.deepEqual(data.SIZE, { width: 3200, height: 800 });
  const box = data.SHAPES[1]?.box ?? { x: 0, y: 0, w: 0, h: 0 };
  assert.ok(Math.abs(box.x - 2100) <= 4 && Math.abs(box.w - 600) <= 6, JSON.stringify(box));
  assert.match(summary(result)[0] ?? "", /traced at 1\/2\.00 size/u);
});

test("what it cannot use is refused: a missing image, a clear image, options out of range", async () => {
  await assert.rejects(trace({ image: "/nonexistent/picture.png" }), TraceError);
  await assert.rejects(traced({ size: [20, 20], draw: () => {} }), /no opaque pixels/u);
  await assert.rejects(traced({ size: [20, 20], paper: "#fff", draw: () => {} }, { colors: 0 }), /--colors must be a whole number from 1 to 32/u);
  await assert.rejects(traced({ size: [20, 20], paper: "#fff", draw: () => {} }, { gap: -1 }), /--gap must be zero or more/u);
});

test("--fit: a wavy blob takes fewer path segments at 3 px than at 0.3, and both still cover it", async () => {
  const blob = { size: [300, 300] as const, paper: "#ffffff", draw: (ctx: SKRSContext2D): void => {
    ctx.fillStyle = "#2f6f4f";
    ctx.beginPath();
    for (let k = 0; k <= 360; k += 2) {
      const a = (k * Math.PI) / 180, r = 100 + 6 * Math.sin(a * 14);
      ctx.lineTo(150 + Math.cos(a) * r, 150 + Math.sin(a) * r);
    }
    ctx.fill();
  } };
  const exact = await traced({ ...blob, size: [300, 300] }, { fit: 0.3 }), loose = await traced({ ...blob, size: [300, 300] }, { fit: 3 });
  assert.ok(loose.result.segments * 1.5 < exact.result.segments, `${loose.result.segments} against ${exact.result.segments}`);
  assert.ok(exact.result.agreement > 0.99 && loose.result.agreement > 0.97, `${exact.result.agreement} ${loose.result.agreement}`);
  await assert.rejects(traced({ size: [20, 20], paper: "#fff", draw: () => {} }, { fit: 0 }), /--fit and each --compare value must be from 0.1 to 20/u);
});

test("--compare writes one sheet of the fits and reports each one's segments and match; lines are scored by the ink they cover", async () => {
  const wavy: Draw = (ctx) => {
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 20; x <= 280; x += 2) ctx.lineTo(x, 100 + 30 * Math.sin(x / 12) + 3 * Math.sin(x / 1.7));
    ctx.stroke();
  };
  const { result } = await traced({ size: [300, 200], paper: "#ffffff", draw: wavy }, { lines: "all", compare: [0.5, 6] });
  const [tight, loose] = result.compared ?? [];
  assert.deepEqual(result.compared?.map((c) => c.fit), [0.5, 6]);
  assert.ok(tight !== undefined && loose !== undefined && loose.segments < tight.segments && loose.agreement < tight.agreement && tight.agreement > 0.8, JSON.stringify(result.compared));
  assert.ok(readdirSync(result.out).includes("compare.png"));
  assert.match(summary(result).join("\n"), /--fit 6: \d+ path segments, [\d.]+% of the ink is covered by the lines/u);
  const shapes = await traced({ size: [300, 200], paper: "#ffffff", draw: wavy }, { compare: [0.5, 6] });
  assert.match(summary(shapes.result).join("\n"), /--fit 0\.5: \d+ path segments, [\d.]+% of pixels get their color/u);
  await assert.rejects(traced({ size: [20, 20], paper: "#fff", draw: () => {} }, { compare: [1] }), /--compare takes two to six fits/u);
});
