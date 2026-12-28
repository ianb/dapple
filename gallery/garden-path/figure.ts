// Garden path. Some sentences are grammatical and still trip nearly every reader: "The old man the boats." Reading
// builds a structure word by word, long before the sentence ends, and these sentences reward the wrong structure
// until the last moment. Here the words arrive one at a time and the tree is drawn as it is built. At the fork the
// reader says what the words mean so far. If they take the bait, the next word has nowhere to go, and the tree is
// torn down and built again in front of them. Blue is kept for what takes a press: the three sentence buttons, the
// button for the next word, the two answers at the fork and the link that starts again. Nothing else is blue.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools, Vec2, Wake } from "@ianb/dapple";

export const size = { width: 960, height: 560 };
export const accepts = {
  time: "request",
  pointer: ["down", "hover"],
  keys: ["ArrowRight", " "], hint: "Space or → for the next word", hintCorner: "top-right",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#cfc8b6";
const BROKEN = "#c2452d";
const FRESH = "#3d7d4f";
/** Only what can be pressed is this color. */
const TOUCH = "#2a66a8";
const TINT = `color-mix(in srgb, ${TOUCH} 12%, ${PAPER})`;
const SERIF = "Georgia, serif";

const NAMES: Readonly<Record<string, string>> = {
  S: "sentence", NP: "noun phrase", VP: "verb phrase", PP: "phrase", RC: "clause",
  Det: "article", Adj: "adjective", N: "noun", V: "verb", P: "preposition",
};

/** One moment of reading: how many words have arrived, the structure so far (bracketed; several trees if something dangles), and what to say. */
interface Frame { readonly words: number; readonly tree: string; readonly says: string; readonly stuck?: true }
interface Fork { readonly ask: string; readonly bait: string; readonly other: string }
interface Sentence {
  readonly tab: string;
  readonly words: readonly string[];
  /** Frames before the fork, then the two ways on: taking the bait, and not. */
  readonly start: readonly Frame[];
  readonly fork: Fork;
  readonly baited: readonly Frame[];
  readonly wary: readonly Frame[];
  readonly plain: string;
}

const SENTENCES: readonly Sentence[] = [
  {
    tab: "The old man…",
    words: ["The", "old", "man", "the", "boats."],
    start: [
      { words: 1, tree: "(NP (Det))", says: "An article. A noun phrase has begun, and a noun is owed." },
      { words: 2, tree: "(NP (Det) (Adj))", says: "“Old” looks like an adjective on its way to a noun." },
    ],
    fork: { ask: "“The old man” arrives. Who is this about?", bait: "An elderly man", other: "Old people, who man something" },
    baited: [
      { words: 3, tree: "(S (NP (Det) (Adj) (N)))", says: "The noun arrives and the phrase closes: an old man. Now for what he did." },
      { words: 4, tree: "(S (NP (Det) (Adj) (N))) (Det)", stuck: true, says: "Another “the”, and no verb yet. Nothing in “the old man” can take it. The reading has to be given up." },
      { words: 4, tree: "(S (NP (Det) (N)) (VP (V) (NP (Det))))", says: "Back up. “The old” are the old people, the adjective standing as a noun, and “man” is what they do, as a crew mans a ship." },
      { words: 5, tree: "(S (NP (Det) (N)) (VP (V) (NP (Det) (N))))", says: "The old are the ones who man the boats." },
    ],
    wary: [
      { words: 3, tree: "(S (NP (Det) (N)) (VP (V)))", says: "You did not take the bait. Most readers do: “old man” is too familiar a pair to pull apart." },
      { words: 4, tree: "(S (NP (Det) (N)) (VP (V) (NP (Det))))", says: "“The” opens the thing being manned. It has somewhere to go." },
      { words: 5, tree: "(S (NP (Det) (N)) (VP (V) (NP (Det) (N))))", says: "The old are the ones who man the boats." },
    ],
    plain: "The old are the ones who man the boats.",
  },
  {
    tab: "The horse raced…",
    words: ["The", "horse", "raced", "past", "the", "barn", "fell."],
    start: [
      { words: 1, tree: "(NP (Det))", says: "An article. A noun is owed." },
      { words: 2, tree: "(NP (Det) (N))", says: "A horse. Now for what it did." },
    ],
    fork: { ask: "“The horse raced” arrives. What happened?", bait: "The horse ran fast", other: "Somebody raced the horse" },
    baited: [
      { words: 3, tree: "(S (NP (Det) (N)) (VP (V)))", says: "“Raced” is the main verb: the horse raced. The sentence could stop here." },
      { words: 4, tree: "(S (NP (Det) (N)) (VP (V) (PP (P))))", says: "Past something." },
      { words: 5, tree: "(S (NP (Det) (N)) (VP (V) (PP (P) (NP (Det)))))", says: "Past the…" },
      { words: 6, tree: "(S (NP (Det) (N)) (VP (V) (PP (P) (NP (Det) (N)))))", says: "The horse raced past the barn. Every part is closed. This is a whole sentence." },
      { words: 7, tree: "(S (NP (Det) (N)) (VP (V) (PP (P) (NP (Det) (N))))) (V)", stuck: true, says: "“Fell”? The sentence was finished. A second main verb has no place in it." },
      { words: 7, tree: "(S (NP (NP (Det) (N)) (RC (V) (PP (P) (NP (Det) (N))))) (VP (V)))", says: "Back up. “Raced past the barn” describes the horse, as in “the horse ridden past the barn”. The verb was “fell” all along." },
    ],
    wary: [
      { words: 3, tree: "(NP (NP (Det) (N)) (RC (V)))", says: "You did not take the bait: the horse that was raced. Almost nobody reads it this way first." },
      { words: 4, tree: "(NP (NP (Det) (N)) (RC (V) (PP (P))))", says: "Raced past something." },
      { words: 5, tree: "(NP (NP (Det) (N)) (RC (V) (PP (P) (NP (Det)))))", says: "Past the…" },
      { words: 6, tree: "(NP (NP (Det) (N)) (RC (V) (PP (P) (NP (Det) (N)))))", says: "The horse that was raced past the barn. Still only a noun phrase: a verb is owed." },
      { words: 7, tree: "(S (NP (NP (Det) (N)) (RC (V) (PP (P) (NP (Det) (N))))) (VP (V)))", says: "And here it is. The horse that was raced past the barn fell." },
    ],
    plain: "The horse that was raced past the barn fell.",
  },
  {
    tab: "Fat people eat…",
    words: ["Fat", "people", "eat", "accumulates."],
    start: [
      { words: 1, tree: "(NP (Adj))", says: "“Fat”, at the start of a sentence. An adjective, most likely, with a noun to follow." },
    ],
    fork: { ask: "“Fat people” arrives. What is this about?", bait: "People who are fat", other: "Fat, the stuff, that people…" },
    baited: [
      { words: 2, tree: "(NP (Adj) (N))", says: "Fat people: an adjective and its noun." },
      { words: 3, tree: "(S (NP (Adj) (N)) (VP (V)))", says: "Fat people eat. A whole sentence already." },
      { words: 4, tree: "(S (NP (Adj) (N)) (VP (V))) (V)", stuck: true, says: "“Accumulates”? There is a verb already, and it had a plural subject. This one wants a single thing." },
      { words: 4, tree: "(S (NP (N) (RC (NP (N)) (V))) (VP (V)))", says: "Back up. “Fat” is the stuff, and “people eat” describes it: the fat that people eat." },
    ],
    wary: [
      { words: 2, tree: "(NP (N) (RC (NP (N))))", says: "You did not take the bait. English lets “that” go missing, and few readers expect it to." },
      { words: 3, tree: "(NP (N) (RC (NP (N)) (V)))", says: "Fat that people eat. A noun phrase, still owed its verb." },
      { words: 4, tree: "(S (NP (N) (RC (NP (N)) (V))) (VP (V)))", says: "The fat that people eat accumulates." },
    ],
    plain: "The fat that people eat accumulates.",
  },
];

interface Node { readonly id: string; readonly label: string; readonly from: number; readonly to: number; readonly kids: readonly Node[] }

/** Read a bracketed forest. Leaves take the words in order. */
function parse(text: string): Node[] {
  const tokens = text.replaceAll("(", " ( ").replaceAll(")", " ) ").split(" ").filter((t) => t !== "");
  let at = 0;
  let word = 0;
  const node = (): Node => {
    at += 1; // "("
    const label = tokens[at] ?? "";
    at += 1;
    const kids: Node[] = [];
    while (tokens[at] === "(") kids.push(node());
    at += 1; // ")"
    const from = kids[0]?.from ?? word;
    const to = kids.at(-1)?.to ?? word;
    if (kids.length === 0) word += 1;
    return { id: `${label}:${from}-${to}`, label, from, to, kids };
  };
  const out: Node[] = [];
  while (at < tokens.length) out.push(node());
  return out;
}

interface Model {
  readonly sentence: number;
  /** "start" before the fork is answered. */
  readonly way: "start" | "baited" | "wary";
  readonly step: number;
  readonly asking: boolean;
  /** The frame being left, for the move between structures. */
  readonly before: string;
  readonly moved: number | "due" | "still";
  readonly now: number;
  /** The name of the button the pointer is over, or "". */
  readonly over: string;
}

export function init(): Model {
  return { sentence: 0, way: "start", step: 0, asking: false, before: "", moved: "still", now: 0, over: "" };
}

const sentenceOf = (m: DeepReadonly<Model>): Sentence => SENTENCES[m.sentence] ?? SENTENCES[0] ?? { tab: "", words: [], start: [], fork: { ask: "", bait: "", other: "" }, baited: [], wary: [], plain: "" };
const framesOf = (m: DeepReadonly<Model>): readonly Frame[] => sentenceOf(m)[m.way];
const frameOf = (m: DeepReadonly<Model>): Frame => framesOf(m)[m.step] ?? { words: 0, tree: "", says: "" };
const finished = (m: DeepReadonly<Model>): boolean => m.way !== "start" && m.step >= framesOf(m).length - 1;
const MOVE = 36;

function go(m: Model, to: Partial<Model>): Model {
  return { ...m, ...to, before: m.asking ? m.before : frameOf(m).tree, moved: "due" };
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  switch (msg.type) {
    case "tick":
      if (m.moved === "due") return { ...m, moved: msg.tick, now: msg.tick };
      if (m.moved === "still") return m;
      return msg.tick - m.moved >= MOVE ? { ...m, moved: "still", now: msg.tick } : { ...m, now: msg.tick };
    case "key":
      return msg.phase === "down" ? press(m, "next", u) : m;
    case "pointer": {
      if (msg.phase === "down") return press(m, msg.target ?? "", u);
      const over = msg.phase === "leave" ? "" : msg.target ?? "";
      return over === m.over ? m : { ...m, over };
    }
  }
}

/** A press on a named button, or the key that stands for "next". */
function press(m: Model, name: string, u: UpdateTools<typeof accepts>): Model {
  if (name.startsWith("tab-")) { u.handled("sentence"); return { ...init(), sentence: Number(name.slice(4)), now: m.now, over: m.over }; }
  if (name === "restart") { u.handled("restart"); return { ...init(), sentence: m.sentence, now: m.now, over: m.over }; }
  if (m.asking && (name === "bait" || name === "other")) { u.handled(name === "bait" ? "took-the-bait" : "stayed-wary"); return go(m, { way: name === "bait" ? "baited" : "wary", step: 0, asking: false }); }
  if (name !== "next" || m.asking || finished(m)) return m;
  u.handled("next-word");
  if (m.way === "start" && m.step >= framesOf(m).length - 1) return { ...m, asking: true, before: frameOf(m).tree };
  return go(m, { step: m.step + 1 });
}

export function wake(m: DeepReadonly<Model>): Wake {
  return m.moved === "still" ? "never" : "next";
}

export function summary(m: DeepReadonly<Model>) {
  const s = sentenceOf(m);
  const shown = m.asking ? frameOf(m).words + 1 : frameOf(m).words;
  return { sentence: s.words.join(" "), read: s.words.slice(0, shown).join(" "), way: m.way, stuck: frameOf(m).stuck === true, finished: finished(m) };
}

const LEAF_Y = 352;
const LEVEL = 46;
const TEXT_Y = 384;
const FONT_SIZE = 40;
const WORD_GAP = 16;

interface Spot { readonly node: Node; readonly at: Vec2; readonly parent: string; readonly loose: boolean }

function layout(forest: readonly Node[], xs: readonly number[]): Map<string, Spot> {
  const out = new Map<string, Spot>();
  const place = (node: Node, parent: string, loose: boolean): { x: number; level: number } => {
    if (node.kids.length === 0) {
      out.set(node.id, { node, at: [xs[node.from] ?? 0, LEAF_Y], parent, loose });
      return { x: xs[node.from] ?? 0, level: 0 };
    }
    const kids = node.kids.map((k) => place(k, node.id, loose));
    const x = ((kids[0]?.x ?? 0) + (kids.at(-1)?.x ?? 0)) / 2;
    const level = 1 + Math.max(...kids.map((k) => k.level));
    out.set(node.id, { node, at: [x, LEAF_Y - level * LEVEL], parent, loose });
    return { x, level };
  };
  for (const [i, root] of forest.entries()) place(root, "", i > 0);
  return out;
}

/** A drawn button: a filled pill, or a tinted one with a blue edge. Under the pointer it is a little larger. */
function chip(d: DrawTools, name: string, label: string, box: { x: number; y: number; w: number; h?: number }, o: { solid: boolean; over: boolean }): Drawing {
  const grow = o.over ? 2 : 0;
  const h = box.h ?? 38;
  return d.group({ name, hitPad: 4 }, [
    d.roundRect(box.x - grow, box.y - grow, box.w + grow * 2, h + grow * 2, h / 2 + grow, { fill: o.solid ? TOUCH : o.over ? `color-mix(in srgb, ${TOUCH} 24%, ${PAPER})` : TINT, stroke: TOUCH, strokeWidth: o.over ? 2.5 : 1.5 }),
    d.text(label, { x: box.x + box.w / 2, y: box.y + h / 2 }, { fontSize: 15, fontFamily: SERIF, fill: o.solid ? PAPER : TOUCH, align: "center", valign: "middle" }),
  ]);
}

/** Where the tree is between the structure being left and the one being built. */
interface Move { readonly now: Map<string, Spot>; readonly was: Map<string, Spot>; readonly t: number; readonly ease: number }

/** The middle of each word. Every word has its place from the start, so nothing shifts as they arrive. */
function wordPlaces(d: DrawTools, s: Sentence): number[] {
  const widths = s.words.map((w) => d.textWidth(w, { fontSize: FONT_SIZE, fontFamily: SERIF }));
  let x = (size.width - widths.reduce((a, w) => a + w + WORD_GAP, -WORD_GAP)) / 2;
  return widths.map((w) => { const mid = x + w / 2; x += w + WORD_GAP; return mid; });
}

/** The tree: what is going, fading out; then what stays or arrives. */
function drawTree(d: DrawTools, move: Move): Drawing[] {
  const { now, was, t, ease } = move;
  const tree: Drawing[] = [];
  const spotAt = (id: string): Vec2 | undefined => {
    const to = now.get(id)?.at;
    const from = was.get(id)?.at;
    if (to === undefined) return from;
    return from === undefined ? to : [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease];
  };
  for (const [id, spot] of was) {
    if (now.has(id) || t >= 1) continue;
    const up = was.get(spot.parent)?.at;
    const fade = 1 - ease;
    if (up !== undefined) tree.push(d.line(up[0], up[1] + 9, spot.at[0], spot.at[1] - 9, { stroke: BROKEN, strokeWidth: 1.5, opacity: fade }));
    tree.push(d.text(NAMES[spot.node.label] ?? spot.node.label, { x: spot.at[0], y: spot.at[1] }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: `color-mix(in srgb, ${BROKEN} ${Math.round(fade * 100)}%, ${PAPER})`, align: "center", valign: "middle", overlay: true }));
  }
  for (const [id, spot] of now) {
    const at = spotAt(id) ?? spot.at;
    const fresh = !was.has(id);
    const show = fresh ? ease : 1;
    const color = spot.loose ? BROKEN : fresh && t < 1 ? FRESH : INK;
    const up = spotAt(spot.parent);
    if (up !== undefined) tree.push(d.line(up[0], up[1] + 9, at[0], at[1] - 9, { stroke: color, strokeWidth: 1.5, opacity: show }));
    tree.push(d.text(NAMES[spot.node.label] ?? spot.node.label, { x: at[0], y: at[1] }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: `color-mix(in srgb, ${color} ${Math.round(show * 100)}%, ${PAPER})`, align: "center", valign: "middle", overlay: true }));
    if (spot.loose && spot.node.kids.length === 0) tree.push(d.text("?", { x: at[0], y: at[1] - 34 }, { fontSize: 26, fontFamily: SERIF, fill: BROKEN, align: "center", valign: "middle" }));
  }
  return tree;
}

/** The sentences to choose from, along the top: three buttons, the chosen one filled. */
function drawTabs(d: DrawTools, m: DeepReadonly<Model>): Drawing {
  return [
    d.text("Sentence", { x: 60, y: 37 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    SENTENCES.map((one, i) => chip(d, `tab-${i}`, one.tab, { x: 134 + i * 180, y: 20, w: 168, h: 34 }, { solid: i === m.sentence, over: m.over === `tab-${i}` })),
  ];
}

/** The words that have arrived, and a rule for each one still to come. */
function drawWords(d: DrawTools, m: DeepReadonly<Model>, xs: readonly number[]): Drawing {
  const s = sentenceOf(m);
  const frame = frameOf(m);
  const arrived = m.asking ? frame.words + 1 : frame.words;
  return [
    s.words.map((w, i) => i < arrived && d.text(w, { x: xs[i] ?? 0, y: TEXT_Y }, { fontSize: FONT_SIZE, fontFamily: SERIF, fill: frame.stuck === true && i === arrived - 1 ? BROKEN : INK, align: "center" })),
    s.words.map((_, i) => i >= arrived && d.line((xs[i] ?? 0) - 14, TEXT_Y + 40, (xs[i] ?? 0) + 14, TEXT_Y + 40, { stroke: RULE, strokeWidth: 2 })),
  ];
}

/** What the reading says and the button for the next word. */
function drawSays(d: DrawTools, m: DeepReadonly<Model>, torn: number): Drawing {
  const frame = frameOf(m);
  const arrived = frame.words;
  const done = finished(m);
  const again = "read it again from the start";
  const againWidth = d.textWidth(again, { fontSize: 14, fontFamily: SERIF });
  return [
    d.text(arrived === 0 ? "" : frame.says, { x: 130, y: 446, w: 700, h: 46 }, { fontSize: 16, fontFamily: SERIF, fill: frame.stuck === true ? BROKEN : INK, align: "center", lineHeight: 1.35 }),
    done
      ? d.text("The whole sentence.", { x: 480, y: 521 }, { fontSize: 15, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center", valign: "middle" })
      : chip(d, "next", frame.stuck === true ? "Back up and read it again" : arrived === 0 ? "First word" : "Next word", { x: 350, y: 502, w: 260 }, { solid: true, over: m.over === "next" }),
    m.way !== "start" && torn > 0 && m.before !== "" && framesOf(m)[m.step - 1]?.stuck === true
      && d.text(`${torn} parts of the first reading had to be torn down.`, { x: 630, y: 521 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: BROKEN, valign: "middle" }),
    m.way === "start" && m.step === 0 && d.text("Press for each word, or use the space bar.", { x: 630, y: 521 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: INK, valign: "middle" }),
    (done || m.way !== "start") && d.group({ name: "restart", hitPad: 8 }, [
      d.rect(330 - againWidth, 509, againWidth, 26, { fill: "transparent" }),
      d.text(again, { x: 330, y: 521 }, { fontSize: 14, fontFamily: SERIF, fill: TOUCH, align: "right", valign: "middle" }),
      d.line(330 - againWidth, 531, 330, 531, { stroke: TOUCH, strokeWidth: m.over === "restart" ? 2.5 : 1 }),
    ]),
  ];
}

/** The question at the fork and its two answers. */
function drawFork(d: DrawTools, s: Sentence, over: string): Drawing {
  return [
    d.text(s.fork.ask, { x: size.width / 2, y: 452 }, { fontSize: 17, fontFamily: SERIF, fill: INK, align: "center" }),
    chip(d, "bait", s.fork.bait, { x: 210, y: 494, w: 260 }, { solid: false, over: over === "bait" }),
    chip(d, "other", s.fork.other, { x: 490, y: 494, w: 260 }, { solid: false, over: over === "other" }),
  ];
}

/** Whether the button of this name is on the page now: a button that has just gone leaves no cursor behind. */
function live(m: DeepReadonly<Model>, name: string): boolean {
  if (name.startsWith("tab-")) return true;
  if (name === "bait" || name === "other") return m.asking;
  if (name === "next") return !m.asking && !finished(m);
  return name === "restart" && !m.asking && m.way !== "start";
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const s = sentenceOf(m);
  const frame = frameOf(m);
  const xs = wordPlaces(d, s);

  const t = m.moved === "still" || m.moved === "due" ? (m.moved === "due" ? 0 : 1) : Math.min(1, (m.now - m.moved) / MOVE);
  const ease = d.ease("in-out", t);
  const now = layout(parse(frame.tree), xs);
  const was = layout(parse(m.before), xs);
  const torn = [...was.keys()].filter((id) => !now.has(id)).length;
  const tree = drawTree(d, { now, was, t, ease });
  d.cursor(live(m, m.over) ? "pointer" : "default");
  return [
    d.background(PAPER),
    drawTabs(d, m),
    m.way === "start" && m.step === 0 && !m.asking && d.text("A sentence, one word at a time. Watch what your reading builds before the sentence is over.", { x: size.width / 2, y: 210 }, { fontSize: 17, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "center" }),
    tree,
    drawWords(d, m, xs),
    // What the reading says, or the question at the fork.
    m.asking ? drawFork(d, s, m.over) : drawSays(d, m, torn),
  ];
}
