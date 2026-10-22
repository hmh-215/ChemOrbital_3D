/**
 * FormulaMath.js
 * Element symbol parsing and chemical formula derivation using Hill system.
 */

/**
 * Parses the chemical element symbol from an atom name
 * (e.g. C1 -> C, H_ax1 -> H, Cl_eq2 -> Cl, 3d_xy -> D)
 */
export function parseElementFromName(name) {
  if (!name) return 'C';
  const trimmed = name.trim();
  const stripped = trimmed.replace(/^\d+/, ''); // strip leading digits (e.g. '3d' -> 'd')

  // 1. Two-letter chemical symbols
  const twoLetter = stripped.match(/^(Cl|Br|Na|Mg|Si|Ca|Fe|Cu|Zn)\b/i)
                 || stripped.match(/^(Cl|Br|Na|Mg|Si|Ca|Fe|Cu|Zn)[_\d\s]/i)
                 || stripped.match(/^(Cl|Br|Na|Mg|Si|Ca|Fe|Cu|Zn)/i);
  if (twoLetter) {
    return twoLetter[1].charAt(0).toUpperCase() + twoLetter[1].slice(1).toLowerCase();
  }

  // 2. Single-letter chemical symbols (C, H, O, N, P, S, F, etc.)
  const singleMatch = stripped.match(/^([CHONPSFBIKD])\b/i)
                   || stripped.match(/^([CHONPSFBIKD])[_\d\s]/i)
                   || stripped.match(/^([CHONPSFBIKD])/i);
  if (singleMatch) {
    return singleMatch[1].toUpperCase();
  }

  // 3. Fallback: match leading alphabet string
  const alpha = stripped.match(/^([a-zA-Z]+)/);
  if (alpha) return alpha[1].toUpperCase();

  return 'ATOM';
}

/**
 * Computes textbook-accurate chemical formulas and descriptive titles
 * using the standard chemical Hill system.
 */
export function computeMolecularFormula(atoms = [], bonds = [], bridges = []) {
  const nAtoms = atoms.length;
  if (nAtoms === 0) {
    return {
      formula: '—',
      title: 'Empty Canvas',
      atomCountText: '0 atoms'
    };
  }

  const atomCountText = `${nAtoms} atom${nAtoms === 1 ? '' : 's'}`;

  // Count element frequencies
  const elemCounts = {};
  atoms.forEach(a => {
    const elem = (a.element || parseElementFromName(a.name) || 'X').trim();
    elemCounts[elem] = (elemCounts[elem] || 0) + 1;
  });

  const numC = elemCounts['C'] || 0;
  const numH = elemCounts['H'] || 0;
  const numO = elemCounts['O'] || 0;
  const numN = elemCounts['N'] || 0;
  const numP = elemCounts['P'] || 0;
  const numCl = elemCounts['Cl'] || 0;
  const numS = elemCounts['S'] || 0;
  const numF = elemCounts['F'] || 0;
  const totalElems = Object.keys(elemCounts).length;

  const sub = (n) => {
    if (n <= 1) return '';
    const map = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
    return String(n).split('').map(d => map[d] || d).join('');
  };

  // 1. Ethylene (C2H4: CH2=CH2)
  if (totalElems === 2 && numC === 2 && numH === 4) {
    return { formula: 'CH₂=CH₂', title: 'Ethylene (sp² + π-Bond)', atomCountText };
  }

  // 2. Acetylene (C2H2: HC≡CH)
  if (totalElems === 2 && numC === 2 && numH === 2) {
    return { formula: 'HC≡CH', title: 'Acetylene (sp + 2π-Bonds)', atomCountText };
  }

  // 3. Ethane (C2H6: CH3–CH3)
  if (totalElems === 2 && numC === 2 && numH === 6) {
    return { formula: 'CH₃–CH₃', title: 'Ethane (sp³ σ-Bond)', atomCountText };
  }

  // 4. Benzene (C6H6)
  if (totalElems === 2 && numC === 6 && numH === 6) {
    return { formula: 'C₆H₆', title: 'Benzene (Delocalized π-Ring)', atomCountText };
  }

  // 5. Cyclohexane (C6H12)
  if (totalElems === 2 && numC === 6 && numH === 12) {
    return { formula: 'C₆H₁₂', title: 'Cyclohexane (Conformation)', atomCountText };
  }

  // 6. Methane (CH4)
  if (totalElems === 2 && numC === 1 && numH === 4) {
    return { formula: 'CH₄', title: 'Methane (Tetrahedral)', atomCountText };
  }

  // 7. Water (H2O)
  if (totalElems === 2 && numH === 2 && numO === 1) {
    return { formula: 'H₂O', title: 'Water (Bent Lone Pairs)', atomCountText };
  }

  // 8. Ammonia (NH3)
  if (totalElems === 2 && numN === 1 && numH === 3) {
    return { formula: 'NH₃', title: 'Ammonia (Trigonal Pyramidal)', atomCountText };
  }

  // 9. PCl5
  if (totalElems === 2 && numP === 1 && numCl === 5) {
    return { formula: 'PCl₅', title: 'Phosphorus Pentachloride (sp³d)', atomCountText };
  }

  // 10. SF6
  if (totalElems === 2 && numS === 1 && numF === 6) {
    return { formula: 'SF₆', title: 'Sulfur Hexafluoride (sp³d²)', atomCountText };
  }

  // 11. Nitrogen Dioxide (NO2)
  if (totalElems === 2 && numN === 1 && numO === 2) {
    return { formula: 'NO₂', title: 'Nitrogen Dioxide (Radical / Conjugated π)', atomCountText };
  }

  // 12. Sulfur Dioxide (SO2)
  if (totalElems === 2 && numS === 1 && numO === 2) {
    return { formula: 'SO₂', title: 'Sulfur Dioxide (pπ–dπ & pπ–pπ Resonance)', atomCountText };
  }

  // 13. Carbon Dioxide (CO2)
  if (totalElems === 2 && numC === 1 && numO === 2) {
    return { formula: 'CO₂', title: 'Carbon Dioxide (Linear • 2π-Bonds)', atomCountText };
  }

  // 14. Graphene Sheet / Carbon Allotrope
  if (totalElems === 1 && numC >= 10) {
    return { formula: `C${sub(numC)}`, title: 'Graphene (sp² Honeycomb Sheet)', atomCountText };
  }

  // 15. Atomic Orbitals (e.g. 5 d-orbitals)
  if (atoms.every(a => a.orbitalType && (a.orbitalType.startsWith('d') || a.name.includes('3d') || a.name.startsWith('d')))) {
    return { formula: `${nAtoms} × d-Orbitals`, title: 'Atomic Orbitals + Nodal Surfaces', atomCountText };
  }

  // Standard Hill System:
  // If Carbon is present: C first, then H, then all other elements sorted alphabetically
  // If no Carbon: all elements sorted alphabetically
  let orderedElems = [];
  if ('C' in elemCounts) {
    orderedElems.push('C');
    if ('H' in elemCounts) orderedElems.push('H');
    const rest = Object.keys(elemCounts).filter(e => e !== 'C' && e !== 'H').sort();
    orderedElems = orderedElems.concat(rest);
  } else {
    orderedElems = Object.keys(elemCounts).sort();
  }

  const hillFormula = orderedElems.map(e => `${e}${sub(elemCounts[e])}`).join('');

  // Descriptive subtitle
  let title = '';
  if (Array.isArray(bridges) && bridges.length > 0) {
    const bondingCount = bridges.filter(b => b.type === 'bonding').length;
    const antibondingCount = bridges.filter(b => b.type === 'antibonding').length;
    if (antibondingCount > 0 && bondingCount > 0) {
      title = `${bondingCount} π-Bond(s), ${antibondingCount} π*-Nodal`;
    } else if (antibondingCount > 0) {
      title = `${antibondingCount} Antibonding π* Node(s)`;
    } else {
      title = `${bondingCount} π-Bond Bridge(s)`;
    }
  } else if (Array.isArray(bonds) && bonds.length > 0) {
    title = `${bonds.length} Covalent Bond${bonds.length === 1 ? '' : 's'}`;
  } else {
    title = `${nAtoms} Atom${nAtoms === 1 ? '' : 's'} on Canvas`;
  }

  return { formula: hillFormula, title, atomCountText };
}
