/** Molecular formula in Hill order, with names for the molecules students meet first. */
const DIGITS = '₀₁₂₃₄₅₆₇₈₉';
const sub = (n) => (n > 1 ? String(n).replace(/\d/g, (d) => DIGITS[d]) : '');

const KNOWN = {
  H2: ['H₂', 'Hydrogen'],
  N2: ['N₂', 'Nitrogen'],
  O2: ['O₂', 'Oxygen'],
  ClH: ['HCl', 'Hydrogen chloride'],
  FH: ['HF', 'Hydrogen fluoride'],
  CH4: ['CH₄', 'Methane, tetrahedral'],
  C2H6: ['CH₃–CH₃', 'Ethane'],
  C2H4: ['CH₂=CH₂', 'Ethylene, sp² with one π bond'],
  C2H2: ['HC≡CH', 'Acetylene, sp with two π bonds'],
  C6H6: ['C₆H₆', 'Benzene, delocalized π ring'],
  C6H12: ['C₆H₁₂', 'Cyclohexane'],
  CH2O: ['CH₂O', 'Formaldehyde'],
  CO2: ['CO₂', 'Carbon dioxide, linear'],
  H2O: ['H₂O', 'Water, bent with two lone pairs'],
  H3N: ['NH₃', 'Ammonia, trigonal pyramidal'],
  NO2: ['NO₂', 'Nitrogen dioxide'],
  O2S: ['SO₂', 'Sulfur dioxide, bent'],
  Cl5P: ['PCl₅', 'Phosphorus pentachloride, sp³d'],
  F6S: ['SF₆', 'Sulfur hexafluoride, sp³d²']
};

export function describeMolecule(molecule) {
  const { atoms, bonds } = molecule;
  const n = atoms.length;
  if (n === 0) return { formula: '—', title: 'Empty canvas', atomCount: 0 };

  if (atoms.every((a) => a.orbital.startsWith('d') && a.element === 'X')) {
    return { formula: `${n} × d`, title: 'd orbitals with nodal surfaces', atomCount: n };
  }

  const counts = {};
  for (const a of atoms) counts[a.element] = (counts[a.element] || 0) + 1;

  let order = Object.keys(counts).sort();
  if (counts.C) order = ['C', ...(counts.H ? ['H'] : []), ...order.filter((e) => e !== 'C' && e !== 'H')];
  const key = order.map((e) => e + (counts[e] > 1 ? counts[e] : '')).join('');
  const hill = order.map((e) => e + sub(counts[e])).join('');

  if (order.length === 1 && counts.C >= 10) {
    return { formula: hill, title: 'Graphene, sp² honeycomb', atomCount: n };
  }
  if (KNOWN[key] && molecule.fragment(atoms[0].id).size === n) {
    return { formula: KNOWN[key][0], title: KNOWN[key][1], atomCount: n };
  }
  const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;
  const overlaps = molecule.links.filter((l) => !l.ring).length;
  const title = bonds.length
    ? plural(bonds.length, 'σ bond') + (overlaps ? `, ${plural(overlaps, 'side overlap')}` : '')
    : 'Not bonded yet';
  return { formula: hill, title, atomCount: n };
}
