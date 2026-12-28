// Who was alive. A chart of lives after Joseph Priestley's Chart of Biography of 1765: one line for each life, on
// one scale of years. Drag the year across and every life it cuts shows that person's age, so a date becomes a room
// of people: in 1787 Mozart is 31, Franklin 81. Press a life to see whose years overlapped it. Three lives begin in
// dots: those people, born enslaved, could never be sure of the year, and the chart says so. Ages are the
// difference of years, so they can be one too many for part of a year. Red is kept for what can be touched: the
// year's slider (a track, a knob and the line that hangs from it) and the names. The ages and the year are ink.
import type { AcceptsDecl, DeepReadonly, Drawing, DrawTools, Msg, UpdateTools } from "@ianb/dapple";

export const size = { width: 960, height: 640 };
export const accepts = {
  pointer: ["drag", "hover"],
  keys: ["ArrowLeft", "ArrowRight"], hint: "← → also move the year", hintCorner: "top-right",
} as const satisfies AcceptsDecl;

const PAPER = "#f6f1e6";
const INK = "#22202a";
const SOFT = "#8a8578";
const RULE = "#ddd6c4";
/** Only what can be pressed or dragged is this color. */
const TOUCH = "#c2452d";
const FAINT = `color-mix(in srgb, ${TOUCH} 60%, #f6f1e6)`;
const SERIF = "Georgia, serif";

type Band = "science" | "arts" | "state";
interface Life { readonly name: string; readonly born: number; readonly died: number; readonly band: Band; readonly unsure?: true }

/** Years of birth and death. Where a birth was not recorded, `unsure` marks the year as the usual estimate. */
const LIVES: readonly Life[] = [
  { name: "Copernicus", born: 1473, died: 1543, band: "science" },
  { name: "Galileo", born: 1564, died: 1642, band: "science" },
  { name: "Kepler", born: 1571, died: 1630, band: "science" },
  { name: "Newton", born: 1643, died: 1727, band: "science" },
  { name: "Leibniz", born: 1646, died: 1716, band: "science" },
  { name: "Franklin", born: 1706, died: 1790, band: "science" },
  { name: "Euler", born: 1707, died: 1783, band: "science" },
  { name: "Lavoisier", born: 1743, died: 1794, band: "science" },
  { name: "Gauss", born: 1777, died: 1855, band: "science" },
  { name: "Faraday", born: 1791, died: 1867, band: "science" },
  { name: "Darwin", born: 1809, died: 1882, band: "science" },
  { name: "Lovelace", born: 1815, died: 1852, band: "science" },
  { name: "Maxwell", born: 1831, died: 1879, band: "science" },
  { name: "Curie", born: 1867, died: 1934, band: "science" },
  { name: "Einstein", born: 1879, died: 1955, band: "science" },
  { name: "Leonardo", born: 1452, died: 1519, band: "arts" },
  { name: "Michelangelo", born: 1475, died: 1564, band: "arts" },
  { name: "Cervantes", born: 1547, died: 1616, band: "arts" },
  { name: "Shakespeare", born: 1564, died: 1616, band: "arts" },
  { name: "Rembrandt", born: 1606, died: 1669, band: "arts" },
  { name: "Vermeer", born: 1632, died: 1675, band: "arts" },
  { name: "Bach", born: 1685, died: 1750, band: "arts" },
  { name: "Voltaire", born: 1694, died: 1778, band: "arts" },
  { name: "Goethe", born: 1749, died: 1832, band: "arts" },
  { name: "Mozart", born: 1756, died: 1791, band: "arts" },
  { name: "Hokusai", born: 1760, died: 1849, band: "arts" },
  { name: "Beethoven", born: 1770, died: 1827, band: "arts" },
  { name: "Austen", born: 1775, died: 1817, band: "arts" },
  { name: "Dickens", born: 1812, died: 1870, band: "arts" },
  { name: "Tolstoy", born: 1828, died: 1910, band: "arts" },
  { name: "Dickinson", born: 1830, died: 1886, band: "arts" },
  { name: "Monet", born: 1840, died: 1926, band: "arts" },
  { name: "Van Gogh", born: 1853, died: 1890, band: "arts" },
  { name: "Elizabeth I", born: 1533, died: 1603, band: "state" },
  { name: "Descartes", born: 1596, died: 1650, band: "state" },
  { name: "Louis XIV", born: 1638, died: 1715, band: "state" },
  { name: "Peter the Great", born: 1672, died: 1725, band: "state" },
  { name: "Kant", born: 1724, died: 1804, band: "state" },
  { name: "Catherine the Great", born: 1729, died: 1796, band: "state" },
  { name: "Washington", born: 1732, died: 1799, band: "state" },
  { name: "Napoleon", born: 1769, died: 1821, band: "state" },
  { name: "Sojourner Truth", born: 1797, died: 1883, band: "state", unsure: true },
  { name: "Lincoln", born: 1809, died: 1865, band: "state" },
  { name: "Douglass", born: 1818, died: 1895, band: "state", unsure: true },
  { name: "Marx", born: 1818, died: 1883, band: "state" },
  { name: "Victoria", born: 1819, died: 1901, band: "state" },
  { name: "Tubman", born: 1822, died: 1913, band: "state", unsure: true },
];

const BANDS: readonly { readonly band: Band; readonly label: string; readonly color: string }[] = [
  { band: "science", label: "the sciences", color: "#2f6f9f" },
  { band: "arts", label: "the arts", color: "#8a5a9c" },
  { band: "state", label: "state and thought", color: "#4f7a4a" },
];

const FROM = 1450;
const TO = 1960;
const LEFT = 40;
const WIDTH = 880;
const TOP = 96;
/** The year's slider runs along the top of the chart. */
const TRACK = 78;
const ROW = 25;
const xOf = (year: number): number => LEFT + ((year - FROM) / (TO - FROM)) * WIDTH;

interface Model {
  readonly year: number;
  readonly held: boolean;
  readonly chosen: number;
  /** What the pointer is over: a life's index, YEAR for the slider, or NOTHING. */
  readonly over: number;
  /** The invitation to drag goes once the year has been moved. */
  readonly moved: boolean;
}
const NOTHING = -1;
const YEAR = -2;

export function init(): Model {
  return { year: 1787, held: false, chosen: -1, over: NOTHING, moved: false };
}

function overOf(targets: readonly string[]): number {
  if (targets.includes("year")) return YEAR;
  const life = targets.find((t) => t.startsWith("life-"));
  return life === undefined ? NOTHING : Number(life.slice(5));
}

export function update(m: Model, msg: Msg<typeof accepts>, u: UpdateTools<typeof accepts>): Model {
  if (msg.type === "key") {
    if (msg.phase === "up") return m;
    u.handled("step-year");
    return { ...m, moved: true, year: Math.min(TO - 5, Math.max(FROM + 2, m.year + (msg.key === "ArrowRight" ? 1 : -1))) };
  }
  if (msg.phase === "leave") return m.over === NOTHING ? m : { ...m, over: NOTHING };
  if (msg.phase === "up") return m.held ? { ...m, held: false } : m;
  const year = Math.round(Math.min(TO - 5, Math.max(FROM + 2, FROM + ((msg.x - LEFT) / WIDTH) * (TO - FROM))));
  const over = overOf(msg.targets);
  if (msg.phase === "move") {
    if (m.held) return { ...m, year };
    return over === m.over ? m : { ...m, over };
  }
  // Pressing a name chooses that life and leaves the year alone; pressing the slider takes the year there.
  if (over === NOTHING) return m;
  if (over !== YEAR) { u.handled("choose-life"); return { ...m, chosen: over === m.chosen ? -1 : over }; }
  u.handled("set-year");
  return { ...m, year, held: true, chosen: -1, moved: true };
}

const alive = (l: Life, year: number): boolean => l.born <= year && year <= l.died;
const overlap = (a: Life, b: Life): number => Math.min(a.died, b.died) - Math.max(a.born, b.born);

export function summary(m: DeepReadonly<Model>) {
  const chosen = LIVES[m.chosen];
  return {
    year: m.year,
    alive: LIVES.filter((l) => alive(l, m.year)).map((l) => `${l.name} ${m.year - l.born}`),
    ...(chosen !== undefined ? { chosen: chosen.name, overlapped: LIVES.filter((l) => l !== chosen && overlap(l, chosen) > 0).length } : {}),
  };
}

interface Placed { readonly life: Life; readonly index: number; readonly y: number; readonly color: string }

/** Each band's lives packed into as few rows as hold them without a name or a line running into the next. */
function place(d: DrawTools): Placed[] {
  const out: Placed[] = [];
  let y = TOP;
  for (const { band, color } of BANDS) {
    const ends: number[] = [];
    for (const [index, life] of LIVES.entries()) {
      if (life.band !== band) continue;
      const start = xOf(life.born);
      const end = Math.max(xOf(life.died), start + d.textWidth(life.name, { fontSize: 12, fontFamily: SERIF })) + 14;
      let row = ends.findIndex((e) => e <= start);
      if (row < 0) { row = ends.length; ends.push(0); }
      ends[row] = end;
      out.push({ life, index, y: y + row * ROW + 16, color });
    }
    y += ends.length * ROW + 14;
  }
  return out;
}

function lifeLine(d: DrawTools, p: Placed, m: DeepReadonly<Model>): Drawing {
  const { life, y } = p;
  const chosen = LIVES[m.chosen];
  const shared = chosen !== undefined && chosen !== life && overlap(life, chosen) > 0;
  const lit = chosen === undefined ? alive(life, m.year) : chosen === life || shared;
  const color = lit ? p.color : "#b9b3a4";
  const x0 = xOf(life.born);
  const x1 = xOf(life.died);
  const solidFrom = life.unsure === true ? x0 + 12 : x0;
  const over = m.over === p.index && !m.held;
  const nameWidth = d.textWidth(life.name, { fontSize: 12, fontFamily: SERIF, fontWeight: chosen === life ? "bold" : "normal" });
  return d.group({ name: `life-${p.index}`, hitPad: 4 }, [
    d.rect(x0, y - 17, Math.max(x1 - x0, nameWidth), 20, { fill: "transparent" }),
    over && d.roundRect(x0 - 4, y - 19, nameWidth + 8, 16, 4, { fill: `color-mix(in srgb, ${TOUCH} 16%, ${PAPER})` }),
    d.text(life.name, { x: x0, y: y - 18 }, { fontSize: 12, fontFamily: SERIF, fill: lit || over ? TOUCH : FAINT, fontWeight: chosen === life ? "bold" : "normal" }),
    life.unsure === true && d.line(x0 - 6, y, solidFrom, y, { stroke: color, strokeWidth: 2.5, strokeDasharray: [2.5, 3.5] }),
    d.line(solidFrom, y, x1, y, { stroke: color, strokeWidth: (lit ? 2.5 : 1.5) + (over ? 1.5 : 0) }),
    d.line(x1, y - 3, x1, y + 3, { stroke: color, strokeWidth: 1.5 }),
    // The years this life shared with the chosen one.
    chosen !== undefined && shared && d.line(xOf(Math.max(life.born, chosen.born)), y, xOf(Math.min(life.died, chosen.died)), y, { stroke: p.color, strokeWidth: 5 }),
  ]);
}

/** The year as a slider: a track along the top, a knob with a grip, and the line that hangs from the knob. */
function yearSlider(d: DrawTools, m: DeepReadonly<Model>, bottom: number): Drawing {
  const x = xOf(m.year);
  const over = m.held || m.over === YEAR;
  return [
    d.group({ name: "year" }, [
      d.rect(LEFT - 14, TRACK - 16, WIDTH + 28, 32, { fill: "transparent" }),
      d.rect(x - 6, TRACK, 12, bottom - TRACK, { fill: "transparent" }),
      d.roundRect(LEFT - 4, TRACK - 4, WIDTH + 8, 8, 4, { fill: PAPER, stroke: TOUCH, strokeWidth: 1.5 }),
      d.line(x, TRACK, x, bottom, { stroke: TOUCH, strokeWidth: over ? 2.5 : 1.5 }),
      d.circle(x, TRACK, over ? 15 : 13, { fill: TOUCH, stroke: PAPER, strokeWidth: 2 }),
      [-4, 0, 4].map((dx) => d.line(x + dx, TRACK - 5, x + dx, TRACK + 5, { stroke: PAPER, strokeWidth: 1.5 })),
    ]),
    // The invitation sits on the track, on a patch of paper so the track does not strike it through.
    !m.moved && [
      d.rect(x + 17, TRACK - 9, d.textWidth("drag the year", { fontSize: 14, fontFamily: SERIF, fontStyle: "italic" }) + 12, 18, { fill: PAPER }),
      d.text("drag the year", { x: x + 23, y: TRACK }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: TOUCH, valign: "middle" }),
    ],
  ];
}

export function draw(d: DrawTools<typeof accepts>, m: DeepReadonly<Model>) {
  const placed = place(d);
  const bottom = Math.max(...placed.map((p) => p.y)) + 16;
  const x = xOf(m.year);
  const living = placed.filter((p) => alive(p.life, m.year));
  const chosen = LIVES[m.chosen];
  const sharers = chosen === undefined ? [] : LIVES.filter((l) => l !== chosen && overlap(l, chosen) > 0);
  d.cursor(m.held ? "grabbing" : m.over === YEAR ? "grab" : m.over === NOTHING ? "default" : "pointer");
  let bandY = TOP;
  return [
    d.background(PAPER),
    d.text(`${m.year}`, { x: LEFT, y: 18 }, { fontSize: 44, fontFamily: SERIF, fill: INK }),
    d.text(
      chosen === undefined
        ? `${living.length} of these ${LIVES.length} lives are under way.`
        : `${chosen.name}, ${chosen.unsure === true ? "about " : ""}${chosen.born} to ${chosen.died}, shared years with ${sharers.length} of the others.`,
      { x: LEFT + 130, y: 28 }, { fontSize: 18, fontFamily: SERIF, fill: INK }),
    d.text(
      chosen === undefined ? "Drag the red knob to another year. Press any name to see whose years overlapped that life. Could Newton have met Bach?" : "The thick spans are the years both were alive. Press the name again to let it go.",
      { x: LEFT + 130, y: 54 }, { fontSize: 14, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
    // Centuries.
    [1500, 1600, 1700, 1800, 1900].map((c) => [
      d.line(xOf(c), TOP - 8, xOf(c), bottom, { stroke: RULE, strokeWidth: 1 }),
      d.text(`${c}`, { x: xOf(c), y: bottom + 6 }, { fontSize: 12, fontFamily: SERIF, fill: SOFT, align: "center" }),
    ]),
    [
      BANDS.map(({ band, label, color }) => {
        const rows = placed.filter((p) => p.life.band === band);
        const y = bandY;
        bandY = Math.max(...rows.map((p) => p.y)) + ROW - 16 + 14;
        return d.text(label, { x: LEFT + WIDTH, y: y - 4 }, { fontSize: 12, fontFamily: SERIF, fontStyle: "italic", fill: color, align: "right" });
      }),
      placed.map((p) => lifeLine(d, p, m)),
    ],
    // The year, and everyone's age in it.
    yearSlider(d, m, bottom),
    living.map((p) => {
      const age = m.year - p.life.born;
      const flip = x > LEFT + WIDTH - 60;
      return [
        d.circle(x, p.y, 3.5, { fill: PAPER, stroke: INK, strokeWidth: 1.5 }),
        d.rect(flip ? x - 30 : x + 5, p.y - 7, 25, 14, { fill: PAPER }),
        d.text(`${p.life.unsure === true ? "~" : ""}${age}`, { x: flip ? x - 8 : x + 8, y: p.y }, { fontSize: 11, fontFamily: SERIF, fill: INK, halo: PAPER, valign: "middle", align: flip ? "right" : "left", overlay: true }),
      ];
    }),
    d.text("After Joseph Priestley, A Chart of Biography, 1765. A dotted start is an unsure birth year: Truth, Douglass and Tubman were born enslaved.", { x: LEFT, y: bottom + 30, w: WIDTH, h: 40 }, { fontSize: 13, fontFamily: SERIF, fontStyle: "italic", fill: SOFT }),
  ];
}
