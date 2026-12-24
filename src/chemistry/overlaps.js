/**
 * Side-on orbital overlap (π, δ).
 *
 * Links store which orbitals overlap, never fixed coordinates, so turning or moving an
 * atom changes the result at once. Only the geometry counts: parallel orbitals overlap, and a
 * large twist breaks the overlap. Phase is deliberately left out of this model.
 */
import { orbitalData } from './orbitals.js';
import { direction, pDirs, worldDir } from './geometry.js';

const PEAK = 1.05;           // distance from the nucleus to the middle of a lobe head
const PARALLEL = 0.65;       // |cos| above which p orbitals count as parallel
const MAX_DISTANCE = 4.5;

const peak = (atom, dir) => atom.position.clone().addScaledVector(dir, PEAK);
const inRange = (a, b) => {
  const d = a.position.distanceTo(b.position);
  return d > 0.4 && d <= MAX_DISTANCE;
};

/** p–p overlap between one named p axis on each atom, or null when they are not side-on. */
export function ppOverlap(a, b, axisA, axisB) {
  const dirA = pDirs(a)[axisA];
  const dirB = pDirs(b)[axisB];
  if (!dirA || !dirB || !inRange(a, b)) return null;

  const u = direction(a, b);
  const cos = dirA.dot(dirB);
  if (Math.abs(dirA.dot(u)) > PARALLEL || Math.abs(dirB.dot(u)) > PARALLEL || Math.abs(cos) < PARALLEL) return null;

  const across = cos > 0 ? dirB : dirB.clone().negate(); // the lobe of b on the same side as dirA
  return {
    type: 'pi',
    normal: dirA.clone().add(across).normalize(),
    label: `π(${axisA}–${axisB})`,
    pairs: [
      { from: peak(a, dirA), to: peak(b, across) },
      { from: peak(a, dirA.clone().negate()), to: peak(b, across.clone().negate()) }
    ]
  };
}

function lobesOf(atom, kinds) {
  return orbitalData(atom.orbital).lobes
    .filter((l) => kinds.includes(l.kind))
    .map((l) => worldDir(atom, l.d));
}

/** Component of a lobe direction at right angles to the bond. */
const lateral = (dir, u) => dir.clone().addScaledVector(u, -dir.dot(u)).normalize();

/** The two lobes, one on each side of the bond, that take part in side-on overlap toward `u`. */
function facingPair(atom, u) {
  const d = lobesOf(atom, ['d']);
  const side = d.length
    ? d.filter((l) => l.dot(u) > 0.15)
    : lobesOf(atom, ['p', 'free']).filter((l) => Math.abs(l.dot(u)) < PARALLEL);
  if (side.length < 2) return null;
  const [one] = side;
  const facing = (l) => lateral(l, u).dot(lateral(one, u));
  const other = side.reduce((best, l) => (facing(l) < facing(best) ? l : best));
  return facing(other) < -0.5 ? [one, other] : null;
}

const D_NORMAL = { dxz: [0, 1, 0], dyz: [1, 0, 0] };

/** Overlap that involves at least one d orbital: π(p–d), π(d–d) or δ(d–d). */
export function dOverlap(a, b) {
  if (!inRange(a, b)) return null;
  const dA = lobesOf(a, ['d']);
  const dB = lobesOf(b, ['d']);
  if (!dA.length && !dB.length) return null;

  const u = direction(a, b);
  const names = `${orbitalData(a.orbital).label}–${orbitalData(b.orbital).label}`;

  if (dA.length === 4 && dB.length === 4) {
    const nA = worldDir(a, D_NORMAL[a.orbital] || [0, 0, 1]);
    const nB = worldDir(b, D_NORMAL[b.orbital] || [0, 0, 1]);
    if (Math.abs(u.dot(nA)) >= PARALLEL && Math.abs(u.dot(nB)) >= PARALLEL) {
      const matched = dA.map((l) => ({ l, other: dB.reduce((best, m) => (m.dot(l) > best.dot(l) ? m : best)) }));
      if (matched.some((m) => m.l.dot(m.other) < 0.8)) return null;
      return {
        type: 'delta',
        normal: lateral(dA[0], u),
        label: `δ(${names})`,
        pairs: matched.map((m) => ({ from: peak(a, m.l), to: peak(b, m.other) }))
      };
    }
  }

  const pA = facingPair(a, u);
  const pB = facingPair(b, u.clone().negate());
  if (!pA || !pB) return null;
  const cos = lateral(pA[0], u).dot(lateral(pB[0], u));
  if (Math.abs(cos) < 0.55) return null;
  if (cos < 0) pB.reverse();
  return {
    type: 'pi',
    normal: lateral(pA[0], u),
    label: `π(${names})`,
    pairs: pA.map((l, i) => ({ from: peak(a, l), to: peak(b, pB[i]) }))
  };
}

/** Current state of a stored link, or null when the overlap is broken. */
export function resolveLink(molecule, link) {
  const a = molecule.atom(link.a);
  const b = molecule.atom(link.b);
  if (!a || !b) return null;
  return link.axisA ? ppOverlap(a, b, link.axisA, link.axisB) : dOverlap(a, b);
}

/** All overlaps two atoms could form right now, as link descriptions. */
export function findOverlaps(a, b) {
  if (dOverlap(a, b)) return [{ a: a.id, b: b.id }];

  const candidates = [];
  for (const axisA of Object.keys(pDirs(a))) {
    for (const axisB of Object.keys(pDirs(b))) {
      const overlap = ppOverlap(a, b, axisA, axisB);
      if (overlap) candidates.push({ axisA, axisB, cos: Math.abs(pDirs(a)[axisA].dot(pDirs(b)[axisB])) });
    }
  }
  candidates.sort((p, q) => q.cos - p.cos);
  const usedA = new Set();
  const usedB = new Set();
  const found = [];
  for (const c of candidates) {
    if (usedA.has(c.axisA) || usedB.has(c.axisB)) continue;
    usedA.add(c.axisA);
    usedB.add(c.axisB);
    found.push({ a: a.id, b: b.id, axisA: c.axisA, axisB: c.axisB });
  }
  return found;
}
