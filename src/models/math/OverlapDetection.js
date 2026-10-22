/**
 * OverlapDetection.js
 * Evaluates quantum overlap compatibility and geometry alignment
 * for p-p (pi/pi*), p-d (p_pi - d_pi), and d-d (delta/pi) bonds.
 */
import { getAtomUnhybridAxes, getAtomOrbitalLobes } from './OrbitalLobes.js';
import { calculateBondAlignmentEuler } from './BondAlignment.js';

/**
 * Detects orbital overlaps between two atoms:
 * - p - p (lateral π bonding & π* antibonding)
 * - p - d / d - p (lateral pπ - dπ bonding & antibonding)
 * - d - d (face-to-face δ bonding & lateral π bonding)
 */
export function detectOrbitalOverlaps(atomA, atomB, isBonded = false, existingBridges = []) {
  if (!atomA || !atomB) return [];
  const dist = atomA.position.distanceTo(atomB.position);
  if (dist <= 0.4 || dist > 4.5) return [];

  const lobesA = getAtomOrbitalLobes(atomA);
  const lobesB = getAtomOrbitalLobes(atomB);
  if (lobesA.length === 0 || lobesB.length === 0) return [];

  const bondDir = atomB.position.clone().sub(atomA.position).normalize();
  const overlaps = [];

  const hasDA = lobesA.some(l => l.kind === 'd');
  const hasDB = lobesB.some(l => l.kind === 'd');
  const hasPA = lobesA.some(l => l.kind === 'p');
  const hasPB = lobesB.some(l => l.kind === 'p');

  const canResonanceD = (atom) => {
    const elem = atom.element;
    const canExpand = ['S', 'P', 'Cl', 'As', 'Se', 'Br'].includes(elem);
    if (!canExpand) return false;
    if (atom.orbitalType === 'sp3d' || atom.orbitalType === 'sp3d2') return true;
    // Capable of valence d expansion if already involved in a pi-bridge with another atom
    return existingBridges.some(b => 
      (b.atomAId === atom.id && b.atomBId !== (atom === atomA ? atomB.id : atomA.id)) ||
      (b.atomBId === atom.id && b.atomAId !== (atom === atomA ? atomB.id : atomA.id))
    );
  };

  const isResonanceA = canResonanceD(atomA);
  const isResonanceB = canResonanceD(atomB);

  const formatOrbName = (type) => {
    const map = {
      sp: 'sp', sp2: 'sp²', sp3: 'sp³', sp3d: 'sp³d', sp3d2: 'sp³d²',
      px: 'px', py: 'py', pz: 'pz', p_all: 'p',
      dxy: 'dxy', dxz: 'dxz', dyz: 'dyz', dx2y2: 'dx²-y²', dz2: 'dz²'
    };
    return map[type] || type;
  };

  // -------------------------------------------------------------
  // Case 1: p - p Overlap (standard lateral π-bonding / antibonding)
  // -------------------------------------------------------------
  if (hasPA && hasPB && !hasDA && !hasDB && !isResonanceA && !isResonanceB) {
    const pAxesA = getAtomUnhybridAxes(atomA);
    const pAxesB = getAtomUnhybridAxes(atomB);
    const pairedB = new Set();

    pAxesA.forEach(axA => {
      let bestB = null;
      let bestDot = 0;
      let bestAbsDot = 0;

      pAxesB.forEach((axB, idxB) => {
        if (pairedB.has(idxB)) return;
        if (Math.abs(axA.worldPosDir.dot(bondDir)) > 0.65) return;
        if (Math.abs(axB.worldPosDir.dot(bondDir)) > 0.65) return;

        const dot = axA.worldPosDir.dot(axB.worldPosDir);
        if (Math.abs(dot) > bestAbsDot) {
          bestAbsDot = Math.abs(dot);
          bestDot = dot;
          bestB = { ax: axB, idx: idxB };
        }
      });

      if (bestB && bestAbsDot >= 0.65) {
        pairedB.add(bestB.idx);
        const nameA = axA.name;
        const nameB = bestB.ax.name;
        const labelBase = `${nameA} - ${nameB}`;

        const topA = atomA.position.clone().add(axA.worldPosDir.clone().multiplyScalar(1.05));
        const botA = atomA.position.clone().sub(axA.worldPosDir.clone().multiplyScalar(1.05));

        const topB = atomB.position.clone().add(bestB.ax.worldPosDir.clone().multiplyScalar(1.05));
        const botB = atomB.position.clone().sub(bestB.ax.worldPosDir.clone().multiplyScalar(1.05));

        if (bestDot >= 0.65) {
          const avgNorm = axA.worldPosDir.clone().add(bestB.ax.worldPosDir).normalize();
          overlaps.push({
            type: 'bonding',
            overlapType: 'p-p',
            normDir: avgNorm,
            labelText: `π(${labelBase}) Bonding`,
            lobePairs: [
              { posA: topA, posB: topB, phase: 1 },
              { posA: botA, posB: botB, phase: -1 }
            ]
          });
        } else {
          overlaps.push({
            type: 'antibonding',
            overlapType: 'p-p',
            normDir: axA.worldPosDir.clone(),
            labelText: `π*(${labelBase}) Antibonding`,
            lobePairs: [
              { posA: topA, posB: botB, phase: 1 },
              { posA: botA, posB: topB, phase: -1 }
            ]
          });
        }
      }
    });
  }

  // -------------------------------------------------------------
  // Case 2: p - d Overlap (lateral pπ - dπ bonding / antibonding or hypervalent resonance)
  // -------------------------------------------------------------
  else if ((hasDA && hasPB) || (hasPA && hasDB) || ((hasPA && hasPB) && (isResonanceA || isResonanceB))) {
    // If resonance back-bonding in hybrid atom (e.g. S in SO2 with sp2)
    if ((hasPA && hasPB) && (isResonanceA || isResonanceB)) {
      const resAtom = isResonanceA ? atomA : atomB;
      const otherAtom = isResonanceA ? atomB : atomA;
      const axesRes = getAtomUnhybridAxes(resAtom);
      const axesOther = getAtomUnhybridAxes(otherAtom);

      if (axesRes.length > 0 && axesOther.length > 0) {
        const axR = axesRes[0];
        const axO = axesOther[0];
        const dot = axR.worldPosDir.dot(axO.worldPosDir);

        if (Math.abs(dot) >= 0.50) {
          const topA = atomA.position.clone().add(axR.worldPosDir.clone().multiplyScalar(1.05));
          const botA = atomA.position.clone().sub(axR.worldPosDir.clone().multiplyScalar(1.05));
          const topB = atomB.position.clone().add(axO.worldPosDir.clone().multiplyScalar(1.05));
          const botB = atomB.position.clone().sub(axO.worldPosDir.clone().multiplyScalar(1.05));

          overlaps.push({
            type: 'bonding',
            overlapType: 'p-d',
            normDir: axR.worldPosDir.clone(),
            labelText: 'π(pπ - dπ) Resonance',
            lobePairs: [
              { posA: topA, posB: topB, phase: 1 },
              { posA: botA, posB: botB, phase: -1 }
            ]
          });
        }
      }
    } else {
      const dAtom = hasDA ? atomA : atomB;
      const pAtom = hasDA ? atomB : atomA;
      const dLobes = hasDA ? lobesA : lobesB;
      const pLobes = hasDA ? lobesB : lobesA;
      const uDP = pAtom.position.clone().sub(dAtom.position).normalize();

      // In d-orbital: identify forward-facing lobes pointing towards pAtom (sorted by alignment with bond axis)
      const forwardDLobes = dLobes
        .filter(l => l.kind === 'd' && l.worldDir.dot(uDP) > 0.15)
        .sort((a, b) => b.worldDir.dot(uDP) - a.worldDir.dot(uDP));

      const posDLobe = forwardDLobes.find(l => l.phase === 1);
      const negDLobe = forwardDLobes.find(l => l.phase === -1);

      if (posDLobe && negDLobe) {
        const tPosD = posDLobe.worldDir.clone().sub(uDP.clone().multiplyScalar(posDLobe.worldDir.dot(uDP))).normalize();

        const lateralPLobes = pLobes.filter(l => (l.kind === 'p' || l.kind === 'unhybrid') && Math.abs(l.worldDir.dot(uDP)) < 0.65);
        const posPLobe = lateralPLobes.find(l => l.phase === 1);
        const negPLobe = lateralPLobes.find(l => l.phase === -1);

        if (posPLobe && negPLobe) {
          const dot = tPosD.dot(posPLobe.worldDir);
          if (Math.abs(dot) >= 0.50) {
            const dLabel = formatOrbName(dAtom.orbitalType);
            const pLabel = formatOrbName(pAtom.orbitalType);

            if (dot >= 0.50) {
              overlaps.push({
                type: 'bonding',
                overlapType: 'p-d',
                normDir: tPosD,
                labelText: `π(${dLabel} - ${pLabel}) Bonding`,
                lobePairs: hasDA ? [
                  { posA: posDLobe.worldPeak, posB: posPLobe.worldPeak, phase: 1 },
                  { posA: negDLobe.worldPeak, posB: negPLobe.worldPeak, phase: -1 }
                ] : [
                  { posA: posPLobe.worldPeak, posB: posDLobe.worldPeak, phase: 1 },
                  { posA: negPLobe.worldPeak, posB: negDLobe.worldPeak, phase: -1 }
                ]
              });
            } else {
              overlaps.push({
                type: 'antibonding',
                overlapType: 'p-d',
                normDir: tPosD,
                labelText: `π*(${dLabel} - ${pLabel}) Antibonding`,
                lobePairs: hasDA ? [
                  { posA: posDLobe.worldPeak, posB: negPLobe.worldPeak, phase: 1 },
                  { posA: negDLobe.worldPeak, posB: posPLobe.worldPeak, phase: -1 }
                ] : [
                  { posA: posPLobe.worldPeak, posB: negDLobe.worldPeak, phase: 1 },
                  { posA: negPLobe.worldPeak, posB: posDLobe.worldPeak, phase: -1 }
                ]
              });
            }
          }
        }
      }
    }
  }

  // -------------------------------------------------------------
  // Case 3: d - d Overlap (face-to-face δ or lateral π)
  // -------------------------------------------------------------
  else if (hasDA && hasDB) {
    const getDNormal = (atom) => {
      const type = atom.orbitalType;
      let localNorm = new THREE.Vector3(0, 0, 1);
      if (type === 'dxz') localNorm = new THREE.Vector3(0, 1, 0);
      else if (type === 'dyz') localNorm = new THREE.Vector3(1, 0, 0);
      return localNorm.applyEuler(atom.rotation).normalize();
    };

    const normA = getDNormal(atomA);
    const normB = getDNormal(atomB);

    const isFaceToFace = Math.abs(bondDir.dot(normA)) >= 0.65 && Math.abs(bondDir.dot(normB)) >= 0.65 && Math.abs(normA.dot(normB)) >= 0.65;

    const dLabelA = formatOrbName(atomA.orbitalType);
    const dLabelB = formatOrbName(atomB.orbitalType);

    if (isFaceToFace) {
      const matchedPairs = [];
      let inPhaseCount = 0;
      let outPhaseCount = 0;

      lobesA.filter(l => l.kind === 'd').forEach(lA => {
        let bestB = null;
        let bestDot = -1;
        lobesB.filter(l => l.kind === 'd').forEach(lB => {
          const dot = lA.worldDir.dot(lB.worldDir);
          if (dot > bestDot) {
            bestDot = dot;
            bestB = lB;
          }
        });

        if (bestB && bestDot >= 0.60) {
          matchedPairs.push({
            posA: lA.worldPeak,
            posB: bestB.worldPeak,
            phase: lA.phase
          });
          if (lA.phase === bestB.phase) inPhaseCount++;
          else outPhaseCount++;
        }
      });

      if (matchedPairs.length >= 4) {
        if (inPhaseCount >= 3) {
          overlaps.push({
            type: 'delta_bonding',
            overlapType: 'd-d',
            normDir: normA,
            labelText: `δ(${dLabelA} - ${dLabelB}) Bonding`,
            lobePairs: matchedPairs
          });
        } else if (outPhaseCount >= 3) {
          overlaps.push({
            type: 'delta_antibonding',
            overlapType: 'd-d',
            normDir: normA,
            labelText: `δ*(${dLabelA} - ${dLabelB}) Antibonding`,
            lobePairs: matchedPairs
          });
        }
      }
    } else {
      const fwdA = lobesA.filter(l => l.kind === 'd' && l.worldDir.dot(bondDir) > 0.15);
      const fwdB = lobesB.filter(l => l.kind === 'd' && l.worldDir.dot(bondDir.clone().negate()) > 0.15);

      const posA = fwdA.find(l => l.phase === 1);
      const negA = fwdA.find(l => l.phase === -1);
      const posB = fwdB.find(l => l.phase === 1);
      const negB = fwdB.find(l => l.phase === -1);

      if (posA && negA && posB && negB) {
        const tPosA = posA.worldDir.clone().sub(bondDir.clone().multiplyScalar(posA.worldDir.dot(bondDir))).normalize();
        const tPosB = posB.worldDir.clone().sub(bondDir.clone().multiplyScalar(posB.worldDir.dot(bondDir))).normalize();

        const dot = tPosA.dot(tPosB);
        if (Math.abs(dot) >= 0.55) {
          if (dot >= 0.55) {
            overlaps.push({
              type: 'bonding',
              overlapType: 'd-d',
              normDir: tPosA,
              labelText: `π(${dLabelA} - ${dLabelB}) Bonding`,
              lobePairs: [
                { posA: posA.worldPeak, posB: posB.worldPeak, phase: 1 },
                { posA: negA.worldPeak, posB: negB.worldPeak, phase: -1 }
              ]
            });
          } else {
            overlaps.push({
              type: 'antibonding',
              overlapType: 'd-d',
              normDir: tPosA,
              labelText: `π*(${dLabelA} - ${dLabelB}) Antibonding`,
              lobePairs: [
                { posA: posA.worldPeak, posB: negB.worldPeak, phase: 1 },
                { posA: negA.worldPeak, posB: posB.worldPeak, phase: -1 }
              ]
            });
          }
        }
      }
    }
  }

  return overlaps;
}

/**
 * Evaluates whether two atoms are quantum-chemically compatible to form
 * π or δ bonds based on orbital symmetry and internuclear distance.
 */
export function getOrbitalOverlapCompatibility(atomA, atomB) {
  if (!atomA || !atomB) return { compatible: false, reason: "Please select 2 atoms to test orbital overlap." };
  const dist = atomA.position.distanceTo(atomB.position);
  if (dist <= 0.4) return { compatible: false, reason: "Atoms are overlapping (distance ≤ 0.4 units)." };
  if (dist > 4.5) return { compatible: false, reason: "Distance too great for orbital overlap (> 4.5 units)." };

  const orbA = atomA.orbitalType || 'none';
  const orbB = atomB.orbitalType || 'none';

  if (orbA === 'none' || orbB === 'none') {
    return { compatible: false, reason: "One or both selected atoms have no active orbitals (set to None)." };
  }

  if (orbA === 's' || orbB === 's') {
    if (orbA === 's' && orbB === 's') {
      return {
        compatible: true,
        overlapType: 's-s',
        label: 's - s Overlap (Head-on σ / σ*)'
      };
    }
    return {
      compatible: false,
      reason: "Symmetry forbidden: s-orbitals have spherical σ-symmetry; their net overlap integral with lateral π or δ orbitals is zero (∫ψ_s · ψ_π dτ = 0)."
    };
  }

  if (orbA === 'sp3' || orbB === 'sp3') {
    return {
      compatible: false,
      reason: "Symmetry forbidden: sp³ hybridized atoms have no unhybridized p or d orbitals available for lateral π-bonding."
    };
  }

  const isD = (orb) => orb && (orb.startsWith('d') || orb === 'sp3d' || orb === 'sp3d2');
  const isP = (orb) => orb && (orb.startsWith('p') || orb === 'sp' || orb === 'sp2');
  const canResonanceD = (atom) => ['S', 'P', 'Cl', 'As', 'Se', 'Br'].includes(atom.element) && (atom.orbitalType === 'sp2' || atom.orbitalType === 'sp3d' || atom.orbitalType === 'sp3d2');

  const hasDA = isD(orbA) || canResonanceD(atomA);
  const hasDB = isD(orbB) || canResonanceD(atomB);
  const hasPA = isP(orbA);
  const hasPB = isP(orbB);

  if (hasDA && hasDB) {
    return { compatible: true, overlapType: 'd-d', label: 'd - d Overlap (π or δ)' };
  }
  if ((hasDA && hasPB) || (hasPA && hasDB)) {
    return { compatible: true, overlapType: 'p-d', label: 'p - d Overlap (pπ - dπ)' };
  }
  if (hasPA && hasPB) {
    return { compatible: true, overlapType: 'p-p', label: 'p - p Overlap (π)' };
  }

  return {
    compatible: false,
    reason: `Symmetry forbidden: Orbitals ${orbA} and ${orbB} cannot form lateral π or δ bonds by quantum symmetry.`
  };
}

/**
 * Orients a p-orbital atom (sp2, sp, pz, px, py, p) with its positive lobe along pNorm
 * and primary hybrid/bond direction along bondDir.
 */
export function orientPOrbitalAtom(atom, bondDir, pNorm) {
  const type = atom.orbitalType;
  const bNorm = bondDir.clone().normalize();
  const pN = pNorm.clone().normalize();
  const pOrth = pN.clone().sub(bNorm.clone().multiplyScalar(pN.dot(bNorm))).normalize();
  const w = new THREE.Vector3().crossVectors(pOrth, bNorm).normalize();
  const rotMat = new THREE.Matrix4();

  if (type === 'sp2' || type === 'sp' || type === 'pz' || type === 'p' || type === 'p_all') {
    rotMat.makeBasis(bNorm, w, pOrth);
  } else if (type === 'px') {
    rotMat.makeBasis(pOrth, bNorm, w);
  } else if (type === 'py') {
    rotMat.makeBasis(bNorm, pOrth, w.clone().negate());
  } else {
    rotMat.makeBasis(bNorm, w, pOrth);
  }

  atom.rotation.setFromRotationMatrix(rotMat, 'XYZ');
}

/**
 * Orients a d-orbital atom (dxz, dxy, dyz, dx2y2, sp3d, sp3d2) for lateral pπ - dπ bonding:
 * - Internuclear vector uDP bisects the forward lobes
 * - Forward + lobe aligns with pNorm
 * - Forward - lobe aligns with -pNorm
 */
export function orientDOrbitalForPi(dAtom, uDP, pNorm) {
  const type = dAtom.orbitalType;
  const u = uDP.clone().normalize();
  const p = pNorm.clone().normalize();
  const pOrth = p.clone().sub(u.clone().multiplyScalar(p.dot(u))).normalize();
  const w = new THREE.Vector3().crossVectors(pOrth, u).normalize();
  const rotMat = new THREE.Matrix4();

  if (type === 'dxz') {
    rotMat.makeBasis(u, w, pOrth);
  } else if (type === 'dxy') {
    rotMat.makeBasis(u, pOrth, w.clone().negate());
  } else if (type === 'dyz') {
    rotMat.makeBasis(w, u, pOrth);
  } else if (type === 'dx2y2') {
    const invSqrt2 = 1 / Math.SQRT2;
    const xCol = u.clone().multiplyScalar(invSqrt2).sub(pOrth.clone().multiplyScalar(invSqrt2));
    const yCol = u.clone().multiplyScalar(invSqrt2).add(pOrth.clone().multiplyScalar(invSqrt2));
    rotMat.makeBasis(xCol, yCol, w);
  } else if (type === 'sp3d' || type === 'sp3d2') {
    rotMat.makeBasis(u, w, pOrth);
  } else {
    rotMat.makeBasis(u, w, pOrth);
  }

  dAtom.rotation.setFromRotationMatrix(rotMat, 'XYZ');
}

/**
 * Orients a d-orbital atom for face-to-face δ-bonding (cloverleaf plane perpendicular to u).
 */
export function orientDOrbitalForDelta(dAtom, u, n, w) {
  const type = dAtom.orbitalType;
  const rotMat = new THREE.Matrix4();

  if (type === 'dxy') {
    rotMat.makeBasis(n, w, u);
  } else if (type === 'dxz') {
    rotMat.makeBasis(n, u, w);
  } else if (type === 'dyz') {
    rotMat.makeBasis(u, n, w);
  } else {
    rotMat.makeBasis(n, w, u);
  }

  dAtom.rotation.setFromRotationMatrix(rotMat, 'XYZ');
}

/**
 * Universally aligns the orbitals of two atoms into optimal quantum-mechanical
 * overlap geometry (p-p π, p-d pπ-dπ, or d-d δ/π).
 */
export function alignOrbitalsForOverlap(atomA, atomB) {
  if (!atomA || !atomB) return false;
  const dist = atomA.position.distanceTo(atomB.position);
  if (dist < 0.2 || dist > 6.0) return false;

  const orbA = atomA.orbitalType;
  const orbB = atomB.orbitalType;
  const isD = (atom) => {
    if (!atom || !atom.orbitalType) return false;
    const o = atom.orbitalType;
    if (o.startsWith('d') || o === 'sp3d' || o === 'sp3d2') return true;
    if (['S', 'P', 'Cl', 'As', 'Se', 'Br'].includes(atom.element) && (o === 'sp2' || o === 'sp')) return true;
    return false;
  };
  const isP = (atom) => {
    if (!atom || !atom.orbitalType) return false;
    const o = atom.orbitalType;
    return o.startsWith('p') || o === 'sp' || o === 'sp2';
  };

  const u = atomB.position.clone().sub(atomA.position).normalize(); // A -> B

  // Case 1: p - p Overlap (both have p and neither is pure d or sp3d/sp3d2)
  if (isP(atomA) && isP(atomB) && !orbA.startsWith('d') && !orbB.startsWith('d') && orbA !== 'sp3d' && orbA !== 'sp3d2' && orbB !== 'sp3d' && orbB !== 'sp3d2') {
    let n = null;
    const axesA = getAtomUnhybridAxes(atomA);
    const axesB = getAtomUnhybridAxes(atomB);

    if (axesA.length > 0) {
      const proj = axesA[0].worldPosDir.clone().sub(u.clone().multiplyScalar(axesA[0].worldPosDir.dot(u)));
      if (proj.lengthSq() > 1e-3) n = proj.normalize();
    }
    if (!n && axesB.length > 0) {
      const proj = axesB[0].worldPosDir.clone().sub(u.clone().multiplyScalar(axesB[0].worldPosDir.dot(u)));
      if (proj.lengthSq() > 1e-3) n = proj.normalize();
    }
    if (!n) {
      const fallback = Math.abs(u.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      n = fallback.sub(u.clone().multiplyScalar(fallback.dot(u))).normalize();
    }

    orientPOrbitalAtom(atomA, u, n);
    orientPOrbitalAtom(atomB, u.clone().negate(), n);
    return true;
  }

  // Case 2: p - d Overlap
  if ((isD(atomA) && isP(atomB)) || (isP(atomA) && isD(atomB))) {
    const dAtom = (isD(atomA) && (!isD(atomB) || orbA === 'sp3d' || orbA === 'sp3d2' || orbA.startsWith('d'))) ? atomA : atomB;
    const pAtom = (dAtom === atomA) ? atomB : atomA;
    const uDP = pAtom.position.clone().sub(dAtom.position).normalize();

    let pNorm = null;
    if (dAtom.orbitalType === 'sp3d' || dAtom.orbitalType === 'sp3d2' || (['S', 'P', 'Cl', 'As', 'Se', 'Br'].includes(dAtom.element) && dAtom.orbitalType === 'sp2')) {
      const dAxial = new THREE.Vector3(0, 0, 1).applyEuler(dAtom.rotation).normalize();
      const proj = dAxial.clone().sub(uDP.clone().multiplyScalar(dAxial.dot(uDP)));
      if (proj.lengthSq() > 1e-3) pNorm = proj.normalize();
    }
    if (!pNorm) {
      const pAxes = getAtomUnhybridAxes(pAtom);
      if (pAxes.length > 0) {
        const proj = pAxes[0].worldPosDir.clone().sub(uDP.clone().multiplyScalar(pAxes[0].worldPosDir.dot(uDP)));
        if (proj.lengthSq() > 1e-3) pNorm = proj.normalize();
      }
    }
    if (!pNorm) {
      const fallback = Math.abs(uDP.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      pNorm = fallback.sub(uDP.clone().multiplyScalar(fallback.dot(uDP))).normalize();
    }

    orientPOrbitalAtom(pAtom, uDP.clone().negate(), pNorm);
    if (dAtom.orbitalType !== 'sp3d' && dAtom.orbitalType !== 'sp3d2') {
      orientDOrbitalForPi(dAtom, uDP, pNorm);
    }
    return true;
  }

  // Case 3: d - d Overlap
  if (isD(atomA) && isD(atomB)) {
    let n = Math.abs(u.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    n = n.sub(u.clone().multiplyScalar(n.dot(u))).normalize();
    const w = new THREE.Vector3().crossVectors(u, n).normalize();

    orientDOrbitalForDelta(atomA, u, n, w);
    orientDOrbitalForDelta(atomB, u.clone().negate(), n, w);
    return true;
  }

  return false;
}

/**
 * Aligns an atom's unhybridized p-orbitals or d-orbitals with bonded neighbors.
 * getBondedNeighborsFn: (atom) => [{ bond, neighbor }]
 */
export function alignAtomWithBondedNeighbors(atom, getBondedNeighborsFn) {
  if (!atom) return false;
  const type = atom.orbitalType;
  if (!type || type === 'none' || type === 's') return false;

  const neighbors = getBondedNeighborsFn(atom);
  if (neighbors.length === 0) return false;

  // If atom is d-orbital or sp3d/sp3d2 and neighbor has p or sp/sp2: use universal pair alignment
  if (type.startsWith('d') || type === 'sp3d' || type === 'sp3d2') {
    const pNeighbor = neighbors.find(n => {
      const o = n.neighbor.orbitalType;
      return o && (o.startsWith('p') || o === 'sp' || o === 'sp2');
    });
    if (pNeighbor) {
      return alignOrbitalsForOverlap(atom, pNeighbor.neighbor);
    }
  }

  // If atom is pure p (px, py, pz, p):
  if (type.startsWith('p') && type !== 'sp' && type !== 'sp2') {
    const firstNeighbor = neighbors[0].neighbor;
    const alignInfo = calculateBondAlignmentEuler(atom, firstNeighbor);
    if (alignInfo && alignInfo.euler) {
      atom.rotation.copy(alignInfo.euler);
      return true;
    }
    return alignOrbitalsForOverlap(atom, firstNeighbor);
  }

  // If atom is sp2 or sp:
  if (neighbors.length === 1) {
    const neighbor = neighbors[0].neighbor;
    const xLocal = neighbor.position.clone().sub(atom.position).normalize();

    let pTarget = null;
    const neighborAxes = getAtomUnhybridAxes(neighbor);
    if (neighborAxes.length > 0) {
      pTarget = neighborAxes[0].worldPosDir.clone();
    } else {
      const secondNeighbors = getBondedNeighborsFn(neighbor).filter(n => n.neighbor.id !== atom.id);
      if (secondNeighbors.length > 0) {
        const v1 = atom.position.clone().sub(neighbor.position).normalize();
        const v2 = secondNeighbors[0].neighbor.position.clone().sub(neighbor.position).normalize();
        const normal = new THREE.Vector3().crossVectors(v1, v2);
        if (normal.lengthSq() > 1e-4) {
          pTarget = normal.normalize();
        }
      }
    }

    if (!pTarget) {
      pTarget = Math.abs(xLocal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    }

    let zLocal = pTarget.clone().sub(xLocal.clone().multiplyScalar(pTarget.dot(xLocal)));
    if (zLocal.lengthSq() < 1e-4) {
      const fallback = Math.abs(xLocal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      zLocal = fallback.sub(xLocal.clone().multiplyScalar(fallback.dot(xLocal))).normalize();
    } else {
      zLocal.normalize();
      if (zLocal.dot(pTarget) < 0) {
        zLocal.negate();
      }
    }

    const yLocal = new THREE.Vector3().crossVectors(zLocal, xLocal).normalize();
    zLocal = new THREE.Vector3().crossVectors(xLocal, yLocal).normalize();

    const rotMat = new THREE.Matrix4().makeBasis(xLocal, yLocal, zLocal);
    atom.rotation.setFromRotationMatrix(rotMat, 'XYZ');
    return true;
  } else {
    // 2 or more neighbors (central atom)
    const sorted = [...neighbors].sort((a, b) => {
      const aIsH = a.neighbor.element === 'H' || a.neighbor.name.startsWith('H');
      const bIsH = b.neighbor.element === 'H' || b.neighbor.name.startsWith('H');
      if (aIsH && !bIsH) return 1;
      if (!aIsH && bIsH) return -1;
      return 0;
    });

    const n1 = sorted[0].neighbor;
    const n2 = sorted[1].neighbor;
    const v1 = n1.position.clone().sub(atom.position).normalize();
    const v2 = n2.position.clone().sub(atom.position).normalize();

    let normal = new THREE.Vector3().crossVectors(v1, v2);
    if (normal.lengthSq() < 1e-4) {
      normal = Math.abs(v1.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    } else {
      normal.normalize();
    }

    let refP = null;
    for (let i = 0; i < neighbors.length; i++) {
      const ax = getAtomUnhybridAxes(neighbors[i].neighbor);
      if (ax.length > 0) {
        refP = ax[0].worldPosDir;
        break;
      }
    }
    if (refP && normal.dot(refP) < 0) {
      normal.negate();
    }

    let zLocal = normal;
    let xLocal = v1.clone();
    let yLocal = new THREE.Vector3().crossVectors(zLocal, xLocal).normalize();
    zLocal = new THREE.Vector3().crossVectors(xLocal, yLocal).normalize();

    const rotMat = new THREE.Matrix4().makeBasis(xLocal, yLocal, zLocal);
    atom.rotation.setFromRotationMatrix(rotMat, 'XYZ');
    return true;
  }
}
