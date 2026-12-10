// The Art Sled Rally event's content (wording, timings, places), from the box's event.json.
import type { RallyData } from "./street-rally-tea.js";

export const EVENT_JSON: RallyData = {
  "id": "sled",
  "order": 3,
  "module": "rally.ts",
  "_note": "/_content/map/notes/Art_Sled_Rally.doc.card",
  "_seasons": "When it happens (the Seasons note): the Art Sled Rally is a winter event, usually a Saturday afternoon in late January.",
  "seasons": ["winter"],
  "labels": { "start": "Start the Art Sled Rally", "stop": "End the Art Sled Rally", "ending": "Heading home…" },
  "_track": "Map px, from the centre of the 33rd Street (West) playground's north outline (OSM way 123246242): the track runs from top (on the slope's high, west side) to bottom (the east path), across the open slope between the two north-south paths where the boxholder's screenshot shows it. halfWidth: half the track's width inside the hay bales.",
  "track": { "top": [6, -36], "bottom": [56, -22], "halfWidth": 6 },
  "_parking": "Map px from the track's bottom (x east, y south): where each sled, in run order, parks after its run and stays. They fill the open field north-east of the bottom, across the east path up to the ball field, in three rows, near and far in turn; the south side of the bottom runs into the lake shore, so none park there. Made up, from the map.",
  "parking": [[14, -4], [8, -20], [32, -5], [26, -21], [50, -6], [44, -22], [12, -37], [30, -38], [46, -38]],
  "_seconds": "parade: the sleds' short parade up to the start; gap: seconds between sleds; awards: the made-up awards moment that ends each round; leave: the crowd going home after End.",
  "seconds": { "parade": 22, "gap": 6, "awards": 12, "leave": 12 },
  "_ice": "Note: /_content/map/notes/Art_Sled_Rally.doc.card (2026-11-30, “include some ICE OUT sleds from this last year”). ice: true marks the three anti-ICE protest sleds of the 2026 rally (Saturday 17 January 2026, ten days after Renee Good was killed by an ICE agent in Minneapolis), run in among the others. Racket calls the rally “silly, joyful, and deeply weird”; they are drawn as bright and cheerful as the rest. Their lettering is drawn the right way round even when a sled faces back up the hill.",
  "_sleds": "Each sled is drawn by the sketch, simplified from one seen at the real rally (based, src). None copies an artist's design; the drawings are generic shapes in the map's style. falls: this one comes apart near the bottom.",
  "sleds": [
    { "kind": "narwhal", "name": "The Narwhal", "riders": 2, "based": "a narwhal sled in the 2015 rally", "src": "MPR News photos, 31 Jan 2015: https://www.mprnews.org/story/2015/01/31/photos-art-sleds" },
    { "kind": "deicer", "name": "The De-ICER", "riders": 0, "ice": true, "based": "a giant light-blue jug of de-icer on skis in the 2026 rally, its label reading “DE-ICER” and “ICE OUT OF MN” over a loon zapping an ice cube with a laser (here the label is cut to “DE-ICER” and “ICE OUT”, the loon is a small plain one, and it zaps nothing)", "src": "Racket, 19 Jan 2026 (photos by Joe and Jen Photo): https://racketmn.com/see-the-protest-art-colorful-cardboard-and-fierce-joy-of-the-2026-powderhorn-art-sled-rally (gallery photos 23, 93 and 95)" },
    { "kind": "cake", "name": "The Birthday Cake", "riders": 1, "based": "a giant birthday cake sled in the 2015 rally", "src": "MPR News photos, 31 Jan 2015: https://www.mprnews.org/story/2015/01/31/photos-art-sleds" },
    { "kind": "ship", "name": "The Sleightanic", "riders": 2, "falls": true, "based": "“Sleightanic”, a Titanic-themed sled ridden by an adult and a seven-year-old dressed as oil barons, in the 2015 rally", "src": "MPR News photos, 31 Jan 2015: https://www.mprnews.org/story/2015/01/31/photos-art-sleds" },
    { "kind": "heart", "name": "Love Melts Ice", "riders": 1, "ice": true, "based": "a big pink heart sled in the 2026 rally reading “LOVE” and, on a pale blue band across its point, “MELTS”, with icy blue cut-out letters lying in the snow behind it (“Love Melts Ice”); here the letters spell ICE and trail behind the heart", "src": "Racket, 19 Jan 2026 (photos by Joe and Jen Photo): https://racketmn.com/see-the-protest-art-colorful-cardboard-and-fierce-joy-of-the-2026-powderhorn-art-sled-rally (gallery photo 55); Beth Bartlett, “Creative Resistance: Minnesota Style”, 10 May 2026: https://www.bethbartlettduluth.com/gleanings/2026/5/10/creative-resistance-minnesota-style" },
    { "kind": "die", "name": "The Giant Die", "riders": 0, "based": "a tumbling giant icosahedron (a 20-sided die) at an early rally", "src": "Make magazine, Jan 2010: https://makezine.com/article/craft/art-sled-rally" },
    { "kind": "snake", "name": "The Snow Snake", "riders": 4, "based": "a snow snake sled in the 2015 rally (and the “snake-linked sleds” in the organizers' definition of an art sled)", "src": "MPR News photos, 31 Jan 2015: https://www.mprnews.org/story/2015/01/31/photos-art-sleds" },
    { "kind": "chicken", "name": "The Whistle Chicken", "riders": 1, "ice": true, "based": "“a chicken wearing a whistle with the message, ‘ICE OUT MSP’” in the 2026 rally, known only from that line: its look here (a white hen with a red comb, an orange whistle on a cord and a sign on its side) is made up. Whistles were how neighbors warned each other of ICE agents that winter (Star Tribune)", "src": "Beth Bartlett, “Creative Resistance: Minnesota Style”, 10 May 2026: https://www.bethbartlettduluth.com/gleanings/2026/5/10/creative-resistance-minnesota-style; Star Tribune, “How the whistle became an anti-ICE rallying cry in Minneapolis”, 21 Jan 2026: https://www.startribune.com/whistle-symbol-ice-protest-minneapolis-immigration-operation-agents-minnesota/601563530" },
    { "kind": "ball", "name": "The Bowling Ball", "riders": 0, "based": "a giant cardboard bowling ball crashing into pins in the 2026 rally (the pins here are blank)", "src": "Racket, Jan 2026: https://racketmn.com/see-the-protest-art-colorful-cardboard-and-fierce-joy-of-the-2026-powderhorn-art-sled-rally" }
  ],
  "announce": "Next up: ",
  "cards": {
    "title": "The Powderhorn Art Sled Rally",
    "lines": [
      "Each winter, usually on a Saturday afternoon in late January, neighbors take handmade art sleds down the west slopes of Powderhorn Park, mostly cardboard, often with costumed riders. The track is lined with hay bales, an emcee calls each sled, and the crowd cheers from the hillside; now and then a sled comes apart or spins into the bales.",
      "Organized by South Sixteenth High Jinks, neighborhood artists and residents, with Powderhorn Park and the Powderhorn Park Neighborhood Association. Free to race and to watch.",
      "In 2026, with federal immigration agents surging through the Twin Cities, many sleds were protest art, made with fierce joy: here, the De-ICER (“ICE OUT”), Love Melts Ice and the Whistle Chicken (“ICE OUT MSP”).",
      "Sources: PPNA's Art Sled Rally page; MPR News photos (2015); Minnesota Monthly (2019); Racket (2026); Beth Bartlett (2026). The awards moment here is made up."
    ],
    "awards": "And the awards go to…"
  }
}
;
