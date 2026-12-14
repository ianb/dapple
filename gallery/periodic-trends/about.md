A main-group periodic table shaded by atomic radius, electronegativity or first ionization energy, linked to a line chart of the same property across a period or down a group.

## How it was made
This was built twice as a dapple-versus-d3 test, from the same brief. In the first run an agent used 7 of 8 render cycles. In the rerun on a library with per-call text options and `v.control`, an agent used 5 of 16 and stopped satisfied. The data comes from Cordero et al. 2008 (radii), the CRC Handbook (electronegativity) and NIST/CRC (ionization energy). The values were checked against the cited Wikipedia data pages, which matched for radii and ionization energies and corrected lead (now 2.33) and radon (now no value).

### What the agent got right on its own
- Layout came out right on the first render, and every scripted click and hover engaged, because hit boxes are calculated from the same constants as the drawing.
- It marked elements that break the trend (B, Al, O, S, Ga, Tl, Bi) with notes explaining why.

### What it had to fix
- In the first run, text alignment leaked from one label to the next. The rerun's per-call text options removed that. In the rerun, 28 type errors showed up only at the end, and label collisions were found one per cycle by eye.

## What it uses
- `params` with `select` and `boolean` and `v.control`: the property, chart direction and trend-arrow checkbox are native controls placed in the drawing.
- `keys` (a `KeysDecl`): arrow keys move the selection; hover and click go through pointer messages, with a shared hit layout.
- `v.linearGradient`: the color-ramp legend. Each cell is shaded by interpolating the same ramp.
- `v.text` with `align`, `valign` and `fit`: all labels, with notes fitted into boxes.
- `v.group` with `rotate`: the rotated axis labels.
- Shapes only (`v.roundRect`, `v.rect`, `v.line`, `v.circle`): there are no brushes, effects or pictures.

## Terms
- **Covalent radius**: half the distance between two bonded atoms of the element, in picometers.
- **Pauling scale**: a measure of how strongly an atom pulls on shared electrons in a bond.
- **First ionization energy**: the energy to remove one electron from a neutral atom, in kJ/mol.
