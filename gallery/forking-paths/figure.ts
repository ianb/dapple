// The garden of forking paths. A made-up study: students took two tests, and half of them studied with music on.
// Five choices a careful person might make about the analysis give 108 ways to ask "did music matter?". The reader
// walks the choices looking for a result worth publishing, and can watch students drop out of the picture as each
// choice is made. Then the whole garden is shown: every analysis at once, the ones walked and the ones not. The
// students were made with dice and music did nothing. The name, borrowed from a story by Borges, is Andrew Gelman
// and Eric Loken's (2013), for one analysis chosen after seeing the data; hunting through many, as the reader does
// first, is what Simmons, Nelson and Simonsohn (2011) called researcher degrees of freedom.
// Every choice is a real button (`d.buttons`), pressed-in for the one in force. Once the garden is shown its dots
// take a press too, and a line in green, the one color kept for that, says so.
import type { AcceptsDecl, DeepReadonly, DrawTools, Msg, UpdateTools, Vec2 } from "@ianb/dapple";
import { hash } from "@ianb/dapple/random";

export const size = { width: 960, height: 600 };
export const accepts = {
  seed: true,
  pointer: ["down", "hover"],
  html: ["press"],
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#d9d2c0";
const MUSIC = "#2f6f9f";
const QUIET = "#b07a2a";
const FOUND = "#c2452d";
/** Kept for what takes a press on the paper: the garden's dots, once shown. */
const TOUCH = "#1f7a55";
const SERIF = "Georgia, serif";

interface Student {
  readonly music: boolean; readonly lyrics: boolean; readonly young: boolean; readonly attentive: boolean;
  readonly recall: number; readonly grasp: number;
}

const FORKS: readonly { readonly ask: string; readonly ways: readonly string[] }[] = [
  { ask: "Which test counts?", ways: ["Recall", "Comprehension", "Both"] },
  { ask: "Very odd scores?", ways: ["Keep them", "Drop them"] },
  { ask: "The attention check?", ways: ["Everyone", "Only who passed"] },
  { ask: "Which students?", ways: ["All", "Under 25", "25 and over"] },
  { ask: "What is “music”?", ways: ["Any music", "No lyrics", "With lyrics"] },
];
const SIZES = FORKS.map((f) => f.ways.length);
const PATHS = SIZES.reduce((a, b) => a * b, 1);

type Path = readonly number[];
const indexOf = (path: Path): number => path.reduce((at, way, i) => at * (SIZES[i] ?? 1) + way, 0);
function pathOf(index: number): number[] {
  const out: number[] = [];
  let rest = index;
  for (const n of SIZES.toReversed()) { out.unshift(rest % n); rest = Math.floor(rest / n); }
  return out;
}

interface Result { readonly diff: number; readonly p: number; readonly music: number; readonly quiet: number; readonly n: number }

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const variance = (xs: readonly number[]): number => { const m = mean(xs); return xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1); };
/** The chance of a standard normal value beyond z, both tails. */
function tails(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return 1 - erf;
}

const scoreOf = (s: DeepReadonly<Student>, path: Path): number => (path[0] === 0 ? s.recall : path[0] === 1 ? s.grasp : (s.recall + s.grasp) / 2);

/** Who is left in the analysis after the choices on this path. */
function kept(students: DeepReadonly<Student[]>, path: Path): boolean[] {
  const scores = students.map((s) => scoreOf(s, path));
  const m = mean(scores);
  const sd = Math.sqrt(variance(scores));
  return students.map((s, i) => {
    if (path[1] === 1 && Math.abs((scores[i] ?? m) - m) > 2 * sd) return false;
    if (path[2] === 1 && !s.attentive) return false;
    if (path[3] === 1 && !s.young) return false;
    if (path[3] === 2 && s.young) return false;
    if (path[4] === 2 && s.music && !s.lyrics) return false;
    return !(path[4] === 1 && s.music && s.lyrics);
  });
}

function analyse(students: DeepReadonly<Student[]>, path: Path): Result {
  const keep = kept(students, path);
  const of = (music: boolean): number[] => students.flatMap((s, i) => (keep[i] === true && s.music === music ? [scoreOf(s, path)] : []));
  const [a, b] = [of(true), of(false)];
  const se = Math.sqrt(variance(a) / Math.max(1, a.length) + variance(b) / Math.max(1, b.length));
  const diff = mean(a) - mean(b);
  // A normal curve stands in for the t distribution, pulled in slightly for the smaller groups.
  const df = Math.max(2, a.length + b.length - 2);
  return { diff, p: tails((diff / se) * (1 - 1 / (4 * df))), music: mean(a), quiet: mean(b), n: a.length + b.length };
}

interface Model {
  readonly students: readonly Student[];
  readonly results: readonly Result[];
  readonly path: Path;
  readonly walked: readonly boolean[];
  readonly shown: boolean;
  readonly classes: number;
  /** How many of the classes enrolled so far held at least one path below 0.05. */
  readonly lucky: number;
  /** The garden dot the pointer is over, or -1. */
  readonly over: number;
}

function enroll(u: UpdateTools<typeof accepts>): Student[] {
  const bell = (): number => u.random() + u.random() + u.random() + u.random() - 2;
  return Array.from({ length: 160 }, (_, i) => {
    const ability = bell() * 9;
    const odd = u.random() < 0.06 ? (u.random() < 0.5 ? -28 : 28) : 0;
    return {
      music: i % 2 === 0, lyrics: u.random() < 0.5, young: u.random() < 0.6, attentive: u.random() < 0.85,
      recall: Math.round(Math.min(99, Math.max(8, 60 + ability + bell() * 12 + odd))),
      grasp: Math.round(Math.min(99, Math.max(8, 62 + ability + bell() * 12))),
    };
  });
}

function begin(u: UpdateTools<typeof accepts>, classes: number, lucky: number): Model {
  const students = enroll(u);
  const path = [0, 0, 0, 0, 0];
  const results = Array.from({ length: PATHS }, (_, i) => analyse(students, pathOf(i)));
  return {
    students, path, shown: false, classes, results, over: -1,
    lucky: lucky + (results.some((r) => r.p < 0.05) ? 1 : 0),
    walked: Array.from({ length: PATHS }, (_, i) => i === indexOf(path)),
  };
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return begin(u, 1, 0);
}

/** Walk to the analysis at this index. */
function walkTo(m: Model, at: number, u: UpdateTools<typeof accepts>): Model {
  if (at < 0 || at >= PATHS || at === indexOf(m.path)) return m;
  u.handled("choose");
  const found = (m.results[at]?.p ?? 1) < 0.05;
  return { ...m, path: pathOf(at), walked: m.walked.map((w, i) => w || i === at), shown: m.shown || found };
}

/** The garden dot a pointer is on. Dots take the pointer only once the garden is shown. */
const dotAt = (m: Model, target: string | undefined): number => (m.shown && target?.startsWith("dot-") === true ? Number(target.slice(4)) : -1);

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "pointer") {
    if (msg.phase === "leave") return m.over < 0 ? m : { ...m, over: -1 };
    const over = dotAt(m, msg.target);
    if (msg.phase === "move") return over === m.over ? m : { ...m, over };
    return over < 0 ? m : walkTo({ ...m, over }, over, u);
  }
  if (msg.key === "new") { u.handled("new-students"); return begin(u, m.classes + 1, m.lucky); }
  if (msg.key === "all") { u.handled("show-all"); return { ...m, shown: !m.shown, over: -1 }; }
  const parts = msg.key.split("-");
  return parts[0] === "way" ? walkTo(m, indexOf(m.path.map((w, i) => (i === Number(parts[1]) ? Number(parts[2]) : w))), u) : m;
}

export function summary(m: DeepReadonly<Model>) {
  const now = m.results[indexOf(m.path)];
  const hits = m.results.filter((r) => r.p < 0.05);
  return {
    path: m.path.map((w, i) => FORKS[i]?.ways[w]),
    difference: Math.round((now?.diff ?? 0) * 10) / 10, p: Math.round((now?.p ?? 1) * 1000) / 1000,
    pathsWalked: m.walked.filter(Boolean).length,
    ...(m.shown ? { pathsBelow05: hits.length, sayingMusicHelps: hits.filter((r) => r.diff > 0).length } : {}),
  };
}

const STRIP = { x: 500, w: 420, y: 96, h: 46 };
const GARDEN = { x: 500, y: 344, w: 420, h: 160 };
const pText = (p: number): string => (p < 0.001 ? "p < 0.001" : `p = ${p.toFixed(p < 0.1 ? 3 : 2)}`);

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const at = indexOf(m.path);
  const now = m.results[at] ?? { diff: 0, p: 1, music: 0, quiet: 0, n: 0 };
  const keep = kept(m.students, m.path);
  const sx = (score: number): number => STRIP.x + ((score - 10) / 90) * STRIP.w;
  const hit = now.p < 0.05;
  const hits = m.results.filter((r) => r.p < 0.05);
  const helps = hits.filter((r) => r.diff > 0).length;
  // The garden: every path, in order of what it found.
  const order = m.results.map((r, i) => ({ r, i })).toSorted((a, b) => a.r.diff - b.r.diff);
  const reach = Math.max(6, ...m.results.map((r) => Math.abs(r.diff))) * 1.1;
  const gx = (rank: number): number => GARDEN.x + ((rank + 0.5) / PATHS) * GARDEN.w;
  const gy = (diff: number): number => GARDEN.y + GARDEN.h / 2 - (diff / reach) * (GARDEN.h / 2);
  const walked = m.walked.filter(Boolean).length;
  d.cursor(m.over >= 0 ? "pointer" : "default");
  return [
    d.background(PAPER),
    d.text("The garden of forking paths", { x: 36, y: 22 }, { fontSize: 26, fontFamily: SERIF, fill: INK }),
    d.text("A made-up study. 160 students took two tests; half of them studied with music on. Did the music matter? Each choice below is one a careful person might make.", { x: 36, y: 64, w: 410, h: 70 }, { fontSize: 14, fontFamily: SERIF, fill: SOFT, lineHeight: 1.45 }),
    d.text("Find a result worth publishing: p below 0.05.", { x: 36, y: 130 }, { fontSize: 16, fontFamily: SERIF, fill: FOUND }),
    d.text("Press a choice in any row: the analysis on the right is run again.", { x: 36, y: 154 }, { fontSize: 13, fontFamily: SERIF, fill: INK }),
    // The forks.
    FORKS.map((fork, i) => {
      const y = 186 + i * 62;
      return [
        d.text(fork.ask, { x: 36, y }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
        d.buttons(`fork-${i}`, { x: 36, y: y + 20 }, fork.ways.map((way, k) => ({ key: `way-${i}-${k}`, label: way, pressed: m.path[i] === k }))),
      ];
    }),
    d.line(36, 506, 446, 506, { stroke: RULE, strokeWidth: 1 }),
    d.buttons("class", { x: 36, y: 524 }, [{ key: "new", label: "New students" }, { key: "all", label: "Show every path", pressed: m.shown }]),
    // The students, in or out of this analysis.
    ([true, false] as const).map((music, row) => {
      const y = STRIP.y + row * (STRIP.h + 22);
      const color = music ? MUSIC : QUIET;
      const avg = music ? now.music : now.quiet;
      return [
        d.text(music ? "music" : "silence", { x: STRIP.x - 10, y: y + STRIP.h / 2 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: color, align: "right", valign: "middle" }),
        m.students.map((s, i) => {
          if (s.music !== music) return null;
          const cy = y + 6 + hash(i, m.classes, 5) * (STRIP.h - 12);
          return keep[i] === true
            ? d.circle(sx(scoreOf(s, m.path)), cy, 3.2, { fill: color, opacity: 0.7 })
            : d.circle(sx(scoreOf(s, m.path)), cy, 2.6, { stroke: RULE, strokeWidth: 1 });
        }),
        d.line(sx(avg), y - 4, sx(avg), y + STRIP.h + 4, { stroke: color, strokeWidth: 2.5 }),
        d.text(avg.toFixed(1), { x: sx(avg), y: y - 18 + row * (STRIP.h + 26) }, { fontSize: 12, fontFamily: SERIF, fill: color, align: "center", overlay: true }),
      ];
    }),
    d.text(`${now.n} students in, ${m.students.length - now.n} left out (hollow)`, { x: STRIP.x + STRIP.w, y: 62 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right" }),
    d.text("This analysis", { x: STRIP.x, y: 62 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    d.text(`Music ${now.diff >= 0 ? "ahead" : "behind"} by ${Math.abs(Number(now.music.toFixed(1)) - Number(now.quiet.toFixed(1))).toFixed(1)} points.`, { x: STRIP.x, y: 250 }, { fontSize: 19, fontFamily: SERIF, fill: INK }),
    d.text(pText(now.p), { x: STRIP.x + STRIP.w, y: 250 }, { fontSize: 19, fontFamily: SERIF, fill: hit ? FOUND : INK, align: "right", fontWeight: hit ? "bold" : "normal" }),
    d.text(hit ? "Below 0.05. A journal would call this a finding." : "p is how often dice alone would do this well. Not below 0.05: try another path.", { x: STRIP.x, y: 278 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: hit ? FOUND : SOFT }),
    // The garden.
    d.line(GARDEN.x, gy(0), GARDEN.x + GARDEN.w, gy(0), { stroke: SOFT, strokeWidth: 1 }),
    d.text("music ahead", { x: GARDEN.x + 2, y: gy(reach * 0.8) }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, valign: "middle" }),
    d.text("music behind", { x: GARDEN.x + GARDEN.w, y: gy(-reach * 0.8) }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: SOFT, align: "right", valign: "middle" }),
    order.map(({ r, i }, rank) => {
      const seen = m.shown || m.walked[i] === true;
      const here: Vec2 = [gx(rank), seen ? gy(r.diff) : gy(0)];
      const color = !seen ? RULE : r.p < 0.05 ? FOUND : m.walked[i] === true ? INK : SOFT;
      const hot = i === m.over;
      // Before the garden is shown nothing here takes a press, so nothing is a dot: an analysis not yet run is a
      // tick on the axis, one that was run is a bar, and the current one is a bar with a word over it.
      if (!m.shown) {
        if (!seen) return d.line(here[0], gy(0), here[0], gy(0) + 4, { stroke: RULE, strokeWidth: 1 });
        const top = Math.min(here[1], gy(0) - 2);
        const bar = d.rect(here[0] - 2, top, 4, Math.max(here[1], gy(0) + 2) - top, { fill: color });
        const tx = Math.min(GARDEN.x + GARDEN.w - 34, Math.max(GARDEN.x + 34, here[0]));
        return i === at ? [bar, d.text("this analysis", { x: tx, y: r.diff >= 0 ? top - 16 : top + (Math.max(here[1], gy(0) + 2) - top) + 4 }, { fontSize: 11, fontFamily: SERIF, fontStyle: "italic", fill: INK, align: "center" })] : bar;
      }
      return d.group({ name: `dot-${i}`, hitPad: 2 }, [
        seen && d.line(here[0], gy(0), here[0], here[1], { stroke: color, strokeWidth: 1, opacity: 0.5 }),
        d.circle(here[0], here[1], i === at ? 6 : hot ? 4.5 : 3, { fill: m.walked[i] === true ? color : PAPER, stroke: color, strokeWidth: 1.5 }),
        i === at && d.circle(here[0], here[1], 10, { stroke: INK, strokeWidth: 1.2 }),
        hot && i !== at && d.circle(here[0], here[1], 9, { stroke: TOUCH, strokeWidth: 2 }),
      ]);
    }),
    m.shown && d.text("Press any dot to walk to that analysis.", { x: GARDEN.x + 2, y: gy(reach * 0.8) + 12 }, { fontSize: 13, fontFamily: SERIF, fill: TOUCH }),
    d.text(m.shown ? `All ${PATHS} analyses of the same students, in order of what they found` : `${walked} of ${PATHS} paths walked so far: a bar for each, a tick for the rest.`, { x: GARDEN.x, y: GARDEN.y - 30 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    m.shown && d.text(
      hits.length === 0
        ? `No analysis of this class comes out below 0.05. Enroll new students and look again. Of the ${m.classes} ${m.classes === 1 ? "class" : "classes"} you have enrolled, ${m.lucky} held such a result somewhere.`
        : `${hits.length} of ${PATHS} analyses (in red) come out below 0.05: ${helps} saying music helps, ${hits.length - helps} that it hurts. They lean one way because they share the same students. Those students were made with dice. Music did nothing; only the analysis varied.`,
      { x: GARDEN.x, y: 520, w: GARDEN.w + 10, h: 70 }, { fontSize: 14, fontFamily: SERIF, fill: INK, lineHeight: 1.4 }),
  ];
}
