import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { coerceModule } from "../../src/browser/coerce-module.js";
import { checkActions, checkRunnable, InputGate, restrictDrawing } from "../../src/headless/input-gate.js";
import { parseTeaScript } from "../../src/headless/inputs-file.js";
import { registerSketchImports } from "../../src/headless/sketch-imports.js";
import { figureManifest } from "../../src/headless/manifest.js";
import { checkSketchTypes } from "../../src/headless/sketch-types.js";
import { parseDeclaration, toTeaModule } from "../../src/headless/tea-load.js";
import { teaRun } from "../../src/headless/tea-runtime/runner.js";
import type { TeaScriptInput } from "../../src/headless/tea-inputs.js";
import { teaRunOptions, tmpDir } from "../helpers.js";

const base = { init: () => 0, update: () => 0, draw: () => null };
const source = "export const init = () => 0, update = () => 0, draw = () => null;";
const dir = tmpDir();

function fixture(name: string, body: string): string {
  const file = join(dir, name + ".ts");
  writeFileSync(file, body);
  return file;
}

test("LEGACY-INPUTS v0 requires an absent export, v1 is a frozen copy and cannot mix sources", () => {
  assert.equal(toTeaModule(base).inputVersion, 0);
  assert.equal(coerceModule(base).inputVersion, 0);
  const keys = ["a"];
  const params = { color: { type: "select", options: ["red"], default: "red" } };
  const mod = toTeaModule({ ...base, inputs: { keys, params, wheel: true, hint: "try a" } });
  assert.equal(mod.inputVersion, 1);
  assert.equal(mod.inputs?.time, "none");
  keys.push("b");
  params.color.options.push("blue");
  assert.deepEqual(mod.keys, { use: ["a"], hint: "try a" });
  assert.deepEqual(mod.gestures, { use: ["wheel"] });
  assert.deepEqual(mod.params["color"], { ...params.color, options: ["red"] });
  assert.ok(Object.isFrozen(mod.inputs) && Object.isFrozen(mod.params["color"]));
  for (const name of ["keys", "params", "gestures", "hint", "hintCorner"]) {
    assert.throws(() => parseDeclaration({ inputs: {}, [name]: {} }), /move the/u);
  }
  for (const inputs of [undefined, null, [], new Date(), { seed: undefined }, { get time() { return "none"; } }]) {
    assert.throws(() => parseDeclaration({ inputs }), /inputs must be/u);
  }
});

test("literal checker and both loaders use the same declaration errors", async () => {
  const cases = [
    { time: "sometimes" }, { clock: "week" }, { seed: false }, { pointer: ["click", "drag"] },
    { keys: ["Tab"] }, { keys: ["a", "a"] }, { hint: "x" }, { html: ["click"] }, { gestures: [] },
    { params: { fire: { type: "button", notify: true } } }, { params: { a: { type: "boolean", default: false, notify: false } } },
  ];
  const files = cases.map((inputs, i) => fixture("invalid-" + i, `export const inputs = ${JSON.stringify(inputs)} as const; ${source}`));
  const errors = await checkSketchTypes(files);
  for (const [index, inputs] of cases.entries()) {
    const first = errors.find((e) => e.file === files[index]);
    assert.ok(first);
    for (const loader of [toTeaModule, coerceModule]) assert.throws(() => loader({ ...base, inputs }), { message: first.message });
  }
});

test("entry annotations stay narrow, including names, correlated values and capabilities", async () => {
  const preamble = `
    import type { Msg, InputsDecl, DrawTools, UpdateTools, ParamsDecl, TeaModule } from "@ianb/dapple";
    export const inputs = { pointer: ["down"], keys: ["x"], html: ["press"], params: {
      go: { type: "button" }, flag: { type: "boolean", default: false, notify: true },
      quiet: { type: "boolean", default: true }, color: { type: "select", options: ["red"], default: "red", notify: true }
    } } as const satisfies InputsDecl;
    type I = typeof inputs;
    export const init = () => 0, draw = () => null;
  `;
  const valid = fixture("narrow", preamble + `
    export function update(m: number, msg: Msg<I>, u: UpdateTools<I>) {
      // @ts-expect-error no tick
      if (msg.type === "tick") return 1;
      // @ts-expect-error no release
      if (msg.type === "pointer" && msg.phase === "up") return 1;
      // @ts-expect-error no implicit clock via click counts
      if (msg.type === "pointer" && msg.clicks) return 1;
      // @ts-expect-error wrong key
      if (msg.type === "key" && msg.key === "y") return 1;
      // @ts-expect-error undeclared HTML family
      if (msg.type === "html" && msg.event === "link") return 1;
      // @ts-expect-error requires seed
      u.random();
      // @ts-expect-error requires motion
      u.reducedMotion;
      // @ts-expect-error requires clock
      u.clock;
      // @ts-expect-error v0 only
      u.today;
      return m;
    }
    const entry: TeaModule<I, number> = { inputs, init, update, draw };
    const send = (msg: Msg<I>) => msg;
    send({ type: "param", name: "color", value: "red" });
    send({ type: "button", name: "go" });
    // @ts-expect-error wrong button
    send({ type: "button", name: "flag" });
    // @ts-expect-error no notification
    send({ type: "param", name: "quiet", value: true });
    // @ts-expect-error wrong value for flag
    send({ type: "param", name: "flag", value: "red" });
    // @ts-expect-error not an option
    send({ type: "param", name: "color", value: "blue" });
    declare const d: DrawTools<I>;
    // @ts-expect-error no seed
    d.noise;
    declare const env: UpdateTools<{ seed: true; clock: "hour"; motion: true }>;
    env.random(); env.randomChoice([1]); env.clock.date; env.clock.hour; env.reducedMotion;
    // @ts-expect-error finer grain
    env.clock.minute;
    declare const click: Msg<{ pointer: ["click"] }>;
    const phase: "click" = click.phase;
    // @ts-expect-error no messages
    const nothing: Msg<{}> = click;
  `);
  const optional = fixture("optional", 'import type { Msg } from "@ianb/dapple"; export const inputs = {}; export const init = () => 0, update = (m: number, msg?: Msg) => m, draw = () => null;');
  const bad = ["Msg", "any", "unknown"].map((type) => fixture("wide-" + type, preamble + `export const update = (m: number, msg: ${type}) => m;`));
  bad.push(optional);
  const widened = fixture("wide-params", 'import type { ParamsDecl } from "@ianb/dapple"; const params: ParamsDecl = {}; export const inputs = { params } as const;' + source);
  const errors = await checkSketchTypes([valid, ...bad, widened]);
  assert.deepEqual(errors.filter((e) => e.file === valid), []);
  for (const file of bad) assert.ok(errors.some((e) => e.file === file && e.message.includes("use Msg<typeof inputs>")));
  assert.ok(errors.some((e) => e.file === widened && e.message.includes("literal names")));
});

test("the programmatic runner rejects undeclared actions before acquiring a device", async () => {
  const mod = toTeaModule({ ...base, inputs: { keys: "all", pointer: ["drag"], params: { go: { type: "button" }, flag: { type: "boolean", default: false } } } });
  const rejected: TeaScriptInput[] = [
    { tick: 0, type: "mousedown", x: NaN }, { tick: 1, type: "keyup", key: "Escape" }, { tick: 1, type: "html", event: "press", key: "go" },
    { tick: 0, type: "mousemove" }, { tick: 0, type: "mouseleave" }, { tick: 0, type: "wheel", dx: 0, dy: 1 },
    { tick: 0, type: "button", name: "flag" }, { tick: 0, type: "param", name: "go", value: 1 },
    { tick: 0, type: "param", name: "flag", value: 1 }, { tick: 0, type: "button", name: "constructor" },
  ];
  for (const entry of rejected) {
    await assert.rejects(teaRun(teaRunOptions(mod, { outDir: tmpDir(), inputs: [entry], openGpu: () => assert.fail("device opened") })), /not allowed by inputs/u);
  }
  checkActions(mod, [{ tick: 2, type: "mousemove" }, { tick: 0, type: "mousedown" }, { tick: 2, type: "mouseup" }]);
  assert.throws(() => checkRunnable({ clock: "hour" }), /in progress/u);
  assert.throws(() => checkRunnable({ time: "request" }), /in progress/u);
});

test("no click across targets, and no way to draw seeded noise without seed", () => {
  const gate = new InputGate(toTeaModule({ ...base, inputs: { pointer: ["click"] } }));
  const at = { type: "pointer", x: 1, y: 1, target: "a", targets: ["a"] } as const;
  assert.equal(gate.message({ ...at, phase: "down" }), undefined);
  assert.equal(gate.message({ ...at, phase: "up", target: "b" }), undefined);
  const d = { noise: () => 1 };
  assert.equal(restrictDrawing(d, { seed: true }).noise(), 1);
  restrictDrawing(d, {});
  assert.throws(() => restrictDrawing(d, {}).noise(), /inputs.seed/u);
});

test("manifest checks the mirror and source dependencies and preserves authored fields", async () => {
  const helper = fixture("dep", "export const key = 'x';");
  const entry = fixture("mirror", 'import { key } from "./dep.js"; export const inputs = { keys: [key] };' + source);
  const out = join(dir, "dapple.json");
  writeFileSync(out, '{"title":"a figure"}');
  assert.equal(await figureManifest(entry), out);
  await figureManifest(entry, { check: true });
  const read = (): Record<string, unknown> => JSON.parse(readFileSync(out, "utf8"));
  assert.deepEqual(read()["inputs"], { keys: ["x"], time: "none" });
  assert.equal(read()["title"], "a figure");
  writeFileSync(helper, "export const key = 'x'; // changed");
  await assert.rejects(figureManifest(entry, { check: true }), /stale digest/u);
  writeFileSync(helper, "export const key = 'y';");
  await assert.rejects(figureManifest(entry, { check: true }), /stale inputs/u);
  await figureManifest(entry);
  assert.deepEqual(read()["inputs"], { keys: ["y"], time: "none" });
});

test("shipped figures and fixture entries declare the actions in their scripts", async () => {
  registerSketchImports();
  const entries = globSync([
    "src/examples/*-tea.ts", "gallery/*/sketch-tea.ts", "gallery/call-of-cthulhu/*-tea.ts",
    "site/*-tea.ts", "site/debugging/*-tea.ts", "src/site/*-tea.ts",
    "test/gpu/*/sketch-tea.ts", "test/gpu/scene-sketch.ts", "test/eslint/fixtures/keys-tea.ts",
  ]);
  assert.ok(entries.length > 0);
  for (const file of entries) {
    const raw: Record<string, unknown> = await import(pathToFileURL(file).href);
    if (!("draw" in raw)) continue; // e.g. the debugging page's shared fixed setting
    const mod = toTeaModule(raw);
    assert.equal(mod.inputVersion, 1, file);
    let script = file.replace(/\.ts$/u, "-inputs.json");
    if (/\/(sketch|backdrop)-tea\.ts$/u.test(file)) script = join(dirname(file), "inputs.json");
    if (file === "site/title-tea.ts") script = "site/title-dark-inputs.json";
    if (file.startsWith("site/debugging/") && mod.params["fixed"]) script = "site/debugging/fixed-inputs.json";
    if (!existsSync(script)) continue;
    const { inputs } = parseTeaScript(JSON.parse(readFileSync(script, "utf8")), mod.params);
    assert.doesNotThrow(() => checkActions(mod, inputs), file);
  }
});
