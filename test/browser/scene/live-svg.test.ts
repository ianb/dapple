// The live SVG (SVG-PLAN.md stage 3): a picture version is built into the DOM
// once and kept across frames; a frame that only moves a placement changes one
// attribute; a definition no frame uses is removed after a while.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { createCanvas } from "@napi-rs/canvas";
import type { Ctx2D } from "../../../src/core/ctx2d.js";
import type { Drawing, Picture, View } from "../../../src/core/tea.js";
import { openTextMeasurer } from "../../../src/device/open.js";
import { colorsFrom } from "../../../src/scene/colors.js";
import { SceneRecorder } from "../../../src/scene/recorder/view.js";
import { LiveSvg } from "../../../src/browser/scene/live-svg.js";

const { window, document } = parseHTML("<!doctype html><html><body></body></html>");
Object.assign(globalThis, { window, document, Node: window.Node, Element: window.Element });

// eslint-disable-next-line no-restricted-syntax -- structural-context boundary: SKRSContext2D is a superset of Ctx2D, as in src/device/open.ts
const colors = colorsFrom(createCanvas(1, 1).getContext("2d") as unknown as Ctx2D);

async function live(): Promise<{ svg: LiveSvg; frame: (draw: (v: View) => Drawing) => ReturnType<LiveSvg["show"]> }> {
  const rec = new SceneRecorder({ width: 100, height: 80 }, { colors, text: await openTextMeasurer() });
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  document.body.append(el);
  // eslint-disable-next-line no-restricted-syntax -- linkedom's SVG element stands in for the browser's
  const svg = new LiveSvg(el as unknown as SVGSVGElement, { colors, png: () => "data:image/png;base64," });
  return { svg, frame: (draw) => svg.show(rec.record(draw).scene) };
}

const tree = (v: View): Picture => v.picture({ key: "tree" }, () => [v.circle(0, -10, 8, { fill: "#2a7" }), v.rect(-1, -2, 2, 4, { fill: "#753" })]);

test("a picture is built once and kept; a frame that moves its placement changes one attribute", async () => {
  const { svg, frame } = await live();
  const first = frame((v) => [v.rect(0, 0, 100, 80, { fill: "#eee" }), v.place(tree(v), 10, 20)]);
  assert.ok(first.made >= 1);
  const def = svg.svg.querySelector("[data-picture]");
  assert.ok(def !== null);
  const moved = frame((v) => [v.rect(0, 0, 100, 80, { fill: "#eee" }), v.place(tree(v), 30, 20)]);
  assert.equal(moved.made, 0, "nothing new to define");
  assert.equal(moved.changes, 1, "only the <use>'s transform");
  assert.equal(svg.svg.querySelector("[data-picture]"), def, "the same definition element");
  assert.equal(svg.svg.querySelector("use")?.getAttribute("transform"), "translate(30 20)");
  const same = frame((v) => [v.rect(0, 0, 100, 80, { fill: "#eee" }), v.place(tree(v), 30, 20)]);
  assert.equal(same.changes, 0);
});

test("the body follows added, replaced and removed drawings", async () => {
  const { svg, frame } = await live();
  frame((v) => [v.rect(0, 0, 10, 10, { fill: "#f00" }), v.circle(50, 50, 5, { fill: "#00f" })]);
  frame((v) => [v.circle(5, 5, 5, { fill: "#f00" }), v.circle(50, 50, 5, { fill: "#00f" }), v.text("hi", { x: 1, y: 1 }, { size: 10 })]);
  const body = svg.svg.children[1];
  assert.deepEqual([...(body?.children ?? [])].map((e) => e.tagName.toLowerCase()), ["ellipse", "ellipse", "text"]);
  frame((v) => [v.text("ho", { x: 1, y: 1 }, { size: 10 })]);
  assert.deepEqual([...(body?.children ?? [])].map((e) => e.tagName.toLowerCase()), ["text"]);
  assert.equal(body?.textContent, "ho");
});

test("a definition no frame has used for a while is removed, and made again if it returns", async () => {
  const { svg, frame } = await live();
  frame((v) => v.place(tree(v), 10, 20));
  assert.equal(svg.held.defs, 1);
  for (let i = 0; i < 700; i++) frame((v) => v.rect(0, 0, 10, 10, { fill: "#000" }));
  assert.equal(svg.held.defs, 0);
  assert.equal(svg.svg.querySelector("[data-picture]"), null);
  const back = frame((v) => v.place(tree(v), 10, 20));
  assert.equal(back.made, 1);
});
