/**
 * Element data: display defaults, the orbitals offered when building,
 * the usual number of bonds, and how many π bonds the element can take part in.
 */
export const ELEMENTS = {
  H:  { name: 'Hydrogen',   color: '#ffffff', radius: 0.26, orbitals: ['s'], valence: 1, maxPi: 0 },
  C:  { name: 'Carbon',     color: '#334155', radius: 0.42, orbitals: ['sp3', 'sp2', 'sp'], valence: 4, maxPi: 2 },
  N:  { name: 'Nitrogen',   color: '#3b82f6', radius: 0.40, orbitals: ['sp3', 'sp2', 'sp'], valence: 3, maxPi: 2 },
  O:  { name: 'Oxygen',     color: '#ef4444', radius: 0.44, orbitals: ['sp3', 'sp2', 'sp'], valence: 2, maxPi: 1 },
  F:  { name: 'Fluorine',   color: '#06b6d4', radius: 0.32, orbitals: ['pz'], valence: 1, maxPi: 0 },
  P:  { name: 'Phosphorus', color: '#f97316', radius: 0.48, orbitals: ['sp3', 'sp3d'], valence: 3, expanded: { sp3d: 5 }, maxPi: 1 },
  S:  { name: 'Sulfur',     color: '#eab308', radius: 0.48, orbitals: ['sp3', 'sp2', 'sp3d', 'sp3d2', 'dxz', 'dxy', 'dyz'], valence: 2, expanded: { sp3d: 4, sp3d2: 6 }, maxPi: 2 },
  Cl: { name: 'Chlorine',   color: '#10b981', radius: 0.36, orbitals: ['pz'], valence: 1, maxPi: 0 }
};

const FALLBACK = { name: 'Atom', color: '#475569', radius: 0.40, orbitals: ['none'], valence: 0, maxPi: 2 };

export const elementData = (symbol) => ELEMENTS[symbol] || FALLBACK;

/** Reads the element symbol from an atom label: C1 -> C, H_ax1 -> H, Cl_eq2 -> Cl. */
export function parseElement(name) {
  const text = (name || '').trim().replace(/^\d+/, '');
  const two = text.match(/^(Cl|Br|Na|Mg|Si|Ca|Fe|Cu|Zn)/i);
  if (two) return two[1][0].toUpperCase() + two[1][1].toLowerCase();
  const one = text.match(/^[CHONPSFBIK]/i);
  return one ? one[0].toUpperCase() : 'X';
}

/** Usual number of bonds for an element in a given hybridization (PCl₅ and SF₆ expand the octet). */
export function usualBonds(symbol, orbital) {
  const el = elementData(symbol);
  return (el.expanded && el.expanded[orbital]) || el.valence;
}

/** Display distance between two bonded atoms, in scene units. */
export function bondLength(a, b) {
  const has = (...symbols) => symbols.includes(a) || symbols.includes(b);
  if (has('H')) return 1.95;
  if (has('F', 'Cl')) return 2.05;
  if (has('S', 'P')) return 2.55;
  return 2.40;
}
