// Hand-placed layout for the Powderhorn Art Fair layer, in map px (see toPx in
// street-art-tea.ts). The zones follow the fair map's lettering around the lake
// loop; the exact spots of food, restrooms, water and the info booth are the
// sketch's choice near where the fair map puts them, not surveyed positions.
import type { Vec2 } from "@ianb/dapple";

export type ZoneId = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export interface Zone {
  readonly id: ZoneId;
  readonly label: string; // the flag's letters
  readonly col: string; // the flag's color
  readonly first: number; // first stall number ("" numbering for A)
  readonly count: number;
  readonly say: string;
  // the zone's region: the first zone whose box holds a slot takes it
  readonly box: readonly [number, number, number, number]; // x0, y0, x1, y1
}

// Order matters: earlier boxes win.
export const ZONES: readonly Zone[] = [
  { id: "G", label: "G", col: "#7b61c9", first: 190, count: 13, say: "East, by the Recreation Center between 33rd and 34th Streets", box: [588, 1150, 760, 1302] },
  { id: "A", label: "A", col: "#e05aa8", first: 0, count: 12, say: "South-east, toward Bloomington Avenue: upcycled work, group exhibitors and floral artists", box: [604, 1302, 760, 1460] },
  { id: "B", label: "B", col: "#e63946", first: 1, count: 38, say: "South-east shore of the lake", box: [462, 1276, 604, 1460] },
  { id: "C", label: "C", col: "#f28f3b", first: 39, count: 40, say: "South-west and south, down to 35th Street (C1 and C2)", box: [240, 1246, 462, 1460] },
  { id: "D", label: "D", col: "#3fb27f", first: 79, count: 39, say: "West side of the lake", box: [240, 1084, 420, 1246] },
  { id: "E", label: "E", col: "#2ea3db", first: 118, count: 33, say: "North-west of the lake, by the Family Zone", box: [240, 780, 436, 1084] },
  { id: "F", label: "F", col: "#f6c445", first: 151, count: 39, say: "North and north-east shore", box: [420, 780, 760, 1302] },
];

// Food trucks: a row from `at` along `dir` (unit vector), `n` trucks.
export interface FoodRow { readonly id: string; readonly name: string; readonly at: Vec2; readonly dir: Vec2; readonly n: number }
export const FOOD: readonly FoodRow[] = [
  { id: "nw", name: "north-west", at: [313, 893], dir: [0.36, -0.93], n: 5 },
  { id: "sw", name: "south-west", at: [306, 1236], dir: [0.69, 0.72], n: 5 },
  { id: "s", name: "south, by 35th Street", at: [414, 1424], dir: [0.82, -0.57], n: 5 },
  { id: "e", name: "east, north of the Recreation Center", at: [646, 1192], dir: [0.98, -0.2], n: 4 },
];

// Rows of portable restrooms: from `at`, `n` boxes eastward.
export const RESTROOMS: readonly { readonly at: Vec2; readonly n: number }[] = [
  { at: [326, 920], n: 4 },
  { at: [282, 1210], n: 4 },
  { at: [440, 1426], n: 4 },
  { at: [704, 1266], n: 3 },
  { at: [612, 1372], n: 3 },
];
export const WATER: readonly Vec2[] = [[344, 1002], [312, 1160], [470, 1398], [600, 1230], [530, 1080]];
export const INFO: Vec2 = [628, 1354];
export const LOUNGE: Vec2 = [652, 1286];
export const FAMILY: readonly [number, number, number, number] = [258, 1072, 294, 1102];
// Entry arches over paths at the park's edge: where, and the path's heading.
export const ENTRIES: readonly { readonly at: Vec2; readonly ang: number; readonly name: string }[] = [
  { at: [333, 808], ang: 0, name: "north, from 32nd Street" },
  { at: [258, 1060], ang: Math.PI / 2, name: "west, from 10th Avenue" },
  { at: [399, 1425], ang: 0.3, name: "south, from 35th Street" },
  { at: [651, 1427], ang: -0.5, name: "south-east, from 35th Street" },
  { at: [712, 1196], ang: Math.PI / 2 + 0.7, name: "east, from 15th Avenue" },
];

// The fair, from the 2026 exhibitor call (Springboard for the Arts listing).
export const FAIR_FACTS = {
  edition: "35th Powderhorn Art Fair",
  dates: "August 1–2, 2026",
  host: "Powderhorn Park Neighborhood Association with the Minneapolis Park and Recreation Board",
  artists: "about 190 artists: main exhibitors, a Community Showcase and a Youth Showcase",
} as const;
