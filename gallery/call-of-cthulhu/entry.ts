// The reading page's script. How far the reader has got becomes "dread",
// which drives the two dapple desks (behind the pages and, late, in front
// of them), the clay tablet, the sound, and the page's own breakdown: words that
// will not stay, notes that notice you, a voice that reads back what you read.
import { attachFigure, defaultParams, figureSize } from "../../src/browser/mount.js";
import { coerceModule } from "../../src/browser/coerce-module.js";
import deskManifest from "./dapple.json" with { type: "json" };
import reliefManifest from "./relief/dapple.json" with { type: "json" };
import * as backdrop from "./figure.js";
import * as relief from "./relief/figure.js";
import { Sound } from "./sound.js";

type Setter = (name: string, value: number | boolean) => void;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;
const rand = Math.random;

function mount(canvas: HTMLCanvasElement, fig: { mod: object; onReady: (set: Setter) => void }): void {
  const { mod, onReady } = fig;
  const module = coerceModule(mod);
  const size = figureSize(module, defaultParams(module.params ?? {}));
  canvas.width = size.width;
  canvas.height = size.height;
  const attached = attachFigure(canvas, {
    module, manifest: mod === relief ? reliefManifest : deskManifest,
    seed: 1,
    paused: false,
    onCompletedTicks: () => {},
    onError: (error) => {
      console.warn("figure failed; the page reads without it", error);
      canvas.remove();
    },
  });
  void attached.ready.then((rt) => {
    canvas.classList.add("on");
    onReady((n, v) => rt.setParam(n, v));
  });
}

const setters: Setter[] = [];
let setRelief: Setter | undefined;
const desk = document.querySelector<HTMLCanvasElement>("#desk");
if (desk) mount(desk, { mod: backdrop, onReady: (s) => setters.push(s) });
const veil = document.querySelector<HTMLCanvasElement>("#veil");
if (veil && !still) mount(veil, { mod: backdrop, onReady: (s) => { s("front", true); setters.push(s); } });
const tablet = document.querySelector<HTMLCanvasElement>("#tablet");
if (tablet) mount(tablet, { mod: relief, onReady: (s) => (setRelief = s) });
const toDesks = (n: string, v: number | boolean): void => { for (const s of setters) s(n, v); };

// ---- reading progress: the furthest point reached, never less ----
let reached = 0;
let dread = 0;
const progressNow = (): number => {
  const max = document.documentElement.scrollHeight - innerHeight;
  return max <= 0 ? 1 : Math.min(1, Math.max(0, scrollY / max));
};

addEventListener("pointermove", (e) => {
  const s = Math.max(innerWidth / 1600, innerHeight / 1000);
  const ox = (innerWidth - 1600 * s) / 2, oy = (innerHeight - 1000 * s) / 2;
  toDesks("px", (e.clientX - ox) / s);
  toDesks("py", (e.clientY - oy) / s);
});

// ---- sound: only after the reader lights the lamp ----
let sound: Sound | undefined;
const lamp = document.querySelector<HTMLButtonElement>("#lamp");
lamp?.addEventListener("click", () => {
  sound = new Sound();
  lamp.disabled = true;
  lamp.textContent = "The lamp is lit.";
  speakSoon(20000);
});

// Leaving the page stops the sound and the voice: a browser may keep a page it
// left in its back/forward cache. Coming back from that cache starts afresh.
addEventListener("pagehide", () => {
  sound?.close();
  speechSynthesis.cancel();
});
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

// ---- the voice: reads back what you have read, out of order; at the end, what you have not read yet ----
const readParas: HTMLElement[] = [];
let voice: SpeechSynthesisVoice | undefined;
const pickVoice = (): void => {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  voice = vs.find((v) => /whisper/i.test(v.name)) ?? vs.find((v) => /daniel|fred|ralph|bruce/i.test(v.name)) ?? vs[0];
};
if ("speechSynthesis" in window) {
  // speech queued by an earlier visit can outlive a reload; nothing speaks until the lamp is lit
  speechSynthesis.cancel();
  addEventListener("pagehide", () => speechSynthesis.cancel());
  pickVoice();
  speechSynthesis.addEventListener("voiceschanged", pickVoice);
}
function fragment(text: string): string {
  const words = text.split(/\s+/);
  const n = 5 + Math.floor(rand() * 8), at = Math.floor(rand() * Math.max(1, words.length - n));
  return words.slice(at, at + n).join(" ").replace(/[,:;]$/, "");
}
function ahead(): string | undefined {
  // the first sentence just below the bottom of the window
  const next = [...document.querySelectorAll<HTMLElement>("main p")].find((p) => p.getBoundingClientRect().top > innerHeight * 0.85);
  return next?.textContent?.split(/(?<=[.;])\s/)[0];
}
function speak(): void {
  if (!sound || !("speechSynthesis" in window) || speechSynthesis.speaking) return;
  const text = dread > 0.85 && rand() < 0.6 ? ahead() : readParas.length > 0 ? fragment(readParas[Math.floor(rand() * readParas.length)]!.textContent ?? "") : undefined;
  if (!text) return;
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.rate = 0.62 + rand() * 0.1;
  u.pitch = 0.1 + rand() * 0.2;
  u.volume = 0.18 + dread * 0.3;
  speechSynthesis.speak(u);
  sound.whisper();
}
function speakSoon(ms: number): void {
  setTimeout(() => {
    if (dread > 0.25) speak();
    speakSoon(Math.max(6000, (45 - dread * 38) * 1000 * (0.6 + rand() * 0.8)));
  }, ms);
}

// ---- a word you have read is not always the word you read (drawn over it, so nothing moves) ----
const seen = new WeakSet<Element>();
function swap(el: HTMLElement): void {
  const words = [...el.querySelectorAll<HTMLElement>(".w")];
  const w = words[Math.floor(rand() * words.length)];
  if (!w || w.classList.contains("swapped")) return;
  w.dataset["alt"] = ["fhtagn", "R'lyeh", "dreaming", "awake", "you"][Math.floor(rand() * 5)];
  w.classList.add("swapped");
  sound?.whisper(0.4);
  setTimeout(() => w.classList.remove("swapped"), 650 + rand() * 600);
}
// ---- ink runs down out of words, and stays run ----
function bleed(el: HTMLElement): void {
  const words = [...el.querySelectorAll<HTMLElement>(".w:not(.bleed), .eld:not(.bleed)")];
  const w = words[Math.floor(rand() * words.length)];
  w?.classList.add("bleed");
}

// ---- how long you stay on a paragraph is noticed ----
const dwellStart = new Map<HTMLElement, number>();
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const el = e.target;
    if (!(el instanceof HTMLElement)) continue;
    if (e.isIntersecting) {
      if (seen.has(el) && dread > 0.45 && rand() < dread * 0.7) setTimeout(() => swap(el), 300 + rand() * 1500);
      if (!seen.has(el) && el.tagName === "P") readParas.push(el);
      seen.add(el);
      dwellStart.set(el, performance.now());
      if (dread > 0.55 && rand() < dread - 0.4) setTimeout(() => bleed(el), 2000 + rand() * 6000);
    } else dwellStart.delete(el);
  }
}, { threshold: 0.6 });
for (const p of document.querySelectorAll("main p")) io.observe(p);
function dwell(now: number): void {
  if (dread < 0.4) return;
  for (const [el, start] of dwellStart) {
    const s = Math.floor((now - start) / 1000);
    if (s < 16) continue;
    const host = el.parentElement?.classList.contains("para") ? el.parentElement : el;
    let note = host.querySelector<HTMLElement>(":scope > .dwell");
    if (!note) {
      note = document.createElement("aside");
      note.className = "dwell";
      note.setAttribute("aria-hidden", "true");
      host.style.position = "relative";
      host.prepend(note);
      sound?.scratch();
    }
    note.textContent = `you have been on this one for ${s} seconds`;
  }
}

// ---- the other tongue comes clear when you look at it long enough ----
const clearing = new Map<Element, number>();
const rio = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) clearing.set(e.target, performance.now());
    else { clearing.delete(e.target); e.target.classList.remove("clear"); }
  }
}, { threshold: 0.9 });
for (const r of document.querySelectorAll(".rlyeh")) rio.observe(r);

// ---- marginal notes wake when dread passes their mark, even on pages already read ----
const notes = [...document.querySelectorAll<HTMLElement>(".note")];
const docs = [...document.querySelectorAll<HTMLElement>(".doc:not(.scrawl)")];

// ---- torn edges: each page tears a little more at a few points in the reading, and stays torn ----
// A fractal edge, fixed per page and stage: long wanders, small bites, and the odd deep notch.
let torn = 0;
function edgeNoise(seed: number, n: number): number[] {
  let x = seed * 9301 + 49297;
  const r = (): number => { x = (x * 9301 + 49297) % 233280; return x / 233280; };
  const coarse = Array.from({ length: 8 }, r), out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 7, k = Math.floor(u), f = u - k;
    // At the last point k is 7 and f is 0: the last coarse value alone.
    const wander = f === 0 ? coarse[k]! : coarse[k]! * (1 - f) + coarse[k + 1]! * f;
    out.push(wander * 0.55 + r() * 0.3 + (r() > 0.97 ? 0.9 : 0));
  }
  return out;
}
function tear(stage: number): void {
  const amp = [0, 5, 9, 14][stage] ?? 14;
  for (const [di, d] of docs.entries()) {
    if (amp === 0) { d.style.removeProperty("--torn"); continue; }
    const w = d.offsetWidth, h = d.offsetHeight, pts: string[] = [];
    const side = (edge: { n: number; seed: number }, f: (k: number, e: number) => [number, number]): void => {
      const { n, seed } = edge;
      const e = edgeNoise(seed, n);
      for (const [i, v] of e.entries()) { const [x, y] = f(i / n, v * amp); pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`); }
    };
    const across = Math.round(w / 4), down = Math.round(h / 4);
    side({ n: across, seed: di * 4 + 1 }, (k, e) => [k * w, e]);
    side({ n: down, seed: di * 4 + 2 }, (k, e) => [w - e, k * h]);
    side({ n: across, seed: di * 4 + 3 }, (k, e) => [w - k * w, h - e]);
    side({ n: down, seed: di * 4 + 4 }, (k, e) => [e, h - k * h]);
    d.style.setProperty("--torn", `polygon(${pts.join(",")})`);
  }
  sound?.tear();
}

// ---- double vision while the page moves; it settles when you stop ----
let lastY = scrollY, blur = 0;

const warpT = document.querySelector("#warp feTurbulence");
const warpD = document.querySelector("#warp feDisplacementMap");
const ripD = document.querySelector("#ripple feDisplacementMap");
let rippleStart = -1e9, lastNotes = 0;

function frame(now: number): void {
  reached = Math.max(reached, progressNow());
  dread += (reached - dread) * 0.02;
  root.style.setProperty("--p", dread.toFixed(4));
  toDesks("progress", dread);
  setRelief?.("progress", dread);
  sound?.set(dread);
  const t = now / 1000;
  if (!still) {
    const amp = dread * dread;
    root.style.setProperty("--sway", (Math.sin(t * 0.6) * 7 * amp + Math.sin(t * 1.7) * 2 * amp).toFixed(2));
    root.style.setProperty("--tilt", (Math.sin(t * 0.45 + 1) * 0.5 * amp).toFixed(3));
    warpT?.setAttribute("baseFrequency", `${(0.02 + 0.015 * Math.sin(t * 0.8)).toFixed(4)} ${(0.06 + 0.03 * Math.sin(t * 1.1)).toFixed(4)}`);
    warpD?.setAttribute("scale", (Math.max(0, dread - 0.35) * 9).toFixed(2));
    // now and then a wave runs through the paper itself
    if (dread > 0.65 && now - rippleStart > 9000 && rand() < 0.004 * dread) { rippleStart = now; sound?.swell(); }
    const ra = (now - rippleStart) / 2600;
    ripD?.setAttribute("scale", ra < 1 ? (Math.sin(ra * Math.PI) * 14 * dread).toFixed(2) : "0");
    // double vision while scrolling, more of it the further in; it resolves once you stop
    const vy = Math.abs(scrollY - lastY);
    lastY = scrollY;
    blur = Math.max(blur * 0.93, Math.min(1, vy / 30) * Math.max(0, dread - 0.3) * 1.6);
    root.style.setProperty("--ghost", (blur * 9).toFixed(2));
    root.style.setProperty("--ghost-a", Math.min(0.5, blur * 0.6).toFixed(3));
  }
  if (now - lastNotes > 250) {
    lastNotes = now;
    for (const n of notes) {
      const at = Number(n.dataset["at"] ?? "1");
      if (dread >= at && !n.classList.contains("awake")) { n.classList.add("awake"); sound?.scratch(); }
    }
    for (const [el, start] of clearing) if (now - start > 1600) el.classList.add("clear");
    const stage = dread < 0.45 ? 0 : dread < 0.65 ? 1 : dread < 0.85 ? 2 : 3;
    if (stage !== torn) { torn = stage; tear(stage); }
    dwell(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
