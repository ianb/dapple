One dot, one small course (round a corner, come to rest on a patch) and four worlds. The worlds differ in one thing only: what kind of order the dot will take. In the first it goes where you point. In the second a press sets its motion and it keeps that motion. In the third a press is a kick, and a kick only adds to whatever motion the dot already has. The fourth is the third on a floor that drags. A law of motion is met here as "which orders work", before it is met as a sentence.

Before the first run in the third world the figure asks for one guess, with one press: the dot is drifting right and gets a kick straight up; which way does it go? The guess is then drawn as a dashed ghost beside what happens. It is never marked right or wrong. After some play, five claims about the third world are dealt as cards. A card tears only when the reader's own last run contradicts it, and the place in the trail that contradicts it is marked. Two of the five are true, and no run tears them.

## How it was made
The owner said on 29 December 2026: "another area I guess I'm just generally interested in is microworlds. I feel like Logo explored that, you know, turtle microworld, but there's a lot more than that. But never was really explored. Yeah, I would just be really intrigued on what it would mean to explore it." And: "research into like some of the crazier ideas people have had and stuff that people have tried. And I'd like to kind of see maybe some of them reproduced or something … be creative about what parts to reproduce and what parts to … improve".

An agent (Claude) wrote this figure on 29 December 2026, overnight, as one of a set, from a brief written by another agent. Nobody but agents had seen it when this was written. Everything below about choices is the agent's, not something the owner approved.

## What is taken from older work, and what is new

A **microworld** is a small made-up world with few things in it and exact rules, built so that one idea can be met by acting in it.

Three sources, each an idea or a mechanic. The name, the course, the look, all the words and the five claims are new; no program, screen or text of theirs is copied.

- **Seymour Papert, *Mindstorms* (1980), chapter 5, "Microworlds: Incubators for Knowledge".** Taken: the idea of a sequence of worlds whose moving object differs only in the orders it understands (his geometry, velocity, acceleration and Newtonian turtles), so that Newton's law has other laws to be compared with. This figure's four worlds are a version of that ladder. His acceleration turtle is left out, and a world with friction is put in. <https://dailypapert.com/wp-content/uploads/2024/07/Chapter-5-of-Mindstorms-Microworlds.pdf>
- **Andrea diSessa, "Unlearning Aristotelian Physics: A Study of Knowledge-Based Learning", *Cognitive Science* 6 (1982).** Taken: the finding the guess is built on. Eight sixth-graders steering a kick-only "dynaturtle" all tried a sideways kick to make a square turn, and were surprised by the diagonal; a first-year MIT student shown the same game used much the same strategies. The paper's summary of the expectation is "that things should move in the direction they are last pushed". The one-press guess and the ghost are this figure's own. <https://guzey.com/files/ai/moon-gravity/disessa1982.pdf>
- **Barbara White and Paul Horwitz, "ThinkerTools: Enabling Children to Understand Physical Laws", *Proceedings of the Annual Meeting of the Cognitive Science Society* 9 (1987).** Taken: a dot that takes kicks of one fixed size in four directions; the "datacross", two crossed bars that show speed across and speed up or down; "wakes", dots dropped at equal time steps so that spacing shows speed; a course with a corner and a place to stop; and the phase where learners are handed several candidate laws and have to find the wrong ones by experiment. Their class sorted laws by argument with a teacher. Here the program checks the reader's last run against the claim and shows the place that breaks it, which is this figure's addition. Their last phase had students switch friction on in the microworld to see when the wrong laws would have been right, which is why the fourth world is friction. <https://escholarship.org/uc/item/7xj4n5qf>

## What is modelled, and what is left out

- The dot is a point with a position and a velocity. A kick changes the velocity by one fixed step along one axis. This is Newton's second law for an impulse, with the mass never changing. There is no rotation, no gravity and no second body, so the third law does not come up.
- Time moves in ticks of a sixtieth of a second and the position is advanced once a tick. Where kicks add up, velocities are whole numbers of steps, so "at rest" is exact.
- Friction is a drag in proportion to speed: each tick the dot keeps 98.5% of its speed. Real sliding friction is closer to a constant force. The proportional kind is what the ThinkerTools microworld used, and it gives the regularity the sign mentions (each kick moves the resting place by about 100 pixels, whenever it is given), which White and Horwitz report one group of their students discovered and called the "linear friction law". The dot is taken as stopped below one twenty-fifth of a step, which is why "about".
- The walls end a run. Nothing bounces. A bounce would change the motion without a kick and muddle the claims.
- The second world's "one fixed speed" and its stop button are this figure's simplification of Papert's velocity turtle, which could be given any velocity.

## The five claims, exactly

Each claim is checked against the recorded run: the list of kicks (when, which way, the velocity before and after, where) and the wake (position and velocity every 12 ticks).

1. *A kick to the left always makes it go left.* False. Broken by a left kick after which the dot has no leftward motion.
2. *Every kick adds one step of speed in its own direction, whatever the dot was doing.* True. It would be broken by a kick whose change of velocity is not exactly one step along the kick.
3. *If you stop kicking, it stops.* False. Broken by two seconds with no kick at the end of which the dot is moving no slower than at the start.
4. *Two opposite kicks, one after the other, leave its motion as it was.* True. It would be broken by a kick followed by its opposite after which the velocity differs from the one before the pair.
5. *It always moves in the direction of the last kick.* False. Broken by a kick after which the dot is not moving purely along that kick (a diagonal, a stop, or still going the other way).

A run can tear one card only, so each false claim takes an experiment of its own. A claim tested on three different runs without tearing gets a hint if it is false, and is said to stand, with the reason, if it is true. The checkers were tested outside the figure by a script that plays scripted runs through the same code: each false claim is broken by a run made for it, and in 5,000 random runs in the third world neither true claim was ever broken.

## What it uses in dapple
- A pure model in two helper files (`world-tea.ts`, `laws-tea.ts`), so the figure and a test script play identical runs.
- `time: "always"`, `pointer: ["down", "hover"]`, arrow keys, and `d.buttons` for the world selector, Reset and Sound. The kick pad, the guess arrows and the cards are drawn, in the one color kept for things that take a press; `d.cursor` follows them.
- `d.clip` for the two halves of a torn card; a `d.symbol` for each floor; `sound` with recorded samples for kicks, the wall, the patch and a tear.

## Terms
- **Velocity**: how fast something is moving together with which way.
- **Kick** (the sources say impulse): a push so short that all it does is change the velocity at once.
- **Wake**: the dots the moving dot leaves behind, one every fifth of a second.
- **Datacross**: White and Horwitz's name for the pair of crossed bars showing the two parts of the velocity.
- **Counterexample**: one case that a general claim says cannot happen.

## Weaker points
- The agent cannot hear the sounds.
- A first-time reader (another agent, the same model as the maker, shown three stills) knew what to press first and named every control. It read the dark wall as a panel laid over the board, could not tell the empty pair of bars was a readout, found the patch's cross looked like a close button, and found the tears cut through the cards' words. After that: the opening line names "the dark wall", the bars' axes are labelled left, right, up and down and called a readout, the cross is gone, the tear runs under the words, and the Sound button says whether it is on. Nobody has checked the result with a second reader.
- The claims are fixed. ThinkerTools drew its candidate laws from what the class had actually predicted.
