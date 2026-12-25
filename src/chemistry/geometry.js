/**
 * Geometry: how orbitals point, and how atoms turn or move so that their
 * lobes line up with their bonds.
 */
import { bondLength } from './elements.js';
import { orbitalData, sigmaLobes, pAxes } from './orbitals.js';

export const vec = (d) => new THREE.Vector3(d[0], d[1], d[2]);
const UNIT_Y = new THREE.Vector3(0, 1, 0);

export const direction = (from, to) => to.position.clone().sub(from.position).normalize();
export const worldDir = (atom, local) => vec(local).applyQuaternion(atom.quaternion);

/** World directions of the atom's σ lobes. */
export const lobeDirs = (atom) => sigmaLobes(atom.orbital).map((l) => worldDir(atom, l.d));

/** World directions of the atom's named p axes: { pz: Vector3, ... }. */
export function pDirs(atom) {
  const out = {};
  for (const [name, local] of Object.entries(pAxes(atom.orbital))) out[name] = worldDir(atom, local);
  return out;
}

/** Gives each direction its own nearest lobe. Returns lobe indexes, or -1 when lobes run out. */
export function matchLobes(dirs, lobes) {
  const pairs = [];
  dirs.forEach((d, i) => lobes.forEach((l, j) => pairs.push([d.dot(l), i, j])));
  pairs.sort((p, q) => q[0] - p[0]);
  const result = dirs.map(() => -1);
  const taken = new Set();
  for (const [, i, j] of pairs) {
    if (result[i] !== -1 || taken.has(j)) continue;
    result[i] = j;
    taken.add(j);
  }
  return result;
}

/** World directions of σ lobes that no bonded neighbor sits on. */
export function freeLobes(molecule, atom) {
  const lobes = lobeDirs(atom);
  const dirs = molecule.neighbors(atom.id).map((n) => direction(atom, n));
  const used = new Set(matchLobes(dirs, lobes));
  return lobes.filter((_, j) => !used.has(j));
}

/**
 * Best orientation for an orbital.
 *   targets: [{ dir, weight }]  directions lobes should point to; the first is met exactly
 *   refs:    [{ local, dir, weight }]  p axes that should be parallel to a world direction
 *   avoid:   [Vector3]          directions the other lobes should stagger against
 *   current: Quaternion         ties are broken in favour of turning less
 */
export function fitRotation(orbital, { targets, refs = [], avoid = [], current = new THREE.Quaternion() }) {
  const lobes = sigmaLobes(orbital).map((l) => vec(l.d));
  if (!lobes.length || !targets.length) return current.clone();

  const t0 = targets[0].dir;
  const flatten = (v) => v.clone().addScaledVector(t0, -v.dot(t0));
  const spinBetween = (from, to) => {
    const a = flatten(from);
    const b = flatten(to);
    if (a.lengthSq() < 1e-4 || b.lengthSq() < 1e-4) return null;
    return Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(t0), a.dot(b));
  };

  let best = null;
  let bestScore = -Infinity;
  const v = new THREE.Vector3();

  const consider = (base, lobeIndex, angle) => {
    const q = new THREE.Quaternion().setFromAxisAngle(t0, angle).multiply(base);
    const world = lobes.map((l) => l.clone().applyQuaternion(q));
    let score = 0.3 * Math.abs(q.dot(current));

    if (targets.length > 1) {
      const others = world.filter((_, j) => j !== lobeIndex);
      const match = matchLobes(targets.slice(1).map((t) => t.dir), others);
      match.forEach((j, i) => { score += j < 0 ? -5 : targets[i + 1].weight * others[j].dot(targets[i + 1].dir); });
    }
    for (const r of refs) score += (r.weight || 1000) * v.copy(r.local).applyQuaternion(q).dot(r.dir);
    if (avoid.length) {
      world.forEach((l, j) => {
        if (j !== lobeIndex) score -= Math.max(...avoid.map((a) => a.dot(l)));
      });
    }
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = q;
    }
  };

  const steps = targets.length > 1 || refs.length ? 0 : 72;
  lobes.forEach((lobe, i) => {
    const fromCurrent = lobe.clone().applyQuaternion(current);
    const base = new THREE.Quaternion().setFromUnitVectors(fromCurrent, t0).multiply(current);
    consider(base, i, 0);
    for (const t of targets.slice(1)) {
      lobes.forEach((other, j) => {
        if (j === i) return;
        const spin = spinBetween(other.clone().applyQuaternion(base), t.dir);
        if (spin !== null) consider(base, i, spin);
      });
    }
    for (const r of refs) {
      const spin = spinBetween(r.local.clone().applyQuaternion(base), r.dir);
      if (spin !== null) consider(base, i, spin);
    }
    for (let s = 1; s < steps; s++) consider(base, i, (s * 2 * Math.PI) / steps);
  });
  return best.normalize();
}

/** p axes of `atom` that must stay parallel to the partner across each existing π link. */
export function linkRefs(molecule, atom) {
  const refs = [];
  for (const link of molecule.linksOf(atom.id)) {
    const mine = link.a === atom.id ? link.axisA : link.axisB;
    const theirs = link.a === atom.id ? link.axisB : link.axisA;
    const partner = molecule.atom(link.a === atom.id ? link.b : link.a);
    const local = pAxes(atom.orbital)[mine];
    const dir = partner && pDirs(partner)[theirs];
    if (local && dir) refs.push({ local: vec(local), dir });
  }
  return refs;
}

/**
 * What each lobe of an atom is for, in table order: 'sigma' or 'pi'. Hybrid lobes make σ bonds.
 * Unhybridized p and d orbitals overlap side-on in π bonds, except one that points straight
 * along a bond, such as the p orbital of F in HF.
 */
export function lobeRoles(molecule, atom) {
  const { lobes } = orbitalData(atom.orbital);
  if (lobes.every((l) => l.kind === 'hybrid')) return lobes.map(() => 'sigma');
  const bonds = molecule.neighbors(atom.id).map((n) => direction(atom, n));
  const onBond = (l) => bonds.some((d) => Math.abs(d.dot(worldDir(atom, l.d))) > 0.9);
  const dBonded = lobes.some((l) => l.kind === 'd' && onBond(l));
  return lobes.map((l) => {
    if (l.kind === 'hybrid') return 'sigma';
    if (l.kind === 'free') return 'pi';
    return (l.kind === 'd' ? dBonded : onBond(l)) ? 'sigma' : 'pi';
  });
}

/**
 * Local direction to draw each lobe in: along its bond for hybrid lobes that hold one, so a
 * lobe stays on its bond even when the angles are not ideal. Null means the ideal direction.
 */
export function lobeLines(molecule, atom) {
  const { lobes } = orbitalData(atom.orbital);
  const lines = lobes.map(() => null);
  const hybrid = lobes.map((l, i) => i).filter((i) => lobes[i].kind === 'hybrid');
  if (!hybrid.length) return lines;
  const back = atom.quaternion.clone().invert();
  const dirs = molecule.neighbors(atom.id).map((n) => direction(atom, n).applyQuaternion(back));
  matchLobes(dirs, hybrid.map((i) => vec(lobes[i].d))).forEach((j, k) => {
    if (j < 0) return;
    const i = hybrid[j];
    if (dirs[k].dot(vec(lobes[i].d)) < 0.9999) lines[i] = dirs[k].toArray().map((v) => Number(v.toFixed(3)));
  });
  return lines;
}

/** The rotation that best carries one list of directions onto another. */
export function followRotation(from, to) {
  if (from.length === 1) return new THREE.Quaternion().setFromUnitVectors(from[0], to[0]);
  const q = new THREE.Quaternion();
  const turned = new THREE.Vector3();
  for (let i = 0; i < 60; i++) {
    const error = new THREE.Vector3();
    from.forEach((d, k) => error.add(turned.copy(d).applyQuaternion(q).cross(to[k])));
    const size = error.length() / from.length;
    if (size < 1e-7) break;
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(error.normalize(), size)).normalize();
  }
  return q;
}

/** Rigidly rotates a set of atoms about a point. */
export function rotateAtoms(molecule, ids, pivot, q) {
  for (const id of ids) {
    const a = molecule.atom(id);
    a.position.sub(pivot).applyQuaternion(q).add(pivot);
    a.quaternion.premultiply(q).normalize();
  }
}

/**
 * Turns an atom so its lobes point along its bonds and its p orbitals stay parallel
 * to their π partners. With `move`, the attached groups then swing onto the ideal
 * lobe directions; atoms held in a ring stay where they are.
 * Returns false when there are more neighbors than lobes.
 */
export function arrange(molecule, atom, { move = true, anchor = null } = {}) {
  const neighbors = molecule.neighbors(atom.id);
  const lobeCount = sigmaLobes(atom.orbital).length;
  if (!neighbors.length || !lobeCount) return true;
  if (neighbors.length > lobeCount) return false;

  const branches = neighbors.map((n) => {
    const ids = molecule.fragment(n.id, atom.id);
    const ring = neighbors.some((m) => m !== n && ids.has(m.id));
    ids.delete(atom.id);
    const linked = molecule.linksBetween(atom.id, n.id).length > 0;
    return { atom: n, ids, ring, rank: (n.id === anchor ? 1e6 : 0) + (ring ? 1e5 : 0) + (linked ? 1e4 : 0) + ids.size };
  }).sort((p, q) => q.rank - p.rank);

  const refs = linkRefs(molecule, atom);
  if (!refs.length) {
    // No π link yet: still line leftover p orbitals up with the first neighbor that has one.
    const mine = Object.values(pAxes(atom.orbital))[0];
    const partner = branches.map((b) => Object.values(pDirs(b.atom))[0]).find(Boolean);
    const fixed = branches.length > 1 && (branches[0].ring || !move);
    if (mine && partner) refs.push({ local: vec(mine), dir: partner, weight: fixed ? 1 : 1000 });
  }

  atom.quaternion.copy(fitRotation(atom.orbital, {
    targets: branches.map((b) => ({ dir: direction(atom, b.atom), weight: b.ring ? 10 : 3 })),
    refs,
    current: atom.quaternion
  }));
  if (!move) return true;

  const lobes = lobeDirs(atom);
  const dirs = branches.map((b) => direction(atom, b.atom));
  const match = matchLobes(dirs, lobes);
  branches.forEach((b, i) => {
    if (i === 0 || b.ring) return;
    rotateAtoms(molecule, b.ids, atom.position, new THREE.Quaternion().setFromUnitVectors(dirs[i], lobes[match[i]]));
  });
  return true;
}

/** Position and orientation for a new atom bonded along `dir`. */
export function attachment(molecule, parent, dir, element, orbital) {
  const back = dir.clone().negate();
  const refs = [];
  const childP = Object.values(pAxes(orbital))[0];
  const parentP = Object.values(pDirs(parent))[0];
  if (childP && parentP && orbitalData(orbital).group === 'hybrid') refs.push({ local: vec(childP), dir: parentP });

  const avoid = lobeDirs(parent).filter((l) => l.dot(dir) < 0.9);
  return {
    position: parent.position.clone().addScaledVector(dir, bondLength(parent.element, element)),
    quaternion: fitRotation(orbital, { targets: [{ dir: back, weight: 1 }], refs, avoid: refs.length ? [] : avoid })
  };
}
