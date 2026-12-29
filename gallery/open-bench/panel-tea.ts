// The open bench, part 6: the paper side. The notebook, the record card, the bottle's label card, the lens window
// with its particle view, the lab partner's slot, the stockroom's request box and the stockroom itself.
import type { Drawing, DrawTools, TextOptions, TextRun } from "@ianb/dapple";
import type { Book, NoReaction, Reaction, Written } from "./chem-tea.js";
import { findReaction, findSpecies, findStock, prettyFormula, reactionHeat } from "./chem-tea.js";
import { contentsOf } from "./bench-tea.js";
import type { Bay, Model, Note } from "./lab-tea.js";
import { bookOf, labelOf, stockLook } from "./lab-tea.js";
import { drawBottle, INK, SANS, scatter, SERIF, SOFT, tag } from "./glass-tea.js";

export const SIDE = { x: 892, w: 380 };
const ROWS = 10;
const ROW_H = 36;
const NOTES_Y = 40;
export const LENS_Y = 434;
const PAPER = "#fbf8ef";
const RULE = "#e2dccb";

/** A species id set as text runs: "SO4^2-(aq)" becomes SO, a small 4, a raised 2−. */
export function formulaRuns(id: string): TextRun[] {
  const bare = id.replace(/\((?:aq|s|l|g)\)$/, "");
  let body = bare;
  let charge = "";
  const caret = /^(.*)\^(\d*[+-])$/.exec(bare);
  const lone = /^([A-Z][a-z]?)(\d+[+-])$/.exec(bare);
  if (caret) [body, charge] = [caret[1] ?? "", caret[2] ?? ""];
  else if (lone) [body, charge] = [lone[1] ?? "", lone[2] ?? ""];
  else if (/[+-]$/.test(bare)) [body, charge] = [bare.slice(0, -1), bare.slice(-1)];
  const runs: TextRun[] = [];
  let prev = "";
  for (const part of body.split(/(\d+)/)) {
    if (part === "") continue;
    if (/^\d+$/.test(part) && prev !== "" && !/[*.·]$/.test(prev)) runs.push({ text: part, sub: true });
    else runs.push(part);
    prev = part;
  }
  if (charge !== "") runs.push({ text: charge.replace("-", "−").replace(/^1(?=[+−])/, ""), sup: true });
  return runs.length > 0 ? runs : [id];
}

// ---------------------------------------------------------------------------
// The notebook

const NOTE_STYLE: Readonly<Record<Note["kind"], Partial<TextOptions>>> = {
  did: { fill: SOFT },
  saw: { fill: INK },
  read: { fill: INK, fontWeight: 600 },
  guess: { fill: INK, fontStyle: "italic" },
  book: { fill: SOFT, fontStyle: "italic" },
  answer: { fill: INK },
};

export function visibleNotes(m: Model): readonly Note[] {
  const end = m.notes.length - m.scroll;
  return m.notes.slice(Math.max(0, end - ROWS), end);
}

/** The quiet mark on a line that rests on a record an agent wrote: a small open diamond, grey, not a control. */
function agentMark(d: DrawTools, x: number, y: number): Drawing {
  return d.polygon([[x, y - 4], [x + 3.5, y], [x, y + 4], [x - 3.5, y]], { stroke: SOFT, strokeWidth: 1.1 });
}

export function drawNotebook(d: DrawTools, m: Model): Drawing {
  const shown = visibleNotes(m);
  const small = { fontSize: 10.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT } as const;
  return [
    d.rect(SIDE.x - 12, 0, SIDE.w + 24, 800, { fill: PAPER }),
    d.line(SIDE.x - 12, 0, SIDE.x - 12, 800, { stroke: RULE, strokeWidth: 1.5 }),
    d.text("Notebook", { x: SIDE.x, y: 10 }, { fontSize: 18, fontFamily: SERIF, fill: INK }),
    d.text("Every reading is written here with its unit.", { x: SIDE.x + 96, y: 8 }, small),
    m.agentSeen && [agentMark(d, SIDE.x + 100, 28), d.text("rests on a record the lab's agent wrote", { x: SIDE.x + 108, y: 22 }, small)],
    Array.from({ length: ROWS + 1 }, (_, i) => d.line(SIDE.x, NOTES_Y + i * ROW_H, SIDE.x + SIDE.w, NOTES_Y + i * ROW_H, { stroke: RULE, strokeWidth: 1 })),
    shown.map((note, i) => {
      const y = NOTES_Y + i * ROW_H;
      const hover = m.over === `note-${note.n}`;
      return [
        note.kind === "answer" && d.rect(SIDE.x, y + 4, 3, ROW_H - 8, { fill: INK }),
        note.agent && agentMark(d, SIDE.x + 5, y + ROW_H / 2),
        d.text(String(note.n), { x: SIDE.x + 28, y: y + ROW_H / 2 }, { fontSize: 10, fontFamily: SANS, fill: "#a39c88", align: "right", valign: "middle" }),
        d.text(note.text, { x: SIDE.x + 34, y: y + 3, w: SIDE.w - 34 - (note.ref ? 52 : 0), h: ROW_H - 5 }, { fontSize: 12.5, fontFamily: SERIF, lineHeight: 1.18, fit: true, valign: "middle", ...NOTE_STYLE[note.kind] }),
        note.ref && tag(d, { x: SIDE.x + SIDE.w - 46, y: y + 8, w: 46, h: 20 }, "why?", { on: m.card === note.n, hover }),
      ];
    }),
    d.text(m.notes.length > ROWS ? `Lines ${shown[0]?.n ?? 1} to ${shown.at(-1)?.n ?? 1} of ${m.notes.at(-1)?.n ?? 1}` : "", { x: SIDE.x, y: NOTES_Y + ROWS * ROW_H + 12 }, { fontSize: 11, fontFamily: SANS, fill: SOFT }),
  ];
}

/** What changes the notebook's picture: a symbol is recorded again only when this does. */
export function notebookDeps(m: Model): string {
  return JSON.stringify([visibleNotes(m).map((x) => [x.n, x.text, x.ref !== null, x.agent]), m.card, m.over.startsWith("note-") ? m.over : "", m.notes.length, m.agentSeen]);
}

/** The parts of the notebook that take a press. */
export function notebookControls(d: DrawTools, m: Model): Drawing {
  return [
    visibleNotes(m).map((note, i) => note.ref && d.rect(SIDE.x + SIDE.w - 52, NOTES_Y + i * ROW_H + 4, 56, 28, { fill: "transparent", name: `note-${note.n}` })),
    d.buttons("nb", { x: SIDE.x + SIDE.w, y: NOTES_Y + ROWS * ROW_H + 4, corner: "top-right" }, [
      { key: "nb-older", label: "Older", disabled: m.notes.length - m.scroll <= ROWS },
      { key: "nb-newer", label: "Newer", disabled: m.scroll === 0 },
    ]),
  ];
}

// ---------------------------------------------------------------------------
// The record card

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-29T21:14:05Z" as "29 Dec 2026, 21:14 UTC"; "" when there is no time. */
function when(at: string | undefined): string {
  const t = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(at ?? "");
  return t ? ` on ${Number(t[3])} ${MONTHS[Number(t[2]) - 1] ?? ""} ${t[1] ?? ""}, ${t[4] ?? ""}:${t[5] ?? ""} UTC` : "";
}

const links = (sources: readonly string[]): string => (sources.length > 0 ? sources.map((src, i) => `[${i + 1}](${src})`).join(" ") : "none given");

/** Who wrote a record, when, and how far to trust it. */
function provenance(d: DrawTools, written: Written | undefined, record: Pick<Reaction, "confidence" | "sources">): string {
  const trust = `Confidence: ${record.confidence}. Sources: ${links(record.sources)}`;
  if (!written) return `From the book that ships with the bench. ${trust}`;
  const version = (written.version ?? 1) > 1 ? ` This is version ${written.version ?? 2}${written.note === undefined ? "" : `: ${d.escapeMarkdown(written.note)}`}.` : "";
  const checked = written.checkedBy === undefined ? " Not yet checked by a second model." : ` Checked since by a stronger model (${d.escapeMarkdown(written.checkedBy)}).`;
  return `**Written by the lab's agent** (${d.escapeMarkdown(written.by)})${when(written.at)}.${version}${checked} The program checked that it balances; it cannot check that it is true. ${trust}`;
}

function noneCard(d: DrawTools, m: Model, book: Book, bay: string, none: NoReaction): string {
  const [a, b] = none.pair.map((id) => `${d.escapeMarkdown(findSpecies(book, id)?.name ?? id)} (${prettyFormula(id)})`);
  const trust = { confidence: none.confidence, sources: none.sources ?? [] };
  let who = provenance(d, none.written, trust);
  if (none.rule !== undefined) who = `**Written by a rule in the program**, with no agent asked: sodium, potassium and nitrate ions take no part, outside a short list of exceptions. Confidence: ${none.confidence}. Sources: ${links(none.sources ?? [])}`;
  else if (none.implied === true) who = `**Nobody stated this pair.** The lab's agent was asked what reacts in this vessel${when(none.written?.at)} and named nothing for these two, so the program wrote that down. Confidence: ${none.confidence}.${none.written?.checkedBy === undefined ? " Not yet checked by a second model." : ` Checked since by a stronger model (${d.escapeMarkdown(none.written.checkedBy)}).`}`;
  const opinion = m.words[`opinion:${none.id}`];
  const doubt = m.doubt?.noneId === none.id ? "A second opinion has been asked for." : m.agentSeen ? "[I think something should happen here](#msg:doubt)" : "";
  return [
    `**${d.escapeMarkdown(bay)}: nothing happens between**`,
    `${a ?? ""} and ${b ?? ""}`,
    `**Why.** ${d.escapeMarkdown(none.why)}`,
    who,
    opinion === undefined ? doubt : `**Second opinion.** ${d.escapeMarkdown(opinion)}`,
    "Other pairs in the glass may have their own records; this is the one the notebook line rests on.",
  ].filter((line) => line !== "").join("\n\n");
}

function heatLine(r: Reaction, book: Book): string {
  const heat = reactionHeat(r, book);
  if (heat.dH === null) return "**Heat.** Not known for this reaction, so the thermometer shows only what the mixing itself does.";
  const how = heat.from === "hess" ? "worked out by the program from the heats of formation of everything in the equation" : "the record's own figure";
  return `**Heat.** ${heat.dH < 0 ? "Gives out" : "Takes in"} ${Math.abs(heat.dH).toFixed(1)} kJ for each mole of the equation as written (${how}).`;
}

/** The record behind a notebook line, as Markdown for the card. */
export function cardMarkdown(d: DrawTools, m: Model, note: Note): string {
  const book = bookOf(m.extra);
  const ref = note.ref;
  if (!ref) return "";
  if (ref.type === "none") {
    const none = book.none.find((x) => x.id === ref.id);
    return none ? noneCard(d, m, book, ref.bay, none) : "This record is no longer in the book: a correction replaced it.";
  }
  const r = findReaction(book, ref.id);
  if (!r) return "This record is no longer in the book: a correction replaced it.";
  const equation = r.equation.split(" ").map((part) => (/[A-Za-z]/.test(part) ? prettyFormula(part) : part === "->" ? "→" : part)).join(" ");
  const partner = m.words[r.id];
  const ask = m.why?.reactionId === r.id ? "The lab partner has been asked." : m.agentSeen ? "[Ask the lab partner why](#msg:why)" : "";
  return [
    `**${d.escapeMarkdown(ref.bay)}** · ${r.kind}${r.rate === "instant" ? "" : `, ${r.rate}`}`,
    `### ${equation}`,
    `**Why.** ${d.escapeMarkdown(r.why)}`,
    r.realLife === "" ? "" : `**In real life.** ${d.escapeMarkdown(r.realLife)}`,
    heatLine(r, book),
    r.observe === "" ? "" : `**${r.written ? "The agent's" : "The book's"} own note of what to expect** (the notebook line was written by the program from what happened in the glass): ${d.escapeMarkdown(r.observe)}`,
    provenance(d, r.written, r),
    partner === undefined ? ask : `**The lab partner adds.** ${d.escapeMarkdown(partner)}`,
  ].filter((line) => line !== "").join("\n\n");
}

// ---------------------------------------------------------------------------
// The label card: what a bottle's label would say, from its records

const BAND = { x: 150, y: 334, w: 580, h: 70 };

function labelLines(m: Model, slot: number): string[] {
  const book = bookOf(m.extra);
  const item = m.shelf[slot];
  const stock = item ? findStock(book, item.stock) : undefined;
  if (!item || !stock) return [];
  if (item.alias !== null) return [`liquid ${item.alias}`, "No label. One of the three unknowns.", "Hazard: treat it as an irritant until you know what it is."];
  const parts = stock.contains.map((part) => {
    const sp = findSpecies(book, part.species);
    return sp?.name ?? part.species;
  });
  const what = stock.form === "solution" ? `In the bottle: ${parts.join(" and ")}, in water at ${String(stock.molarity ?? 0)} mol/L.`
    : stock.form === "liquid" ? `In the bottle: ${parts.join(" and ")}.` : `In the jar: ${parts.join(" and ")}${stock.form === "metal" ? ", a metal" : ", a solid"}.`;
  const own = stock.contains.map((part) => findSpecies(book, part.species)?.hazard ?? "").filter((h) => h !== "");
  const hazard = stock.hazard !== "" ? stock.hazard : own.length > 0 ? own.join("; ") : "none recorded";
  const who = stock.written ? ` Label written by the lab's agent (${stock.written.by})${when(stock.written.at)}.` : "";
  return [stock.label, what, `Hazard: ${hazard}.${stock.note === undefined || stock.note === "" ? "" : ` ${stock.note}`}${who}`];
}

/** The slot between shelf and bench: the label of the bottle held or pointed at. */
export function drawLabel(d: DrawTools, m: Model, slot: number): Drawing {
  const lines = slot >= 0 ? labelLines(m, slot) : [];
  if (lines.length === 0) {
    return d.text("A bottle you pick up shows its label here: what is in it, and its hazard line.", { x: BAND.x, y: BAND.y, w: BAND.w, h: 24 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: "#4d5866", align: "center", valign: "middle" });
  }
  return [
    d.rect(BAND.x, BAND.y + 2, 3, BAND.h - 4, { fill: "#b9ae93" }),
    d.text(lines[0] ?? "", { x: BAND.x + 14, y: BAND.y, w: BAND.w - 14, h: 20 }, { fontSize: 15, fontFamily: SERIF, fontWeight: 600, fill: INK, valign: "middle", fit: true, wrap: false }),
    d.text(lines[1] ?? "", { x: BAND.x + 14, y: BAND.y + 21, w: BAND.w - 14, h: 18 }, { fontSize: 12.5, fontFamily: SERIF, fill: INK, valign: "middle", fit: true, wrap: false }),
    d.text(lines[2] ?? "", { x: BAND.x + 14, y: BAND.y + 40, w: BAND.w - 14, h: 30 }, { fontSize: 12.5, fontFamily: SERIF, fill: INK, lineHeight: 1.2, fit: true }),
  ];
}

// ---------------------------------------------------------------------------
// The lens

const DOT_COLORS = ["#4f7cac", "#c08a3e", "#7d5ba6", "#5a9a78", "#b5596b", "#6e7b8b", "#97a84a", "#3f97ab", "#a8705a"];
const DOTS = 46;
const ROLES = ["made", "left", "short", "plain"] as const;
type Role = (typeof ROLES)[number];

interface Kind { id: string; name: string; mol: number; color: string; charge: number; solid: boolean; count: number; role: Role }

function roleOf(bay: Bay, id: string): Role {
  if (bay.left.includes(id)) return "left";
  if (bay.short.includes(id)) return "short";
  return bay.made.includes(id) ? "made" : "plain";
}

function kindsOf(bay: Bay, book: Book): { kinds: Kind[]; traces: string[] } {
  const lines = contentsOf(bay.v, book).filter((l) => l.species !== "H2O(l)" && l.mol > 0);
  const dissolved = lines.filter((l) => findSpecies(book, l.species)?.phase !== "s").reduce((sum, l) => sum + l.mol, 0);
  const all = lines.reduce((sum, l) => sum + l.mol, 0);
  const perMol = dissolved > 0 ? DOTS / dissolved : 30 / Math.max(1e-12, all);
  const kinds: Kind[] = [];
  const traces: string[] = [];
  let plain = 0;
  for (const l of lines) {
    const sp = findSpecies(book, l.species);
    if (!sp) continue;
    const solid = sp.phase === "s";
    const raw = l.mol * perMol;
    if (raw < 0.2) { traces.push(sp.name); continue; }
    const color = solid || sp.look.tint > 0.05 ? sp.look.color : DOT_COLORS[plain++ % DOT_COLORS.length] ?? "#888888";
    kinds.push({ id: sp.id, name: sp.name, mol: l.mol, color: sp.indicator === undefined ? color : "#9b9b9b", charge: sp.charge, solid, count: Math.max(1, Math.round(Math.min(solid ? 40 : 60, raw))), role: roleOf(bay, sp.id) });
  }
  return { kinds: kinds.toSorted((a, b) => b.mol - a.mol), traces };
}

function dot(d: DrawTools, x: number, y: number, k: Kind): Drawing {
  const mark = { stroke: "#ffffff", strokeWidth: 1.4 };
  if (k.solid) return d.rect(x - 5, y - 5, 10, 10, { fill: k.color, stroke: INK, strokeWidth: 0.8 });
  return [
    d.circle(x, y, 5.5, { fill: k.color, stroke: "#00000033", strokeWidth: 0.8 }),
    k.charge !== 0 && d.line(x - 2.8, y, x + 2.8, y, mark),
    k.charge > 0 && d.line(x, y - 2.8, x, y + 2.8, mark),
  ];
}

function lensField(d: DrawTools, kinds: readonly Kind[], cx: number, cy: number, r: number): Drawing {
  const free = kinds.filter((k) => !k.solid).flatMap((k) => Array.from({ length: k.count }, () => k));
  const solid = kinds.filter((k) => k.solid).flatMap((k) => Array.from({ length: k.count }, () => k));
  const perRow = 7;
  const rows = Math.ceil(solid.length / perRow);
  const floor = cy + r - 14;
  // Dissolved particles are spread evenly through the disc and mixed; solids sit packed at the bottom.
  const squash = rows > 0 ? (2 * r - 20 - rows * 11) / (2 * r) : 1;
  const order = free.map((k, i) => ({ k, key: scatter(i, 61) })).toSorted((a, b) => a.key - b.key);
  const disc = Array.from({ length: 48 }, (_, i): [number, number] => [cx + Math.cos((i / 48) * Math.PI * 2) * r, cy + Math.sin((i / 48) * Math.PI * 2) * r]);
  return d.clip(disc, [
    d.circle(cx, cy, r, { fill: "#e3eef4" }),
    order.map(({ k }, i) => {
      const a = i * 2.39996;
      const rad = (r - 9) * Math.sqrt((i + 0.5) / order.length);
      return dot(d, cx + Math.cos(a) * rad, cy - r + (Math.sin(a) * rad + r) * squash, k);
    }),
    solid.map((k, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, solid.length - row * perRow);
      return dot(d, cx - (inRow - 1) * 5.5 + (i % perRow) * 11, floor - row * 11, k);
    }),
  ]);
}

const ROLE_HEADS: Readonly<Record<Role, string>> = {
  made: "Made here",
  left: "Left over, did not react",
  short: "Left: this reaction stops part way",
  plain: "Took no part",
};

interface LegendRow { head: string; kind: Kind | null; h: number }

/** The legend's rows: the kinds grouped by what they were to the reactions in this glass, cut to what the window holds. */
function legendRows(kinds: readonly Kind[], reacted: boolean, room: number): { rows: LegendRow[]; hidden: number } {
  const rows: LegendRow[] = [];
  let used = 0;
  let shown = 0;
  for (const role of ROLES) {
    const mine = kinds.filter((k) => k.role === role);
    if (mine.length === 0) continue;
    const head = reacted ? 16 : 0;
    if (used + head + 19 > room) break;
    if (reacted) rows.push({ head: ROLE_HEADS[role], kind: null, h: 16 });
    used += head;
    for (const kind of mine) {
      if (used + 19 > room) break;
      rows.push({ head: "", kind, h: 19 });
      used += 19;
      shown += 1;
    }
  }
  return { rows, hidden: kinds.length - shown };
}

export function drawLens(d: DrawTools, m: Model): Drawing {
  const book = bookOf(m.extra);
  const bay = m.bays.find((b) => b.id === m.lens);
  const [cx, cy, r] = [SIDE.x + 62, LENS_Y + 92, 60];
  const head = [
    d.line(SIDE.x, LENS_Y, SIDE.x + SIDE.w, LENS_Y, { stroke: RULE, strokeWidth: 1.5 }),
    d.text(bay ? `Through the lens: ${bay.label}` : "Through the lens", { x: SIDE.x, y: LENS_Y + 6 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
  ];
  if (!bay) {
    return [head, d.circle(cx, cy, r, { stroke: RULE, strokeWidth: 1.5, strokeDasharray: [4, 4] }),
      d.text("Nothing under the lens. Pick the lens up from the tray, then press a beaker or tube. It shows what is in the liquid as dots: a model, not a photograph.", { x: SIDE.x + 148, y: LENS_Y + 44, w: 228, h: 120 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.3 })];
  }
  const { kinds, traces } = kindsOf(bay, book);
  const lx = SIDE.x + 136;
  const { rows, hidden } = legendRows(kinds, bay.made.length + bay.left.length + bay.short.length > 0, 124);
  let y = LENS_Y + 28;
  const legend = rows.map((row) => {
    const top = y;
    y += row.h;
    const k = row.kind;
    if (!k) return d.text(row.head, { x: lx, y: top + 3 }, { fontSize: 11, fontFamily: SANS, fontWeight: 600, fill: SOFT });
    return [
      dot(d, lx + 7, top + 9, k),
      d.text(formulaRuns(k.id), { x: lx + 18, y: top + 13.5 }, { fontSize: 12.5, fontFamily: SANS, fill: INK, valign: "baseline" }),
      d.text(`${k.solid ? "solid " : ""}${k.name}`, { x: lx + 92, y: top + 2, w: 126, h: 15 }, { fontSize: 11.5, fontFamily: SANS, fill: SOFT, fit: true, wrap: false, valign: "middle" }),
      d.text(`${k.count}`, { x: SIDE.x + SIDE.w, y: top + 2, h: 15 }, { fontSize: 11.5, fontFamily: SANS, fill: INK, align: "right", valign: "middle" }),
    ];
  });
  return [
    head,
    lensField(d, kinds, cx, cy, r),
    d.circle(cx, cy, r, { stroke: INK, strokeWidth: 3 }),
    kinds.length === 0 && d.text(bay.now.mL > 0.01 ? "Only water." : "Empty.", { x: cx, y: cy }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center", valign: "middle" }),
    legend,
    kinds.length > 0 && d.text("dots", { x: SIDE.x + SIDE.w, y: LENS_Y + 9 }, { fontSize: 10.5, fontFamily: SANS, fill: SOFT, align: "right" }),
    d.text(`${hidden > 0 ? `And ${hidden} more ${hidden === 1 ? "kind" : "kinds"}. ` : ""}${traces.length > 0 ? `Too few to draw: ${traces.slice(0, 2).join(", ")}${traces.length > 2 ? " and others" : ""}. ` : ""}Each dot stands for the same number of particles; + and − mark charge. Water is left out: it would be thousands of dots.`,
      { x: SIDE.x, y: LENS_Y + 153, w: SIDE.w, h: 24 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.05, fit: true }),
  ];
}

// ---------------------------------------------------------------------------
// The lab partner and the stockroom's request box

export function drawPartner(d: DrawTools, m: Model): Drawing {
  const y = 612;
  if (!m.agentSeen && m.say === null) return null;
  const quiet = m.agentName === "" ? "" : "Sitting beside you. Speaks seldom, and only in questions.";
  return [
    d.line(SIDE.x, y, SIDE.x + SIDE.w, y, { stroke: RULE, strokeWidth: 1.5 }),
    d.text("Lab partner", { x: SIDE.x, y: y + 6 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    d.text(m.busy ? "the lab is looking something up…" : m.agentName === "" ? "" : "attached: one model writes each entry, a second checks it", { x: SIDE.x + 100, y: y + 6, w: SIDE.w - 100, h: 16 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle", fit: true, wrap: false }),
    d.text(m.say ? m.say.text : quiet, { x: SIDE.x, y: y + 26, w: SIDE.w, h: 42 }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: m.say ? "normal" : "italic", fill: m.say ? INK : SOFT, lineHeight: 1.2, fit: true }),
  ];
}

export function drawAsk(d: DrawTools, m: Model): Drawing {
  const y = 684;
  const idle = m.agentSeen ? "A lab agent is minding the stockroom. A new bottle takes a few seconds." : "No lab agent is attached, so the stockroom takes no orders. Everything on the bench still works.";
  return [
    d.line(SIDE.x, y, SIDE.x + SIDE.w, y, { stroke: RULE, strokeWidth: 1.5 }),
    d.text("Ask for a bottle the stockroom does not have", { x: SIDE.x, y: y + 6 }, { fontSize: 14, fontFamily: SERIF, fill: INK }),
    m.agentSeen && d.buttons("ask", { x: SIDE.x + SIDE.w, y: y + 30, corner: "top-right" }, [{ key: "send", label: "Send" }]),
    d.text(m.roomStatus !== "" && !m.room ? m.roomStatus : idle, { x: SIDE.x, y: y + (m.agentSeen ? 70 : 30), w: SIDE.w, h: 40 }, { fontSize: 11.5, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, lineHeight: 1.25, fit: true }),
  ];
}

// ---------------------------------------------------------------------------
// The stockroom

export function drawRoom(d: DrawTools, m: Model): Drawing {
  const book = bookOf(m.extra);
  const box = { x: 6, y: 100, w: 868, h: 502 };
  const cols = 8;
  const cell = { w: 106, h: 74 };
  const out = m.shelf.filter((s) => s !== null).length;
  return [
    d.group({ name: "room-back" }, d.roundRect(box.x, box.y, box.w, box.h, 8, { fill: "#f7f4ec", stroke: INK, strokeWidth: 2 })),
    d.text("Stockroom", { x: box.x + 16, y: box.y + 10 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    d.text(m.roomStatus !== "" ? m.roomStatus : `Press a label to put that bottle out on the shelf, or to put it back. Filled labels are out now: ${out} of 10 places.`, { x: box.x + 124, y: box.y + 16 }, { fontSize: 12.5, fontFamily: SERIF, fontStyle: "italic", fill: m.roomStatus !== "" ? INK : SOFT }),
    d.buttons("room", { x: box.x + box.w - 12, y: box.y + 8, corner: "top-right" }, [{ key: "room-close", label: "Close the stockroom" }]),
    book.stocks.slice(0, 48).map((s, i) => {
      const x = box.x + 10 + (i % cols) * cell.w;
      const y = box.y + 50 + Math.floor(i / cols) * cell.h;
      const look = stockLook(book, s.id);
      const on = m.shelf.some((it) => it?.stock === s.id && it.alias === null);
      const form = s.form === "metal" ? "metal" : s.form === "solid" ? "jar" : "bottle";
      return d.group({ name: `room-${s.id}` }, [
        drawBottle(d, x + 17, y + 60, { ...look, form, letter: "" }, 0.6),
        tag(d, { x: x + 32, y: y + 16, w: 70, h: 44 }, labelOf(book, { stock: s.id, alias: null }).replace("phenolph", "phenol-\nph"), { on, hover: m.over === `room-${s.id}`, size: 11 }),
        s.written !== undefined && d.text("from the agent", { x: x + 67, y: y + 3 }, { fontSize: 10, fontFamily: SANS, fill: SOFT, align: "center" }),
      ]);
    }),
  ];
}
