# The open bench

Written by an agent (Claude) on 29 December 2026, on a brief from the owner quoted below. The chemistry engine
under it was written the same night by another agent; `ENGINE.md` in this directory describes it.

## What it is

A chemistry bench you can use: a shelf of bottles and jars, three beakers, four test tubes, a hot plate, a
balance, a thermometer, pH paper, a stirring rod and a lens. You pick up a bottle and press a vessel to pour.
What happens next is never scripted for that pair of chemicals. The program looks the contents up in a *book* of
records, works out how much reacts and what is left, and the picture chooses from a fixed set of animations by
what the program reports.

The owner asked, on 29 December 2026: "what would a full chemical lab look like? And, you know, with guidance,
with educational aspects, with descriptions of what's happening, with different ways of pulling out different
kinds of equipment, or setting things out for a particular experiment, or even like leaving it open for open
experiments". And about an agent behind it: "you might still want to pre-bake lots of the animations and other
capabilities that essentially allow the agent to be expressive." Earlier notes of the owner's ask that measured
values be "true and evaluated, but not revealed automatically", say "Units are so important" and "Predicting is
interesting." The rest of this page is the agent's reading of those lines, not the owner's decisions.

## How to use it

- **Pick up, then press.** Press a bottle's label (or the bottle) to hold it; press a beaker or tube to pour.
  Press the vessel again for more. The amount is the pressed chip in the tray: 2 drops (0.1 mL), 1, 5 or 25 mL
  for liquids; 0.1, 0.5, 1 or 5 g for solids. Nothing is dragged, so it works on a touch screen.
- **Vessels.** Press a vessel to hold it, then another to pour into (the liquid goes; solids stay behind), or the
  hot plate or balance to stand it there. "Empty and rinse it" gives a clean glass.
- **Instruments.** Hold the thermometer or pH paper and press a vessel. The reading is written in the notebook
  with its unit. The balance shows the mass of whatever stands on it (the glass is not counted). The marks on a
  beaker read volume.
- **The lens.** Hold it and press a vessel. The window on the right then shows what is dissolved as dots in
  proportion, with charge marked, and any solid packed at the bottom. It stays on that vessel while you work.
- **The notebook.** The program writes each line from what it computed. A line that rests on a record carries a
  "why?" label: press it for the balanced equation, the reason, the heat, who wrote the record and its sources.
- **A guess.** Before pouring into something, you may press one of five guesses. The notebook then sets your
  guess beside what happened. It does not mark it right or wrong.
- **Investigations.** The row at the top sets out a kit and asks one question, with no steps. Where the bench
  can tell the question is answered (a yellow solid made from exactly two bottles) it says so. Otherwise you
  declare an answer and the reply quotes your own notebook: what it shows and what it does not yet show.
- **The stockroom.** The cabinet at the end of the shelf holds every bottle the book knows (37 to start). Ten fit
  on the shelf.

## The animation vocabulary

The picture knows no chemistry. It is given a vessel's look before and after (liquid colour and depth of colour,
volume, each solid with its colour, texture and mass), the gas that left, and the temperature, and draws:

- the liquid's colour blending to the new one, and the level rising, with a meniscus;
- a new solid clouding the liquid and settling, drawn by its texture: curdy lumps, a fine flat layer, a
  jelly-like mound, crystals, powder;
- bubbles, more of them the more moles of gas leave per second, and a tinted haze over the mouth if the gas has
  a colour;
- a metal as pieces that shrink as it is used up; when a displacement reaction makes a second solid on a metal,
  that solid grows on the pieces as a crust of crystals (copper on zinc, silver on copper);
- warm air shimmering above a hot vessel, droplets inside the glass above about 55 °C, steam and big bubbles at
  the boil, frost on the glass below about 15 °C, a film or crystals left when it boils dry;
- a pour, a dipped thermometer, a strip of pH paper taking its colour, a stir.

A reaction marked `instant` in its record takes half a second to show, `fast` about three seconds, `slow` ten.
Stirring cuts what is left to a quarter.

## The program's part and the agent's part (second pass, written by an agent on 29 December 2026)

The split is this. An agent, when one is attached, writes **records**: what a substance is, what a pair of
substances does. The **program** does everything that follows from them. It refuses a record whose formula does
not parse, whose equation does not balance, or which leaves out a decision the bench needs (whether a dissolved
substance is an acid, a base or neither; how soluble a solid is; a heat of formation, or an explicit "not
known"). It then works out amounts, the limiting reagent, the heat (by Hess's law: the heats of formation of
the products minus those of the reactants), the gas, the pH and the colour, picks the animation, and writes
the notebook line itself from what it computed: "A yellow fine solid formed. The liquid went from yellow to
colourless. It warmed a little." The reason for the split: a language model's free prose is where its errors
were found (below), and a sentence written by the program cannot contradict the picture or the thermometer.

What the learner sees of the agent:

- **One calm caption on a waiting vessel** ("the lab is looking this up"), not notebook lines. A vessel raises
  one question for everything in it the book cannot answer. Sodium, potassium and nitrate ions with almost
  anything are answered by a rule in the program with no question asked; the record says a rule wrote it.
- **A small grey diamond** beside a notebook line, and on a bottle, that rests on a record an agent wrote. The
  record card says who wrote it, when, with what confidence, and whether a second model has checked it.
- **The label card** under the shelf: what is in the bottle you hold or point at, and its hazard line, from
  the stock's record.
- **The lens key** sorts what is in a glass into "made here", "left over, did not react" and "took no part".
- **Corrections.** A faster model writes a record at once; a slower one checks it afterwards and fills in
  numbers. If a correction changes something you met (other chemistry, or a temperature you could have told
  apart), the notebook says "The book corrected an entry: ..." and the vessel is marked as made with an old
  entry. A reworded reason or a stronger hazard line changes only the card.
- **"I think something should happen here"** on the card of a "no visible change" line sends that pair for a
  second opinion. **"Ask the lab partner why"** gets a second explanation in other words.
- **The lab partner** speaks seldom and only in questions; the host decides when from facts the figure gives
  it (`acts` and `vessels` in `summary`), never from the notebook's prose.

**Baked, with no agent:** 103 substances, 37 stocks, 186 reactions, 1049 recorded null results, every
investigation, all instruments and animations. Every pair of the 37 stocks is answered. A mix beyond the book
gets one honest line and a caption ("beyond the lab's book"). The request box is disabled.

**What an attached agent adds:** new bottles on request, records for mixes the book has never seen, the
second explanation, the second opinion, the lab partner, corrections.

**The bridge is not in this repository.** The agent side (a small local server, its prompts, the host page and
the experiments) was built in a scratch directory and is not published. The figure never touches the network: a
host reads `summary` and answers through four text params, so an agent's answers are recorded inputs.
`agent-session.json` (the moment "agent-session") is one such session, about two minutes, recorded on 29
December 2026 with a real agent (Claude Haiku writing, Claude Sonnet checking): two bottles asked for, two
mixes, the lens, the thermometer, two guesses, one "why". It replays here with no agent to the same notebook
and bench. In it the agent's answers are the agent's: nothing was edited. `inputs.json` is different: its
agent answers were typed by hand to exercise every path (a refusal, a correction, a second opinion).

### What was measured, and the limits

All with the `claude` command line, one run each unless said; small samples; reviewed by models, not by a
chemist.

- **First pass, one question per pair.** On 60 pairs hidden from the baked book, Haiku's first reply passed the
  program's checks 59 times and Sonnet's 60; after each disagreement was looked at, each model was wrong on one
  pair in 60, and the baked book was wrong on two (iron(III) with citrate), now corrected along with triiodide
  in alkali. On 30 mixes with 10 substances new to the book, a stronger model (Opus) found the products or the
  react/does-not-react call wrong in 0 of about 90 answers per model, and faulted 15% of Haiku's answers and 4%
  of Sonnet's on details, all in free prose or descriptive fields. No unbalanced equation was sent in about 340
  replies.
- **Second pass, one question per vessel.** On five of those mixes: 20 model calls became 5; the time until
  nothing in the vessel was unanswered fell from a mean of 6.5 s to 4.5 s; the time to the first visible result
  did not improve (4.0 s before, 4.5 s after; 5.6 s in a first run with a wordier prompt). The slower model had
  checked the new records a mean 7.9 s after the pour. In the browser, one mix: 5 questions and 11.2 s became 1
  question and 5.7 s.
- **Required decisions.** On 30 hidden pairs, 5 were settled by the rule with no call; of the 25 asked, all 25
  first replies passed the checks (a first run showed 18 of 25, from two faults in the bridge itself, since
  fixed). Haiku again called barium thiosulfate soluble.
- **Heat.** In the first pass Haiku gave no heat for any new reaction. Asked for heats of formation instead, it
  gave them, and all five timed mixes warmed. The checker changed several by a few percent. Nobody checked the
  checker's numbers against a table.
- **The lab partner** spoke 5 times in 63 steps of six scripted sessions, each time a question; Opus rated the
  remarks 3, 2, 2, 5 and 4 out of 5 for aptness.

Limits: the new substances are famous ones; an obscure one would do worse in the same confident voice. A
wrong "nothing happens" is still the hardest error to see: implied ones are marked and re-read by the slower
model, and that model is not a reference. A reaction that needs a condition (concentrated against dilute, an
oxide film) still cannot be written. No learner has used any of this.

## What is real and what is simplified

Real, from the engine's book: the formulas and balanced equations; which pairs precipitate and which do nothing;
enthalpies from the NBS tables, so temperature changes are computed and not chosen; pH from an exact charge
balance; limiting reagents and leftovers; gas volumes. Every record names its sources and its confidence, and the
card shows them. `ENGINE.md` lists the sources (NBS Tables of Chemical Thermodynamic Properties via
https://data.nist.gov/od/id/mds2-2124; LibreTexts tables of Ksp, pKa and formation constants; Wikipedia pages
named in each record) and every approximation.

Simplified, knowingly:

- **Rates are labels.** The engine finishes every reaction at once; the picture paces it. An instrument used
  mid-animation reads the finished state.
- **Time.** The bench runs five lab seconds to the second, for heating and cooling only. A vessel cools to the
  room with a time constant of ten lab minutes, so a thermometer reading falls slowly after mixing, as it would
  in a real cup.
- **Colours** are an agent's renderings of colours that references give in words. The colour words in the
  notebook ("pale blue") are computed from those.
- **pH paper** reads to half a unit; the book's pH is exact for the species it holds, at 25 °C.
- **A pour between vessels** always leaves the solids behind.
- **The lens** is a model. Dots are in proportion to moles; water, thousands of times more numerous, is left out.
- **Safety.** The stocks carry hazard lines in the book, but the bench does not act them out. Some of these
  chemicals (lead and barium salts, the chromate in the sample session) are toxic; a real lab would not hand
  them to a beginner.
- The engine's own list (no air, no dissolved carbon dioxide, solubility without temperature) is in `ENGINE.md`.

## Older programs this takes from

The open stockroom-and-bench idea, with pouring by amount and instruments you choose to use, is that of the
ChemCollective Virtual Lab (David Yaron, Carnegie Mellon, from about 2000; https://chemcollective.org/vlabs).
Its authors reported that students given unknowns often wrote a leftover reagent as a product; the lens here was
built to make leftovers and spectator ions (ions that are present but take no part) visible. The habit of a null
result being cached as knowledge comes from Infinite Craft (Neal Agarwal, 2024), where a language model's answer
for a pair is stored and reused; here the stored thing is a checked record, not a result. Only those ideas are
taken. The art, text, investigations and code are new.

## Terms

- **Record**: one JSON entry in the book: a species (one substance in one phase), a stock (a bottle), a reaction,
  or a no-reaction pair.
- **Settle**: the engine's step that runs every reaction that can run in a vessel until nothing more changes.
- **Precipitate**: a solid that forms when two solutions are mixed.
- **Spectator ion**: an ion that stays dissolved and unchanged while others react.
- **Limiting reagent**: the ingredient that runs out first and so decides how much reacts.
- **TEA**: The Elm Architecture, dapple's contract: a model, a pure `update` for each input, a `draw` of the model.

## What it uses in dapple

`time: "request"` with `wake` (the figure sleeps when nothing moves, wakes every two seconds while something is
cooling, and runs every tick during an animation); named hit targets; `d.buttons` for the chips and choices;
`d.control` for the request box; `d.popup` with Markdown for the record card; `d.clip` for each vessel's
contents; `d.symbol` for the scenery; text runs for subscripts in the lens key; four `notify` text params as
the host's way in, and `summary` as the way out.
