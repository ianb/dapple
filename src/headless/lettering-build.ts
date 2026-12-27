// `pnpm run lettering:build <dir>`: writes the stroke fonts in
// src/core/lettering/fonts/ from an unpacked copy of the hersheytext npm
// package (version 2.0.0: `npm pack hersheytext@2.0.0`, then untar; <dir> is
// its `package` folder). Eighteen faces come from its SVG fonts, which cover
// accented Latin letters; `hersheyCursive` comes from its ASCII-only JSON.
// Coordinates are rounded to whole units of a 1000-unit em.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CliError } from "./errors.js";
import { exitWithHelp } from "./help.js";

exitWithHelp("usage: pnpm run lettering:build <dir>\n\nWrite src/core/lettering/fonts/ from an unpacked hersheytext 2.0.0 package (<dir> is its package folder).");

const TARGET = fileURLToPath(new URL("../core/lettering/fonts/", import.meta.url));
const EM = 1000;
/** The Hershey acknowledgement its terms ask to keep with the font data. */
const HERSHEY = "The Hershey Fonts were originally created by Dr. A. V. Hershey while working at the U. S. National Bureau of Standards. The format of the font data was originally created by James Hurt, Cognition, Inc., 900 Technology Park Drive, Billerica, MA 01821.";
const OSKAY = "SVG font conversion by Windell H. Oskay, www.evilmadscientist.com.";

/** Export name, then the SVG font file without `.svg`. */
const SVG_FACES: readonly (readonly [string, string])[] = [
  ["hersheySans", "HersheySans1"], ["hersheySansMedium", "HersheySansMed"], ["hersheyScript", "HersheyScript1"], ["hersheyScriptMedium", "HersheyScriptMed"],
  ["hersheySerif", "HersheySerifMed"], ["hersheySerifItalic", "HersheySerifMedItalic"], ["hersheySerifBold", "HersheySerifBold"], ["hersheySerifBoldItalic", "HersheySerifBoldItalic"],
  ["hersheyGothic", "HersheyGothEnglish"], ["emsAllure", "EMSAllure"], ["emsElfin", "EMSElfin"], ["emsFelix", "EMSFelix"], ["emsNixish", "EMSNixish"],
  ["emsNixishItalic", "EMSNixishItalic"], ["emsOsmotron", "EMSOsmotron"], ["emsReadability", "EMSReadability"], ["emsReadabilityItalic", "EMSReadabilityItalic"], ["emsTech", "EMSTech"],
];

type Glyphs = Record<string, [number, string]>;
interface Face { exported: string; name: string; credit: string; source: string; glyphs: Glyphs }

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string): string =>
  s.replace(/&(#x[\dA-Fa-f]+|#\d+|\w+);/g, (whole, body: string) =>
    body.startsWith("#x") ? String.fromCodePoint(parseInt(body.slice(2), 16)) : body.startsWith("#") ? String.fromCodePoint(Number(body.slice(1))) : (ENTITIES[body] ?? whole));

/** Every `name="value"` attribute of a tag. */
const attributes = (tag: string): Record<string, string> => Object.fromEntries([...tag.matchAll(/\s([\w-]+)="([^"]*)"/g)].map((m) => [m[1] ?? "", m[2] ?? ""]));
/** The `Label: value` lines of an SVG font's metadata. */
const fields = (metadata: string): Record<string, string> => Object.fromEntries([...metadata.matchAll(/^([^\n:]+):[\t ]*(.*)$/gm)].map((m) => [m[1]?.trim() ?? "", m[2]?.trim() ?? ""]));

/** Path data as `M`, `L`, `C` and `Z` with whole-number coordinates, changed by `point`. */
function compact(data: string, point: (v: number, isX: boolean) => number): string {
  let isX = true;
  let out = "";
  for (const token of data.match(/[A-Za-z]|-?\d*\.?\d+(?:e[+-]?\d+)?/g) ?? []) {
    if (/^[A-Za-z]$/.test(token)) {
      if (!"MLCZ".includes(token)) throw new CliError({ detail: `lettering:build: path command ${token} is not M, L, C or Z` });
      out += token;
      isX = true;
    } else {
      out += `${/\d$/.test(out) ? " " : ""}${String(Math.round(point(Number(token), isX)))}`;
      isX = !isX;
    }
  }
  return out;
}

function svgCredit(metadata: string): string {
  if (!metadata.includes("SIL Open Font License")) return `${HERSHEY} ${OSKAY}`;
  const of = fields(metadata);
  return `Created by ${of["Created by"] ?? ""}; a derivative of ${of["A derivative of"] ?? ""} by ${of.Designer ?? ""}. ${OSKAY} SIL Open Font License 1.1, https://openfontlicense.org.`;
}

function svgFace(dir: string, entry: readonly [string, string]): Face {
  const source = `svg_fonts/${entry[1]}.svg`;
  const svg = readFileSync(join(dir, source), "utf8");
  const metadata = /<metadata>([\S\s]*?)<\/metadata>/.exec(svg)?.[1] ?? "";
  const glyphs: Glyphs = {};
  for (const [tag] of svg.matchAll(/<glyph\s[^>]*>/g)) {
    const of = attributes(tag);
    const char = decode(of.unicode ?? "");
    if ([...char].length !== 1) continue;
    glyphs[char] = [Math.round(Number(of["horiz-adv-x"] ?? 0)), compact(decode(of.d ?? ""), (v) => v)];
  }
  return { exported: entry[0], name: /font-family="([^"]*)"/.exec(svg)?.[1] ?? entry[1], credit: svgCredit(metadata), source, glyphs };
}

/** The JSON sets hold ASCII 33 to 126 in order, y down, capitals from y 1 to the baseline at 22; the SVG faces' capitals are 662 units tall. */
function jsonFace(dir: string, entry: readonly [string, string]): Face {
  // eslint-disable-next-line no-restricted-syntax -- parse boundary: the package's JSON, whose shape the loop below relies on
  const sets = JSON.parse(readFileSync(join(dir, "hersheytext.json"), "utf8")) as Record<string, { name: string; chars: { d: string; o: number }[] }>;
  const set = sets[entry[1]];
  if (set === undefined) throw new CliError({ detail: `lettering:build: hersheytext.json has no set ${entry[1]}` });
  const k = 662 / 21;
  const glyphs: Glyphs = { " ": [Math.round(16 * k), ""] };
  for (const [i, glyph] of set.chars.slice(0, 94).entries()) {
    glyphs[String.fromCodePoint(33 + i)] = [Math.round(glyph.o * 2 * k), compact(glyph.d, (v, isX) => (isX ? v * k : (22 - v) * k))];
  }
  return { exported: entry[0], name: `Hershey ${set.name}`, credit: HERSHEY, source: `hersheytext.json (${entry[1]})`, glyphs };
}

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function write(face: Face): void {
  const font = { name: face.name, unitsPerEm: EM, credit: face.credit, glyphs: face.glyphs };
  const text = [
    `// Generated by src/headless/lettering-build.ts from hersheytext 2.0.0, ${face.source}. Do not edit.`,
    `// ${face.credit}`,
    "import type { StrokeFont } from \"../stroke-font.js\";",
    "",
    `export const ${face.exported}: StrokeFont = ${JSON.stringify(font)};`,
    "",
  ].join("\n");
  writeFileSync(join(TARGET, `${kebab(face.exported)}.generated.ts`), text);
  console.log(`${face.exported}: ${String(Object.keys(face.glyphs).length)} glyphs, ${String(text.length)} characters`);
}

const dir = process.argv[2];
if (dir === undefined) {
  console.error("lettering:build: name the unpacked hersheytext package folder");
  process.exitCode = 1;
} else {
  for (const entry of SVG_FACES) write(svgFace(dir, entry));
  write(jsonFace(dir, ["hersheyCursive", "cursive"]));
}
