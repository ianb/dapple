// The MayDay Parade event's content (wording, timings, places), from the box's event.json.
import type { ParadeData } from "./street-parade-tea.js";

export const EVENT_JSON: ParadeData = {
  "id": "parade",
  "order": 1,
  "module": "parade.ts",
  "_seasons": "When it happens (the Seasons note): MayDay is spring or summer.",
  "seasons": ["spring", "summer"],
  "_note": "/_content/map/notes/MayDay_Parade.doc.card",
  "labels": { "start": "Start the MayDay Parade", "stop": "Stop the parade" },
  "_signs": "Banner and placard wording: src is where a real one was seen, null for one made up for the map.",
  "signs": [
    { "t": "MAYDAY", "src": null },
    { "t": "SILENCED SPRING", "src": "Seen in the parade, 2014, per The Mac Weekly: carried by marchers in gas masks at the head of the parade." },
    { "t": "SOUL-AR POWER", "src": "A section of the 2014 parade, “Turn to SOUL-ar Power”, per the program text quoted on The Wild Reed blog." },
    { "t": "BEEKEEPERS OF SWEET WONDER", "src": "A section of the 2014 parade, per the program text quoted on The Wild Reed blog." },
    { "t": "WHAT YOU FEED, GROWS!", "src": "The 2018 parade's theme, per the program text quoted on The Wild Reed blog." },
    { "t": "WE RISE!", "src": "From the 2015 parade's third section, per the program text quoted on The Wild Reed blog." },
    { "t": "PROTECT OUR BEES", "src": null },
    { "t": "WATER IS LIFE", "src": null },
    { "t": "LOVE THE RIVER", "src": null },
    { "t": "HERE COMES THE SUN", "src": null },
    { "t": "PLANT SOMETHING", "src": null },
    { "t": "PEACE", "src": null }
  ],
  "_units": "The procession, front to back: [kind, how many across, rows, sign (index into signs; null for none), gap after each row (null or left out: gaps[kind], else 9)].",
  "units": [
    ["crew", 3, 1], ["btDino", 1, 1], ["crew", 2, 1], ["btChain", 1, 1], ["btWheel", 1, 1], ["btPedal", 1, 1], ["btCage", 1, 1], ["crew", 2, 1],
    ["btRex", 1, 1], ["btShack", 1, 1], ["crew", 2, 1], ["btTug", 1, 1], ["crew", 3, 1, null, 22],
    ["banner", 1, 1, 0], ["band", 3, 2], ["flag", 3, 1],
    ["banner", 1, 1, 1], ["mask", 3, 2], ["beast", 1, 1], ["mask", 3, 1, null, 20],
    ["moon", 1, 1], ["river", 1, 1], ["sign", 2, 1, 7], ["banner", 1, 1, 2], ["drum", 3, 2],
    ["banner", 1, 1, 3], ["bee", 3, 2], ["sign", 2, 1, 6], ["flower", 3, 2], ["banner", 1, 1, 4], ["costume", 3, 1], ["sign", 2, 1, 9],
    ["kid", 3, 1], ["stilt", 2, 1], ["band", 3, 1], ["sign", 2, 1, 10], ["banner", 1, 1, 5]
  ],
  "gaps": { "river": 52, "moon": 20, "sun": 20, "stilt": 14, "btRex": 26, "btWheel": 30, "btDino": 32, "btChain": 36, "btPedal": 28, "btCage": 28, "btShack": 26, "btTug": 28, "beast": 34, "banner": 11 },
  "say": {
    "banner": "A banner", "band": "A brass band player", "drum": "A drummer", "moon": "The Moon, a giant puppet", "sun": "The Sun, a giant puppet",
    "stilt": "A stilt walker", "river": "The River: a long water puppet carried by many hands", "flag": "A flag carrier", "flower": "Carrying spring flowers",
    "costume": "A neighbor in costume and mask", "kid": "A child in the parade",
    "crew": "Battletrain crew", "btRex": "Battletrain: the flame-shooting playground cart", "btWheel": "Battletrain: the rusty welded Ferris wheel on spoked wheels",
    "btDino": "Battletrain: the dino vehicle, a T. rex on a welded truck chassis with seats on its back", "btChain": "Battletrain: a welded rig pulled on chains by people in harnesses",
    "btPedal": "Battletrain: a pedal-pub, its riders pedalling at the bar", "btCage": "Battletrain: skateboarders on a ramp inside a chain-link cage",
    "btShack": "Battletrain: the pedal-powered fish shack", "btTug": "Battletrain: Tuggy the tugboat",
    "mask": "A marcher in a gas mask", "beast": "The beast of poisoned water", "bee": "A bee", "sign": "A placard"
  },
  "sunSay": "The Sun, brought across the lake by a flotilla of red canoes",
  "cards": {
    "title": "The MayDay Parade",
    "base": "A homage to the parade that walks down Bloomington Avenue into Powderhorn Park each May, ending with the Sun crossing the lake. Drawn by the sketch.",
    "nameSign": "The parade's name, on a banner drawn by the sketch.",
    "madeUp": "Made up for this map: a timeless slogan in the parade's spirit, not found in a source.",
    "train": {
      "title": "The Southside Battletrain",
      "lines": [
        "The Southside Battletrain is a heavy-metal art collective based at East 31st Street and Portland Avenue. Its rust-colored floats are built mostly from scrap and donated parts; it joins the parade on Bloomington Avenue.",
        "Its pieces have included a three-seat scrap Ferris wheel, a playground cart that shoots flames, a pedal-powered ice-fishing shack with dinosaur heads in the window, and Tuggy, a tugboat built on a 1996 Ford Econoline van.",
        "The dinosaurs date from a year the group was given a batch of animatronic dinosaurs. The train takes at least 100 volunteers to run.",
        "Also in the train, from the boxholder and a 2017 parade video (simpletech on YouTube): rigs pulled on chains by people in harnesses, pedal-pub style vehicles, a float of skateboarders inside a chain-link cage, the rusty welded Ferris wheel on spoked wheels, and the dino vehicle, a T. rex on a welded truck chassis with seats on its back, which the boxholder calls important.",
        "Source: MPR News, May 2025; the boxholder (local knowledge). The vehicles here are drawn by the sketch."
      ]
    },
    "dark": {
      "title": "The dark section",
      "lines": [
        "Many MayDay parades open on the trouble before turning to renewal. In 2014 the first section, “Silenced Spring”, had marchers in gas masks and the wounded Tree of Life carried on a stretcher, with a creature looming over it: its body contaminated water, its face an angry skull, its crown tangled with drones (The Mac Weekly, 2014).",
        "This beast follows that one. The smokestacks are the sketch's addition."
      ]
    }
  }
}
;
