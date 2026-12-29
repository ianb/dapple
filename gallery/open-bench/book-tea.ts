// The open bench, part 3: the baked book. A real starting library, so the
// bench works with no agent attached.
//
// Where the numbers come from
// - Molar masses: computed from each formula by `formulaMass` (chem-tea.ts)
//   and stored to 3 decimals.
// - Enthalpies of formation (`dHf`): the NBS Tables of Chemical Thermodynamic
//   Properties (Wagman et al., 1982) in NIST's erratum-corrected digitisation.
//   A reaction's `dH` is the Hess's-law sum over those values unless the
//   record gives its own. Aqueous values are for infinite dilution at 25 °C.
// - Solubility products, acid constants, electrode potentials, formation
//   constants and solubilities: the tables named in SRC below.
// - Sparingly soluble salts that the bench treats as equilibria (calcium
//   hydroxide, calcium sulfate, silver sulfate, lead chloride, lead
//   thiocyanate, barium thiosulfate, calcium citrate) use a K back-calculated
//   from the handbook solubility in mol/L, not the thermodynamic Ksp, because
//   the bench has no activity coefficients: with the tabulated Ksp of
//   Ca(OH)2 (5.02e-6) saturated limewater would come out at half its real strength.
// - Colours are the agent's hex renderings of the colours the references
//   describe in words; they are not measured.
//
// Written by an agent (Claude) on 29 December 2026. `confidence` on each
// record says how far to trust it: "textbook" for standard school chemistry,
// "likely" where the outcome is real but simplified, "unsure" where the
// agent could not confirm it.

import {
  type Book,
  type Confidence,
  type NoReaction,
  type Rate,
  type Reaction,
  type ReactionKind,
  type Species,
  type Stock,
  type StockForm,
  type Term,
  WATER,
  formulaMass,
  hessEnthalpy,
  noneId,
  pairKey,
  parseEquation,
  parseFormula,
} from "./chem-tea.js";

const wiki = (page: string): string => `https://en.wikipedia.org/wiki/${page}`;

/** The reference tables behind the book. */
export const SRC = {
  /** NBS thermodynamic tables (ΔHf°), NIST digitisation with errata. */
  nbs: "https://data.nist.gov/od/id/mds2-2124",
  /** Solubility products at 25 °C. */
  ksp: "https://chem.libretexts.org/Ancillary_Materials/Reference/Reference_Tables/Equilibrium_Constants/E3._Solubility_Constants_for_Compounds_at_25C",
  /** Solubilities in g per 100 mL of water by temperature. */
  solubility: wiki("Solubility_table"),
  /** The qualitative cation-by-anion chart. */
  chart: wiki("Solubility_chart"),
  /** Acid dissociation constants at 25 °C. */
  pKa: "https://chem.libretexts.org/Ancillary_Materials/Reference/Reference_Tables/Equilibrium_Constants/E1%3A_Acid_Dissociation_Constants_at_25C",
  /** First hydrolysis constants of aqua metal ions. */
  hydrolysis: wiki("Hydrolysis_constant"),
  /** Standard electrode potentials. */
  potentials: wiki("Standard_electrode_potential_(data_page)"),
  /** Complex-ion formation constants. */
  formation: "https://chem.libretexts.org/Ancillary_Materials/Reference/Reference_Tables/Equilibrium_Constants/E4%3A_Complex_Ion_Formation_Constants",
  /** Enthalpies of solution. */
  solution: wiki("Enthalpy_change_of_solution"),
  /** Indicator transition ranges. */
  indicators: wiki("PH_indicator"),
} as const;

// ---------------------------------------------------------------------------
// Species

interface Extra {
  tint?: number;
  tintAt?: number;
  texture?: NonNullable<Species["look"]["texture"]>;
  dHf?: number;
  notes?: string;
  hazard?: string;
  page?: string;
  solubility?: number;
  Ka?: number;
  Kb?: number;
  conjugateBase?: string;
  conjugateAcid?: string;
  test?: NonNullable<Species["test"]>;
}

function copyExtra(s: Species, extra: Extra): void {
  if (extra.tintAt !== undefined) s.look.tintAt = extra.tintAt;
  if (extra.texture !== undefined) s.look.texture = extra.texture;
  if (extra.dHf !== undefined) s.dHf = extra.dHf;
  if (extra.solubility !== undefined) s.solubility = extra.solubility;
  if (extra.Ka !== undefined) s.Ka = extra.Ka;
  if (extra.Kb !== undefined) s.Kb = extra.Kb;
  if (extra.conjugateBase !== undefined) s.conjugateBase = extra.conjugateBase;
  if (extra.conjugateAcid !== undefined) s.conjugateAcid = extra.conjugateAcid;
  if (extra.test !== undefined) s.test = extra.test;
}

function sp(id: string, name: string, color: string, extra: Extra = {}): Species {
  const parsed = parseFormula(id);
  const formula = id.replace(/\((?:s|l|aq|g)\)$/, "");
  const sources: string[] = [];
  if (extra.dHf !== undefined) sources.push(SRC.nbs);
  if (extra.solubility !== undefined) sources.push(SRC.solubility);
  if (extra.Ka !== undefined || extra.Kb !== undefined) sources.push(SRC.pKa);
  sources.push(wiki(extra.page ?? name.replaceAll(" ", "_")));
  const s: Species = {
    id,
    formula,
    charge: parsed.ok ? (parsed.charge ?? 0) : 0,
    phase: parsed.ok ? (parsed.phase ?? "aq") : "aq",
    name,
    molarMass: Math.round((formulaMass(formula) ?? 0) * 1000) / 1000,
    look: { color, tint: extra.tint ?? 0 },
    notes: extra.notes ?? "",
    hazard: extra.hazard ?? "",
    sources,
  };
  copyExtra(s, extra);
  // The decisions the gate requires of every record (chem-tea.ts, checkDecisions), made here for the baked ones:
  // a dissolved species with no Ka or Kb is neutral; a solid with no solubility is one the bench treats as
  // insoluble (where its small real solubility matters, its reaction carries a K); no dHf means not known.
  if (extra.dHf === undefined) s.dHf = null;
  if (s.phase === "aq" && s.Ka === undefined && s.Kb === undefined) s.acidBase = "neutral";
  if (s.phase === "s" && s.solubility === undefined) s.solubility = 0;
  return s;
}

const WHITE = "#ffffff";
const pK = (p: number): number => 10 ** -p;

const IONS: Species[] = [
  sp("H+(aq)", "hydrogen ion", WHITE, { dHf: 0, page: "Hydronium", notes: "What makes a solution acidic; in water it rides on a water molecule as H3O+." }),
  sp("OH-(aq)", "hydroxide ion", WHITE, { dHf: -229.99, page: "Hydroxide" }),
  sp("Na+(aq)", "sodium ion", WHITE, { dHf: -240.12, page: "Sodium" }),
  sp("K+(aq)", "potassium ion", WHITE, { dHf: -252.38, page: "Potassium" }),
  sp("NH4+(aq)", "ammonium ion", WHITE, { dHf: -132.51, Ka: pK(9.25), conjugateBase: "NH3(aq)", page: "Ammonium" }),
  sp("Ag+(aq)", "silver ion", WHITE, { dHf: 105.58, page: "Silver", hazard: "stains skin black; toxic to water life" }),
  sp("Pb2+(aq)", "lead(II) ion", WHITE, { dHf: -1.7, Ka: pK(7.7), page: "Lead", hazard: "toxic; a cumulative poison" }),
  sp("Ba2+(aq)", "barium ion", WHITE, { dHf: -537.64, page: "Barium", hazard: "soluble barium salts are toxic" }),
  sp("Ca2+(aq)", "calcium ion", WHITE, { dHf: -542.83, page: "Calcium" }),
  sp("Cu2+(aq)", "copper(II) ion", "#2a7fd4", { tint: 0.3, dHf: 64.77, Ka: pK(7.7), page: "Copper", hazard: "harmful if swallowed; toxic to water life" }),
  sp("Fe2+(aq)", "iron(II) ion", "#a8d8a0", { tint: 0.1, dHf: -89.1, Ka: pK(9.5), page: "Iron", notes: "Slowly goes yellow in air as it oxidises to iron(III); not modelled." }),
  sp("Fe3+(aq)", "iron(III) ion", "#d19a1c", { tint: 0.45, dHf: -48.5, Ka: pK(2.19), page: "Iron", notes: "Its yellow-brown colour is the hydrolysed ion; the solution is acidic." }),
  sp("Mg2+(aq)", "magnesium ion", WHITE, { dHf: -466.85, page: "Magnesium" }),
  sp("Zn2+(aq)", "zinc ion", WHITE, { dHf: -153.89, Ka: pK(8.96), page: "Zinc" }),
  sp("Mn2+(aq)", "manganese(II) ion", "#f6d5dc", { tint: 0.02, dHf: -220.75, page: "Manganese", notes: "Very pale pink; looks colourless when dilute." }),
  sp("Cl-(aq)", "chloride ion", WHITE, { dHf: -167.16, page: "Chloride" }),
  sp("NO3-(aq)", "nitrate ion", WHITE, { dHf: -207.36, page: "Nitrate" }),
  sp("SO4^2-(aq)", "sulfate ion", WHITE, { dHf: -909.27, Kb: 1e-14 / pK(1.99), page: "Sulfate", notes: "Takes up a little H+ in strong acid (hydrogensulfate, pKa 1.99)." }),
  sp("CO3^2-(aq)", "carbonate ion", WHITE, { dHf: -677.14, page: "Carbonate" }),
  sp("HCO3-(aq)", "hydrogencarbonate ion", WHITE, { dHf: -691.99, Ka: pK(10.33), conjugateBase: "CO3^2-(aq)", page: "Bicarbonate" }),
  sp("H2CO3(aq)", "carbonic acid", WHITE, { dHf: -699.65, Ka: pK(6.35), conjugateBase: "HCO3-(aq)", page: "Carbonic_acid", notes: "Dissolved carbon dioxide. The bench never holds any (the gas leaves); it is here so the pH of hydrogencarbonate solutions comes out right." }),
  sp("I-(aq)", "iodide ion", WHITE, { dHf: -55.19, page: "Iodide" }),
  sp("SCN-(aq)", "thiocyanate ion", WHITE, { dHf: 76.44, page: "Thiocyanate", hazard: "harmful; never acidify with an oxidiser (toxic gas)" }),
  sp("S2O3^2-(aq)", "thiosulfate ion", WHITE, { dHf: -652.3, page: "Thiosulfate" }),
  sp("S4O6^2-(aq)", "tetrathionate ion", WHITE, { dHf: -1224.2, page: "Tetrathionate" }),
  sp("MnO4-(aq)", "permanganate ion", "#7b1fa2", { tint: 0.9, tintAt: 0.001, dHf: -541.4, page: "Permanganate", hazard: "oxidiser; stains skin and clothes brown" }),
  sp("CH3COO-(aq)", "ethanoate ion", WHITE, { dHf: -486.01, page: "Acetate" }),
  sp("C6H7O7-(aq)", "dihydrogencitrate ion", WHITE, { dHf: -1521.52, Ka: pK(4.76), conjugateBase: "C6H6O7^2-(aq)", page: "Citric_acid" }),
  sp("C6H6O7^2-(aq)", "hydrogencitrate ion", WHITE, { dHf: -1519.29, Ka: pK(6.4), conjugateBase: "C6H5O7^3-(aq)", page: "Citric_acid" }),
  sp("C6H5O7^3-(aq)", "citrate ion", WHITE, { dHf: -1522.67, page: "Citric_acid" }),
  sp("IO3-(aq)", "iodate ion", WHITE, { dHf: -221.3, page: "Iodate", notes: "What iodine becomes in alkali, alongside iodide. Acid and iodide turn it back into iodine." }),
  sp("I3^-(aq)", "triiodide ion", "#7a3a0c", { tint: 0.9, tintAt: 0.001, dHf: -51.5, page: "Triiodide", notes: "The brown of iodine dissolved in iodide solution." }),
  sp("FeSCN^2+(aq)", "thiocyanatoiron(III) ion", "#b01212", { tint: 0.9, tintAt: 0.0005, dHf: 23.4, page: "Thiocyanate", notes: "Blood red even when very dilute: a classic test for iron(III)." }),
  sp("Cu(NH3)4^2+(aq)", "tetraamminecopper(II) ion", "#1b2fb8", { tint: 0.9, tintAt: 0.02, dHf: -348.5, page: "Schweizer's_reagent", notes: "Deep royal blue." }),
  sp("Ag(NH3)2+(aq)", "diamminesilver(I) ion", WHITE, { dHf: -111.29, page: "Tollens'_reagent", hazard: "do not store: old solutions can form explosive silver nitride" }),
  sp("Ag(S2O3)2^3-(aq)", "bis(thiosulfato)argentate(I) ion", WHITE, { dHf: -1285.7, page: "Photographic_fixer" }),
  sp("Cu(S2O3)2^3-(aq)", "bis(thiosulfato)cuprate(I) ion", WHITE, { page: "Sodium_thiosulfate" }),
];

const MOLECULES: Species[] = [
  sp(WATER, "water", "#dff1fb", { dHf: -285.83, page: "Water" }),
  sp("NH3(aq)", "ammonia", WHITE, { dHf: -80.29, page: "Ammonia_solution", hazard: "irritant; pungent fumes" }),
  sp("CH3COOH(aq)", "ethanoic acid", WHITE, { dHf: -485.76, Ka: pK(4.756), conjugateBase: "CH3COO-(aq)", page: "Acetic_acid", notes: "The acid in vinegar (about 0.8 mol/L there)." }),
  sp("C6H8O7(aq)", "citric acid", WHITE, { dHf: -1525.59, Ka: pK(3.13), conjugateBase: "C6H7O7-(aq)", page: "Citric_acid", notes: "Three acidic hydrogens: pKa 3.13, 4.76, 6.40." }),
  sp("C12H22O11(aq)", "sucrose", WHITE, { page: "Sucrose" }),
  sp("H2O2(aq)", "hydrogen peroxide", WHITE, { dHf: -191.17, page: "Hydrogen_peroxide", hazard: "3% is a mild irritant; bleaches" }),
  sp("I2(aq)", "iodine", "#b5651d", { tint: 0.6, tintAt: 0.001, dHf: 22.6, page: "Iodine", hazard: "harmful; stains", notes: "Only slightly soluble in water (about 0.001 mol/L); the bench lets it stay dissolved." }),
  sp("FeC6H5O7(aq)", "iron(III) citrate", "#c8701c", { tint: 0.55, tintAt: 0.05, page: "Iron(III)_citrate", notes: "Iron(III) held by a citrate ion. Really a family of orange to red-brown complexes; the bench keeps one, the 1:1 complex." }),
  sp("SO2(aq)", "sulfur dioxide", WHITE, { dHf: -322.98, page: "Sulfur_dioxide", hazard: "toxic, choking gas if it escapes; small amounts, good ventilation", Ka: pK(1.85), notes: "Sulfurous acid, pKa 1.85: the pH reader counts its acidity. The bench keeps all of it dissolved." }),
];

const INDICATOR_SPECIES: Species[] = [
  {
    id: "universal-indicator(aq)",
    formula: "",
    charge: 0,
    phase: "aq",
    name: "universal indicator",
    molarMass: 0,
    look: { color: "#5fb946", tint: 0.75 },
    notes: "A mixture of dyes (typically thymol blue, methyl red, bromothymol blue and phenolphthalein) with no single formula. Its amount is nominal.",
    hazard: "flammable (ethanol solution)",
    sources: [wiki("Universal_indicator")],
    indicator: "universal",
  },
  {
    ...sp("C20H14O4(aq)", "phenolphthalein", "#d6249f", { tint: 0.8, page: "Phenolphthalein" }),
    notes: "Colourless below pH 8.3, pink above 10. Its own weak acidity is not modelled.",
    hazard: "suspected carcinogen in quantity; indicator drops only",
    indicator: "phenolphthalein",
  },
];

const GASES: Species[] = [
  sp("H2(g)", "hydrogen", "#f2f6fa", { dHf: 0, test: "pop", page: "Hydrogen", hazard: "flammable" }),
  sp("O2(g)", "oxygen", "#f2f6fa", { dHf: 0, test: "relight", page: "Oxygen" }),
  sp("CO2(g)", "carbon dioxide", "#f2f6fa", { dHf: -393.51, test: "limewater", page: "Carbon_dioxide" }),
  sp("H2O(g)", "steam", "#f2f6fa", { dHf: -241.82, page: "Steam" }),
];

const METALS: Species[] = [
  sp("Mg(s)", "magnesium", "#c8ccd0", { texture: "metal", dHf: 0, hazard: "flammable as ribbon" }),
  sp("Zn(s)", "zinc", "#9aa3ab", { texture: "metal", dHf: 0 }),
  sp("Fe(s)", "iron", "#5a5f66", { texture: "metal", dHf: 0 }),
  sp("Cu(s)", "copper", "#b8693d", { texture: "metal", dHf: 0 }),
  sp("Ag(s)", "silver", "#c9ccd1", { texture: "metal", dHf: 0 }),
  sp("Pb(s)", "lead", "#6e737a", { texture: "metal", dHf: 0, hazard: "toxic" }),
];

const SOLIDS: Species[] = [
  sp("AgCl(s)", "silver chloride", "#f4f4f0", { texture: "curdy", dHf: -127.07, notes: "Darkens to grey-violet in light." }),
  sp("AgI(s)", "silver iodide", "#f1eba0", { texture: "curdy", dHf: -61.84 }),
  sp("AgSCN(s)", "silver thiocyanate", "#f5f5f2", { texture: "curdy", dHf: 87.9 }),
  sp("Ag2CO3(s)", "silver carbonate", "#efe9b8", { texture: "fine", dHf: -505.8 }),
  sp("Ag2O(s)", "silver oxide", "#5b4636", { texture: "fine", dHf: -31.05, notes: "Silver hydroxide does not exist as a solid; it loses water at once to this brown oxide." }),
  sp("Ag2SO4(s)", "silver sulfate", "#f2f2ee", { texture: "crystalline", dHf: -715.88 }),
  sp("PbCl2(s)", "lead(II) chloride", "#f5f5f5", { texture: "crystalline", dHf: -359.41, hazard: "toxic", notes: "Dissolves in hot water and comes back as needles on cooling (temperature dependence not modelled)." }),
  sp("PbI2(s)", "lead(II) iodide", "#f7d117", { texture: "fine", dHf: -175.48, hazard: "toxic" }),
  sp("PbSO4(s)", "lead(II) sulfate", "#f6f6f4", { texture: "fine", dHf: -919.94, hazard: "toxic" }),
  sp("PbCO3(s)", "lead(II) carbonate", "#f4f4f2", { texture: "fine", dHf: -699.1, hazard: "toxic", page: "Lead_carbonate" }),
  sp("Pb(OH)2(s)", "lead(II) hydroxide", "#f2f2f0", { texture: "gelatinous", dHf: -515.9, hazard: "toxic", notes: "Dissolves again in excess sodium hydroxide (not modelled)." }),
  sp("Pb(SCN)2(s)", "lead(II) thiocyanate", "#f3f1e4", { texture: "crystalline", hazard: "toxic" }),
  sp("PbS2O3(s)", "lead(II) thiosulfate", "#f4f4f1", { texture: "fine", hazard: "toxic", page: "Solubility_table" }),
  sp("BaSO4(s)", "barium sulfate", "#fafafa", { texture: "fine", dHf: -1473.2 }),
  sp("BaCO3(s)", "barium carbonate", "#f6f6f4", { texture: "fine", dHf: -1216.3, hazard: "toxic if swallowed" }),
  sp("BaS2O3(s)", "barium thiosulfate", "#f5f5f5", { texture: "crystalline", page: "Barium_thiosulfate" }),
  sp("CaCO3(s)", "calcium carbonate", "#f2f0ea", { texture: "crystalline", dHf: -1206.92, notes: "Marble, chalk and limestone." }),
  sp("Ca(OH)2(s)", "calcium hydroxide", "#f7f7f5", { texture: "fine", dHf: -986.09, hazard: "irritant" }),
  sp("CaSO4·2H2O(s)", "calcium sulfate dihydrate", "#f8f8f6", { texture: "fine", dHf: -2022.63, page: "Gypsum" }),
  sp("Ca3(C6H5O7)2(s)", "calcium citrate", "#f7f7f4", { texture: "fine", notes: "The real solid is a tetrahydrate; the bench uses the anhydrous formula." }),
  sp("Cu(OH)2(s)", "copper(II) hydroxide", "#6fb7e8", { texture: "gelatinous", dHf: -449.8 }),
  sp("Cu2(OH)2CO3(s)", "basic copper carbonate", "#4fb89a", { texture: "gelatinous", dHf: -1051.4, notes: "What forms when carbonate meets copper(II): the mineral malachite has this formula." }),
  sp("CuI(s)", "copper(I) iodide", "#efe6d8", { texture: "fine", dHf: -67.8 }),
  sp("Cu(SCN)2(s)", "copper(II) thiocyanate", "#1c1c1c", { texture: "fine", page: "Copper(I)_thiocyanate", notes: "Black; slowly turns into white copper(I) thiocyanate (not modelled)." }),
  sp("CuO(s)", "copper(II) oxide", "#1a1a1a", { texture: "powder", dHf: -157.3 }),
  sp("Fe(OH)2(s)", "iron(II) hydroxide", "#5d7a5a", { texture: "gelatinous", dHf: -569, notes: "Dirty green; browns at the surface in air (not modelled)." }),
  sp("Fe(OH)3(s)", "iron(III) hydroxide", "#a4501e", { texture: "gelatinous", dHf: -823, page: "Iron(III)_oxide-hydroxide" }),
  sp("FeCO3(s)", "iron(II) carbonate", "#c9c7a8", { texture: "fine", dHf: -740.57 }),
  sp("Mg(OH)2(s)", "magnesium hydroxide", "#f6f6f6", { texture: "gelatinous", dHf: -924.54 }),
  sp("Zn(OH)2(s)", "zinc hydroxide", "#f4f4f4", { texture: "gelatinous", dHf: -641.91, notes: "Dissolves again in excess sodium hydroxide or ammonia (not modelled)." }),
  sp("MnO2(s)", "manganese(IV) oxide", "#2b2622", { texture: "powder", dHf: -520.03, page: "Manganese_dioxide", hazard: "harmful if swallowed or inhaled" }),
  sp("S(s)", "sulfur", "#f0e68c", { texture: "fine", dHf: 0 }),
  sp("NaCl(s)", "sodium chloride", "#fbfbfb", { texture: "crystalline", dHf: -411.15, solubility: 36 }),
  sp("NaHCO3(s)", "sodium hydrogencarbonate", "#fafafa", { texture: "powder", dHf: -950.81, solubility: 9.6, page: "Sodium_bicarbonate", notes: "Baking soda." }),
  sp("Na2CO3(s)", "sodium carbonate", "#f8f8f8", { texture: "powder", dHf: -1130.68, solubility: 21.5 }),
  sp("CuSO4·5H2O(s)", "copper(II) sulfate pentahydrate", "#1f63c9", { texture: "crystalline", dHf: -2279.65, solubility: 32, page: "Copper(II)_sulfate", hazard: "harmful if swallowed; toxic to water life" }),
  sp("CuSO4(s)", "anhydrous copper(II) sulfate", "#eef0ee", { texture: "powder", dHf: -771.36, solubility: 22, page: "Copper(II)_sulfate", hazard: "harmful if swallowed", notes: "White; turns blue with water, a test for water." }),
  sp("NH4NO3(s)", "ammonium nitrate", "#fafafa", { texture: "crystalline", dHf: -365.56, solubility: 192, hazard: "oxidiser; never heat the solid" }),
  sp("CaCl2(s)", "calcium chloride", "#f9f9f9", { texture: "crystalline", dHf: -795.8, solubility: 74.5, hazard: "irritant" }),
  sp("C6H8O7(s)", "citric acid", "#fbfbfb", { texture: "crystalline", dHf: -1543.8, solubility: 145, hazard: "irritant to eyes" }),
  sp("C12H22O11(s)", "sucrose", "#fcfcfc", { texture: "crystalline", dHf: -2226.1, solubility: 202 }),
  sp("KCl(s)", "potassium chloride", "#fbfbfb", { texture: "crystalline", dHf: -436.75, solubility: 34.2 }),
  sp("KNO3(s)", "potassium nitrate", "#fbfbfb", { texture: "crystalline", dHf: -494.63, solubility: 31.6, hazard: "oxidiser" }),
  sp("NaNO3(s)", "sodium nitrate", "#fbfbfb", { texture: "crystalline", dHf: -467.85, solubility: 87.6, hazard: "oxidiser" }),
  sp("KI(s)", "potassium iodide", "#fbfbfb", { texture: "crystalline", dHf: -327.9, solubility: 144 }),
];

const ALL_SPECIES: Species[] = [...MOLECULES, ...IONS, ...INDICATOR_SPECIES, ...GASES, ...METALS, ...SOLIDS];
const SPECIES_BOOK: Book = { species: ALL_SPECIES, stocks: [], reactions: [], none: [] };
const BY_ID = new Map(ALL_SPECIES.map((s) => [s.id, s]));

// ---------------------------------------------------------------------------
// Stocks

function solution(id: string, label: string, molarity: number, parts: readonly (readonly [string, number])[], hazard: string, note?: string): Stock {
  const stock: Stock = {
    id,
    label,
    form: "solution",
    contains: parts.map(([species, per]) => ({ species, per })),
    molarity,
    hazard,
    sources: parts.flatMap(([species]) => BY_ID.get(species)?.sources.slice(-1) ?? []),
  };
  if (note !== undefined) stock.note = note;
  return stock;
}

function jar(id: string, label: string, form: StockForm, species: string, hazard: string, note?: string): Stock {
  const stock: Stock = { id, label, form, contains: [{ species, per: 1 }], hazard, sources: BY_ID.get(species)?.sources.slice(-1) ?? [] };
  if (note !== undefined) stock.note = note;
  return stock;
}

const STOCKS: Stock[] = [
  jar("water", "distilled water", "liquid", WATER, ""),
  solution("hcl-1", "hydrochloric acid 1 M", 1, [["H+(aq)", 1], ["Cl-(aq)", 1]], "irritant"),
  solution("hcl-01", "hydrochloric acid 0.1 M", 0.1, [["H+(aq)", 1], ["Cl-(aq)", 1]], "low hazard at this dilution"),
  solution("h2so4-05", "sulfuric acid 0.5 M", 0.5, [["H+(aq)", 2], ["SO4^2-(aq)", 1]], "irritant"),
  solution("ethanoic-1", "ethanoic acid 1 M", 1, [["CH3COOH(aq)", 1]], "irritant; smells of vinegar", "Vinegar is about 0.8 M."),
  solution("naoh-1", "sodium hydroxide 1 M", 1, [["Na+(aq)", 1], ["OH-(aq)", 1]], "corrosive: wear eye protection"),
  solution("naoh-01", "sodium hydroxide 0.1 M", 0.1, [["Na+(aq)", 1], ["OH-(aq)", 1]], "irritant"),
  solution("ammonia-1", "ammonia solution 1 M", 1, [["NH3(aq)", 1]], "irritant; pungent"),
  solution("limewater", "limewater (saturated calcium hydroxide)", 0.02, [["Ca2+(aq)", 1], ["OH-(aq)", 2]], "irritant", "About 0.02 M: calcium hydroxide is only slightly soluble."),
  solution("na2co3-05", "sodium carbonate 0.5 M", 0.5, [["Na+(aq)", 2], ["CO3^2-(aq)", 1]], "irritant"),
  jar("baking-soda", "sodium hydrogencarbonate (baking soda)", "solid", "NaHCO3(s)", ""),
  jar("marble", "marble chips (calcium carbonate)", "solid", "CaCO3(s)", ""),
  solution("nacl-05", "sodium chloride 0.5 M", 0.5, [["Na+(aq)", 1], ["Cl-(aq)", 1]], ""),
  jar("salt", "sodium chloride (salt)", "solid", "NaCl(s)", ""),
  solution("ki-01", "potassium iodide 0.1 M", 0.1, [["K+(aq)", 1], ["I-(aq)", 1]], ""),
  solution("agno3-01", "silver nitrate 0.1 M", 0.1, [["Ag+(aq)", 1], ["NO3-(aq)", 1]], "stains skin black; toxic to water life"),
  solution("pbno3-01", "lead(II) nitrate 0.1 M", 0.1, [["Pb2+(aq)", 1], ["NO3-(aq)", 2]], "toxic: wash hands; collect the waste"),
  solution("bacl2-01", "barium chloride 0.1 M", 0.1, [["Ba2+(aq)", 1], ["Cl-(aq)", 2]], "harmful if swallowed"),
  solution("cuso4-05", "copper(II) sulfate 0.5 M", 0.5, [["Cu2+(aq)", 1], ["SO4^2-(aq)", 1]], "harmful if swallowed; toxic to water life"),
  jar("cuso4-crystals", "copper(II) sulfate crystals (blue)", "solid", "CuSO4·5H2O(s)", "harmful if swallowed; toxic to water life"),
  solution("feso4-01", "iron(II) sulfate 0.1 M", 0.1, [["Fe2+(aq)", 1], ["SO4^2-(aq)", 1]], "harmful if swallowed", "Made fresh: it slowly oxidises in air."),
  solution("fecl3-01", "iron(III) chloride 0.1 M", 0.1, [["Fe3+(aq)", 1], ["Cl-(aq)", 3]], "irritant; stains"),
  solution("kscn-01", "potassium thiocyanate 0.1 M", 0.1, [["K+(aq)", 1], ["SCN-(aq)", 1]], "harmful; keep away from acids with oxidisers"),
  solution("thiosulfate-01", "sodium thiosulfate 0.1 M", 0.1, [["Na+(aq)", 2], ["S2O3^2-(aq)", 1]], "with acid gives a little sulfur dioxide: ventilate"),
  solution("kmno4-002", "potassium permanganate 0.02 M", 0.02, [["K+(aq)", 1], ["MnO4-(aq)", 1]], "oxidiser; stains skin and clothes"),
  solution("h2o2-3", "hydrogen peroxide 3%", 0.882, [["H2O2(aq)", 1]], "mild irritant; bleaches", "3 g per 100 mL is 0.88 M."),
  jar("mno2", "manganese(IV) oxide powder", "solid", "MnO2(s)", "harmful if swallowed or inhaled"),
  jar("mg", "magnesium ribbon", "metal", "Mg(s)", "flammable: keep away from flames"),
  jar("zn", "zinc granules", "metal", "Zn(s)", ""),
  jar("fe", "iron filings", "metal", "Fe(s)", ""),
  jar("cu", "copper turnings", "metal", "Cu(s)", ""),
  jar("nh4no3", "ammonium nitrate", "solid", "NH4NO3(s)", "oxidiser; never heat the solid", "The salt in instant cold packs."),
  jar("cacl2", "calcium chloride", "solid", "CaCl2(s)", "irritant", "The salt in some instant hot packs."),
  jar("citric", "citric acid", "solid", "C6H8O7(s)", "irritant to eyes"),
  jar("sugar", "sucrose (sugar)", "solid", "C12H22O11(s)", ""),
  solution("universal", "universal indicator", 0.01, [["universal-indicator(aq)", 1]], "flammable (ethanol solution)", "A few drops are enough. Its concentration here is nominal."),
  solution("phenolphthalein", "phenolphthalein indicator", 0.01, [["C20H14O4(aq)", 1]], "flammable (ethanol solution)", "A few drops are enough. The ethanol is not modelled."),
];

// ---------------------------------------------------------------------------
// Reactions

interface Rx {
  kind: ReactionKind;
  observe: string;
  why: string;
  K?: number;
  rate?: Rate;
  /** Overrides the Hess's-law value; `null` for "not modelled". */
  dH?: number | null;
  realLife?: string;
  confidence?: Confidence;
  sources?: string[];
  catalyst?: string;
  minTemperature?: number;
}

const KIND_SOURCE: Record<ReactionKind, string> = {
  dissolving: SRC.solubility,
  "acid-base": SRC.pKa,
  precipitation: SRC.ksp,
  complexation: SRC.formation,
  "gas-forming": SRC.pKa,
  redox: SRC.potentials,
  decomposition: SRC.nbs,
};

function rx(equation: string, o: Rx): Reaction {
  const parsed = parseEquation(equation);
  const reactants: Term[] = parsed.ok ? parsed.reactants : [];
  const products: Term[] = parsed.ok ? parsed.products : [];
  const hess = hessEnthalpy({ reactants, products }, SPECIES_BOOK);
  const dH = o.dH === undefined ? hess : o.dH;
  const stripped = equation.replaceAll(/\((?:s|l|aq|g)\)/g, "");
  const [before, after] = stripped.split(" -> ");
  const bare = before === after ? equation : stripped;
  const r: Reaction = {
    id: o.catalyst === undefined ? bare : `${bare} [${o.catalyst.replace(/\((?:s|l|aq|g)\)$/, "")}]`,
    equation,
    reactants,
    products,
    kind: o.kind,
    extent: o.K === undefined ? "complete" : { K: o.K },
    rate: o.rate ?? "fast",
    dH: dH === null ? null : Math.round(dH * 100) / 100,
    observe: o.observe,
    why: o.why,
    realLife: o.realLife ?? "",
    confidence: o.confidence ?? "textbook",
    sources: o.sources ?? (dH === null ? [KIND_SOURCE[o.kind]] : [KIND_SOURCE[o.kind], SRC.nbs]),
  };
  if (o.catalyst !== undefined) r.catalyst = o.catalyst;
  if (o.minTemperature !== undefined) r.minTemperature = o.minTemperature;
  return r;
}

const DISSOLVING: Reaction[] = [
  rx("NaCl(s) -> Na+(aq) + Cl-(aq)", { kind: "dissolving", observe: "The crystals dissolve. The temperature hardly moves.", why: "Water pulls the sodium and chloride ions apart; the energy to break the crystal and the energy released as water surrounds the ions nearly cancel.", realLife: "Up to about 36 g dissolves in 100 g of water." }),
  rx("NaHCO3(s) -> Na+(aq) + HCO3-(aq)", { kind: "dissolving", observe: "The powder dissolves and the solution cools a little.", why: "Breaking up the crystal takes more energy than the water gives back." }),
  rx("Na2CO3(s) -> 2 Na+(aq) + CO3^2-(aq)", { kind: "dissolving", observe: "The powder dissolves and the solution warms.", why: "The small, doubly charged carbonate ion is strongly attracted to water." }),
  rx("CuSO4·5H2O(s) -> Cu2+(aq) + SO4^2-(aq) + 5 H2O(l)", { kind: "dissolving", observe: "The blue crystals dissolve to a blue solution.", why: "The copper ions, already surrounded by water in the crystal, move out into the water.", confidence: "likely", realLife: "Textbooks quote +11.7 kJ/mol for this; the NBS tables give +6.0." }),
  rx("CuSO4(s) -> Cu2+(aq) + SO4^2-(aq)", { kind: "dissolving", observe: "The white powder turns blue and dissolves; the solution gets hot.", why: "Bare copper ions grab water molecules and release a lot of energy doing it.", realLife: "White anhydrous copper sulfate turning blue is a test for water." }),
  rx("NH4NO3(s) -> NH4+(aq) + NO3-(aq)", { kind: "dissolving", observe: "The crystals dissolve and the solution turns cold.", why: "Pulling this crystal apart takes much more energy than the water gives back, so the solution takes heat from itself.", realLife: "This is how an instant cold pack works." }),
  rx("CaCl2(s) -> Ca2+(aq) + 2 Cl-(aq)", { kind: "dissolving", observe: "The solid dissolves and the solution gets hot.", why: "The small, doubly charged calcium ion binds water strongly and releases energy.", realLife: "Used in some instant hot packs and for melting ice on roads." }),
  rx("C6H8O7(s) -> C6H8O7(aq)", { kind: "dissolving", observe: "The crystals dissolve; the solution cools slightly.", why: "Citric acid molecules separate and mix with the water.", confidence: "likely", sources: ["https://cris.bgu.ac.il/en/publications/enthalpy-of-solution-of-oxalic-succinic-adipic-maleic-malic-tarta-2/"] }),
  rx("C12H22O11(s) -> C12H22O11(aq)", { kind: "dissolving", dH: 5.4, observe: "The sugar dissolves. Nothing else happens.", why: "Sugar molecules separate and mix with the water; they do not break into ions.", confidence: "likely", sources: [wiki("Sucrose")] }),
  rx("KCl(s) -> K+(aq) + Cl-(aq)", { kind: "dissolving", observe: "The crystals dissolve and the solution cools.", why: "Breaking the crystal takes more energy than the water gives back." }),
  rx("KNO3(s) -> K+(aq) + NO3-(aq)", { kind: "dissolving", observe: "The crystals dissolve and the solution turns cold.", why: "Breaking the crystal takes much more energy than the water gives back." }),
  rx("NaNO3(s) -> Na+(aq) + NO3-(aq)", { kind: "dissolving", observe: "The crystals dissolve and the solution cools.", why: "Breaking the crystal takes more energy than the water gives back." }),
  rx("KI(s) -> K+(aq) + I-(aq)", { kind: "dissolving", observe: "The crystals dissolve and the solution cools.", why: "Breaking the crystal takes more energy than the water gives back." }),
];

// Proton transfers, generated from the pKa table (SRC.pKa; ammonium from
// https://en.wikipedia.org/wiki/Ammonium). Each acid HA meets each base B
// whose conjugate acid HB is weaker than HA by at least one pKa unit:
// HA + B -> A + HB, run as complete. (The true equilibrium constant is
// 10^(pKa(HB) - pKa(HA)); the pH reader does not depend on where the bench
// leaves these, because it solves the charge balance from totals. Keeping
// every transfer one-way, down the pKa ladder, is what guarantees `settle`
// terminates.) Pairs closer than one unit, or the wrong way round, get a
// no-reaction record from `matchedAcids` below.

interface AcidRow {
  acid: string;
  base: string;
  pKa: number;
  name: string;
}

const ACIDS: AcidRow[] = [
  { acid: "H+(aq)", base: WATER, pKa: 0, name: "a strong acid" },
  { acid: "C6H8O7(aq)", base: "C6H7O7-(aq)", pKa: 3.13, name: "citric acid" },
  { acid: "CH3COOH(aq)", base: "CH3COO-(aq)", pKa: 4.756, name: "ethanoic acid" },
  { acid: "C6H7O7-(aq)", base: "C6H6O7^2-(aq)", pKa: 4.76, name: "dihydrogencitrate" },
  { acid: "C6H6O7^2-(aq)", base: "C6H5O7^3-(aq)", pKa: 6.4, name: "hydrogencitrate" },
  { acid: "NH4+(aq)", base: "NH3(aq)", pKa: 9.25, name: "ammonium" },
  { acid: "HCO3-(aq)", base: "CO3^2-(aq)", pKa: 10.33, name: "hydrogencarbonate" },
  { acid: WATER, base: "OH-(aq)", pKa: 14, name: "water" },
];

/** pKa of carbonic acid: an acid stronger than this (with half a unit of grace, since the gas escapes) drives CO2 out of hydrogencarbonate. */
const CARBONIC_PKA = 6.35;

function merge(terms: readonly Term[]): Term[] {
  const out: Term[] = [];
  for (const t of terms) {
    const same = out.find((u) => u.species === t.species);
    if (same) same.n += t.n;
    else out.push({ ...t });
  }
  return out;
}

function side(terms: readonly Term[]): string {
  return merge(terms).map((t) => (t.n === 1 ? t.species : `${String(t.n)} ${t.species}`)).join(" + ");
}

function protonTransfers(): Reaction[] {
  const out: Reaction[] = [];
  for (const ha of ACIDS) {
    if (ha.acid === WATER) continue;
    for (const hb of ACIDS) {
      if (hb.pKa < ha.pKa + 1 || hb.base === ha.base || hb.acid === "H+(aq)") continue;
      const left = side([{ species: ha.acid, n: 1 }, { species: hb.base, n: 1 }]);
      const right = side([...(ha.acid === "H+(aq)" ? [] : [{ species: ha.base, n: 1 }]), { species: hb.acid, n: 1 }]);
      const strong = ha.acid === "H+(aq)" && hb.acid === WATER;
      out.push(
        rx(`${left} -> ${right}`, {
          kind: "acid-base",
          rate: "instant",
          observe: strong ? "No visible change, but the solution warms." : "No visible change; the temperature shifts a little.",
          why: strong
            ? "Hydrogen ions and hydroxide ions join to make water. Every strong acid with every strong base is this same reaction, which is why they all give out the same heat."
            : `A hydrogen ion moves from ${ha.name} to the stronger base (pKa ${String(ha.pKa)} against ${String(hb.pKa)}).`,
          realLife: strong ? "School books quote -57 kJ/mol; the value here, -55.8, is for very dilute solutions at 25 °C." : "",
        }),
      );
    }
  }
  return out;
}

function carbonDioxideFromAcids(): Reaction[] {
  return ACIDS.filter((ha) => ha.pKa < CARBONIC_PKA + 0.5).map((ha) =>
    rx(`${ha.acid} + HCO3-(aq) -> ${ha.acid === "H+(aq)" ? "" : `${ha.base} + `}CO2(g) + H2O(l)`, {
      kind: "gas-forming",
      observe: "Fizzing: bubbles of a colourless gas.",
      why: `Hydrogencarbonate takes a hydrogen ion from ${ha.name} and becomes carbonic acid, which falls apart into water and carbon dioxide.`,
      realLife: ha.name === "citric acid" ? "Bath bombs and sherbet: the fizz starts when water lets the two meet, and the mixture turns cold." : "",
      ...(ha.pKa > 6 ? { confidence: "likely" as const } : {}),
    }),
  );
}

const ACID_BASE: Reaction[] = [
  ...protonTransfers(),
  rx("CO2(g) + 2 OH-(aq) -> CO3^2-(aq) + H2O(l)", { kind: "acid-base", observe: "The gas is absorbed; no visible change in the liquid itself.", why: "Carbon dioxide is an acidic oxide: it reacts with hydroxide to make carbonate." }),
  rx("CO2(g) + CO3^2-(aq) + H2O(l) -> 2 HCO3-(aq)", { kind: "acid-base", observe: "More gas is absorbed.", why: "Extra carbon dioxide turns carbonate into hydrogencarbonate." }),
  rx("CaCO3(s) + CO2(g) + H2O(l) -> Ca2+(aq) + 2 HCO3-(aq)", { kind: "acid-base", rate: "slow", observe: "The milky solid slowly clears.", why: "Carbon dioxide in water is a weak acid; it turns insoluble calcium carbonate into soluble calcium hydrogencarbonate.", realLife: "This is how rain hollows out limestone caves, and why breathing into limewater for long enough clears it again.", confidence: "likely" }),
];

const SOLID_BASES: readonly (readonly [string, string, string])[] = [
  ["Cu(OH)2(s) + 2 H+(aq) -> Cu2+(aq) + 2 H2O(l)", "The pale blue solid dissolves to a clear blue solution.", "copper(II) hydroxide"],
  ["CuO(s) + 2 H+(aq) -> Cu2+(aq) + H2O(l)", "The black powder slowly dissolves to a blue solution.", "copper(II) oxide"],
  ["Fe(OH)3(s) + 3 H+(aq) -> Fe3+(aq) + 3 H2O(l)", "The rust-brown solid dissolves to a yellow solution.", "iron(III) hydroxide"],
  ["Fe(OH)2(s) + 2 H+(aq) -> Fe2+(aq) + 2 H2O(l)", "The green solid dissolves to a very pale green solution.", "iron(II) hydroxide"],
  ["Mg(OH)2(s) + 2 H+(aq) -> Mg2+(aq) + 2 H2O(l)", "The white solid dissolves.", "magnesium hydroxide"],
  ["Zn(OH)2(s) + 2 H+(aq) -> Zn2+(aq) + 2 H2O(l)", "The white solid dissolves.", "zinc hydroxide"],
  ["Pb(OH)2(s) + 2 H+(aq) -> Pb2+(aq) + 2 H2O(l)", "The white solid dissolves.", "lead(II) hydroxide"],
  ["Ca(OH)2(s) + 2 H+(aq) -> Ca2+(aq) + 2 H2O(l)", "The white solid dissolves.", "calcium hydroxide"],
  ["Ag2O(s) + 2 H+(aq) -> 2 Ag+(aq) + H2O(l)", "The brown solid dissolves.", "silver oxide"],
];

const SOLID_CARBONATES: readonly (readonly [string, string])[] = [
  ["CaCO3(s) + 2 H+(aq) -> Ca2+(aq) + CO2(g) + H2O(l)", "calcium carbonate"],
  ["BaCO3(s) + 2 H+(aq) -> Ba2+(aq) + CO2(g) + H2O(l)", "barium carbonate"],
  ["PbCO3(s) + 2 H+(aq) -> Pb2+(aq) + CO2(g) + H2O(l)", "lead(II) carbonate"],
  ["FeCO3(s) + 2 H+(aq) -> Fe2+(aq) + CO2(g) + H2O(l)", "iron(II) carbonate"],
  ["Ag2CO3(s) + 2 H+(aq) -> 2 Ag+(aq) + CO2(g) + H2O(l)", "silver carbonate"],
  ["Cu2(OH)2CO3(s) + 4 H+(aq) -> 2 Cu2+(aq) + CO2(g) + 3 H2O(l)", "basic copper carbonate"],
];

const SOLIDS_WITH_ACID: Reaction[] = [
  ...SOLID_BASES.map(([equation, observe, name]) =>
    rx(equation, { kind: "acid-base", observe, why: `The acid's hydrogen ions take the oxide or hydroxide out of ${name} as water, which frees the metal ion.` }),
  ),
  ...SOLID_CARBONATES.map(([equation, name]) =>
    rx(equation, { kind: "gas-forming", observe: "The solid fizzes and dissolves: bubbles of a colourless gas.", why: `Hydrogen ions turn the carbonate in ${name} into carbonic acid, which falls apart into water and carbon dioxide.`, realLife: name === "calcium carbonate" ? "Acid rain on marble statues; vinegar on limescale." : "" }),
  ),
  rx("3 CaCO3(s) + 2 Fe3+(aq) + 3 H2O(l) -> 3 Ca2+(aq) + 2 Fe(OH)3(s) + 3 CO2(g)", { kind: "gas-forming", rate: "slow", observe: "Slow fizzing on the chips, and a rust-brown solid forms.", why: "Iron(III) solution is acidic (about pH 2) because the ion pulls hydroxide from water; that acid attacks the marble, and the iron comes out as its hydroxide.", confidence: "likely" }),
  rx("CaCO3(s) + 2 CH3COOH(aq) -> Ca2+(aq) + 2 CH3COO-(aq) + CO2(g) + H2O(l)", { kind: "gas-forming", rate: "slow", observe: "Slow, steady fizzing on the chips.", why: "Ethanoic acid is a weak acid, so only a few of its molecules are giving up hydrogen ions at any moment; the reaction is the same as with a strong acid, only slower.", realLife: "Vinegar removing limescale from a kettle." }),
  rx("CaCO3(s) + 2 C6H8O7(aq) -> Ca2+(aq) + 2 C6H7O7-(aq) + CO2(g) + H2O(l)", { kind: "gas-forming", rate: "slow", observe: "Steady fizzing on the chips.", why: "Citric acid gives up its first hydrogen ion to the carbonate.", realLife: "Citric acid descalers." }),
  rx("CaCO3(s) + 2 C6H7O7-(aq) -> Ca2+(aq) + 2 C6H6O7^2-(aq) + CO2(g) + H2O(l)", { kind: "gas-forming", rate: "slow", observe: "Slow fizzing continues.", why: "Citric acid's second hydrogen ion is also acidic enough to attack the carbonate.", confidence: "likely" }),
];

const PRECIPITATION: Reaction[] = [
  rx("Ag+(aq) + Cl-(aq) -> AgCl(s)", { kind: "precipitation", rate: "instant", observe: "A white, curdy solid forms at once.", why: "Silver chloride is almost insoluble (Ksp 1.8e-10), so silver and chloride ions leave the water together.", realLife: "The test for chloride ions. The solid darkens in light, which was the basis of film photography." }),
  rx("Ag+(aq) + I-(aq) -> AgI(s)", { kind: "precipitation", rate: "instant", observe: "A pale yellow solid forms at once.", why: "Silver iodide is even less soluble than silver chloride (Ksp 8.5e-17).", realLife: "The test for iodide ions." }),
  rx("Ag+(aq) + SCN-(aq) -> AgSCN(s)", { kind: "precipitation", rate: "instant", observe: "A white, curdy solid forms.", why: "Silver thiocyanate is very insoluble (Ksp 1.0e-12)." }),
  rx("2 Ag+(aq) + CO3^2-(aq) -> Ag2CO3(s)", { kind: "precipitation", rate: "instant", observe: "A pale yellow solid forms.", why: "Silver carbonate is insoluble (Ksp 8.5e-12)." }),
  rx("2 Ag+(aq) + 2 OH-(aq) -> Ag2O(s) + H2O(l)", { kind: "precipitation", rate: "instant", observe: "A brown solid forms.", why: "Silver hydroxide loses water as it forms, leaving insoluble brown silver oxide." }),
  rx("2 Ag+(aq) + SO4^2-(aq) -> Ag2SO4(s)", { kind: "precipitation", K: 1 / 7.5e-5, observe: "With strong enough solutions, white crystals form; with dilute ones, nothing.", why: "Silver sulfate is only slightly soluble (0.83 g per 100 mL), so it comes out when there is more than the water can hold.", confidence: "likely", sources: [wiki("Silver_sulfate"), SRC.nbs] }),
  rx("2 Ag+(aq) + 2 HCO3-(aq) -> Ag2CO3(s) + CO2(g) + H2O(l)", { kind: "precipitation", observe: "A pale yellow solid forms with a little fizzing.", why: "Silver takes carbonate from the hydrogencarbonate; the leftover hydrogen ions release carbon dioxide from more of it.", confidence: "likely" }),
  rx("Pb2+(aq) + 2 I-(aq) -> PbI2(s)", { kind: "precipitation", rate: "instant", observe: "A bright yellow solid forms at once.", why: "Lead iodide is insoluble (Ksp 9.8e-9).", realLife: "Recrystallised from hot water it falls as glittering gold flakes: the 'golden rain' demonstration." }),
  rx("Pb2+(aq) + SO4^2-(aq) -> PbSO4(s)", { kind: "precipitation", rate: "instant", observe: "A white solid forms.", why: "Lead sulfate is insoluble (Ksp 2.5e-8).", realLife: "The same solid forms on the plates of a car battery as it discharges." }),
  rx("Pb2+(aq) + CO3^2-(aq) -> PbCO3(s)", { kind: "precipitation", rate: "instant", observe: "A white solid forms.", why: "Lead carbonate is insoluble (Ksp 7.4e-14)." }),
  rx("Pb2+(aq) + 2 OH-(aq) -> Pb(OH)2(s)", { kind: "precipitation", rate: "instant", observe: "A white solid forms.", why: "Lead hydroxide is insoluble (Ksp 1.4e-20).", realLife: "In real life it dissolves again in excess sodium hydroxide; the bench does not model that." }),
  rx("Pb2+(aq) + 2 Cl-(aq) -> PbCl2(s)", { kind: "precipitation", K: 1 / 1.8e-4, observe: "White crystals form if the solutions are strong enough.", why: "Lead chloride is slightly soluble (about 1 g per 100 mL cold), so only the excess comes out.", confidence: "likely", sources: [wiki("Lead(II)_chloride"), SRC.nbs] }),
  rx("Pb2+(aq) + 2 SCN-(aq) -> Pb(SCN)2(s)", { kind: "precipitation", K: 1 / 2e-5, dH: null, observe: "Pale crystals form if the solutions are strong enough.", why: "Lead thiocyanate is slightly soluble (0.55 g per 100 mL).", confidence: "likely", sources: [wiki("Lead(II)_thiocyanate")] }),
  rx("Pb2+(aq) + S2O3^2-(aq) -> PbS2O3(s)", { kind: "precipitation", dH: null, observe: "A white solid forms.", why: "Lead thiosulfate is nearly insoluble (0.02 g per 100 mL).", confidence: "likely", sources: [SRC.solubility] }),
  rx("Pb2+(aq) + 2 HCO3-(aq) -> PbCO3(s) + CO2(g) + H2O(l)", { kind: "precipitation", observe: "A white solid forms with a little fizzing.", why: "Lead takes carbonate from the hydrogencarbonate; the leftover hydrogen ions release carbon dioxide from more of it.", confidence: "likely" }),
  rx("Ba2+(aq) + SO4^2-(aq) -> BaSO4(s)", { kind: "precipitation", rate: "instant", observe: "A dense white solid forms at once.", why: "Barium sulfate is extremely insoluble (Ksp 1.1e-10).", realLife: "The test for sulfate ions. The solid is the 'barium meal' used for X-rays: safe only because it does not dissolve." }),
  rx("Ba2+(aq) + CO3^2-(aq) -> BaCO3(s)", { kind: "precipitation", rate: "instant", observe: "A white solid forms.", why: "Barium carbonate is insoluble (Ksp 2.6e-9)." }),
  rx("Ba2+(aq) + S2O3^2-(aq) -> BaS2O3(s)", { kind: "precipitation", K: 1 / 6.8e-5, dH: null, rate: "slow", observe: "White crystals come out slowly if the solutions are strong enough.", why: "Barium thiosulfate is slightly soluble (about 0.2 g per 100 g).", confidence: "unsure", sources: ["https://www.chm.uri.edu/weuler/chm112/refmater/KspTable.html"] }),
  rx("Ba2+(aq) + 2 HCO3-(aq) -> BaCO3(s) + CO2(g) + H2O(l)", { kind: "precipitation", rate: "needs-heat", minTemperature: 80, observe: "On heating, the solution turns cloudy white and gives off gas.", why: "Hot hydrogencarbonate breaks down to carbonate, which barium takes out of solution.", confidence: "likely" }),
  rx("Ca2+(aq) + CO3^2-(aq) -> CaCO3(s)", { kind: "precipitation", rate: "instant", observe: "A white solid forms: the liquid turns milky.", why: "Calcium carbonate is insoluble (Ksp 3.4e-9).", realLife: "Limewater turning milky is the test for carbon dioxide. This is also limescale and sea shells." }),
  rx("Ca2+(aq) + 2 OH-(aq) -> Ca(OH)2(s)", { kind: "precipitation", K: 1 / 5.09e-5, observe: "A white solid forms if there is more than the water can hold.", why: "Calcium hydroxide is only slightly soluble (0.17 g per 100 mL), which is why limewater is so dilute.", sources: [SRC.solubility, SRC.nbs] }),
  rx("Ca2+(aq) + SO4^2-(aq) + 2 H2O(l) -> CaSO4·2H2O(s)", { kind: "precipitation", K: 1 / 2.19e-4, rate: "slow", observe: "A fine white solid comes out slowly if the solutions are strong enough.", why: "Calcium sulfate is slightly soluble (0.26 g per 100 mL as the dihydrate, gypsum).", realLife: "Gypsum: plaster and blackboard chalk.", sources: [SRC.solubility, SRC.nbs] }),
  rx("Ca2+(aq) + 2 HCO3-(aq) -> CaCO3(s) + CO2(g) + H2O(l)", { kind: "precipitation", rate: "needs-heat", minTemperature: 80, observe: "On heating, the solution turns cloudy white and gives off gas.", why: "Hot hydrogencarbonate breaks down to carbonate, which calcium takes out of solution.", realLife: "Temporary hardness: this is the scale that furs up a kettle." }),
  rx("3 Ca2+(aq) + 2 C6H5O7^3-(aq) -> Ca3(C6H5O7)2(s)", { kind: "precipitation", K: 1 / 2.72e-12, dH: null, rate: "slow", observe: "A white solid may come out slowly.", why: "Calcium citrate is sparingly soluble (0.095 g per 100 mL), but only fully neutralised citrate forms it.", confidence: "likely", sources: [SRC.solubility] }),
  rx("Cu2+(aq) + 2 OH-(aq) -> Cu(OH)2(s)", { kind: "precipitation", rate: "instant", observe: "A pale blue, jelly-like solid forms.", why: "Copper(II) hydroxide is insoluble (Ksp 2.2e-20).", realLife: "The test for copper(II) ions." }),
  rx("2 Cu2+(aq) + 2 CO3^2-(aq) + H2O(l) -> Cu2(OH)2CO3(s) + CO2(g)", { kind: "precipitation", observe: "A blue-green solid forms, with a few bubbles.", why: "Copper is too acidic an ion to make a simple carbonate in water: it makes a basic carbonate and releases some carbon dioxide.", realLife: "The same green compound is the patina on copper roofs.", confidence: "likely" }),
  rx("2 Cu2+(aq) + 4 HCO3-(aq) -> Cu2(OH)2CO3(s) + 3 CO2(g) + H2O(l)", { kind: "precipitation", observe: "A blue-green solid forms with fizzing.", why: "Copper takes carbonate and hydroxide from the hydrogencarbonate, and the rest leaves as carbon dioxide.", confidence: "likely" }),
  rx("Cu2+(aq) + 2 SCN-(aq) -> Cu(SCN)2(s)", { kind: "precipitation", dH: null, observe: "The mixture turns green, then a black solid comes out.", why: "Copper(II) thiocyanate is insoluble.", realLife: "The black solid slowly turns into white copper(I) thiocyanate; the bench stops at the black one.", confidence: "likely", sources: [wiki("Copper(I)_thiocyanate")] }),
  rx("Fe2+(aq) + 2 OH-(aq) -> Fe(OH)2(s)", { kind: "precipitation", rate: "instant", observe: "A dirty green, jelly-like solid forms.", why: "Iron(II) hydroxide is insoluble (Ksp 4.9e-17).", realLife: "The test for iron(II) ions. In air the surface turns brown as it oxidises." }),
  rx("Fe2+(aq) + CO3^2-(aq) -> FeCO3(s)", { kind: "precipitation", rate: "instant", observe: "An off-white to greenish solid forms.", why: "Iron(II) carbonate is insoluble (Ksp 3.1e-11)." }),
  rx("Fe2+(aq) + 2 HCO3-(aq) -> FeCO3(s) + CO2(g) + H2O(l)", { kind: "precipitation", observe: "An off-white solid forms with a little fizzing.", why: "Iron(II) takes carbonate from the hydrogencarbonate; the rest leaves as carbon dioxide.", confidence: "likely" }),
  rx("Fe3+(aq) + 3 OH-(aq) -> Fe(OH)3(s)", { kind: "precipitation", rate: "instant", observe: "A rust-brown, jelly-like solid forms.", why: "Iron(III) hydroxide is extremely insoluble (Ksp 2.8e-39).", realLife: "The test for iron(III) ions. Rust is closely related." }),
  rx("2 Fe3+(aq) + 3 CO3^2-(aq) + 3 H2O(l) -> 2 Fe(OH)3(s) + 3 CO2(g)", { kind: "precipitation", observe: "A rust-brown solid forms and the mixture fizzes.", why: "Iron(III) is so acidic in water that it takes hydroxide, not carbonate, and the carbonate leaves as carbon dioxide." }),
  rx("Fe3+(aq) + 3 HCO3-(aq) -> Fe(OH)3(s) + 3 CO2(g)", { kind: "precipitation", observe: "A rust-brown solid forms with brisk fizzing.", why: "Iron(III) is acidic enough to drive carbon dioxide out of hydrogencarbonate, and it takes the hydroxide that is left." }),
  rx("Mg2+(aq) + 2 OH-(aq) -> Mg(OH)2(s)", { kind: "precipitation", rate: "instant", observe: "A white, jelly-like solid forms.", why: "Magnesium hydroxide is insoluble (Ksp 5.6e-12).", realLife: "Milk of magnesia." }),
  rx("Zn2+(aq) + 2 OH-(aq) -> Zn(OH)2(s)", { kind: "precipitation", rate: "instant", observe: "A white, jelly-like solid forms.", why: "Zinc hydroxide is insoluble (Ksp 3e-17).", realLife: "In real life it dissolves again in excess sodium hydroxide; the bench does not model that." }),
  // With ammonia, which makes just enough hydroxide to precipitate these.
  rx("Cu2+(aq) + 2 NH3(aq) + 2 H2O(l) -> Cu(OH)2(s) + 2 NH4+(aq)", { kind: "precipitation", rate: "instant", observe: "A pale blue, jelly-like solid forms.", why: "Ammonia is a weak base: it takes hydrogen ions from water, and the hydroxide left behind precipitates the copper." }),
  rx("Fe3+(aq) + 3 NH3(aq) + 3 H2O(l) -> Fe(OH)3(s) + 3 NH4+(aq)", { kind: "precipitation", rate: "instant", observe: "A rust-brown, jelly-like solid forms.", why: "Ammonia makes enough hydroxide in water to precipitate iron(III)." }),
  rx("Fe2+(aq) + 2 NH3(aq) + 2 H2O(l) -> Fe(OH)2(s) + 2 NH4+(aq)", { kind: "precipitation", rate: "instant", observe: "A dirty green, jelly-like solid forms.", why: "Ammonia makes enough hydroxide in water to precipitate iron(II)." }),
  rx("Pb2+(aq) + 2 NH3(aq) + 2 H2O(l) -> Pb(OH)2(s) + 2 NH4+(aq)", { kind: "precipitation", rate: "instant", observe: "A white solid forms.", why: "Ammonia makes enough hydroxide in water to precipitate lead." }),
  rx("2 Ag+(aq) + 2 NH3(aq) + H2O(l) -> Ag2O(s) + 2 NH4+(aq)", { kind: "precipitation", rate: "instant", observe: "A brown solid forms.", why: "A little ammonia makes enough hydroxide to precipitate brown silver oxide." }),
];

const COMPLEXATION: Reaction[] = [
  rx("Fe3+(aq) + SCN-(aq) -> FeSCN^2+(aq)", { kind: "complexation", K: 890, rate: "instant", observe: "The solution turns blood red.", why: "A thiocyanate ion attaches to the iron(III) ion, and the new ion absorbs blue-green light strongly. It is an equilibrium: adding more of either ion deepens the red.", realLife: "A very sensitive test for iron(III), and stage blood in some old theatre tricks.", sources: ["https://openstax.org/books/chemistry-2e/pages/k-formation-constants-for-complex-ions", SRC.nbs] }),
  rx("Cu(OH)2(s) + 2 NH4+(aq) + 2 NH3(aq) -> Cu(NH3)4^2+(aq) + 2 H2O(l)", { kind: "complexation", observe: "The pale blue solid dissolves to a deep royal blue solution.", why: "With more ammonia, four ammonia molecules attach to each copper ion; the new ion is soluble and intensely blue.", realLife: "The second half of the test for copper(II) ions." }),
  rx("Cu(OH)2(s) + 4 NH3(aq) -> Cu(NH3)4^2+(aq) + 2 OH-(aq)", { kind: "complexation", K: 2.4e-7, observe: "A little of the solid dissolves, colouring the liquid deep blue.", why: "Ammonia pulls copper ions out of the hydroxide as the deep blue tetraammine ion, but the hydroxide released pushes back." }),
  rx("Ag2O(s) + 2 NH4+(aq) + 2 NH3(aq) -> 2 Ag(NH3)2+(aq) + H2O(l)", { kind: "complexation", observe: "The brown solid dissolves to a colourless solution.", why: "Two ammonia molecules attach to each silver ion; the new ion is soluble.", realLife: "This colourless solution is Tollens' reagent, which silvers glass. It must be made fresh and never stored." }),
  rx("AgCl(s) + 2 NH3(aq) -> Ag(NH3)2+(aq) + Cl-(aq)", { kind: "complexation", K: 2.8e-3, observe: "Some or all of the white solid dissolves.", why: "Ammonia pulls silver ions out of silver chloride as the soluble diammine ion.", realLife: "How silver chloride is told from silver iodide, which does not dissolve." }),
  rx("Ag+(aq) + 2 S2O3^2-(aq) -> Ag(S2O3)2^3-(aq)", { kind: "complexation", observe: "No lasting solid: the solution stays clear.", why: "Two thiosulfate ions wrap up each silver ion very firmly (formation constant about 3e13).", realLife: "With silver in excess a white solid forms and blackens to silver sulfide; the bench does not model that.", confidence: "likely" }),
  rx("AgCl(s) + 2 S2O3^2-(aq) -> Ag(S2O3)2^3-(aq) + Cl-(aq)", { kind: "complexation", observe: "The white solid dissolves.", why: "Thiosulfate holds silver more firmly than chloride does.", realLife: "Photographic fixer: it washes unexposed silver salts out of film." }),
  // Iron(III) with citrate (corrected 29 Dec 2026: the first book recorded these pairs as no reaction).
  // One record for each form of citric acid, written so that none makes a hydrogen ion beside a citrate
  // that would take it straight back: the hydrogen ions freed go to the citrate left over. Only the
  // un-ionised acid is a real balance. Constants follow from log K = 11.5 for Fe3+ + citrate3- (Martell
  // and Smith's critical value as the agent remembers it; not fetched) and the three pKa values.
  rx("Fe3+(aq) + C6H5O7^3-(aq) -> FeC6H5O7(aq)", { kind: "complexation", dH: null, rate: "instant", confidence: "likely", observe: "The solution turns orange-brown.", why: "A citrate ion wraps around the iron(III) ion and holds it by three of its oxygen atoms. The new particle absorbs more blue light than the bare ion.", realLife: "Iron(III) citrate is how iron is given in some medicines and plant feeds: the citrate keeps it dissolved.", sources: [wiki("Iron(III)_citrate")] }),
  rx("Fe3+(aq) + 2 C6H6O7^2-(aq) -> FeC6H5O7(aq) + C6H7O7-(aq)", { kind: "complexation", dH: null, rate: "instant", confidence: "likely", observe: "The solution turns orange-brown.", why: "Iron(III) pulls a citrate ion around itself, pushing off the last hydrogen ion, which a second citrate picks up.", sources: [wiki("Iron(III)_citrate")] }),
  rx("Fe3+(aq) + 3 C6H7O7-(aq) -> FeC6H5O7(aq) + 2 C6H8O7(aq)", { kind: "complexation", dH: null, rate: "instant", confidence: "likely", observe: "The solution turns orange-brown.", why: "Iron(III) pulls a citrate ion around itself, pushing off two hydrogen ions, which two other citrate ions pick up.", sources: [wiki("Iron(III)_citrate")] }),
  rx("Fe3+(aq) + C6H8O7(aq) -> FeC6H5O7(aq) + 3 H+(aq)", { kind: "complexation", K: 1.6e-3, dH: null, rate: "instant", confidence: "likely", observe: "The yellow solution deepens towards orange.", why: "Some of the iron(III) takes a citrate from citric acid, freeing hydrogen ions; the acid they make holds the rest back, so it stops part way.", sources: [wiki("Iron(III)_citrate")] }),
  rx("I2(aq) + I-(aq) -> I3^-(aq)", { kind: "complexation", K: 700, rate: "instant", observe: "The solution is brown.", why: "Iodine joins an iodide ion to make the brown, soluble triiodide ion.", sources: ["https://www.osti.gov/biblio/7032033", SRC.nbs] }),
];

// Metals with ions, generated from the electrode potentials (SRC.potentials).
// A metal reduces a cation when the cation's couple has the higher E°.

interface Couple {
  ion: string;
  metal: string | null;
  E: number;
  electrons: number;
  name: string;
}

const COUPLES: Couple[] = [
  { ion: "Ag+(aq)", metal: "Ag(s)", E: 0.8, electrons: 1, name: "silver" },
  { ion: "Cu2+(aq)", metal: "Cu(s)", E: 0.34, electrons: 2, name: "copper" },
  { ion: "H+(aq)", metal: "H2(g)", E: 0, electrons: 1, name: "hydrogen" },
  { ion: "Pb2+(aq)", metal: "Pb(s)", E: -0.13, electrons: 2, name: "lead" },
  { ion: "Fe2+(aq)", metal: "Fe(s)", E: -0.44, electrons: 2, name: "iron" },
  { ion: "Zn2+(aq)", metal: "Zn(s)", E: -0.76, electrons: 2, name: "zinc" },
  { ion: "Mn2+(aq)", metal: null, E: -1.18, electrons: 2, name: "manganese" },
  { ion: "Mg2+(aq)", metal: "Mg(s)", E: -2.37, electrons: 2, name: "magnesium" },
  { ion: "Na+(aq)", metal: null, E: -2.71, electrons: 1, name: "sodium" },
  { ion: "Ca2+(aq)", metal: null, E: -2.87, electrons: 2, name: "calcium" },
  { ion: "Ba2+(aq)", metal: null, E: -2.91, electrons: 2, name: "barium" },
  { ion: "K+(aq)", metal: null, E: -2.93, electrons: 1, name: "potassium" },
];

/** The metals a learner can put in a vessel. */
const SHELF_METALS = ["Mg(s)", "Zn(s)", "Fe(s)", "Cu(s)"];

const DEPOSIT: Record<string, string> = {
  "Ag(s)": "Grey, glittering crystals of silver grow on the metal",
  "Cu(s)": "A red-brown coating of copper grows on the metal and the blue colour fades",
  "Pb(s)": "Grey, spongy crystals of lead grow on the metal",
  "Fe(s)": "A dark grey deposit of iron forms on the metal",
  "Zn(s)": "A grey deposit of zinc forms on the metal",
  "H2(g)": "Bubbles of a colourless gas; the metal dissolves and the solution warms",
};

function coefficient(n: number, id: string): string {
  return n === 1 ? id : `${String(n)} ${id}`;
}

function displacement(metal: Couple, ion: Couple, product: string): Reaction {
  // metal -> its ion + e(metal); ion + e(ion) -> product. Hydrogen needs two ions per H2.
  const perGas = product === "H2(g)" ? 2 : 1;
  const metals = ion.electrons * perGas === metal.electrons ? 1 : ion.electrons * perGas;
  const ions = (metals * metal.electrons) / ion.electrons;
  const equation = `${coefficient(metals, metal.metal ?? "")} + ${coefficient(ions, ion.ion)} -> ${coefficient(metals, metal.ion)} + ${coefficient(ions / perGas, product)}`;
  const gap = ion.E - metal.E;
  const acid = product === "H2(g)";
  return rx(equation, {
    kind: "redox",
    rate: gap > 1.2 ? "fast" : "slow",
    observe: `${DEPOSIT[product] ?? "A deposit forms"}.`,
    why: acid
      ? `${capital(metal.name)} is above hydrogen in the reactivity series (E° ${volts(metal.E)}), so its atoms give electrons to hydrogen ions and go into solution.`
      : `${capital(metal.name)} is more reactive than ${ion.name} (E° ${volts(metal.E)} against ${volts(ion.E)}), so its atoms give their electrons to the ${ion.name} ions and take their place in solution.`,
    realLife: product === "Ag(s)" && metal.metal === "Cu(s)" ? "Left for an hour this grows a 'silver tree' on a copper wire while the solution turns blue." : "",
  });
}

function capital(word: string): string {
  return word.slice(0, 1).toUpperCase() + word.slice(1);
}

function volts(E: number): string {
  return `${E > 0 ? "+" : ""}${E.toFixed(2)} V`;
}

function displacements(): Reaction[] {
  const out: Reaction[] = [];
  for (const ion of COUPLES) {
    for (const id of SHELF_METALS) {
      const metal = COUPLES.find((c) => c.metal === id);
      if (!metal || metal === ion || ion.metal === null || ion.E <= metal.E + 0.05) continue;
      out.push(displacement(metal, ion, ion.metal));
    }
  }
  return out;
}

const WEAK_ACID_METALS: readonly (readonly [string, string, string, string, Confidence])[] = [
  ["Mg(s)", "Mg2+(aq)", "CH3COOH(aq)", "CH3COO-(aq)", "textbook"],
  ["Zn(s)", "Zn2+(aq)", "CH3COOH(aq)", "CH3COO-(aq)", "textbook"],
  ["Fe(s)", "Fe2+(aq)", "CH3COOH(aq)", "CH3COO-(aq)", "likely"],
  ["Mg(s)", "Mg2+(aq)", "C6H8O7(aq)", "C6H7O7-(aq)", "textbook"],
  ["Zn(s)", "Zn2+(aq)", "C6H8O7(aq)", "C6H7O7-(aq)", "likely"],
  ["Fe(s)", "Fe2+(aq)", "C6H8O7(aq)", "C6H7O7-(aq)", "likely"],
  ["Mg(s)", "Mg2+(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)", "likely"],
  ["Zn(s)", "Zn2+(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)", "likely"],
  ["Fe(s)", "Fe2+(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)", "likely"],
];

const REDOX: Reaction[] = [
  // Permanganate in acid, the strongest oxidiser on the shelf, first.
  rx("MnO4-(aq) + 5 Fe2+(aq) + 8 H+(aq) -> Mn2+(aq) + 5 Fe3+(aq) + 4 H2O(l)", { kind: "redox", rate: "instant", observe: "The purple colour vanishes as it goes in; the solution turns pale yellow.", why: "In acid, each permanganate ion takes five electrons, one from each of five iron(II) ions, and becomes almost colourless manganese(II).", realLife: "A classic titration: the first permanent pink marks the end point, so no indicator is needed." }),
  rx("2 MnO4-(aq) + 5 H2O2(aq) + 6 H+(aq) -> 2 Mn2+(aq) + 5 O2(g) + 8 H2O(l)", { kind: "redox", rate: "instant", observe: "The purple colour vanishes and the mixture fizzes.", why: "In acid, permanganate oxidises hydrogen peroxide to oxygen gas and is reduced to manganese(II)." }),
  rx("2 MnO4-(aq) + 10 I-(aq) + 16 H+(aq) -> 2 Mn2+(aq) + 5 I2(aq) + 8 H2O(l)", { kind: "redox", rate: "instant", observe: "The purple vanishes and the solution turns brown.", why: "In acid, permanganate takes electrons from iodide ions, leaving brown iodine." }),
  rx("8 MnO4-(aq) + 5 S2O3^2-(aq) + 14 H+(aq) -> 8 Mn2+(aq) + 10 SO4^2-(aq) + 7 H2O(l)", { kind: "redox", observe: "The purple colour vanishes.", why: "In acid, permanganate oxidises thiosulfate all the way to sulfate.", confidence: "likely" }),
  // Permanganate without acid goes only as far as brown manganese(IV) oxide.
  rx("MnO4-(aq) + 3 Fe2+(aq) + 7 H2O(l) -> MnO2(s) + 3 Fe(OH)3(s) + 5 H+(aq)", { kind: "redox", observe: "The purple goes and a brown solid forms.", why: "Without added acid, permanganate is reduced only to manganese(IV) oxide, and the iron(III) made comes out as its hydroxide.", confidence: "likely" }),
  rx("2 MnO4-(aq) + 3 H2O2(aq) -> 2 MnO2(s) + 3 O2(g) + 2 OH-(aq) + 2 H2O(l)", { kind: "redox", observe: "Fizzing, and the purple turns to a brown solid.", why: "Without acid, permanganate is reduced to brown manganese(IV) oxide, which then goes on to catalyse the peroxide's own decomposition.", confidence: "likely" }),
  rx("2 MnO4-(aq) + 6 I-(aq) + 4 H2O(l) -> 2 MnO2(s) + 3 I2(aq) + 8 OH-(aq)", { kind: "redox", observe: "The purple goes; a brown solid and a brown solution form.", why: "Without acid, permanganate oxidises iodide to iodine and is reduced to manganese(IV) oxide.", confidence: "likely" }),
  rx("8 MnO4-(aq) + 3 S2O3^2-(aq) + H2O(l) -> 8 MnO2(s) + 6 SO4^2-(aq) + 2 OH-(aq)", { kind: "redox", observe: "The purple goes and a brown solid forms.", why: "Without acid, permanganate oxidises thiosulfate to sulfate and is reduced to manganese(IV) oxide.", confidence: "likely" }),
  rx("2 MnO4-(aq) + 3 Mn2+(aq) + 2 H2O(l) -> 5 MnO2(s) + 4 H+(aq)", { kind: "redox", rate: "slow", observe: "A brown solid slowly forms.", why: "Leftover permanganate and manganese(II) meet in the middle as manganese(IV) oxide.", confidence: "likely" }),
  rx("2 MnO4-(aq) + 3 Mg(s) + 4 H2O(l) -> 2 MnO2(s) + 3 Mg(OH)2(s) + 2 OH-(aq)", { kind: "redox", rate: "slow", observe: "The purple slowly fades and brown solid collects on the metal.", why: "Magnesium gives electrons to permanganate, which is reduced to manganese(IV) oxide.", confidence: "likely" }),
  rx("2 MnO4-(aq) + 3 Zn(s) + 4 H2O(l) -> 2 MnO2(s) + 3 Zn(OH)2(s) + 2 OH-(aq)", { kind: "redox", rate: "slow", observe: "The purple slowly fades and brown solid collects on the metal.", why: "Zinc gives electrons to permanganate, which is reduced to manganese(IV) oxide.", confidence: "likely" }),
  rx("MnO4-(aq) + Fe(s) + 2 H2O(l) -> MnO2(s) + Fe(OH)3(s) + OH-(aq)", { kind: "redox", rate: "slow", observe: "The purple slowly fades and brown solid collects on the metal.", why: "Iron gives electrons to permanganate, which is reduced to manganese(IV) oxide.", confidence: "likely" }),
  // Hydrogen peroxide as an oxidiser.
  rx("2 Fe2+(aq) + H2O2(aq) + 2 H+(aq) -> 2 Fe3+(aq) + 2 H2O(l)", { kind: "redox", observe: "The pale green solution turns yellow.", why: "Hydrogen peroxide takes an electron from each of two iron(II) ions, making iron(III)." }),
  rx("2 Fe2+(aq) + H2O2(aq) + 4 H2O(l) -> 2 Fe(OH)3(s) + 4 H+(aq)", { kind: "redox", observe: "The solution turns yellow-brown and cloudy.", why: "Hydrogen peroxide oxidises iron(II) to iron(III), and without acid some of that comes out as its hydroxide.", confidence: "likely" }),
  rx("H2O2(aq) + 2 I-(aq) + 2 H+(aq) -> I2(aq) + 2 H2O(l)", { kind: "redox", rate: "slow", observe: "The solution slowly turns yellow, then brown.", why: "In acid, hydrogen peroxide oxidises iodide ions to iodine.", realLife: "The reaction behind the iodine clock." }),
  rx("H2O2(aq) + 2 S2O3^2-(aq) -> S4O6^2-(aq) + 2 OH-(aq)", { kind: "redox", rate: "slow", observe: "No visible change; the solution warms.", why: "Hydrogen peroxide oxidises thiosulfate to tetrathionate.", confidence: "likely" }),
  // Silver, iron(III), iodine and copper(II) as oxidisers.
  rx("Ag+(aq) + Fe2+(aq) -> Ag(s) + Fe3+(aq)", { kind: "redox", K: 3, rate: "slow", observe: "A grey haze of silver slowly forms and the solution yellows a little.", why: "Silver ions can take an electron from iron(II), but only just (E° +0.80 V against +0.77 V), so the reaction stops well short of finishing.", confidence: "likely" }),
  rx("2 Fe3+(aq) + 2 I-(aq) -> 2 Fe2+(aq) + I2(aq)", { kind: "redox", observe: "The yellow solution turns brown.", why: "Iron(III) takes electrons from iodide ions, leaving brown iodine." }),
  rx("2 Fe3+(aq) + 2 S2O3^2-(aq) -> 2 Fe2+(aq) + S4O6^2-(aq)", { kind: "redox", observe: "A flash of dark violet, then the solution goes nearly colourless.", why: "Thiosulfate first clings to iron(III) (the violet), then gives it an electron.", confidence: "likely" }),
  rx("2 Fe3+(aq) + Fe(s) -> 3 Fe2+(aq)", { kind: "redox", rate: "slow", observe: "The yellow solution slowly turns pale green.", why: "Iron metal and iron(III) meet in the middle as iron(II)." }),
  rx("2 Fe3+(aq) + Cu(s) -> 2 Fe2+(aq) + Cu2+(aq)", { kind: "redox", rate: "slow", observe: "The copper slowly dissolves and the solution turns greenish.", why: "Iron(III) is a strong enough oxidiser (E° +0.77 V) to take electrons from copper (+0.34 V).", realLife: "How copper is etched away to make printed circuit boards." }),
  rx("2 Fe3+(aq) + Zn(s) -> 2 Fe2+(aq) + Zn2+(aq)", { kind: "redox", observe: "The yellow colour fades as the zinc dissolves.", why: "Zinc gives electrons to iron(III), reducing it to iron(II)." }),
  rx("2 Fe3+(aq) + Mg(s) -> 2 Fe2+(aq) + Mg2+(aq)", { kind: "redox", observe: "The yellow colour fades as the magnesium dissolves.", why: "Magnesium gives electrons to iron(III), reducing it to iron(II)." }),
  rx("2 Cu2+(aq) + 4 I-(aq) -> 2 CuI(s) + I2(aq)", { kind: "redox", rate: "instant", observe: "The blue goes; an off-white solid forms in a brown solution.", why: "Copper(II) takes an electron from iodide and is held as insoluble copper(I) iodide; the iodide that lost electrons becomes brown iodine.", realLife: "Used to measure copper: the iodine is then titrated with thiosulfate." }),
  rx("2 Cu2+(aq) + 6 S2O3^2-(aq) -> 2 Cu(S2O3)2^3-(aq) + S4O6^2-(aq)", { kind: "redox", dH: null, observe: "The blue colour fades to nearly colourless.", why: "Thiosulfate reduces copper(II) to copper(I) and holds it as a colourless complex.", confidence: "likely", sources: [wiki("Sodium_thiosulfate")] }),
  // Iodine in alkali (corrected 29 Dec 2026: the first book recorded triiodide with hydroxide as no
  // reaction, by its rule that two negative ions do nothing). Iodine with hydroxide gives hypoiodite, which
  // "disproportionate[s] immediately to give iodide and iodate" (Wikipedia, Iodine, fetched 29 Dec 2026:
  // K = 30 for the first step and 1e20 for the second); the bench writes the two steps as one.
  rx("3 I3^-(aq) + 6 OH-(aq) -> 8 I-(aq) + IO3-(aq) + 3 H2O(l)", { kind: "redox", observe: "The brown colour fades to colourless.", why: "In alkali, iodine turns on itself: some of its atoms take electrons and become iodide, the others give them up and become iodate. Both are colourless.", realLife: "Why an iodine stain washes out with washing soda or dilute alkali.", sources: [wiki("Iodine")] }),
  rx("3 I2(aq) + 6 OH-(aq) -> 5 I-(aq) + IO3-(aq) + 3 H2O(l)", { kind: "redox", observe: "The brown colour fades to colourless.", why: "In alkali, iodine turns on itself: some of its atoms take electrons and become iodide, the others give them up and become iodate. Both are colourless.", sources: [wiki("Iodine")] }),
  rx("IO3-(aq) + 5 I-(aq) + 6 H+(aq) -> 3 I2(aq) + 3 H2O(l)", { kind: "redox", rate: "instant", observe: "The colourless solution turns brown.", why: "In acid the change runs the other way: iodate takes electrons from iodide and both end up as iodine.", realLife: "How iodate in iodised salt is measured.", sources: [wiki("Iodate")] }),
  rx("I3^-(aq) + 2 S2O3^2-(aq) -> 3 I-(aq) + S4O6^2-(aq)", { kind: "redox", rate: "instant", observe: "The brown colour vanishes.", why: "Thiosulfate gives electrons back to iodine, turning it into colourless iodide.", realLife: "The standard way to measure iodine." }),
  rx("I2(aq) + 2 S2O3^2-(aq) -> 2 I-(aq) + S4O6^2-(aq)", { kind: "redox", rate: "instant", observe: "The brown colour vanishes.", why: "Thiosulfate gives electrons back to iodine, turning it into colourless iodide.", realLife: "The standard way to measure iodine." }),
  ...displacements(),
  ...WEAK_ACID_METALS.map(([metal, ion, acid, base, confidence]) =>
    rx(`${metal} + 2 ${acid} -> ${ion} + 2 ${base} + H2(g)`, { kind: "redox", rate: "slow", confidence, observe: "Slow bubbles of a colourless gas on the metal.", why: "A weak acid still supplies hydrogen ions, only fewer at a time, so the metal dissolves more slowly than in a strong acid." }),
  ),
  rx("Mg(s) + 2 NH4+(aq) -> Mg2+(aq) + 2 NH3(aq) + H2(g)", { kind: "redox", rate: "slow", observe: "Slow bubbles on the magnesium.", why: "The ammonium ion is a very weak acid, but magnesium is reactive enough to take its hydrogen ions.", confidence: "likely" }),
  // Thiosulfate with acids: the 'disappearing cross'.
  rx("S2O3^2-(aq) + 2 H+(aq) -> S(s) + SO2(aq) + H2O(l)", { kind: "redox", rate: "slow", observe: "The clear solution slowly turns cloudy pale yellow.", why: "In acid, thiosulfate falls apart into sulfur, which hangs in the liquid as fine particles, and sulfur dioxide.", realLife: "The 'disappearing cross' experiment for reaction rates: time how long until a mark under the beaker can no longer be seen.", confidence: "likely" }),
  rx("S2O3^2-(aq) + 2 CH3COOH(aq) -> S(s) + SO2(aq) + H2O(l) + 2 CH3COO-(aq)", { kind: "redox", rate: "slow", observe: "The solution very slowly turns cloudy.", why: "A weak acid breaks thiosulfate down too, but slowly.", confidence: "likely" }),
  rx("S2O3^2-(aq) + 2 C6H8O7(aq) -> S(s) + SO2(aq) + H2O(l) + 2 C6H7O7-(aq)", { kind: "redox", rate: "slow", observe: "The solution slowly turns cloudy.", why: "Citric acid is acidic enough to break thiosulfate down into sulfur and sulfur dioxide.", confidence: "likely" }),
];

const DECOMPOSITION: Reaction[] = [
  rx("2 H2O2(aq) -> 2 H2O(l) + O2(g)", { kind: "decomposition", catalyst: "MnO2(s)", observe: "Vigorous fizzing; the black powder is still there at the end. The liquid warms.", why: "Hydrogen peroxide breaks down into water and oxygen. On its own this takes weeks; the surface of manganese(IV) oxide speeds it up enormously without being used up: a catalyst.", realLife: "A glowing splint relights in the gas." }),
  rx("2 H2O2(aq) -> 2 H2O(l) + O2(g)", { kind: "decomposition", catalyst: "I-(aq)", observe: "Steady fizzing and warming.", why: "Iodide ions catalyse the breakdown of hydrogen peroxide: they are oxidised and then reduced again, over and over.", realLife: "With washing-up liquid added this is the 'elephant's toothpaste' demonstration." }),
  rx("2 H2O2(aq) -> 2 H2O(l) + O2(g)", { kind: "decomposition", catalyst: "Fe3+(aq)", rate: "slow", observe: "Slow fizzing; the solution darkens while it runs.", why: "Iron(III) ions catalyse the breakdown of hydrogen peroxide." }),
  rx("2 NaHCO3(s) -> Na2CO3(s) + H2O(g) + CO2(g)", { kind: "decomposition", rate: "needs-heat", minTemperature: 100, observe: "The dry powder gives off steam and gas; a white powder remains.", why: "Heat breaks hydrogencarbonate down into carbonate, water and carbon dioxide.", realLife: "This gas is what makes cakes rise." }),
  rx("2 HCO3-(aq) -> CO3^2-(aq) + CO2(g) + H2O(l)", { kind: "decomposition", rate: "needs-heat", minTemperature: 80, observe: "Small bubbles as the solution gets hot.", why: "Hot hydrogencarbonate ions break down to carbonate, water and carbon dioxide.", confidence: "likely" }),
  rx("CuSO4·5H2O(s) -> CuSO4(s) + 5 H2O(g)", { kind: "decomposition", rate: "needs-heat", minTemperature: 110, observe: "The blue crystals turn to a white powder and give off steam.", why: "Heat drives off the water held in the crystal; without it copper sulfate is white.", realLife: "Add water to the white powder and the blue comes back, with heat: a reversible reaction." }),
  rx("Cu(OH)2(s) -> CuO(s) + H2O(l)", { kind: "decomposition", rate: "needs-heat", minTemperature: 80, observe: "The pale blue solid turns black.", why: "Warm copper(II) hydroxide loses water and becomes black copper(II) oxide." }),
];

const REACTIONS: Reaction[] = [
  ...DISSOLVING,
  ...ACID_BASE,
  ...carbonDioxideFromAcids(),
  ...SOLIDS_WITH_ACID,
  ...PRECIPITATION,
  ...COMPLEXATION,
  ...REDOX,
  ...DECOMPOSITION,
];

// ---------------------------------------------------------------------------
// No-reaction records

/**
 * THE SOLUBILITY TABLE the spectator rule works from: cation by anion.
 * "S" soluble at bench concentrations (the rule writes a no-reaction record);
 * "I" insoluble and "s" slightly soluble (a precipitation record must exist);
 * "R" they react some other way (a record must exist); "?" not decided here
 * (left for the agent). Sources: the Wikipedia solubility chart (SRC.chart)
 * for the chloride, nitrate, sulfate, carbonate, hydroxide, iodide,
 * thiocyanate and ethanoate columns (read on 29 December 2026); the Ksp table
 * (SRC.ksp) and the solubility table (SRC.solubility) for the borderline
 * salts and for the hydrogencarbonate, thiosulfate and permanganate columns,
 * which the chart does not have. Where this table differs from the chart it
 * is on purpose: lead iodide and lead hydroxide are "I" here (the chart says
 * slightly soluble; their Ksp is 1e-8 and 1e-20), silver ethanoate is "S"
 * (slightly soluble, but 1 g per 100 mL is more than the bench can reach),
 * iron(III) thiocyanate is "R" (the red complex), and the carbonates of
 * magnesium, zinc and manganese and manganese hydroxide are "?" because the
 * book has no record for those solids yet. Columns follow ANIONS.
 */
export const ANIONS = ["Cl-(aq)", "NO3-(aq)", "SO4^2-(aq)", "CO3^2-(aq)", "HCO3-(aq)", "OH-(aq)", "I-(aq)", "SCN-(aq)", "S2O3^2-(aq)", "CH3COO-(aq)", "MnO4-(aq)"] as const;

/** See {@link ANIONS}. One row per cation, one letter per anion. */
export const SOLUBILITY: Readonly<Record<string, string>> = {
  //            Cl NO3 SO4 CO3 HCO3 OH  I  SCN S2O3 Ac MnO4
  "Na+(aq)": "  S   S   S   S   S   S   S   S   S   S   S",
  "K+(aq)": "   S   S   S   S   S   S   S   S   S   S   S",
  "NH4+(aq)": " S   S   S   R   S   R   S   S   S   S   S",
  "Ag+(aq)": "  I   S   s   I   R   I   I   I   R   S   S",
  "Pb2+(aq)": " s   S   I   I   R   I   I   s   I   S   S",
  "Ba2+(aq)": " S   S   I   I   R   S   S   S   s   S   S",
  "Ca2+(aq)": " S   S   s   I   R   s   S   S   S   S   S",
  "Cu2+(aq)": " S   S   S   I   R   I   R   I   R   S   S",
  "Fe2+(aq)": " S   S   S   I   R   I   S   S   S   S   R",
  "Fe3+(aq)": " S   S   S   R   R   I   R   R   R   ?   S",
  "Mg2+(aq)": " S   S   S   ?   S   I   S   S   S   S   S",
  "Zn2+(aq)": " S   S   S   ?   ?   I   S   S   S   S   S",
  "Mn2+(aq)": " S   S   S   ?   ?   ?   S   S   S   S   R",
};

/** What the insoluble solids are made of, for the exchange rule below: [solid, cation, anion]. */
const SOLID_IONS: readonly (readonly [string, string, string])[] = [
  ["AgCl(s)", "Ag+(aq)", "Cl-(aq)"], ["AgI(s)", "Ag+(aq)", "I-(aq)"], ["AgSCN(s)", "Ag+(aq)", "SCN-(aq)"],
  ["Ag2CO3(s)", "Ag+(aq)", "CO3^2-(aq)"], ["Ag2O(s)", "Ag+(aq)", "OH-(aq)"], ["Ag2SO4(s)", "Ag+(aq)", "SO4^2-(aq)"],
  ["PbCl2(s)", "Pb2+(aq)", "Cl-(aq)"], ["PbI2(s)", "Pb2+(aq)", "I-(aq)"], ["PbSO4(s)", "Pb2+(aq)", "SO4^2-(aq)"],
  ["PbCO3(s)", "Pb2+(aq)", "CO3^2-(aq)"], ["Pb(OH)2(s)", "Pb2+(aq)", "OH-(aq)"], ["Pb(SCN)2(s)", "Pb2+(aq)", "SCN-(aq)"],
  ["PbS2O3(s)", "Pb2+(aq)", "S2O3^2-(aq)"], ["BaSO4(s)", "Ba2+(aq)", "SO4^2-(aq)"], ["BaCO3(s)", "Ba2+(aq)", "CO3^2-(aq)"],
  ["BaS2O3(s)", "Ba2+(aq)", "S2O3^2-(aq)"], ["CaCO3(s)", "Ca2+(aq)", "CO3^2-(aq)"], ["Ca(OH)2(s)", "Ca2+(aq)", "OH-(aq)"],
  ["CaSO4·2H2O(s)", "Ca2+(aq)", "SO4^2-(aq)"], ["Cu(OH)2(s)", "Cu2+(aq)", "OH-(aq)"], ["Cu(SCN)2(s)", "Cu2+(aq)", "SCN-(aq)"],
  ["Fe(OH)2(s)", "Fe2+(aq)", "OH-(aq)"], ["Fe(OH)3(s)", "Fe3+(aq)", "OH-(aq)"], ["FeCO3(s)", "Fe2+(aq)", "CO3^2-(aq)"],
  ["Mg(OH)2(s)", "Mg2+(aq)", "OH-(aq)"], ["Zn(OH)2(s)", "Zn2+(aq)", "OH-(aq)"],
];

function tableEntry(cation: string, anion: string): string {
  const row = SOLUBILITY[cation]?.trim().split(/\s+/) ?? [];
  let column = -1;
  for (const [i, a] of ANIONS.entries()) if (a === anion) column = i;
  return row[column] ?? "?";
}

function nameOf(id: string): string {
  return BY_ID.get(id)?.name ?? id;
}

interface NoneMaker {
  seen: Set<string>;
  out: NoReaction[];
}

function no(m: NoneMaker, a: string, b: string, why: string, confidence: Confidence = "textbook", source: string = SRC.chart): void {
  const key = pairKey(a, b);
  if (a === b || m.seen.has(key) || !BY_ID.has(a) || !BY_ID.has(b)) return;
  m.seen.add(key);
  m.out.push({ id: noneId(a, b), kind: "none", pair: [a, b], why, confidence, sources: [source] });
}

function noAll(m: NoneMaker, a: string, others: readonly string[], why: string, confidence: Confidence = "textbook", source: string = SRC.chart): void {
  for (const b of others) no(m, a, b, why, confidence, source);
}

const ids = (list: readonly Species[]): string[] => list.map((s) => s.id);
const CATIONS = ids(IONS.filter((s) => s.charge > 0));
const ANION_IDS = ids(IONS.filter((s) => s.charge < 0));
const NEUTRALS = ids(MOLECULES.filter((s) => s.id !== WATER));
const ALL_SOLIDS = ids([...METALS, ...SOLIDS]);
const EVERYTHING = [...CATIONS, ...ANION_IDS, ...NEUTRALS, ...ALL_SOLIDS];

/** Oxidising ions and the E° (V) of the couple they belong to; reducing ions likewise. From SRC.potentials. */
const OXIDISERS: Readonly<Record<string, number>> = { "MnO4-(aq)": 1.51, "IO3-(aq)": 1.2, "Ag+(aq)": 0.8, "Fe3+(aq)": 0.77, "I3^-(aq)": 0.54, "Cu2+(aq)": 0.34 };
const REDUCERS: Readonly<Record<string, number>> = { "I-(aq)": 0.54, "Fe2+(aq)": 0.77, "S2O3^2-(aq)": 0.08, "SCN-(aq)": 0.77, "Cl-(aq)": 1.36, "Mn2+(aq)": 1.23, "S4O6^2-(aq)": 0.5 };

function couldOxidise(a: string, b: string): boolean {
  const ox = OXIDISERS[a];
  const red = REDUCERS[b];
  return ox !== undefined && red !== undefined && ox > red;
}

/** Explicit judgments, one pair or one family at a time. These come first, so a rule never overrides them. */
function explicit(m: NoneMaker): void {
  const acids = ["H+(aq)", "CH3COOH(aq)", "C6H8O7(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)", "NH4+(aq)"];
  const citrates = ["C6H8O7(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)", "C6H5O7^3-(aq)"];
  const shelfMetals = ["Mg(s)", "Zn(s)", "Fe(s)", "Cu(s)"];

  // Permanganate where the rules would be wrong or unsafe to guess.
  no(m, "MnO4-(aq)", "SCN-(aq)", "In neutral solution permanganate and thiocyanate react only slowly. The bench does not model the acidified mixture, and it should not be made: it can release toxic hydrogen cyanide.", "likely", wiki("Thiocyanate"));
  no(m, "MnO4-(aq)", "Cl-(aq)", "At these dilutions permanganate does not oxidise chloride. With concentrated hydrochloric acid it would, releasing toxic chlorine, which is why permanganate titrations are acidified with sulfuric acid.", "textbook", SRC.potentials);
  noAll(m, "MnO4-(aq)", ["CH3COOH(aq)", "CH3COO-(aq)", "NH3(aq)", "NH4+(aq)"], "Permanganate does not oxidise this at room temperature in dilute solution.", "likely", wiki("Potassium_permanganate"));
  noAll(m, "MnO4-(aq)", [...citrates, "C12H22O11(aq)", "C12H22O11(s)", "C6H8O7(s)"], "Cold and without added alkali, permanganate attacks this only very slowly; the bench treats it as no reaction. Warm or alkaline, the purple would fade.", "unsure", wiki("Potassium_permanganate"));
  noAll(m, "MnO4-(aq)", ["Cu(s)", "MnO2(s)", "CaCO3(s)", "NaHCO3(s)", "NaCl(s)", "CuSO4·5H2O(s)", "NH4NO3(s)", "CaCl2(s)"], "Nothing here for permanganate to oxidise at a rate you would see.", "likely", wiki("Potassium_permanganate"));

  // Hydrogen peroxide.
  noAll(m, "H2O2(aq)", ["H+(aq)", "Cl-(aq)", "SO4^2-(aq)", "NH3(aq)", "NH4+(aq)", "CH3COOH(aq)", "CH3COO-(aq)", "CO3^2-(aq)", "HCO3-(aq)", "Ca2+(aq)", "Ba2+(aq)", "Mg2+(aq)", "Zn2+(aq)", ...citrates, "C12H22O11(aq)"], "Dilute hydrogen peroxide does not react with this at room temperature.", "likely", wiki("Hydrogen_peroxide"));
  noAll(m, "H2O2(aq)", ["OH-(aq)", "Ag+(aq)", "Pb2+(aq)", "Cu2+(aq)", "Mn2+(aq)", "Cu(s)", "Zn(s)", "Mg(s)", "Fe(s)"], "No reaction you would see quickly, though this slowly speeds up the peroxide's own breakdown into water and oxygen.", "likely", wiki("Hydrogen_peroxide"));
  noAll(m, "H2O2(aq)", ["SCN-(aq)", "I2(aq)", "I3^-(aq)", "S4O6^2-(aq)", "Fe(OH)3(s)", "S(s)", "SO2(aq)"], "The bench has no reaction for these two. Thiocyanate and sulfur dioxide are in fact slowly oxidised by peroxide.", "unsure", wiki("Hydrogen_peroxide"));
  noAll(m, "H2O2(aq)", ["CaCO3(s)", "NaHCO3(s)", "NaCl(s)", "CuSO4·5H2O(s)", "NH4NO3(s)", "CaCl2(s)", "C6H8O7(s)", "C12H22O11(s)"], "Dilute hydrogen peroxide does not react with this solid.", "likely", wiki("Hydrogen_peroxide"));

  // Strong-acid anions do not take the proton back.
  noAll(m, "H+(aq)", ["Cl-(aq)", "NO3-(aq)", "I-(aq)", "SCN-(aq)", "MnO4-(aq)", "SO4^2-(aq)", "S4O6^2-(aq)", "I3^-(aq)"], "This is the anion of a strong acid, so it does not hold on to hydrogen ions in water.", "textbook", SRC.pKa);
  noAll(m, "H+(aq)", ["I2(aq)", "SO2(aq)", "H2O2(aq)", "C12H22O11(aq)", "CH3COOH(aq)", "C6H8O7(aq)", "MnO2(s)", "S(s)", "Cu(s)", "Ag(s)", "AgCl(s)", "AgI(s)", "AgSCN(s)", "BaSO4(s)", "PbSO4(s)", "PbI2(s)", "PbCl2(s)", "CuI(s)", "CaSO4·2H2O(s)", "Ag2SO4(s)"], "Dilute acid does not attack this: it is not a base, and it is not a metal above hydrogen.", "textbook", SRC.potentials);

  // Weak acids that are too weak, or have nothing to act on.
  no(m, "NH4+(aq)", "HCO3-(aq)", "Ammonium is too weak an acid (pKa 9.25) to drive carbon dioxide out of hydrogencarbonate at room temperature.", "textbook", SRC.pKa);
  noAll(m, "NH4+(aq)", ["Zn(s)", "Fe(s)", "Cu(s)", "CaCO3(s)", "MnO2(s)", "S2O3^2-(aq)", "CH3COOH(aq)", ...citrates, "NH3(aq)", "C12H22O11(aq)"], "Ammonium is too weak an acid (pKa 9.25) to react with this.", "likely", SRC.pKa);
  noAll(m, "Cu(s)", [...acids, "HCO3-(aq)", "CO3^2-(aq)", "OH-(aq)", "C6H5O7^3-(aq)", "CH3COO-(aq)"], "Copper is below hydrogen in the reactivity series (E° +0.34 V): acids without an oxidiser do not dissolve it, and bases do nothing to it.", "textbook", SRC.potentials);
  no(m, "Cu(s)", "NH3(aq)", "No quick reaction. Over hours, with air, ammonia slowly dissolves copper to a blue solution.", "likely", wiki("Copper"));
  noAll(m, "C6H6O7^2-(aq)", ["Mg(s)", "Zn(s)", "Fe(s)", "CaCO3(s)"], "Citric acid's third hydrogen (pKa 6.4) is too weakly acidic to react at a rate you would see.", "likely", SRC.pKa);
  noAll(m, "HCO3-(aq)", shelfMetals, "Hydrogencarbonate solution is slightly alkaline; the metal does not react.", "likely", SRC.pKa);
  noAll(m, "OH-(aq)", ["Mg(s)", "Fe(s)"], "This metal does not react with cold dilute alkali.", "textbook", SRC.potentials);
  no(m, "OH-(aq)", "Zn(s)", "Cold dilute alkali attacks zinc only very slowly (hot and concentrated, it dissolves with hydrogen).", "likely", wiki("Zinc"));
  noAll(m, "NH3(aq)", ["Mg(s)", "Zn(s)", "Fe(s)", "OH-(aq)", "CO3^2-(aq)", "HCO3-(aq)", "Ca2+(aq)", "Ba2+(aq)", "CaCO3(s)", "MnO2(s)", "CH3COO-(aq)", "C6H5O7^3-(aq)", "C12H22O11(aq)"], "Ammonia is a weak base; there is nothing here for it to take a hydrogen ion from or to form a complex with.", "textbook", SRC.pKa);
  noAll(m, "CO3^2-(aq)", shelfMetals, "Carbonate solution is alkaline; the metal does not react.", "likely", SRC.pKa);

  // Metals in plain water and with unreactive anions.
  for (const metal of shelfMetals) {
    no(m, metal, WATER, metal === "Mg(s)" ? "Magnesium reacts with cold water only extremely slowly (a few bubbles over days)." : "This metal does not react with cold water.", "textbook", wiki("Reactivity_series"));
    noAll(m, metal, ["Cl-(aq)", "SO4^2-(aq)", "I-(aq)", "SCN-(aq)", "S2O3^2-(aq)", "CH3COO-(aq)", "C6H5O7^3-(aq)", "C12H22O11(aq)", "S4O6^2-(aq)"], "A metal has nothing to exchange with this: it is not an acid and not the ion of a less reactive metal.", "textbook", SRC.potentials);
  }
  noAll(m, "MnO2(s)", [WATER, ...ANION_IDS.filter((a) => a !== "I-(aq)" && a !== "S2O3^2-(aq)"), ...CATIONS.filter((c) => c !== "Fe2+(aq)"), "NH3(aq)", "CH3COOH(aq)", "C6H8O7(aq)", "C12H22O11(aq)"], "Manganese(IV) oxide is insoluble and, cold and in dilute solution, inert to this.", "likely", wiki("Manganese_dioxide"));

  // Citric acid and its ions with metal ions: no solid at bench strength.
  for (const c of citrates.slice(0, 3)) {
    noAll(m, c, ["Ca2+(aq)", "Ba2+(aq)", "Mg2+(aq)", "Zn2+(aq)", "Cu2+(aq)", "Fe2+(aq)", "Fe3+(aq)", "Mn2+(aq)"], "No solid forms: the acid citrates of this metal are soluble. Citrate does cling loosely to the metal ion, which the bench does not model.", "likely", wiki("Citric_acid"));
  }
  noAll(m, "C6H8O7(aq)", ["Cl-(aq)", "SO4^2-(aq)", "I-(aq)", "SCN-(aq)", "Cu(s)"], "Citric acid is a weak acid; it does not react with the anion of a strong acid.", "textbook", SRC.pKa);
  noAll(m, "CH3COOH(aq)", ["Cl-(aq)", "SO4^2-(aq)", "I-(aq)", "SCN-(aq)", "Ag+(aq)", "Pb2+(aq)", "Ba2+(aq)", "Ca2+(aq)", "Cu2+(aq)", "Fe2+(aq)", "Fe3+(aq)", "Mg2+(aq)", "Zn2+(aq)", "C6H8O7(aq)", "C12H22O11(aq)"], "Ethanoic acid is a weak acid and stays almost entirely as molecules; nothing here takes its hydrogen ion or forms a solid with ethanoate.", "textbook", SRC.pKa);

  // Sucrose: the useful null.
  noAll(m, "C12H22O11(aq)", EVERYTHING.filter((x) => x !== "MnO4-(aq)"), "Sugar dissolves and that is all: it is not an acid, a base, or (cold and dilute) something these will oxidise.", "textbook", wiki("Sucrose"));

  // Ammonia with anions; complexes and odd solids with the spectator anions.
  noAll(m, "NH3(aq)", ANION_IDS, "Ammonia is a weak base and these are negative ions with no hydrogen ion to give it; nothing forms.", "textbook", SRC.pKa);
  for (const anion of ["Cl-(aq)", "SO4^2-(aq)"]) {
    noAll(m, anion, ["FeSCN^2+(aq)", "Cu(NH3)4^2+(aq)", "Ag(NH3)2+(aq)", "NH3(aq)", "NH4+(aq)", "Ag(s)", "Pb(s)", "CuI(s)", "Cu2(OH)2CO3(s)", "CuO(s)", "Ca3(C6H5O7)2(s)", "I2(aq)"], "Chloride and sulfate are the anions of strong acids: they take no part unless they can form an insoluble salt, and they cannot here.", "textbook");
  }
  // Marble with metal ions: too insoluble to offer much carbonate.
  noAll(m, "CaCO3(s)", ["Ba2+(aq)", "Fe2+(aq)", "Mg2+(aq)", "Zn2+(aq)"], "Marble is so insoluble that it offers almost no carbonate to the metal ion; nothing visible happens.", "likely", SRC.ksp);
  noAll(m, "CaCO3(s)", ["Ag+(aq)", "Pb2+(aq)", "Cu2+(aq)"], "Nothing visible at first. The metal's carbonate is less soluble than marble, so over hours a thin coating may form on the chips; the bench does not model that.", "unsure", SRC.ksp);
  noAll(m, "CaCO3(s)", ["C6H5O7^3-(aq)", "CH3COO-(aq)", "NH3(aq)", "S2O3^2-(aq)", "I-(aq)", "SCN-(aq)"], "Marble does not react with this: it needs an acid.", "textbook", SRC.pKa);
  // Citrate with metal ions.
  noAll(m, "C6H5O7^3-(aq)", ["Mg2+(aq)", "Zn2+(aq)", "Fe2+(aq)", "Fe3+(aq)", "Cu2+(aq)", "Mn2+(aq)"], "Citrate wraps around the metal ion and keeps it in solution; no solid forms. The bench does not model the complex.", "likely", wiki("Citric_acid"));
  noAll(m, "C6H8O7(aq)", ["Ag+(aq)", "Pb2+(aq)"], "Nothing visible in acid solution. The fully neutralised citrate of this metal is insoluble, so a solid could form if a base were added; the bench does not model that.", "unsure", wiki("Citric_acid"));
  for (const acidForm of ["C6H8O7(aq)", "C6H7O7-(aq)", "C6H6O7^2-(aq)"]) {
    no(m, acidForm, "Ca3(C6H5O7)2(s)", "In real life acid would slowly dissolve calcium citrate again; the bench leaves it.", "unsure", wiki("Calcium_citrate"));
  }

  // Neutral molecules and solids that simply coexist.
  noAll(m, "FeC6H5O7(aq)", ["Cl-(aq)", "SO4^2-(aq)", "CH3COO-(aq)", "CH3COOH(aq)", "C12H22O11(aq)", "Fe2+(aq)"], "The citrate keeps its hold on the iron; this has nothing that could take the iron away or join it.", "likely", wiki("Iron(III)_citrate"));
  noAll(m, "I2(aq)", ["Cl-(aq)", "SO4^2-(aq)", "K+(aq)", "Cu2+(aq)", "Fe2+(aq)", "Fe3+(aq)", "Mn2+(aq)", "CuI(s)", "MnO2(s)", "Fe(OH)3(s)"], "Iodine does not react with this.", "likely", wiki("Iodine"));
  noAll(m, "I3^-(aq)", ["Cu2+(aq)", "Fe2+(aq)", "Fe3+(aq)", "Mn2+(aq)", "CuI(s)", "MnO2(s)", "Fe(OH)3(s)", "H2O2(aq)"], "Triiodide does not react with this.", "likely", wiki("Triiodide"));
  noAll(m, "S(s)", [WATER, ...ANION_IDS, ...CATIONS, ...NEUTRALS], "Sulfur is insoluble and unreactive in cold water solutions.", "likely", wiki("Sulfur"));
  noAll(m, "SO2(aq)", ["Cl-(aq)", "SO4^2-(aq)", "Na+(aq)", "CH3COOH(aq)", "CH3COO-(aq)", ...citrates], "No reaction you would see.", "likely", wiki("Sulfur_dioxide"));
}

/** Rule A: sodium, potassium and nitrate are spectators with everything on this shelf. */
function spectators(m: NoneMaker): void {
  noAll(m, "Na+(aq)", EVERYTHING, "Sodium ions stay in solution unchanged: every common sodium salt is soluble, and Na+ is neither an acid, a base, an oxidiser nor a reducer in water.");
  noAll(m, "K+(aq)", EVERYTHING, "Potassium ions stay in solution unchanged: every common potassium salt is soluble, and K+ is neither an acid, a base, an oxidiser nor a reducer in water.");
  noAll(m, "NO3-(aq)", EVERYTHING, "Nitrate ions stay in solution unchanged: every nitrate is soluble, and in dilute solution nitrate does not act as an oxidiser.");
}

/** Rule B: a cation and an anion the solubility table marks "S" stay apart. */
function solubleSalts(m: NoneMaker): void {
  for (const cation of Object.keys(SOLUBILITY)) {
    for (const anion of ANIONS) {
      if (tableEntry(cation, anion) !== "S") continue;
      no(m, cation, anion, `The ${nameOf(cation)} and the ${nameOf(anion)} make a soluble salt, so they stay apart in the water.`);
    }
  }
}

/** Rule C: two ions of the same sign, unless the potentials table says one could oxidise the other. */
function likeCharges(m: NoneMaker): void {
  for (const group of [CATIONS, ANION_IDS]) {
    for (const a of group) {
      for (const b of group) {
        if (a >= b || couldOxidise(a, b) || couldOxidise(b, a)) continue;
        no(m, a, b, `Both are ${group === CATIONS ? "positive" : "negative"} ions: they cannot form a solid together, and neither can take electrons or a hydrogen ion from the other.`, "textbook", SRC.potentials);
      }
    }
  }
}

/** Rule D: a metal with the ion of a more reactive metal. */
function unreactiveMetals(m: NoneMaker): void {
  for (const id of SHELF_METALS) {
    const metal = COUPLES.find((c) => c.metal === id);
    if (!metal) continue;
    for (const ion of COUPLES) {
      if (ion === metal || ion.E > metal.E + 0.05) continue;
      no(m, id, ion.ion, `${capital(metal.name)} is less reactive than ${ion.name} (E° ${volts(metal.E)} against ${volts(ion.E)}), so it cannot push ${ion.name} out of solution.`, "textbook", SRC.potentials);
    }
  }
}

/** Whether a salt with table entry `candidate` is clearly more soluble than the solid with entry `solid`. */
function looser(candidate: string, solid: string): boolean {
  return candidate === "S" || (candidate === "s" && solid === "I");
}

/**
 * Rule E: an insoluble solid MX with another ion. Nothing happens when the
 * salt the newcomer could make with M or X is soluble, or only slightly
 * soluble where MX itself is insoluble.
 */
function solidsWithIons(m: NoneMaker): void {
  for (const [solid, cation, anion] of SOLID_IONS) {
    for (const other of ANIONS) {
      if (other !== anion && looser(tableEntry(cation, other), tableEntry(cation, anion))) {
        no(m, solid, other, `${capital(nameOf(solid))} stays as it is: the ${nameOf(other)} makes a more soluble salt with its metal, so it cannot pull the solid apart.`, "likely");
      }
    }
    for (const other of Object.keys(SOLUBILITY)) {
      if (other !== cation && other !== "NH4+(aq)" && looser(tableEntry(other, anion), tableEntry(cation, anion))) {
        no(m, solid, other, `${capital(nameOf(solid))} stays as it is: the ${nameOf(other)} makes a more soluble salt with its anion, so it cannot pull the solid apart.`, "likely");
      }
    }
  }
}

/** Rule F: an acid with a base too weak to take its hydrogen ion (from the pKa table above). */
function matchedAcids(m: NoneMaker): void {
  for (const ha of ACIDS) {
    for (const hb of ACIDS) {
      if (ha.acid === WATER || hb.acid === "H+(aq)" || hb.base === ha.base || hb.pKa >= ha.pKa + 1) continue;
      const close = hb.pKa > ha.pKa - 1;
      no(
        m,
        ha.acid,
        hb.base,
        close
          ? `These are about equally matched (pKa ${String(ha.pKa)} against ${String(hb.pKa)}): hydrogen ions are shared between them with no net change you could see.`
          : `${capital(ha.name)} (pKa ${String(ha.pKa)}) is too weak an acid to hand its hydrogen ion to this base, whose own acid form is stronger (pKa ${String(hb.pKa)}).`,
        "textbook",
        SRC.pKa,
      );
    }
  }
}

function related(reactions: readonly Reaction[]): Set<string> {
  const out = new Set<string>();
  for (const r of reactions) {
    const all = [...r.reactants, ...r.products].map((t) => t.species);
    if (r.catalyst !== undefined) all.push(r.catalyst);
    for (const a of all) for (const b of all) if (a < b) out.add(pairKey(a, b));
  }
  return out;
}

function noReactions(): NoReaction[] {
  const m: NoneMaker = { seen: related(REACTIONS), out: [] };
  explicit(m);
  matchedAcids(m);
  spectators(m);
  solubleSalts(m);
  likeCharges(m);
  unreactiveMetals(m);
  solidsWithIons(m);
  return m.out;
}

/**
 * The baked book: the species, the shelf of stocks, every reaction, and every
 * recorded null result. Pass it to the bench functions; grow it with `addRecords`.
 */
export const BOOK: Book = {
  species: ALL_SPECIES,
  stocks: STOCKS,
  reactions: REACTIONS,
  none: noReactions(),
};
