/**
 * BondAlignment.js
 * Textbook-accurate Euler angles, rotation slider snap points,
 * lobe attachment calculations, and VSEPR electron-repulsion minimization.
 */
import { getAtomUnhybridAxes, getOrbitalLobeDirections } from './OrbitalLobes.js';

/**
 * Calculates textbook-accurate Euler angles (order 'XYZ') for an atom
 * to orient its orbital lobes toward a bonded neighbor along the bond axis.
 */
export function calculateBondAlignmentEuler(atom, targetNeighbor, overrideOrbital = null, reverse = false) {
  if (!atom || !targetNeighbor) return null;
  const orbitalType = overrideOrbital || atom.orbitalType;
  if (!orbitalType || orbitalType === 'none' || orbitalType === 's') {
    return { x: 0, y: 0, z: 0, euler: new THREE.Euler(0, 0, 0, 'XYZ') };
  }

  const u = targetNeighbor.position.clone().sub(atom.position);
  const dist = u.length();
  if (dist < 0.001) return null;
  u.normalize();
  if (reverse) u.negate();

  const normDeg = (d) => {
    let deg = (d + 180) % 360 - 180;
    return Math.round(deg);
  };

  const toEulerAngles = (rotMat) => {
    const e = new THREE.Euler().setFromRotationMatrix(rotMat, 'XYZ');
    const toDeg = 180 / Math.PI;
    return {
      x: normDeg(e.x * toDeg),
      y: normDeg(e.y * toDeg),
      z: normDeg(e.z * toDeg),
      euler: e
    };
  };

  const rotMat = new THREE.Matrix4();

  if (orbitalType === 'pz' || orbitalType === 'dz2') {
    // Local orbital lobe along +Z (0, 0, 1)
    const zCol = u.clone();
    let ref = Math.abs(zCol.z) < 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const xCol = new THREE.Vector3().crossVectors(ref, zCol).normalize();
    const yCol = new THREE.Vector3().crossVectors(zCol, xCol).normalize();
    rotMat.makeBasis(xCol, yCol, zCol);
    return toEulerAngles(rotMat);
  }

  if (orbitalType === 'px' || orbitalType === 'sp') {
    // Local orbital lobe along +X (1, 0, 0)
    const xCol = u.clone();
    let ref = Math.abs(xCol.z) < 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const yCol = new THREE.Vector3().crossVectors(ref, xCol).normalize();
    const zCol = new THREE.Vector3().crossVectors(xCol, yCol).normalize();
    rotMat.makeBasis(xCol, yCol, zCol);
    return toEulerAngles(rotMat);
  }

  if (orbitalType === 'py') {
    // Local orbital lobe along +Y (0, 1, 0)
    const yCol = u.clone();
    let ref = Math.abs(yCol.z) < 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const zCol = new THREE.Vector3().crossVectors(ref, yCol).normalize();
    const xCol = new THREE.Vector3().crossVectors(yCol, zCol).normalize();
    rotMat.makeBasis(xCol, yCol, zCol);
    return toEulerAngles(rotMat);
  }

  if (orbitalType === 'sp2') {
    // Hybrid lobe along +X, unhybridized pz along +Z
    const xCol = u.clone();
    let zCol = null;
    const nbrAxes = getAtomUnhybridAxes(targetNeighbor);
    if (nbrAxes.length > 0) {
      const pRef = nbrAxes[0].worldPosDir.clone();
      zCol = pRef.sub(xCol.clone().multiplyScalar(pRef.dot(xCol)));
    }
    if (!zCol || zCol.lengthSq() < 1e-4) {
      const ref = Math.abs(xCol.z) < 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      zCol = ref.sub(xCol.clone().multiplyScalar(ref.dot(xCol))).normalize();
    } else {
      zCol.normalize();
    }
    const yCol = new THREE.Vector3().crossVectors(zCol, xCol).normalize();
    zCol = new THREE.Vector3().crossVectors(xCol, yCol).normalize();
    rotMat.makeBasis(xCol, yCol, zCol);
    return toEulerAngles(rotMat);
  }

  if (orbitalType === 'sp3') {
    const s = 1 / Math.sqrt(3);
    const localLobes = [
      new THREE.Vector3(s, s, s),
      new THREE.Vector3(-s, -s, s),
      new THREE.Vector3(-s, s, -s),
      new THREE.Vector3(s, -s, -s)
    ];
    let bestLobe = localLobes[0];
    let maxDot = -Infinity;
    localLobes.forEach(lobe => {
      const worldLobe = lobe.clone().applyEuler(atom.rotation);
      const dot = worldLobe.dot(u);
      if (dot > maxDot) {
        maxDot = dot;
        bestLobe = lobe;
      }
    });
    const q = new THREE.Quaternion().setFromUnitVectors(bestLobe, u);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    const toDeg = 180 / Math.PI;
    return {
      x: normDeg(e.x * toDeg),
      y: normDeg(e.y * toDeg),
      z: normDeg(e.z * toDeg),
      euler: e
    };
  }

  if (orbitalType === 'sp3d') {
    const localLobes = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(Math.cos(2 * Math.PI / 3), Math.sin(2 * Math.PI / 3), 0),
      new THREE.Vector3(Math.cos(4 * Math.PI / 3), Math.sin(4 * Math.PI / 3), 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1)
    ];
    let bestLobe = localLobes[0];
    let maxDot = -Infinity;
    localLobes.forEach(lobe => {
      const worldLobe = lobe.clone().applyEuler(atom.rotation);
      const dot = worldLobe.dot(u);
      if (dot > maxDot) {
        maxDot = dot;
        bestLobe = lobe;
      }
    });
    const q = new THREE.Quaternion().setFromUnitVectors(bestLobe, u);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    const toDeg = 180 / Math.PI;
    return {
      x: normDeg(e.x * toDeg),
      y: normDeg(e.y * toDeg),
      z: normDeg(e.z * toDeg),
      euler: e
    };
  }

  const localLobes = getOrbitalLobeDirections(orbitalType);
  const u0 = localLobes.length > 0 ? localLobes[0] : new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(u0, u);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  const toDeg = 180 / Math.PI;
  return {
    x: normDeg(e.x * toDeg),
    y: normDeg(e.y * toDeg),
    z: normDeg(e.z * toDeg),
    euler: e
  };
}

/**
 * Returns rotation slider snap point candidates for each axis (x, y, z)
 * when atom is bonded to targetNeighbor.
 */
export function getBondAlignmentSnapCandidates(atom, targetNeighbor, overrideOrbital = null) {
  const normDeg = (d) => {
    let deg = (d + 180) % 360 - 180;
    return Math.round(deg);
  };

  const direct = calculateBondAlignmentEuler(atom, targetNeighbor, overrideOrbital, false);
  const opposite = calculateBondAlignmentEuler(atom, targetNeighbor, overrideOrbital, true);
  if (!direct) return null;

  const result = { x: [], y: [], z: [] };
  const axes = ['x', 'y', 'z'];

  axes.forEach(axis => {
    const primAngle = direct[axis];
    const oppAngle = opposite ? opposite[axis] : normDeg(primAngle + 180);

    const candidates = [
      { angle: normDeg(primAngle), type: 'sigma', desc: 'Direct σ bond alignment' },
      { angle: normDeg(oppAngle), type: 'sigma', desc: 'Opposite σ* alignment' },
      { angle: normDeg(primAngle + 90), type: 'pi', desc: 'Parallel π overlap (+90°)' },
      { angle: normDeg(primAngle - 90), type: 'pi', desc: 'Parallel π overlap (-90°)' }
    ];

    const orb = overrideOrbital || atom.orbitalType;
    if (orb === 'sp2' || (targetNeighbor && targetNeighbor.orbitalType === 'sp2')) {
      candidates.push({ angle: normDeg(primAngle + 120), type: 'hybrid', desc: 'Trigonal planar sp² (120°)' });
      candidates.push({ angle: normDeg(primAngle - 120), type: 'hybrid', desc: 'Trigonal planar sp² (-120°)' });
    }

    candidates.forEach(cand => {
      if (!result[axis].some(sp => Math.abs(sp.angle - cand.angle) <= 3)) {
        result[axis].push(cand);
      }
    });
  });

  return result;
}

/**
 * Calculates the world attachment position and auto-rotation for a new atom
 * bonded to a clicked orbital lobe.
 */
export function calculateAttachment(parentAtom, localDir, childElem, childOrbital) {
  if (!parentAtom || !localDir) return null;

  // Transform lobe local direction vector to world coordinates using parent's rotation
  const worldDir = localDir.clone().applyEuler(parentAtom.rotation).normalize();

  let bondDist = 2.40;
  if (childElem === 'H') bondDist = 1.95;
  else if (childElem === 'F' || childElem === 'Cl') bondDist = 2.05;
  else if (childElem === 'S' || childElem === 'P') bondDist = 2.55;

  const attachPos = parentAtom.position.clone().add(worldDir.clone().multiplyScalar(bondDist));

  // Calculate auto-rotation for child atom
  let childRotation = new THREE.Euler(0, 0, 0, 'XYZ');
  const targetDir = worldDir.clone().negate().normalize(); // Point back to parent

  if (childOrbital === 'sp2' || childOrbital === 'sp') {
    // Make unhybridized p-orbitals strictly parallel with matching phase signs
    const xChild = targetDir.clone(); // Child local +X points towards parent

    // Retrieve parent's unhybridized pz positive lobe direction in world space
    const parentAxes = getAtomUnhybridAxes(parentAtom);
    const pzAxis = parentAxes.find(a => a.name === 'pz') || parentAxes[0];
    const parentPzWorld = pzAxis
      ? pzAxis.worldPosDir.clone()
      : new THREE.Vector3(0, 0, 1).applyEuler(parentAtom.rotation).normalize();

    // Project parentPzWorld onto the plane orthogonal to xChild
    let zChild = parentPzWorld.clone().sub(xChild.clone().multiplyScalar(parentPzWorld.dot(xChild)));
    if (zChild.lengthSq() < 1e-4) {
      const fallback = Math.abs(xChild.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      zChild = fallback.sub(xChild.clone().multiplyScalar(fallback.dot(xChild))).normalize();
    } else {
      zChild.normalize();
      // Ensure positive lobe points in same direction (+ to +, - to -)
      if (zChild.dot(parentPzWorld) < 0) {
        zChild.negate();
      }
    }

    const yChild = new THREE.Vector3().crossVectors(zChild, xChild).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(xChild, yChild, zChild);
    childRotation = new THREE.Euler().setFromRotationMatrix(rotMat, 'XYZ');
  } else if (childOrbital !== 's') {
    childRotation = calculateRepulsionOptimizedRotation({
      newPos: attachPos,
      orbitalType: childOrbital,
      existingAtoms: [parentAtom],
      bondedParentAtom: parentAtom,
      bondDir: targetDir
    });
  }

  return {
    parentAtom,
    worldDir,
    attachPos,
    childRotation,
    childElem,
    childOrbital
  };
}

/**
 * Calculates the optimal rotation for a new atom to maximize distances between
 * its orbital electron lobes and neighboring atoms/lobes (VSEPR electron-pair repulsion minimization).
 */
export function calculateRepulsionOptimizedRotation({
  newPos,
  orbitalType,
  existingAtoms = [],
  bondedParentAtom = null,
  bondDir = null
}) {
  if (!orbitalType || orbitalType === 'none' || orbitalType === 's') {
    return new THREE.Euler(0, 0, 0, 'XYZ');
  }

  const localLobes = getOrbitalLobeDirections(orbitalType);
  if (localLobes.length === 0) {
    return new THREE.Euler(0, 0, 0, 'XYZ');
  }

  const L_LOBE = 1.35;

  // Gather repulsive centers from existing atoms (their nucleus and lobe tips)
  const repellers = [];
  existingAtoms.forEach(other => {
    if (!other || (bondedParentAtom && other.id === bondedParentAtom.id)) {
      return;
    }
    const dist = other.position.distanceTo(newPos);
    if (dist > 7.0) return; // Skip far atoms

    // Nucleus position
    repellers.push({ pos: other.position.clone(), weight: 1.2 });

    // Other atom's lobe tips
    const otherLobes = getOrbitalLobeDirections(other.orbitalType);
    otherLobes.forEach(dir => {
      const worldDir = dir.clone().applyEuler(other.rotation).normalize();
      const tip = other.position.clone().add(worldDir.multiplyScalar(L_LOBE));
      repellers.push({ pos: tip, weight: 1.8 });
    });
  });

  // If there's a bonded parent atom, add its nucleus and lobe tips with high weight
  if (bondedParentAtom) {
    repellers.push({ pos: bondedParentAtom.position.clone(), weight: 2.2 });
    const pLobes = getOrbitalLobeDirections(bondedParentAtom.orbitalType);
    pLobes.forEach(dir => {
      const worldDir = dir.clone().applyEuler(bondedParentAtom.rotation).normalize();
      const tip = bondedParentAtom.position.clone().add(worldDir.multiplyScalar(L_LOBE));
      repellers.push({ pos: tip, weight: 2.8 });
    });
  }

  // Energy evaluation function: lower energy = lobes are farther from repellers
  const evaluateRepulsion = (quat) => {
    let energy = 0;
    for (let i = 0; i < localLobes.length; i++) {
      const lobeWorldDir = localLobes[i].clone().applyQuaternion(quat);
      const lobeTip = newPos.clone().add(lobeWorldDir.multiplyScalar(L_LOBE));

      for (let r = 0; r < repellers.length; r++) {
        const dSq = lobeTip.distanceToSquared(repellers[r].pos);
        energy += repellers[r].weight / Math.max(0.04, dSq);
      }
    }
    return energy;
  };

  // Case 1: Bonded to a parent atom along bondDir
  if (bondedParentAtom && bondDir) {
    const targetDir = bondDir.clone().normalize(); // Points towards parent

    // Identify primary local lobe pointing towards bond
    let u0 = localLobes[0].clone();
    if (orbitalType === 'sp3') {
      u0 = new THREE.Vector3(1, 1, 1).normalize();
    } else if (orbitalType === 'sp2' || orbitalType === 'sp') {
      u0 = new THREE.Vector3(1, 0, 0);
    } else if (orbitalType === 'sp3d' || orbitalType === 'sp3d2' || orbitalType === 'pz' || orbitalType === 'dz2') {
      u0 = new THREE.Vector3(0, 0, 1);
    }

    // Base alignment quaternion from u0 to targetDir
    const baseQuat = new THREE.Quaternion().setFromUnitVectors(u0, targetDir);

    if (repellers.length === 0) {
      return new THREE.Euler().setFromQuaternion(baseQuat, 'XYZ');
    }

    // Optimize dihedral angle phi around targetDir (72 steps = 5° resolution)
    let minEnergy = Infinity;
    let bestQuat = baseQuat.clone();

    const nSteps = 72;
    for (let s = 0; s < nSteps; s++) {
      const phi = (s * 2 * Math.PI) / nSteps;
      const rotAroundBond = new THREE.Quaternion().setFromAxisAngle(targetDir, phi);
      const testQuat = rotAroundBond.clone().multiply(baseQuat);

      const energy = evaluateRepulsion(testQuat);
      if (energy < minEnergy) {
        minEnergy = energy;
        bestQuat = testQuat;
      }
    }

    return new THREE.Euler().setFromQuaternion(bestQuat, 'XYZ');
  }

  // Case 2: Free placement or manual add near existing atoms
  if (repellers.length === 0) {
    return new THREE.Euler(0, 0, 0, 'XYZ');
  }

  // Check if there is a close neighbor atom
  let closestNeighbor = null;
  let minNeighborDist = Infinity;
  existingAtoms.forEach(other => {
    if (!other) return;
    const d = other.position.distanceTo(newPos);
    if (d > 0.1 && d < 5.5 && d < minNeighborDist) {
      minNeighborDist = d;
      closestNeighbor = other;
    }
  });

  if (closestNeighbor && (orbitalType === 'sp' || orbitalType === 'sp2')) {
    const vToNeighbor = closestNeighbor.position.clone().sub(newPos).normalize();

    // Query neighbor's unhybridized or p axes
    const neighborAxes = getAtomUnhybridAxes(closestNeighbor);
    let pRef = neighborAxes.length > 0 ? neighborAxes[0].worldPosDir.clone() : null;

    if (orbitalType === 'sp') {
      // Linear hybrid axis along X
      const xLocal = vToNeighbor.clone();
      let zLocal = null;
      if (pRef) {
        zLocal = pRef.clone().sub(xLocal.clone().multiplyScalar(pRef.dot(xLocal)));
      }
      if (!zLocal || zLocal.lengthSq() < 1e-4) {
        const fallback = Math.abs(xLocal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
        zLocal = fallback.sub(xLocal.clone().multiplyScalar(fallback.dot(xLocal))).normalize();
      } else {
        zLocal.normalize();
      }
      const yLocal = new THREE.Vector3().crossVectors(zLocal, xLocal).normalize();
      zLocal = new THREE.Vector3().crossVectors(xLocal, yLocal).normalize();

      const rotMat = new THREE.Matrix4().makeBasis(xLocal, yLocal, zLocal);
      return new THREE.Euler().setFromRotationMatrix(rotMat, 'XYZ');
    } else if (orbitalType === 'sp2') {
      // Trigonal planar: pz is normal to plane
      let zLocal = pRef ? pRef.clone() : (Math.abs(vToNeighbor.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
      let xLocal = vToNeighbor.clone().sub(zLocal.clone().multiplyScalar(vToNeighbor.dot(zLocal)));
      if (xLocal.lengthSq() < 1e-4) {
        const fallback = Math.abs(zLocal.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        xLocal = fallback.sub(zLocal.clone().multiplyScalar(fallback.dot(zLocal))).normalize();
      } else {
        xLocal.normalize();
      }
      const yLocal = new THREE.Vector3().crossVectors(zLocal, xLocal).normalize();
      zLocal = new THREE.Vector3().crossVectors(xLocal, yLocal).normalize();

      const rotMat = new THREE.Matrix4().makeBasis(xLocal, yLocal, zLocal);
      return new THREE.Euler().setFromRotationMatrix(rotMat, 'XYZ');
    }
  }

  let u0 = localLobes[0].clone();
  if (orbitalType === 'sp3') u0 = new THREE.Vector3(1, 1, 1).normalize();
  else if (orbitalType === 'sp2' || orbitalType === 'sp') u0 = new THREE.Vector3(1, 0, 0);
  else if (orbitalType === 'sp3d' || orbitalType === 'sp3d2') u0 = new THREE.Vector3(0, 0, 1);

  // Sample 24 spherical directions using Fibonacci spiral + 8 roll angles
  let minEnergy = Infinity;
  let bestQuat = new THREE.Quaternion();

  const samples = 24;
  const phiGolden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < samples; i++) {
    const y = 1 - (i / (samples - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = phiGolden * i;
    const dir = new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius).normalize();

    const alignQuat = new THREE.Quaternion().setFromUnitVectors(u0, dir);

    for (let r = 0; r < 8; r++) {
      const roll = (r * 2 * Math.PI) / 8;
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(dir, roll);
      const testQuat = rollQuat.clone().multiply(alignQuat);

      const energy = evaluateRepulsion(testQuat);
      if (energy < minEnergy) {
        minEnergy = energy;
        bestQuat = testQuat;
      }
    }
  }

  return new THREE.Euler().setFromQuaternion(bestQuat, 'XYZ');
}
