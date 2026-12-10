// The map's seasons: which one it is, and the colours that change with it.
// The figure's model holds the season (street-tea.ts). The drawing functions
// take it as an argument (summer when left out), and every kept picture that
// depends on it lists it in its deps. This module imports nothing from the
// sketch, so any module can use it.
// Note: /_content/map/notes/Seasons.doc.card
export type Season = 0 | 1 | 2 | 3;
export const SPRING: Season = 0;
export const SUMMER: Season = 1;
export const FALL: Season = 2;
export const WINTER: Season = 3;
const SEASONS: readonly Season[] = [SPRING, SUMMER, FALL, WINTER];
export const SEASON_NAMES = ["Spring", "Summer", "Fall", "Winter"] as const;
export const seasonOf = (name: string): Season => {
  const k = SEASON_NAMES.findIndex((n) => n.toLowerCase() === name.trim().toLowerCase());
  return SEASONS[k] ?? SUMMER;
};
// Meteorological seasons: March to May spring, June to August summer,
// September to November fall, December to February winter (month 0-11).
export const seasonOfMonth = (m: number): Season => (m === 11 || m <= 1 ? WINTER : m <= 4 ? SPRING : m <= 7 ? SUMMER : FALL);
export const nextSeason = (s: Season): Season => SEASONS[(s + 1) % 4] ?? SPRING;

// the ground
export const SNOW = "#eef3f7";
export const SNOW_SHADE = "#d5e0e8";
export const ICE = "#d6ecf7";
export const GRASS_BY: readonly string[] = ["#b3e486", "#a8dc78", "#c6d47e", SNOW];
export const PARK_BY: readonly string[] = ["#8ad766", "#7fcb5a", "#a9c35c", "#e8eff4"];
export const PARK_EDGE_BY: readonly string[] = ["#62b346", "#5aa83f", "#8aa047", "#c3d2dc"];
// the yard canopy patches are one raster; each season moves it toward a colour
export const CANOPY_TINT: readonly (string | null)[] = ["rgba(190,240,140,0.35)", null, "rgba(222,128,44,0.62)", "rgba(150,128,108,0.8)"];
export const CANOPY_OPACITY: readonly number[] = [1, 1, 1, 0.45];

// The trees' crown colours (light, shade) by genus and season. Genus codes as
// trees.ts: 1 conifer, 2 maple, 3 oak, 4 ash, 5 elm, 6 linden, 7 flowering,
// 8 other broadleaf (0: OSM-only), 9 cottonwood, 10 willow. In fall a few
// kinds vary from tree to tree, picked by the tree's index.
const FALL_COL: Record<number, readonly [string, string][]> = {
  1: [["#2f8f5b", "#1f6e45"]],
  2: [["#e8452c", "#b8301f"], ["#f2862a", "#c9611a"], ["#f6b52e", "#d18a1c"]], // maples: red, orange, a few gold
  3: [["#a85a2e", "#7c3f1e"], ["#b8703a", "#8a4c22"]], // oaks: russet
  4: [["#e3c24a", "#b8962e"], ["#9a5a8a", "#6e3c66"]], // ash: yellow, some purple
  5: [["#d9b545", "#a8862c"]], // elm: yellow
  6: [["#f2cf3c", "#c9a628"]], // linden: yellow
  7: [["#e0663a", "#b04a26"], ["#d8453e", "#a8302c"]], // flowering trees: orange-red
  8: [["#e7a43a", "#bb7c24"], ["#c9b24a", "#9c8a30"], ["#b8c25a", "#8e9a3c"]],
  9: [["#f4d84e", "#cfb030"]], // cottonwood: yellow
  10: [["#e6d65a", "#bba838"]], // willow: yellow
};
export function crownCols(g: number, season: Season, i: number, summer: readonly [string, string]): readonly [string, string] {
  if (season === SUMMER || season === WINTER) return summer;
  if (season === SPRING) return g === 1 || g === 7 ? summer : [lighten(summer[0], 0.28), lighten(summer[1], 0.22)];
  const opts = FALL_COL[g === 0 ? 8 : g] ?? FALL_COL[8] ?? [summer];
  return opts[i % opts.length] ?? summer;
}
// a hex colour moved toward a pale spring yellow-green by k
export function lighten(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = [0xd8, 0xf4, 0x9a];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x, j) => Math.round(x + ((to[j] ?? 255) - x) * k));
  return `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
export const BARK = "#6f5a48";
export const TWIG = "rgba(98,80,64,0.85)";
