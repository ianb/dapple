A 1985 school game about a wagon journey west kept one hidden number for the health of the whole party. Its manual printed the rule. This figure is not the game: it draws the number. Sixty days run left to right. The reader sets pace and rations day by day, and sees the number, what each day added to it, the tenth it gave back, the chance of illness that follows from it, and a river whose depth follows from the rain.

Written by an agent (Claude) on 29 December 2026. Nobody but agents had seen it when this was written.

## Why it was made

The owner said on 29 December 2026: "I'm particularly interested in mech, you know, MECC. Just, you know, because it has a kind of personal connection in some sense. So some of their stuff might be interesting to look at, particularly. They had, you know, a pretty deep catalog", and "I'd like to kind of see maybe some of them reproduced or something. I'm not sure what that'll mean. It'll be up to you to kind of be creative about what parts to reproduce and what parts to, you know, do normally or improve".

What follows is the agent's reading of that, and the agent's choices. MECC was the Minnesota Educational Computing Consortium. The part taken from its game *The Oregon Trail* (Apple II, 1985) is one idea: the health rule as its manual states it, and the river thresholds. The game's name, screens, text, art, landmarks, store and hunting are not here. The title, layout, words and drawing are new.

## What the manual prints, and what is assumed

The source is Appendix B of the game's manual, "Summary of the underlying model in The Oregon Trail" (MECC, manual A-157): https://archive.org/details/MECC_A157_The_Oregon_Trail_Manual

Printed there, and used as printed:

- "General health is a numeric value from 0 to 140, where 0 is ideal health and 140 is the threshold of death". The bands are 0-34 good, 35-69 fair, 70-104 poor, 105-139 very poor; at 140 or more "remaining party members all die within a few days".
- "Each day, the general health value (or illness value) is decremented by 10%, representing the natural recovery process. Today's factors are then added", for weather, pace or resting, clothing in winter, rations, individual illnesses or injuries, and random events.
- "On any day, the odds of any party member contracting a disease or getting injured ranges from 0% to 40%, depending upon the general health of the party." The person is chosen at random. "If the person is already sick or injured, then that person dies. Ten days are required to recover from illness and thirty days from injury."
- Fording a river is "low risk when river is below 3 feet; wagon swamps past 3 feet", and "between 2.5 and 3 feet, goods get wet; day wasted drying out". Depth is a minimum for the river "plus a value based on the amount of recent rainfall".

The manual does not say any of the following. Each is the agent's assumption, and the figure's footer says so:

- How much each factor adds. Assumed: rest 0, steady 2, strenuous 4, grueling 6; filling 0, meager 2, bare bones 4; hot 1, very hot 2, rain 1; each person who is ill, 1.
- How the chance depends on the number. Assumed: a straight line from 0% at 0 to 40% at 140.
- Where the number starts (assumed 0), the size of the party (assumed five), and how soon "a few days" is (assumed the same day).
- The weather. The game drew it from monthly climate tables for six places that the manual names but does not print. The weather here is invented: each day has an 18% chance of rain, and dry days are fair, hot or very hot.
- How rain becomes depth. The designer, R. Philip Bouchard, writes that he "built a river model that took into account the amount of recent rainfall on a sliding scale – the more recent the rainfall, the greater the impact" (https://www.died-of-dysentery.com/stories/crossing-rivers.html), without the numbers. Assumed: a quarter of the ground water goes each day, a low-water depth of 2 ft, and 0.8 ft of river for each inch of water.

What does not depend on the assumptions: a number that loses a tenth each day and gains a fixed amount settles at ten times that amount (the thin line in the top chart), and anything added to it is half gone after ln 0.5 / ln 0.9 = 6.58 days. That is the whole of the delayed consequence the game was known for, and it follows from the printed sentence alone.

## Checked numbers

A script ran the model module against hand calculation, with dice that never come up:

- Steady pace (assumed 2 a day), filling rations, fair weather: 2, 3.8, 5.42 on days 1 to 3; 13.026 on day 10, which is 20 × (1 − 0.9^10); 19.964 on day 60. It settles at 20, in the "good" band.
- Strenuous settles at 40, grueling at 60, grueling on bare bones at 100.
- Steady with a grueling week on days 15 to 21, the opening plan, in fair weather: 15.42 on day 14, 38.68 on day 21, 26.51 on day 31. The excess over 20 falls from 18.68 to 6.51 in ten days, a factor of 0.9^10 = 0.349.
- One inch of rain on day 1 and none after: 3.04, 2.78, 2.585, 2.439 ft.
- 2,000 runs of sixty days in fair weather, people alive at the end (0 to 5): steady and filling 0, 5, 23, 124, 505, 1343; strenuous and meager 383, 238, 384, 427, 403, 165; grueling on bare bones 1579, 181, 128, 73, 27, 12. These depend on the assumed sizes.

## History

In 1971 Don Rawitsch, a student teacher in Minnesota, conceived a text game about the trail for a history class, and his roommates Bill Heinemann and Paul Dillenberger programmed it in BASIC. Rawitsch re-entered it at MECC in 1974 and published the listing in *Creative Computing* in 1978. The 1985 Apple II game was a new design by a MECC team led by R. Philip Bouchard, with John Krenz as lead programmer, Charolyn Kapplinger as lead artist, Shirley Keran on research and Bob Granvin programming. The health number is from that version; the 1978 listing rolls for illness each turn from the diet chosen and keeps no running health. Sources: Bouchard, https://www.died-of-dysentery.com/stories/early-versions.html and https://www.format.com/magazine/you-have-died-of-dysentery-oregon-trail-design/ (read for the agent by a fetching agent; the team's names come from its summary of the second page); the 1978 listing, https://github.com/zstauber/oregon; the 1974 date, https://en.wikipedia.org/wiki/The_Oregon_Trail_(1971_video_game).

## What is left out

- Of the model: injuries, clothing and winter, drought and the other random events, food running out, oxen, mileage, and the ferry and floating at a river. Waiting at the river here costs nothing; in the game it cost days and food.
- Of the trail: the model counts the travellers' health and nothing else. What the migration cost the Native nations whose land the trail crossed is not in it.
- What critics said: Bill Bigelow, writing in 1995 about the later *Oregon Trail II*, called it "sexist, racist, culturally insensitive, and contemptuous of the earth" and argued that its choices "channel participants in very definite directions" (https://rethinkingschools.org/articles/on-the-road-to-cultural-bias/; the agent's research read only the opening of the article). Bouchard is reported to regret that fuller dealings with Native Americans were cut from the 1985 game for space (https://en.wikipedia.org/wiki/The_Oregon_Trail_(1985_video_game)).

## What it uses in dapple

- An untimed figure: `pointer: ["drag", "hover"]` for the two grids and the day track, which are named rectangles, and `html: ["press"]` with `d.buttons` for the four buttons.
- `hash` from `@ianb/dapple/random` for dice that stay the same as the plan changes, so an edit shows its own effect and not a new throw. `u.random` picks the new seed when a button asks for new dice or new weather.
- A sibling module, `trail-tea.ts`, holds the rules with no drawing, so the check script could import it.
- `d.cursor`: a crosshair over the grids, a grab hand over the day track.

## What took correction

- The first opening had two people ill by day 30, which hid the grueling week's echo under illness costs. The opening dice were chosen so that nobody is ill until day 37. The reader can throw new dice.
- A fast drag skipped columns. A held drag now fills from the last painted day.
- A fresh agent, the same model as the maker, was shown three stills and asked what could be pressed and what was confusing. It found every control. It could not tell what "Wait a day" or "New dice" did, found the sentence about the week before hard to use, wanted numbers on the health bands, saw the thin line's key overprinted by the line, and saw no note when the party died out. Those were changed. It also thought the legend swatches and weather marks might be controls, and found the histogram squeezed; those stand.

## Terms

- **Leaky bucket** (a leaky integrator): a quantity that loses a fixed share of itself each step and gains whatever is poured in. It remembers the recent past and forgets it at a steady rate.
- **Half-life**: the time for half of something added to drain away. Here 6.58 days.
- **Ford**: to cross a river by driving the wagon through it.
- **Dice**: here, the random draws that decide whether someone falls ill each day and who.
