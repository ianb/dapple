A tune is handed to you as a few tiles. Each tile plays a short run of notes and shows nothing of what it plays. You press a tile to hear it and pick it up, press a slot to put it there, and rebuild the tune by ear. "Play the tune" is always there to compare with "Play mine". "Where does mine differ?" marks the first slot that differs, and only when asked. A piece can be opened to see its shape, its rhythm and, last, its note names. "Make your own" uses the same pieces in any order, and the figure says one thing about the result: whether it ends on the home note.

**No one has heard this figure.** It was written by an agent on 29 December 2026, and an agent cannot listen. What was checked instead is listed under "What was checked".

## Where the idea comes from

The idea is Jeanne Bamberger's. She was a pianist and a professor of music at MIT (born 1924, died 2024). From the early 1970s she worked at the MIT Logo laboratory on music programs for beginners. That work led to the program Impromptu, written with Armando Hernandez, which goes with her book *Developing Musical Intuitions: A Project-Based Introduction to Making and Understanding Music* (Oxford University Press, 2000). Its first activity is called Tuneblocks.

In Tuneblocks a tune is given as "patterned icons". Clicking an icon plays a short melodic fragment. The learner drags icons into a "Playroom" to rebuild a tune or make a new one. Her reason was that beginners do not hear single notes first: "intuitive units of perception are at the more aggregated level of whole melodic fragments" (Bamberger and diSessa). The icons say nothing about their content: "The designs on the icons are neutral graphics with no reference to the melodic 'shapes' that the blocks actually play." The blocks can then be looked at in other forms, among them pitch contour and "rhythm bars".

In the same paper six sixth-graders work with a set of blocks. One says of two blocks: "The second one [5] sounds ended but the first one [2] doesn't." (the numbers are the paper's, naming the blocks) Another answers: "But all the notes are the same in both of them except for just the last two!" All of the children ended their own tunes on a block that ends on the tonic. The last tune here is built to lead to that conversation.

She also had her students rebuild the Ode to Joy from blocks (MIT Faculty Newsletter).

### What is taken, and what is new

Taken from Tuneblocks: the mechanic (a tune as a few playable fragments to be put in order by ear), icons that say nothing about their content, more than one picture of an opened block, composing with the same blocks, and the question of what makes an ending.

New here: the name, the look, the words, the tiles, the choice of tunes and where each is cut, the "where does mine differ?" check that marks only the first slot, and the sentence about the home note. Impromptu was not run or seen for this; it was described from her writing. Nothing of its screens, icons or text is copied.

### Sources read

- J. Bamberger and A. diSessa, "Music as Embodied Mathematics: A Study of a Mutually Informing Affinity", *International Journal of Computers for Mathematical Learning*, 2003: https://web.mit.edu/people/jbamb/papers/IJCML2004-BambergerDiSessa.pdf (the quotations above, the Playroom, the views, the children's talk about endings).
- J. Bamberger, MIT Faculty Newsletter, vol. 17 no. 1: https://web.mit.edu/fnl/vol/171/bamberger.htm (rebuilding the Ode to Joy from blocks).
- Her page for the book: https://web.mit.edu/people/jbamb/dmi.html ("patterned icons"; Impromptu, with Armando Hernandez).
- Her list of writings: https://web.mit.edu/people/jbamb/cv.html
- "Developing a Musical Ear: A New Experiment", MIT AI Memo 264, 1972: https://dspace.mit.edu/handle/1721.1/5832
- "Development of Musical Intelligence I: Strategies for Representing Simple Rhythms", MIT AI Memo 342, 1975: https://files.eric.ed.gov/fulltext/ED124488.pdf (children's drawings of clapped rhythms).
- MIT News, 2025, on her life: https://news.mit.edu/2025/remembering-professor-emerita-jeanne-shapiro-bamberger-1015

### Not verified

- The book itself and *The Mind Behind the Musical Ear* (Harvard University Press, 1991) were not read, only her own pages and papers about them.
- Whether an opened block in Impromptu shows pitch and duration as numbers.
- Which tunes besides Hot Cross Buns and the Ode to Joy Impromptu ships with.
- Whether Impromptu can still be downloaded. The address her pages give, tuneblocks.com, showed an empty directory on 29 December 2026.

### Figural and formal

Bamberger's 1975 memo reports about 200 children, in grades 2 to 6, asked to clap a rhythm and then "draw a picture of your claps so you can remember them". She found two kinds of drawing. A *figural* drawing groups claps into gestures, so a clap is drawn by what it does in its group. A *metric* (or *formal*) drawing gives each clap a mark sized by how long it lasts, whatever group it is in. The rhythm view here is of the second kind: one mark per note, as long as the note. A figural view was not built. It would need a rule for where a listener hears groups, and no such rule is offered here.

## The tunes

All four are traditional or long out of copyright. Each is written as data (pitch and length) in `tunes-tea.ts`, in the key of the source it was checked against.

| Tune | Key | Pieces | Slots | Checked against |
| --- | --- | --- | --- | --- |
| Hot cross buns | G | 2 | 4 | The "Alternative" tune in the score at https://en.wikipedia.org/wiki/Hot_Cross_Buns_(song) |
| Frère Jacques | F | 4 | 8 | The four voices of the round at https://en.wikipedia.org/wiki/Frère_Jacques |
| Twinkle, twinkle (Ah! vous dirai-je, maman) | C | 3 | 6 | https://en.wikipedia.org/wiki/Twinkle,_Twinkle,_Little_Star |
| Ode to Joy (Beethoven, 1824) | D | 5 | 8 | The sung theme at https://en.wikipedia.org/wiki/Ode_to_Joy, given there in G and moved to D, the key of the symphony |

Three things a reader should know:

- **Hot cross buns.** The Wikipedia score gives an older tune first and this one as the alternative. This one is the three-note version taught to beginners.
- **Ode to Joy, bar 12.** Beethoven brings the theme back one beat early: the last note of bar 12 is tied into bar 13. Here bar 12 ends on a held note and the theme returns on the bar line. This is the agent's change, made so that the returning piece is the same piece as the opening. Many school and hymn-book versions do the same, but none was fetched to cite. The figure says so under the tune.
- **A second source.** Wikipedia was the only source used for the notes. The Ode was also compared by eye with the cello line at https://en.wikipedia.org/wiki/Symphony_No._9_(Beethoven), which agrees in pitch. No printed edition was consulted.

A song from an Ojibwe or Dakota source was considered and left out. No public-domain transcription was found whose use here could be judged appropriate.

## What was checked

`check.mjs` in this directory, run as `node gallery/tune-blocks/check.mjs <run-dir>`:

- Each tune is written a second time in the check, in the LilyPond text of its source, and read by a parser that shares no code with the figure. The figure's `update` and `sound` are folded as a runtime folds them. "Play the tune" must return the source's notes: 17, 32, 42 and 62 of them, each with the right pitch, start tick and ring length.
- Every piece starts on a bar line of the source, no note is cut by a piece boundary, and all pieces of a tune are the same length.
- Filling the row by pointer presses with the right pieces and pressing "Play mine" returns the identical note list as "Play the tune", for all four tunes.
- The two closing pieces of the Ode share their first four notes and their rhythm; one ends on E and the other on D.
- In a headless `dapple run` of `tunes.json`, the transcript lists the same notes at the same ticks, none dropped. In the rendered `sound.wav`, each of 215 notes has more energy at its written frequency than at the notes one and two semitones either side, in the 0.2 seconds after its start.
- In a headless Chromium, no audio context exists before the first press. After a press on a tile there is one, running, and eight buffers have started (the eight notes of that piece). For "Play the tune" on Hot cross buns, 17 buffers started, each within 3 milliseconds of its place. After "Stop", none started. There were no console errors.

Tuning is twelve-tone equal temperament with A4 = 440 Hz: each semitone multiplies the frequency by the twelfth root of two.

What these checks cannot say: whether the marimba voice is pleasant, whether the tempos feel right, whether the tunes are easy to tell apart by ear at this speed, and whether the timing holds on a slow machine. In a browser dapple starts each note when its tick arrives, so a stalled frame delays a note.

## What is modeled and what is left out

- One voice, no harmony. "Half close" and "full close" are named from the melody alone: stopping a step above the home note, or on it. In harmony they are cadences on the dominant and on the tonic.
- "It ends on the home note" is the only thing the figure says about a tune you make. It is a fact about the notes. "Tends to sound finished" is a tendency in this kind of music, not a law, and the figure asks you to listen and decide.
- Pieces are fixed. They cannot be edited, transposed or cut, all of which Impromptu allows.
- All pieces of a tune are the same length, so every slot lasts the same time.
- Tempos are 112.5, 120, 120 and about 129 beats a minute, chosen so every note starts on a whole tick at 60 ticks a second.

## How it was made

The owner wrote on 29 December 2026: "another area I guess I'm just generally interested in is microworlds. I feel like Logo explored that, you know, turtle microworld, but there's a lot more than that. But never was really explored." and "research into like some of the crazier ideas people have had and stuff that people have tried. And I'd like to kind of see maybe some of them reproduced or something … be creative about what parts to reproduce and what parts to … improve". An agent made this overnight, as one of a set. What follows is the agent's account and the agent's choices.

A second agent, the same model, was shown three screenshots and nothing else, and asked what could be pressed and what was unclear. It named every control correctly and nothing else as a control. It said the marks on the tiles looked as if they might mean something; the tray now says they only tell the pieces apart. It took the first playhead, a line across the tile, for a rendering fault; the playhead is now a small arrowhead beside the tile or slot. It said "home" in the shape view was unexplained; the view now has a caption. It found the footnote on bar 12 opaque; it was rewritten. It noted that "Play the tune" stays live in "Make your own"; that was left as it is.

## What it uses in dapple

- `sound(model)` returning `note` voices on the `marimba`, each with an absolute start tick. Notes are handed over at most four ticks ahead, so "Stop" and a new press silence the rest.
- `time: "request"` with `wake`: ticks arrive only while something plays, to move the playhead.
- `pointer: ["down", "hover"]` with named groups for tiles and slots; `d.cursor`.
- `d.buttons` for every other control; `d.symbol` for the tiles.

## Terms

- **Piece**: a short run of notes, the unit the tune is cut into. Bamberger's word is *tuneblock*.
- **Slot**: a place in the row that holds one piece.
- **Home note** (the *tonic*): the note a tune's scale is built on and comes back to rest on.
- **Half close**: a phrase that stops away from the home note, here a step above it, so that more is expected.
- **Full close**: a phrase that stops on the home note.
- **Shape** (*pitch contour*): how the notes rise and fall, drawn with higher notes higher.
- **Equal temperament**: the tuning that divides the octave into twelve equal steps.
- **Tick**: dapple's unit of time, a sixtieth of a second.
- **Round**: a song in which voices sing the same tune, each starting later than the one before.
- **Bar**: one of the equal spans of beats a tune is counted in.
