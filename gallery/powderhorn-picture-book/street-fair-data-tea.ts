// The Art Fair event's content (wording, timings, places), from the box's event.json.
import type { FairData } from "./street-fair-tea.js";

export const EVENT_JSON: FairData = {
  "id": "fair",
  "order": 2,
  "module": "fair.ts",
  "_seasons": "When it happens (the Seasons note): the Art Fair is a summer event.",
  "seasons": ["summer"],
  "_note": "/_content/map/notes/Art_Fair.doc.card",
  "labels": { "start": "Start the Art Fair", "setup": "Setting up the fair…", "end": "End the Art Fair", "packup": "Packing up…" },
  "_seconds": "setup: seconds of setting up before the crowd comes; packup: seconds of packing up.",
  "seconds": { "setup": 26, "packup": 33 },
  "_layout": "Hand-placed, in map px (see toPx in street-art-tea.ts). The zones follow the fair map's lettering around the lake loop; the spots of food, restrooms, water and the info booth are the sketch's choice near where the fair map puts them, not surveyed positions.",
  "_zones": "Order matters: the first zone whose box (x0, y0, x1, y1) holds a slot takes it. first: the first stall number (0: A1, A2, ...).",
  "zones": [
    { "id": "G", "label": "G", "col": "#7b61c9", "first": 190, "count": 13, "say": "East, by the Recreation Center between 33rd and 34th Streets", "box": [588, 1150, 760, 1302] },
    { "id": "A", "label": "A", "col": "#e05aa8", "first": 0, "count": 12, "say": "South-east, toward Bloomington Avenue: upcycled work, group exhibitors and floral artists", "box": [604, 1302, 760, 1460] },
    { "id": "B", "label": "B", "col": "#e63946", "first": 1, "count": 38, "say": "South-east shore of the lake", "box": [462, 1276, 604, 1460] },
    { "id": "C", "label": "C", "col": "#f28f3b", "first": 39, "count": 40, "say": "South-west and south, down to 35th Street (C1 and C2)", "box": [240, 1246, 462, 1460] },
    { "id": "D", "label": "D", "col": "#3fb27f", "first": 79, "count": 39, "say": "West side of the lake", "box": [240, 1084, 420, 1246] },
    { "id": "E", "label": "E", "col": "#2ea3db", "first": 118, "count": 33, "say": "North-west of the lake, by the Family Zone", "box": [240, 780, 436, 1084] },
    { "id": "F", "label": "F", "col": "#f6c445", "first": 151, "count": 39, "say": "North and north-east shore", "box": [420, 780, 760, 1302] }
  ],
  "_food": "Food truck rows: n trucks from at along dir (a unit vector).",
  "food": [
    { "id": "nw", "name": "north-west", "at": [313, 893], "dir": [0.36, -0.93], "n": 5 },
    { "id": "sw", "name": "south-west", "at": [306, 1236], "dir": [0.69, 0.72], "n": 5 },
    { "id": "s", "name": "south, by 35th Street", "at": [414, 1424], "dir": [0.82, -0.57], "n": 5 },
    { "id": "e", "name": "east, north of the Recreation Center", "at": [646, 1192], "dir": [0.98, -0.2], "n": 4 }
  ],
  "_restrooms": "Rows of portable restrooms: n boxes eastward from at.",
  "restrooms": [
    { "at": [326, 920], "n": 4 },
    { "at": [282, 1210], "n": 4 },
    { "at": [440, 1426], "n": 4 },
    { "at": [704, 1266], "n": 3 },
    { "at": [612, 1372], "n": 3 }
  ],
  "water": [[344, 1002], [312, 1160], [470, 1398], [600, 1230], [530, 1080]],
  "info": [628, 1354],
  "lounge": [652, 1286],
  "family": [258, 1072, 294, 1102],
  "_entries": "Entry arches over paths at the park's edge: where, and the path's heading in radians.",
  "entries": [
    { "at": [333, 808], "ang": 0, "name": "north, from 32nd Street" },
    { "at": [258, 1060], "ang": 1.5707963267948966, "name": "west, from 10th Avenue" },
    { "at": [399, 1425], "ang": 0.3, "name": "south, from 35th Street" },
    { "at": [651, 1427], "ang": -0.5, "name": "south-east, from 35th Street" },
    { "at": [712, 1196], "ang": 2.2707963267948967, "name": "east, from 15th Avenue" }
  ],
  "_facts": "The fair, from the 2026 exhibitor call (Springboard for the Arts listing).",
  "facts": {
    "edition": "35th Powderhorn Art Fair",
    "dates": "August 1–2, 2026",
    "host": "Powderhorn Park Neighborhood Association with the Minneapolis Park and Recreation Board",
    "artists": "about 190 artists: main exhibitors, a Community Showcase and a Youth Showcase",
    "drawn": "Drawn by the sketch; layout follows the fair map's zones."
  },
  "_cards": "Card text; {name} is replaced by that entry of facts.",
  "cards": {
    "stall": { "title": "An artist's tent", "lines": ["{artists}.", "{drawn}"] },
    "food": { "title": "Food trucks", "lines": ["Food vendors cluster at the north-west, south-west, south and east.", "The dishes shown are the sketch's, not a vendor list.", "{drawn}"] },
    "info": { "title": "Info booth", "lines": ["{edition}, {dates}.", "Run by the {host}.", "Maps and lost-and-found.", "{drawn}"] },
    "stage": { "title": "Music on the park stage", "lines": ["A band under a canopy on the concrete stage north-west of the lake.", "No schedule is shown.", "{drawn}"] },
    "lounge": { "title": "Artist Lounge", "lines": ["A shaded rest stop for exhibiting artists, by the Recreation Center.", "{drawn}"] },
    "family": { "title": "Family Zone", "lines": ["Art activities for kids, north-west of the lake by the west playground.", "{drawn}"] },
    "restroom": { "title": "Portable restrooms", "lines": ["Rows of them near the food and the info booth.", "{drawn}"] },
    "water": { "title": "Water station", "lines": ["Refill a bottle here.", "{drawn}"] },
    "entry": { "title": "Fair entrance", "lines": ["A balloon arch where a park path meets the street.", "{drawn}"] },
    "walker": { "title": "A fairgoer", "lines": ["Strolling the paths and stopping at the tents.", "{drawn}"] }
  }
}
;
