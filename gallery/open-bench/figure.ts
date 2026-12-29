// The open bench. A chemistry lab where nothing is scripted per reaction: the learner picks up a bottle and pours,
// the engine (chem-tea, bench-tea, book-tea) works out what happens from records in a book, and the picture chooses
// from a fixed vocabulary of animations by what the engine reports. Measurements are true but stay hidden until an
// instrument is used; every reading goes into the notebook with its unit. An agent, if a host attaches one, never
// draws and never states a quantity: it only adds records to the book, which the program checks and then runs.
// One colour, a blue, is kept for the labels on things that take a press. Everything else that acts is a real button.
// Second pass, 29 December 2026: the program writes every observation sentence from what the engine reports; a
// vessel the book cannot answer raises one ask (never one per pair); the spectator rule answers the commonest
// pairs with no ask at all; corrections to the book arrive later and are shown as corrections.
import type { AcceptsDecl, Drawing, DrawTools, Msg, ParamValues, RootDrawing, UpdateTools, Wake } from "@ianb/dapple";
import { findStock } from "./chem-tea.js";
import type { Bay, InvId, Model, Tool } from "./lab-tea.js";
import {
  addFromShelf, askWhy, bookOf, CHOICES, declare, GUESSES, INVESTIGATIONS, labelOf, LIQUID_CHIPS, PENDING, place, pourBetween, QUESTIONS, raiseDoubt, rinse,
  sendRequest, setOut, SOLID_CHIPS, step, stockLook, summaryOf, switchHeat, takeHello, takeRecords, takeSay, toggleShelf, TOOL_NAMES, TOOLS, trim, applyTool, wakeOf,
} from "./lab-tea.js";
import { BALANCE, bayIsStill, BENCH_Y, drawBay, geomOf, drawBottle, drawPour, drawTool, GLASS, INK, PLATE, SERIF, SOFT, tag } from "./glass-tea.js";
import { cardMarkdown, drawAsk, drawLabel, drawLens, drawNotebook, drawPartner, drawRoom, notebookControls, notebookDeps, SIDE, visibleNotes } from "./panel-tea.js";

export const size = { width: 1280, height: 800 };
export const accepts = {
  time: "request",
  seed: true,
  pointer: ["down", "hover"],
  html: ["press", "close", "link"],
  params: {
    request: { type: "text", default: "", placeholder: "for example: potassium chromate solution, 0.1 M", maxLength: 200, panel: false, label: "Ask the stockroom for" },
    agentRecords: { type: "text", default: "", maxLength: 20000, panel: false, notify: true },
    agentSay: { type: "text", default: "", maxLength: 2000, panel: false, notify: true },
    agentBusy: { type: "text", default: "", maxLength: 40, panel: false, notify: true },
    agentHello: { type: "text", default: "", maxLength: 400, panel: false, notify: true },
  },
} as const satisfies AcceptsDecl;

type Tools = UpdateTools<typeof accepts>;

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
const UNKNOWN = ["hcl-01", "naoh-01", "nacl-05"] as const;

function shuffled(u: Tools): string[] {
  const order = ORDERS[Math.floor(u.random(6))] ?? ORDERS[0];
  return order.map((i) => UNKNOWN[i]);
}

export function init(u: Tools): Model {
  return setOut(null, "open", shuffled(u));
}

export function wake(m: Model): Wake {
  return wakeOf(m);
}

export function summary(m: Model): Record<string, unknown> {
  return summaryOf(m);
}

// ---------------------------------------------------------------------------
// Update

const TOUCHABLE = ["note-", "stock-", "tool-", "bay-", "room-"] as const;

function overOf(m: Model, targets: readonly string[]): string {
  if (m.room) return targets.find((t) => t.startsWith("room-") && t !== "room-back") ?? "";
  return targets.find((t) => TOUCHABLE.some((p) => t.startsWith(p)) || t === "switch" || t === "door" || ((t === "plate" || t === "balance") && m.hand.kind === "bay")) ?? "";
}

function pressBay(m: Model, id: string, u: Tools): Model {
  switch (m.hand.kind) {
    case "none":
      u.handled("pick-up-vessel");
      return { ...m, hand: { kind: "bay", id } };
    case "stock":
      u.handled("pour-from-bottle");
      return addFromShelf(m, m.hand.slot, id);
    case "bay":
      if (m.hand.id === id) { u.handled("put-down"); return { ...m, hand: { kind: "none" } }; }
      u.handled("pour-between");
      return pourBetween(m, m.hand.id, id);
    case "tool":
      u.handled(`use-${m.hand.tool}`);
      return applyTool(m, m.hand.tool, id);
  }
}

function pressStation(m: Model, targets: readonly string[], u: Tools): Model | null {
  if (targets.includes("switch")) {
    u.handled("heat-switch");
    return switchHeat(m);
  }
  if (m.hand.kind === "bay" && targets.includes("plate")) { u.handled("onto-plate"); return { ...place(m, m.hand.id, "plate"), hand: { kind: "none" } }; }
  if (m.hand.kind === "bay" && targets.includes("balance")) { u.handled("onto-balance"); return { ...place(m, m.hand.id, "balance"), hand: { kind: "none" } }; }
  if (targets.includes("door")) { u.handled("open-stockroom"); return { ...m, room: true, card: 0, roomStatus: "" }; }
  return null;
}

function press(m: Model, targets: readonly string[], u: Tools): Model {
  const hit = (prefix: string): string | undefined => targets.find((t) => t.startsWith(prefix))?.slice(prefix.length);
  if (m.room) {
    const id = hit("room-");
    if (id === undefined || id === "back") return m;
    u.handled("stockroom-toggle");
    return toggleShelf(m, id);
  }
  const note = hit("note-");
  if (note !== undefined) { u.handled("open-record"); return { ...m, card: m.card === Number(note) ? 0 : Number(note) }; }
  const slot = hit("stock-");
  if (slot !== undefined) {
    const same = m.hand.kind === "stock" && m.hand.slot === Number(slot);
    u.handled(same ? "put-down" : "pick-up-bottle");
    return { ...m, hand: same ? { kind: "none" } : { kind: "stock", slot: Number(slot) } };
  }
  const tool = TOOLS.find((t) => t === hit("tool-"));
  if (tool !== undefined) {
    const same = m.hand.kind === "tool" && m.hand.tool === tool;
    u.handled(same ? "put-down" : `pick-up-${tool}`);
    return { ...m, hand: same ? { kind: "none" } : { kind: "tool", tool } };
  }
  const bay = hit("bay-");
  if (bay !== undefined) return pressBay(m, bay, u);
  const station = pressStation(m, targets, u);
  if (station) return station;
  if (m.hand.kind === "none") return m;
  u.handled("put-down");
  return { ...m, hand: { kind: "none" } };
}

function pressAction(m: Model, key: string, u: Tools): Model {
  const held = m.hand.kind === "bay" ? m.hand.id : "";
  switch (key) {
    case "act-empty": u.handled("empty-and-rinse"); return held === "" ? m : { ...rinse(m, held), hand: { kind: "none" } };
    case "act-home": u.handled("back-to-its-place"); return held === "" ? m : { ...place(m, held, "home"), hand: { kind: "none" } };
    case "act-down": u.handled("put-down"); return { ...m, hand: { kind: "none" } };
    case "nb-older": u.handled("notebook-older"); return { ...m, card: 0, scroll: Math.min(Math.max(0, m.notes.length - 10), m.scroll + 5) };
    case "nb-newer": u.handled("notebook-newer"); return { ...m, card: 0, scroll: Math.max(0, m.scroll - 5) };
    case "send": u.handled("ask-stockroom"); return sendRequest(m, u.params.request);
    case "room-close": u.handled("close-stockroom"); return { ...m, room: false, roomStatus: "" };
    default: return m;
  }
}

function pressButton(m: Model, key: string, u: Tools): Model {
  const [group, rest] = [key.slice(0, key.indexOf("-")), key.slice(key.indexOf("-") + 1)];
  const n = Number(rest);
  switch (group) {
    case "inv": {
      const inv = INVESTIGATIONS.find((x) => x === rest);
      if (inv === undefined) return m;
      u.handled(`set-out-${inv}`);
      return setOut(m, inv, shuffled(u));
    }
    case "liq": u.handled("amount-liquid"); return { ...m, liquid: n };
    case "sol": u.handled("amount-solid"); return { ...m, solid: n };
    case "guess": u.handled("guess"); return { ...m, guess: m.guess === GUESSES[n] ? null : GUESSES[n] ?? null };
    case "ans": u.handled("declare-answer"); return declare(m, n);
    default: return pressAction(m, key, u);
  }
}

function html(m: Model, msg: Extract<Msg<typeof accepts>, { type: "html" }>, u: Tools): Model {
  switch (msg.event) {
    case "press": return pressButton(m, msg.key, u);
    case "close": u.handled("close-record"); return { ...m, card: 0 };
    case "link": {
      const note = m.notes.find((x) => x.n === m.card);
      if (!note?.ref) return m;
      if (msg.msg === "why") {
        u.handled("ask-why");
        return askWhy(m, note);
      }
      if (msg.msg !== "doubt") return m;
      u.handled("second-opinion");
      return raiseDoubt(m, note);
    }
  }
}

export function update(m: Model, msg: Msg<typeof accepts>, u: Tools): Model {
  switch (msg.type) {
    case "tick": return step(m, msg.tick);
    case "pointer": {
      if (msg.phase === "leave") {
        u.handled("pointer-left");
        return m.over === "" ? m : { ...m, over: "" };
      }
      if (msg.phase === "move") {
        const over = overOf(m, msg.targets);
        return over === m.over ? m : { ...m, over };
      }
      return press(m, msg.targets, u);
    }
    case "html": return html(m, msg, u);
    case "param":
      switch (msg.name) {
        case "agentRecords": return takeRecords(m, msg.value);
        case "agentSay": return takeSay(m, msg.value);
        case "agentBusy": return { ...m, busy: msg.value === "thinking", agentSeen: true, roomStatus: msg.value === "thinking" && m.request ? "The stockroom is looking." : m.roomStatus };
        case "agentHello": return takeHello(m, msg.value);
        default: return m;
      }
  }
}

// ---------------------------------------------------------------------------
// Draw

const WALL = "#eef0ec";
const WOOD = "#cdb38a";
const WOOD_DARK = "#a88e66";
const TRAY = "#e7e1d3";
const SCENE_W = 880;
const SHELF_Y = 240;
const slotX = (i: number): number => 47 + i * 74;
const DOOR = { x: 764, w: 106 };
const ON_WOOD = "#5c4a2c";
const TOOL_X: Readonly<Record<Tool, number>> = { thermometer: 50, paper: 120, rod: 190, lens: 260 };

/** Everything that never changes: wall, shelf, bench, rack, hot plate body, balance body, stockroom door. */
function scenery(d: DrawTools): Drawing {
  return [
    d.rect(0, 0, SCENE_W, BENCH_Y, { fill: WALL }),
    d.rect(0, 0, SCENE_W, 96, { fill: "#f8f7f2" }),
    d.line(0, 96, SCENE_W, 96, { stroke: "#dcd8cc", strokeWidth: 1 }),
    // The shelf.
    d.rect(6, SHELF_Y, 748, 9, { fill: WOOD, stroke: WOOD_DARK, strokeWidth: 1 }),
    [10, 378, 742].map((x) => d.polygon([[x, SHELF_Y + 9], [x + 8, SHELF_Y + 9], [x, SHELF_Y + 15]], { fill: WOOD_DARK })),
    // The stockroom door.
    d.roundRect(DOOR.x, SHELF_Y - 124, DOOR.w, 134, 4, { fill: "#dfd6c2", stroke: WOOD_DARK, strokeWidth: 2 }),
    d.rect(DOOR.x + 8, SHELF_Y - 114, DOOR.w - 16, 114, { fill: "#f4efe2", stroke: WOOD_DARK, strokeWidth: 1 }),
    [-82, -44, -6].map((y) => d.line(DOOR.x + 8, SHELF_Y + y, DOOR.x + DOOR.w - 8, SHELF_Y + y, { stroke: WOOD_DARK, strokeWidth: 1.5 })),
    Array.from({ length: 15 }, (_, i) => d.roundRect(DOOR.x + 14 + (i % 5) * 17, SHELF_Y - 101 + Math.floor(i / 5) * 38, 11, 18, 2, { fill: ["#d9e6ee", "#e9d9a8", "#c9d7e8", "#e6c9b8", "#cfe3d2", "#ded3ea"][(i * 5) % 6] ?? "#dddddd", stroke: GLASS, strokeWidth: 0.8 })),
    // The bench.
    d.rect(0, BENCH_Y, SCENE_W, 34, { fill: WOOD }),
    d.line(0, BENCH_Y, SCENE_W, BENCH_Y, { stroke: WOOD_DARK, strokeWidth: 2 }),
    d.rect(0, BENCH_Y + 34, SCENE_W, 800 - BENCH_Y - 34, { fill: TRAY }),
    d.line(0, BENCH_Y + 34, SCENE_W, BENCH_Y + 34, { stroke: WOOD_DARK, strokeWidth: 1 }),
    // The test-tube rack.
    [528, 696].map((x) => d.rect(x - 3, 472, 6, BENCH_Y - 472, { fill: "#b79a6c" })),
    [490, 560].map((y) => d.rect(526, y, 172, 7, { fill: "#c9ad7f", stroke: WOOD_DARK, strokeWidth: 0.8 })),
    // The balance.
    d.rect(BALANCE.cx - 58, BALANCE.top, 116, 5, { fill: "#c7ccd2", stroke: GLASS, strokeWidth: 1 }),
    d.rect(BALANCE.cx - 6, BALANCE.top + 5, 12, 5, { fill: GLASS }),
    d.roundRect(BALANCE.cx - 62, BALANCE.top + 10, 124, BENCH_Y - BALANCE.top - 10, 4, { fill: "#eceff2", stroke: GLASS, strokeWidth: 1.5 }),
    d.rect(BALANCE.cx - 40, BALANCE.top + 14, 80, 18, { fill: "#20303a" }),
    // The hot plate.
    d.roundRect(PLATE.cx - 68, PLATE.top + 6, 136, BENCH_Y - PLATE.top - 6, 3, { fill: "#d9dde1", stroke: GLASS, strokeWidth: 1.5 }),
    // The tray's dividing lines.
    d.line(306, BENCH_Y + 46, 306, 790, { stroke: "#d2cab7", strokeWidth: 1 }),
  ];
}

function hintOf(m: Model): string {
  const book = bookOf(m.extra);
  switch (m.hand.kind) {
    case "none":
      return m.notes.length <= 1 ? "Press a bottle on the shelf to pick it up. Then press a beaker or a tube to pour some in." : "Press a bottle, a tool or a vessel to pick it up.";
    case "stock": {
      const item = m.shelf[m.hand.slot];
      const stock = item ? findStock(book, item.stock) : undefined;
      if (!item || !stock) return "";
      const solid = stock.form === "solid" || stock.form === "metal";
      const chip = solid ? SOLID_CHIPS[m.solid] ?? 0.5 : LIQUID_CHIPS[m.liquid] ?? 5;
      const amount = solid ? `${trim(chip)} g` : chip < 0.5 ? "2 drops" : `${trim(Number.isFinite(chip) ? chip : 25)} mL`;
      return `Holding ${labelOf(book, item)}. Press a beaker or a tube to ${solid ? "put" : "pour"} ${amount} in. Press again for more.`;
    }
    case "bay": {
      const id = m.hand.id;
      const bay = m.bays.find((b) => b.id === id);
      const chip = LIQUID_CHIPS[m.liquid] ?? 5;
      return `Holding ${bay?.label ?? ""}. Press another vessel to pour ${Number.isFinite(chip) ? (chip < 0.5 ? "2 drops" : `${trim(chip)} mL`) : "all of it"} in, or the hot plate or the balance to stand it there.`;
    }
    case "tool":
      return m.hand.tool === "rod" ? "Holding the stirring rod. Press a vessel to stir it: that hurries anything slow." : `Holding the ${TOOL_NAMES[m.hand.tool]}. Press a vessel to ${m.hand.tool === "lens" ? "look into it" : "test it"}.`;
  }
}

function shelf(d: DrawTools, m: Model): Drawing {
  const book = bookOf(m.extra);
  return m.shelf.map((item, i) => {
    if (!item) return null;
    const stock = findStock(book, item.stock);
    const held = m.hand.kind === "stock" && m.hand.slot === i;
    const look = stockLook(book, item.stock);
    const form = stock?.form === "metal" ? "metal" : stock?.form === "solid" ? "jar" : "bottle";
    return [
      held && d.roundRect(slotX(i) - 31, SHELF_Y - 128, 62, 122, 8, { fill: "#dfe7ff" }),
      !held && m.over === `stock-${i}` && d.roundRect(slotX(i) - 31, SHELF_Y - 116, 62, 110, 8, { fill: "#edf1ff" }),
      drawBottle(d, slotX(i), SHELF_Y - (held ? 12 : 0), { ...look, form, letter: item.alias ?? "" }, 1.25),
      tag(d, { x: slotX(i) - 36, y: SHELF_Y + 14, w: 72, h: 48 }, labelOf(book, item).replace("phenolph", "phenol-\nph"), { on: held, hover: m.over === `stock-${i}`, size: 12 }),
      // The same quiet mark the notebook uses: this bottle's records were written by the lab's agent.
      stock?.written !== undefined && d.polygon([[slotX(i) + 27, SHELF_Y + 5], [slotX(i) + 31, SHELF_Y + 10], [slotX(i) + 27, SHELF_Y + 15], [slotX(i) + 23, SHELF_Y + 10]], { fill: "#ffffff", stroke: SOFT, strokeWidth: 1.2 }),
    ];
  });
}

const still = (d: DrawTools, key: string, deps: string, body: () => Drawing): Drawing => d.use(d.symbol({ key, deps: [deps] }, body), 0, 0);

/** The one calm line a vessel carries about its standing with the book. Nothing about this goes in the notebook while an agent is looking. */
function captionOf(m: Model, bay: Bay): string {
  const tube = bay.v.kind === "tube";
  if (bay.open && m.agentSeen && m.asks.some((a) => a.bay === bay.id)) return tube ? "looking\nit up" : "the lab is\nlooking this up";
  if (bay.open) return tube ? "not in\nthe book" : "beyond the\nlab's book";
  if (bay.stale) return tube ? "old\nentry" : "made with an\nold book entry";
  return "";
}

function massShown(bay: Bay | undefined, tick: number): string {
  if (!bay) return "0.00 g";
  const p = bay.animFrom === PENDING ? 0 : bay.animTicks <= 0 ? 1 : Math.min(1, (tick - bay.animFrom) / bay.animTicks);
  return `${(bay.was.grams + (bay.now.grams - bay.was.grams) * p).toFixed(2)} g`;
}

function stations(d: DrawTools, m: Model): Drawing {
  const carrying = m.hand.kind === "bay";
  const hot = m.heatOn;
  return [
    d.group({ name: "balance" }, [
      d.rect(BALANCE.cx - 62, BALANCE.top - 4, 124, BENCH_Y - BALANCE.top + 4, { fill: "transparent" }),
      d.text(massShown(m.bays.find((b) => b.at === "balance"), m.tick), { x: BALANCE.cx + 36, y: BALANCE.top + 23 }, { fontSize: 13, fontFamily: "Menlo, Consolas, monospace", fill: "#b7f5c8", align: "right", valign: "middle" }),
      // Only a place to stand a vessel: a plain word until a vessel is in the hand, then a label that takes a press.
      carrying ? tag(d, { x: BALANCE.cx - 46, y: BENCH_Y + 7, w: 92, h: 22 }, "Weigh it here", { on: false, hover: m.over === "balance" })
        : d.text("balance", { x: BALANCE.cx, y: BENCH_Y + 18 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: ON_WOOD, align: "center", valign: "middle" }),
    ]),
    d.group({ name: "plate" }, [
      d.roundRect(PLATE.cx - 62, PLATE.top, 124, 7, 2, { fill: hot ? "#e2583c" : "#4a4f57", stroke: hot ? "#b23a25" : "#2f343b", strokeWidth: 1 }),
      hot && d.roundRect(PLATE.cx - 62, PLATE.top - 2, 124, 3, 1, { fill: "#ffb199", opacity: 0.8 }),
      d.rect(PLATE.cx - 68, PLATE.top, 136, BENCH_Y - PLATE.top, { fill: "transparent" }),
      carrying ? tag(d, { x: PLATE.cx - 82, y: BENCH_Y + 7, w: 80, h: 22 }, "Heat it here", { on: false, hover: m.over === "plate" })
        : d.text("hot plate", { x: PLATE.cx - 42, y: BENCH_Y + 18 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: ON_WOOD, align: "center", valign: "middle" }),
    ]),
    d.group({ name: "switch", hitPad: 3 }, tag(d, { x: PLATE.cx + 2, y: BENCH_Y + 7, w: 78, h: 22 }, hot ? "Heat is on" : "Heat is off", { on: hot, hover: m.over === "switch", size: 12 })),
    !m.room && d.group({ name: "door" }, [
      d.rect(DOOR.x, SHELF_Y - 124, DOOR.w, 186, { fill: "transparent" }),
      tag(d, { x: DOOR.x - 2, y: SHELF_Y + 14, w: DOOR.w + 4, h: 48 }, `Stockroom: all ${bookOf(m.extra).stocks.length} bottles and jars`, { on: m.room, hover: m.over === "door", size: 12 }),
    ]),
  ];
}

function trayArt(d: DrawTools, m: Model): Drawing {
  const label = { fontSize: 12.5, fontFamily: SERIF, fill: INK, valign: "middle" } as const;
  return [
    TOOLS.map((tool) => {
      const held = m.hand.kind === "tool" && m.hand.tool === tool;
      return [
        d.roundRect(TOOL_X[tool] - 32, 650, 64, 112, 6, { fill: held ? "#dfe7ff" : "#f3efe4" }),
        d.group({ translate: [0, held ? -6 : 0] }, drawTool(d, tool, TOOL_X[tool], 692)),
        tag(d, { x: TOOL_X[tool] - 34, y: 739, w: 68, h: 24 }, TOOL_NAMES[tool], { on: held, hover: m.over === `tool-${tool}`, size: 11.5 }),
      ];
    }),
    d.text(m.reading === "" ? "The last reading shows here." : m.reading, { x: 16, y: 770, w: 286, h: 24 }, { fontSize: 12, fontFamily: SERIF, fontStyle: m.reading === "" ? "italic" : "normal", fill: m.reading === "" ? SOFT : INK, valign: "middle", fit: true }),
    d.text("One pour of liquid:", { x: 320, y: 664 }, label),
    d.text("One scoop of solid:", { x: 320, y: 700 }, label),
    d.text("Guess the next pour:", { x: 320, y: 736 }, label),
    d.text("In your hand:", { x: 320, y: 772 }, label),
  ];
}

function tray(d: DrawTools, m: Model): Drawing {
  const holdingBay = m.hand.kind === "bay";
  return [
    still(d, "tray", JSON.stringify([m.hand, m.over.startsWith("tool-") ? m.over : "", m.reading]), () => trayArt(d, m)),
    TOOLS.map((tool) => d.rect(TOOL_X[tool] - 32, 650, 64, 112, { fill: "transparent", name: `tool-${tool}` })),
    d.buttons("liq", { x: 464, y: 650 }, LIQUID_CHIPS.map((c, i) => ({ key: `liq-${i}`, label: Number.isFinite(c) ? (c < 0.5 ? "2 drops" : `${c} mL`) : "all of it", pressed: m.liquid === i, disabled: !Number.isFinite(c) && !holdingBay }))),
    d.buttons("sol", { x: 464, y: 686 }, SOLID_CHIPS.map((c, i) => ({ key: `sol-${i}`, label: `${c} g`, pressed: m.solid === i }))),
    d.buttons("guess", { x: 464, y: 722 }, GUESSES.map((g, i) => ({ key: `guess-${i}`, label: g, pressed: m.guess === g }))),
    d.buttons("act", { x: 464, y: 758 }, [
      { key: "act-empty", label: "Empty and rinse it", disabled: !holdingBay },
      { key: "act-home", label: "Back to its place", disabled: !holdingBay || m.bays.find((b) => m.hand.kind === "bay" && b.id === m.hand.id)?.at === "home" },
      { key: "act-down", label: "Put it down", disabled: m.hand.kind === "none" },
    ]),
  ];
}

function topBar(d: DrawTools, m: Model): Drawing {
  const choices = CHOICES[m.inv];
  return [
    d.text("Pick a question:", { x: 14, y: 20 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: INK, valign: "middle" }),
    d.buttons("inv", { x: 122, y: 8 }, INVESTIGATIONS.map((inv: InvId) => ({ key: `inv-${inv}`, label: QUESTIONS[inv][0], pressed: m.inv === inv }))),
    d.text(QUESTIONS[m.inv][1], { x: 14, y: 42, w: 852, h: 20 }, { fontSize: 14, fontFamily: SERIF, fill: INK, fit: true, valign: "middle" }),
    choices.length > 0 && [
      d.text("When you think you know:", { x: 14, y: 80 }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
      d.buttons("ans", { x: 176, y: 66 }, choices.map((label, i) => ({ key: `ans-${i}`, label }))),
    ],
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: Model, _p: ParamValues<typeof accepts.params>): RootDrawing {
  const back = d.symbol({ key: "scenery" }, () => scenery(d));
  const held = m.hand.kind === "bay" ? m.hand.id : "";
  const target = m.pourFx ? m.bays.find((b) => b.id === m.pourFx?.to) : undefined;
  const open = m.card > 0 ? visibleNotes(m).findIndex((x) => x.n === m.card) : -1;
  const note = m.notes.find((x) => x.n === m.card);
  d.cursor(m.over === "" ? "default" : "pointer");
  // With no agent there is nobody to take an order, so no box is shown: a control that does nothing is worse than none.
  if (m.agentSeen) d.control("request", { x: SIDE.x, y: 714, w: 316, h: 32, fontSize: 13 });
  const lensBay = m.bays.find((b) => b.id === m.lens);
  const labelSlot = m.hand.kind === "stock" ? m.hand.slot : m.over.startsWith("stock-") ? Number(m.over.slice(6)) : -1;
  return [
    d.use(back, 0, 0),
    topBar(d, m),
    !m.room && [
      still(d, "shelf", JSON.stringify([m.shelf, m.hand, m.over.startsWith("stock-") ? m.over : "", m.extra.length]), () => shelf(d, m)),
      m.shelf.map((item, i) => item && d.rect(slotX(i) - 36, SHELF_Y - 122, 72, 184, { fill: "transparent", name: `stock-${i}` })),
      d.text(hintOf(m), { x: 12, y: 306, w: 856, h: 22 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center", valign: "middle", fit: true }),
      still(d, "label", JSON.stringify([labelSlot, m.shelf[labelSlot] ?? null, m.extra.length]), () => drawLabel(d, m, labelSlot)),
      m.bays.map((bay) => {
        const view = { tick: m.tick, live: m.live, held: held === bay.id, hover: m.over === `bay-${bay.id}`, watched: m.lens === bay.id, probe: m.probe?.bay === bay.id ? m.probe : null, caption: captionOf(m, bay) };
        const g = geomOf(bay, view.held);
        return [
          bayIsStill(bay, view) ? still(d, `bay-${bay.id}`, JSON.stringify([bay.now, bay.at, bay.film, bay.coat, bay.v.temperature < 15 ? bay.v.temperature : 0, view.held, view.hover, view.watched, view.caption]), () => drawBay(d, bay, view)) : drawBay(d, bay, view),
          d.rect(g.cx - g.w / 2 - 4, g.base - g.h - (g.tube ? 26 : 4), g.w + 8, g.h + (g.tube ? 30 : 8), { fill: "transparent", name: `bay-${bay.id}` }),
        ];
      }),
      m.pourFx && target && drawPour(d, m.pourFx, target, m.tick),
    ],
    stations(d, m),
    tray(d, m),
    still(d, "notebook", notebookDeps(m), () => drawNotebook(d, m)),
    notebookControls(d, m),
    still(d, "lens", JSON.stringify([m.lens, lensBay?.v.amounts, lensBay?.v.water, lensBay?.made, lensBay?.left, lensBay?.short, m.extra.length]), () => drawLens(d, m)),
    drawPartner(d, m),
    drawAsk(d, m),
    m.room && drawRoom(d, m),
    !m.room && note && open >= 0 && d.popup("card", { x: SIDE.x - 4, y: 58 + open * 36 }, cardMarkdown(d, m, note), { side: "left", maxWidth: 400, close: true }),
  ];
}
