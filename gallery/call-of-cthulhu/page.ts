// The reading page's build, run by the site build: node --import tsx page.ts <out-dir>
// writes index.html, app.js and the six paper stains (snapshots of stains-tea.ts).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { bundleEntry } from "../../src/browser/bundle.js";
import { exitWithHelp } from "../../src/headless/help.js";
import { renderStill } from "../../site/stills.js";

class PageBuildError extends Error {
  constructor(readonly detail: { reason: string }) {
    super(`call-of-cthulhu page: ${detail.reason}`);
    this.name = "PageBuildError";
  }
}

exitWithHelp("usage: node --import tsx gallery/call-of-cthulhu/page.ts <out-dir>\n\nBuild the Call of Cthulhu reading page into <out-dir>: index.html, app.js and the paper stains. The site build runs this.");
const HERE = import.meta.dirname;
const outArg = process.argv[2];
if (outArg === undefined) throw new PageBuildError({ reason: "usage: page.ts <out-dir>" });
const out = resolve(outArg);
mkdirSync(out, { recursive: true });
const parsed: unknown = JSON.parse(readFileSync(join(HERE, "ch1.json"), "utf8"));
if (!Array.isArray(parsed) || !parsed.every((x) => typeof x === "string")) throw new PageBuildError({ reason: "ch1.json must be a list of paragraphs" });
const paras: string[] = parsed;
for (let k = 0; k < 6; k++) await renderStill({ sketch: join(HERE, "stains-tea.ts"), tick: 1, inputs: undefined, sequence: [{ type: "param", name: "variant", value: k }], to: join(out, `stain-${String(k)}.png`) });

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ELD = /(Cthulhu fhtagn|Cthulhu|R'lyeh|fhtagn)/g;
// Some longer words are marked as ones that might not stay what they were.
function inline(text: string, seed: number): string {
  let h = esc(text).replace(/_([^_]+)_/g, "<em>$1</em>");
  let n = 0;
  h = h.replace(/\b([a-z]{7,})\b/g, (w) => ((n++ * 7 + seed) % 9 === 0 ? `<span class="w">${w}</span>` : w));
  return h.replace(ELD, '<span class="eld">$1</span>');
}

interface Note { para: number; at: number; text: string; side: "l" | "r"; rot: number }
const NOTES: Note[] = [
  { para: 2, at: 0.16, text: "Feb 28 – Apr 2", side: "r", rot: -4 },
  { para: 4, at: 0.26, text: "he made it in his sleep", side: "l", rot: 3 },
  { para: 5, at: 0.34, text: "don't look at it too long", side: "r", rot: -6 },
  { para: 8, at: 0.44, text: "same night. same night. same night.", side: "l", rot: 2 },
  { para: 0, at: 0.52, text: "I should have burned all of it", side: "r", rot: -3 },
  { para: 10, at: 0.58, text: "not a word. a name.", side: "r", rot: 5 },
  { para: 12, at: 0.66, text: "the feelers moved", side: "l", rot: -8 },
  { para: 3, at: 0.74, text: "who else has been reading these", side: "l", rot: 4 },
  { para: 13, at: 0.8, text: "he woke. it did not.", side: "r", rot: -5 },
  { para: 1, at: 0.86, text: "the angles are wrong in this room", side: "r", rot: 7 },
  { para: 16, at: 0.9, text: "fhtagn fhtagn fhtagn fhtagn", side: "l", rot: -11 },
  { para: 6, at: 0.95, text: "you were not meant to put it together", side: "l", rot: 9 },
];
const notesFor = (i: number): string => NOTES.filter((n) => n.para === i).map((n) => `<aside class="note ${n.side}" data-at="${n.at}" style="--r:${n.rot}deg" aria-hidden="true">${esc(n.text)}</aside>`).join("");
const p = (i: number): string => `<div class="para">${notesFor(i)}<p>${inline(paras[i]!, i)}</p></div>`;
const range = (a: number, b: number): string => Array.from({ length: b - a + 1 }, (_, k) => p(a + k)).join("\n");
// Lines in the narrator's voice that were not there before: addressed to whoever is reading.
const you = (text: string): string => `<p class="you">${esc(text)}</p>`;
// The opening again, later, not quite the same.
const DEJA = "The most merciful thing in the world, I thought, was the inability of my mind to correlate all its contents. I lived on a placid island of ignorance in the midst of black seas of infinity, and it was not meant that I should read this far.";
// Lines in the other tongue that come clear if you look at them long enough.
const RLYEH: [string, string][] = [
  ["Ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn.", "In his house at R'lyeh dead Cthulhu waits dreaming."],
  ["N'gha ot ehye nafl'fhtagn, k'yarnak ng'ah mnahn'.", "That is not dead which can eternal lie,"],
  ["Ya-r'luh syha'h ilyaa, ng'ngah ot n'gha.", "And with strange aeons even death may die."],
  ["Ehye mglw'nafh y'hah, ot hai ng'ngah zhro.", "You have read this far. It has read you."],
];

const body = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="warp"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.06" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="0"/></filter></svg>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ripple"><feTurbulence type="turbulence" baseFrequency="0.004 0.02" numOctaves="1" seed="9"/><feDisplacementMap in="SourceGraphic" scale="0"/></filter></svg>
<canvas id="desk" aria-hidden="true"></canvas>
<canvas id="veil" aria-hidden="true"></canvas>
<main>
  <section class="doc title">
    <h1>The Call of Cthulhu</h1>
    <p class="by">H. P. Lovecraft</p>
    <p class="found">(Found among the papers of the late Francis Wayland Thurston, of Boston)</p>
    <blockquote>“Of such great powers or beings there may be conceivably a survival … a survival of a hugely remote period when … consciousness was manifested, perhaps, in shapes and forms long since withdrawn before the tide of advancing humanity … forms of which poetry and legend alone have caught a flying memory and called them gods, monsters, mythical beings of all sorts and kinds….”<cite>— Algernon Blackwood</cite></blockquote>
    <p class="hint">Read on. The desk is listening.</p>
    <button id="lamp" type="button">Light the lamp <span>(sound)</span></button>
  </section>
  <section class="doc thurston">
    <h2>I. The Horror in Clay</h2>
    ${range(0, 3)}
  </section>
  <section class="doc thurston">
    ${range(4, 5)}
    <figure class="tablet"><canvas id="tablet"></canvas><figcaption>The bas-relief, as found in the box. Move a light across it.</figcaption></figure>
    ${p(6)}
  </section>
  <section class="doc angell">
    <h3>CTHULHU CULT</h3>
    ${range(8, 11)}
    ${you("[You are still reading. So was he.]")}
    ${range(12, 13)}
  </section>
  <section class="doc thurston">
    <div class="para"><p>${inline(DEJA, 3)}</p></div>
    ${range(15, 16)}
    ${you("[It is easier now, isn't it, to see how the pieces fit.]")}
  </section>
  <section class="doc clipping">
    <h4>Press Cuttings</h4>
    ${p(17)}
    ${you("[One of these cuttings is about you.]")}
  </section>
  <section class="doc scrawl" aria-label="A note in another hand">
    <p>Loathsomeness waits and dreams in the deep.</p>
    ${RLYEH.map(([a, b]) => `<p class="rlyeh"><span class="alien">${esc(a)}</span><span class="known">${esc(b)}</span></p>`).join("\n")}
    ${Array.from({ length: 6 }, (_, k) => `<p class="chant${k % 2 ? " mirror" : ""}" style="--k:${k}">Ph'nglui mglw'nafh <span class="eld">Cthulhu</span> <span class="eld">R'lyeh</span> wgah'nagl <span class="eld">fhtagn</span></p>`).join("\n")}
  </section>
</main>`;

const css = `
:root { --p: 0; --sway: 0; --tilt: 0; color-scheme: dark; }
html { background: #120c08; }
body { margin: 0; min-height: 100vh; color: #241a10; font: 19px/1.62 "IM Fell English", Georgia, serif; }
#desk { position: fixed; inset: 0; width: 100vw; height: 100vh; object-fit: cover; pointer-events: none; opacity: 0; transition: opacity 3s; }
#desk.on { opacity: 1; }
#veil { position: fixed; inset: 0; width: 100vw; height: 100vh; object-fit: cover; pointer-events: none; z-index: 5; opacity: 0; transition: opacity 3s; }
#veil.on { opacity: 0.92; }
#lamp { margin-top: 18px; font: inherit; font-size: 0.85em; padding: 6px 16px; background: #2b1d13; color: #f1dfb6; border: 1px solid #6b5030; border-radius: 3px; cursor: pointer; }
#lamp span { opacity: 0.6; font-size: 0.85em; }
#lamp[disabled] { opacity: 0.4; cursor: default; }
main { position: relative; max-width: 640px; margin: 0 auto; padding: 12vh 20px 40vh; display: flex; flex-direction: column; gap: 9vh; }
.doc {
  position: relative; padding: 48px 56px; border-radius: 2px;
  background: radial-gradient(ellipse at 50% 40%, rgba(244,232,206,0.96), rgba(222,204,166,0.96));
  box-shadow: 0 18px 50px rgba(0,0,0,0.6), inset 0 0 80px rgba(120,80,30,calc(0.18 + var(--p) * 0.35));
  transform: translateX(calc(var(--sway) * 1px)) rotate(calc(var(--tilt) * 1deg));
  filter: url(#ripple) sepia(calc(var(--p) * 0.35)) hue-rotate(calc(var(--p) * 28deg)) brightness(calc(1 - var(--p) * 0.12));
  clip-path: var(--torn, none);
}
/* stains printed onto the paper, more of them the further in */
.doc::after { content: ""; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: multiply;
  background: var(--stain-a) var(--sa-pos, 85% 10%) / 46% auto no-repeat, var(--stain-b) var(--sb-pos, 10% 80%) / 38% auto no-repeat;
  opacity: clamp(0, calc((var(--p) - var(--from, 0.2)) * 1.2), 0.35); }
.doc:nth-child(2) { --stain-a: url(stain-1.png); --stain-b: url(stain-3.png); --from: 0.12; }
.doc:nth-child(3) { --stain-a: url(stain-0.png); --stain-b: url(stain-4.png); --from: 0.2; --sa-pos: 5% 20%; --sb-pos: 95% 90%; }
.doc:nth-child(4) { --stain-a: url(stain-2.png); --stain-b: url(stain-1.png); --from: 0.3; --sa-pos: 90% 55%; }
.doc:nth-child(5) { --stain-a: url(stain-5.png); --stain-b: url(stain-3.png); --from: 0.45; --sa-pos: 15% 30%; --sb-pos: 80% 85%; }
.doc:nth-child(6) { --stain-a: url(stain-4.png); --stain-b: url(stain-2.png); --from: 0.55; }
.doc p { text-shadow: calc(var(--ghost, 0) * 1px) calc(var(--ghost, 0) * 0.3px) 0 rgba(60,20,30,calc(var(--ghost-a, 0))); }
.you { font-style: italic; color: #4a1a14; text-align: center; margin: 1em 0; }
.bleed { text-shadow: 0 2px 1px rgba(30,20,15,0.55), 0 5px 2px rgba(30,20,15,0.35), 0 9px 3px rgba(30,20,15,0.2), 0 14px 4px rgba(30,20,15,0.1); }
.dwell { position: absolute; top: 2em; width: 150px; left: calc(100% + 70px); font: 21px/1.05 "Reenie Beanie", cursive; color: #2c3e6a; transform: rotate(-3deg); pointer-events: none; }
.rlyeh { display: grid; text-align: center; margin: 0 0 22px; font-size: 30px; }
.rlyeh > span { grid-area: 1 / 1; transition: opacity 3s, filter 3s; }
.rlyeh .known { opacity: 0; filter: blur(6px); color: #c9e8d0; }
.rlyeh.clear .alien { opacity: 0; filter: blur(6px); }
.rlyeh.clear .known { opacity: 1; filter: none; }
.chant.mirror { scale: -1 1; }
.doc:nth-child(odd) { --tilt-base: -0.4deg; }
.title, .title p { text-align: center; }
h1 { font: 400 2.6em/1.1 "IM Fell English SC", "IM Fell English", serif; margin: 0 0 8px; letter-spacing: 0.04em; }
.by { margin: 0; font-style: italic; }
.found { font-size: 0.85em; opacity: 0.8; }
blockquote { margin: 28px 0 0; font-size: 0.86em; font-style: italic; text-align: left; }
cite { display: block; text-align: right; margin-top: 6px; }
.hint { margin-top: 32px; font-size: 0.8em; opacity: 0.55; }
h2 { font: 400 1.5em "IM Fell English SC", serif; text-align: center; margin-top: 0; }
.angell { font-family: "Special Elite", "Courier New", monospace; font-size: 16.5px; line-height: 28px; padding-top: 56px; padding-bottom: 56px;
  background: repeating-linear-gradient(transparent 0 21px, rgba(80,110,160,0.26) 21px 22px, transparent 22px 28px) content-box border-box,
    radial-gradient(ellipse at 50% 40%, rgba(240,236,222,0.97), rgba(214,206,186,0.97)); }
.angell h3 { text-align: center; letter-spacing: 0.3em; text-decoration: underline; margin: 0 0 28px; line-height: 28px; font-size: 1em; }
.angell p { margin: 0 0 28px; }
.angell .you { margin: 0 0 28px; line-height: 28px; }
.clipping { font-family: "Old Standard TT", Georgia, serif; font-size: 16px; column-count: 2; column-gap: 26px;
  background: radial-gradient(ellipse at 50% 50%, rgba(226,218,196,0.97), rgba(196,184,156,0.97)); }
.clipping h4 { column-span: all; text-align: center; text-transform: uppercase; letter-spacing: 0.2em; border-bottom: 3px double #3a3024; margin-top: 0; }
.para { position: relative; }
p { margin: 0 0 1em; text-align: justify; hyphens: auto; }
.eld { color: color-mix(in oklab, currentColor, #1d4a34 calc(var(--p) * 100%));
  text-shadow: calc(var(--p) * 2.5px) calc(var(--p) * 1px) rgba(40,120,80,calc(var(--p) * 0.55)), calc(var(--p) * -2px) 0 rgba(120,20,40,calc(var(--p) * 0.25));
  filter: url(#warp); display: inline-block; }
.w { position: relative; }
.w.swapped { color: transparent; }
.w.swapped::after { content: attr(data-alt); position: absolute; left: 0; top: 0; white-space: nowrap; color: #1d4a34; font-style: italic; text-shadow: 0 0 6px rgba(60,160,100,0.6); }
.note { position: absolute; top: 0.2em; width: 150px; font: 22px/1.05 "Reenie Beanie", cursive; color: #5a1a12;
  transform: rotate(var(--r)); opacity: 0; transition: opacity 4s ease-in; pointer-events: none; }
.note.l { right: calc(100% + 70px); text-align: right; }
.note.r { left: calc(100% + 70px); }
.note.awake { opacity: 0.85; }
.figure, figure { margin: 24px 0; }
.tablet { text-align: center; }
.tablet canvas { width: 100%; max-width: 520px; aspect-ratio: 520 / 420; opacity: 0; transition: opacity 2s; }
.tablet canvas.on { opacity: 1; }
figcaption { font-size: 0.8em; font-style: italic; opacity: 0.7; }
.scrawl { background: none; box-shadow: none; filter: none; padding: 20px; color: #d8cfb8; font: 30px/1.3 "Reenie Beanie", cursive; text-align: center; }
.scrawl p { text-align: center; }
.scrawl .eld { color: #8fe0b0; text-shadow: 0 0 calc(var(--p) * 10px) rgba(80,200,130,0.5); }
.chant { --k: 0; font-size: calc(26px + var(--k) * 5px); transform: rotate(calc((var(--k) - 2.5) * 2.2deg)) translateX(calc(var(--k) * var(--sway) * 1.5px));
  opacity: calc(0.45 + var(--k) * 0.1); color: color-mix(in oklab, #d8cfb8, #7fd0a0 calc(var(--k) * 16%)); letter-spacing: calc(var(--k) * 0.06em); }
@media (max-width: 1100px) {
  .note { position: static; display: block; width: auto; margin: -0.4em 0 0.4em; transform: rotate(calc(var(--r) * 0.3)); }
  .note:not(.awake) { display: none; }
  .doc { padding: 32px 26px; }
}
@media (prefers-reduced-motion: reduce) { .doc, .chant { transform: none; } .eld { filter: none; } .doc { filter: none; clip-path: none; } }
`;

const js = await bundleEntry(join(HERE, "entry.ts"));
writeFileSync(join(out, "app.js"), js);
writeFileSync(join(out, "index.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Call of Cthulhu</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&family=IM+Fell+English+SC&family=Old+Standard+TT&family=Reenie+Beanie&family=Special+Elite&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body>${body}
<script type="module" src="app.js"></script>
</body></html>`);
console.log(out);
