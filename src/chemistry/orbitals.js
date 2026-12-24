/**
 * Single source of truth for every orbital: lobes, nodal surfaces,
 * geometry and teaching text. The 3D meshes, the picker icons, the overlap
 * detection and the auto-arrange code all read this table.
 *
 * Lobe kinds: 'hybrid' (σ), 'p', 'd', and 'free' for the unhybridized p
 * orbitals left over on sp and sp² atoms.
 */
const S2 = Math.SQRT1_2;
const S3 = 1 / Math.sqrt(3);
const C120 = Math.cos((2 * Math.PI) / 3);
const S120 = Math.sin((2 * Math.PI) / 3);

const X = [1, 0, 0];
const Y = [0, 1, 0];
const Z = [0, 0, 1];
const neg = (d) => d.map((v) => (v === 0 ? 0 : -v));

const hybrid = (...dirs) => dirs.map((d) => ({ d, kind: 'hybrid' }));
const pair = (d, kind) => [{ d, kind }, { d: neg(d), kind }];
const clover = (a, b) => [...pair(a, 'd'), ...pair(b, 'd')];
const TRIGONAL = [X, [C120, S120, 0], [C120, -S120, 0]];

export const ORBITALS = {
  none: {
    label: '∅', html: '∅', group: 'atomic', hint: 'Nucleus only', lobes: [],
    desc: 'Only the nucleus is shown. Pick an orbital to see its shape.'
  },
  s: {
    label: 's', html: 's', group: 'atomic', hint: 'Sphere', lobes: [],
    desc: '<b>s orbital (l = 0).</b> Spherically symmetric with no angular nodes. The chance of finding the electron at a distance r is the same in every direction.'
  },
  px: {
    label: 'px', html: 'p<sub>x</sub>', group: 'atomic', hint: 'Along X', lobes: pair(X, 'p'),
    nodes: [X], nodeText: '1 nodal plane (YZ)',
    desc: '<b>p<sub>x</sub> orbital (l = 1).</b> Two lobes along X. Unhybridized, so it can overlap side-on in a π bond.'
  },
  py: {
    label: 'py', html: 'p<sub>y</sub>', group: 'atomic', hint: 'Along Y', lobes: pair(Y, 'p'),
    nodes: [Y], nodeText: '1 nodal plane (XZ)',
    desc: '<b>p<sub>y</sub> orbital (l = 1).</b> Two lobes along Y. Unhybridized, so it can overlap side-on in a π bond.'
  },
  pz: {
    label: 'pz', html: 'p<sub>z</sub>', group: 'atomic', hint: 'Along Z', lobes: pair(Z, 'p'),
    nodes: [Z], nodeText: '1 nodal plane (XY)',
    desc: '<b>p<sub>z</sub> orbital (l = 1).</b> Two lobes along Z. Unhybridized, so it can overlap side-on in a π bond.'
  },
  p_all: {
    label: 'p×3', html: 'p<sub>xyz</sub>', group: 'atomic', hint: 'All three p',
    lobes: [...pair(X, 'p'), ...pair(Y, 'p'), ...pair(Z, 'p')],
    nodes: [X, Y, Z], nodeText: '3 nodal planes',
    desc: '<b>All three p orbitals.</b> A degenerate set at right angles to each other. Filled with 6 electrons, they add up to a spherical subshell.'
  },
  sp: {
    label: 'sp', html: 'sp', group: 'hybrid', hint: 'Linear, 180°',
    lobes: [...hybrid(X, neg(X)), ...pair(Y, 'free'), ...pair(Z, 'free')],
    shape: { name: 'Linear', angle: '180°', edges: [[0, 1]], faces: [] },
    desc: '<b>sp hybrid.</b> One s and one p mix into 2 lobes at 180°. Two p orbitals stay unhybridized and can form two π bonds, as in acetylene.'
  },
  sp2: {
    label: 'sp²', html: 'sp²', group: 'hybrid', hint: 'Trigonal, 120°',
    lobes: [...hybrid(...TRIGONAL), ...pair(Z, 'free')],
    shape: { name: 'Trigonal planar', angle: '120°', edges: [[0, 1], [1, 2], [2, 0]], faces: [[0, 1, 2]] },
    desc: '<b>sp² hybrid.</b> One s and two p mix into 3 lobes in a plane at 120°. The remaining p orbital is perpendicular and can form a π bond, as in ethylene.'
  },
  sp3: {
    label: 'sp³', html: 'sp³', group: 'hybrid', hint: 'Tetrahedral, 109.5°',
    lobes: hybrid([S3, S3, S3], [-S3, -S3, S3], [-S3, S3, -S3], [S3, -S3, -S3]),
    shape: {
      name: 'Tetrahedral', angle: '109.5°',
      edges: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]],
      faces: [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]]
    },
    desc: '<b>sp³ hybrid.</b> One s and three p mix into 4 equal lobes at 109.5°, as in methane and water.'
  },
  sp3d: {
    label: 'sp³d', html: 'sp³d', group: 'hybrid', hint: 'Bipyramid, 90°/120°',
    lobes: hybrid(...TRIGONAL, Z, neg(Z)),
    shape: {
      name: 'Trigonal bipyramidal', angle: '90° and 120°',
      edges: [[0, 1], [1, 2], [2, 0], [3, 0], [3, 1], [3, 2], [4, 0], [4, 1], [4, 2]],
      faces: [[3, 0, 1], [3, 1, 2], [3, 2, 0], [4, 1, 0], [4, 2, 1], [4, 0, 2]]
    },
    desc: '<b>sp³d hybrid.</b> 5 lobes: 3 equatorial at 120° and 2 axial at 90°, as in PCl₅.'
  },
  sp3d2: {
    label: 'sp³d²', html: 'sp³d²', group: 'hybrid', hint: 'Octahedral, 90°',
    lobes: hybrid(X, neg(X), Y, neg(Y), Z, neg(Z)),
    shape: {
      name: 'Octahedral', angle: '90°',
      edges: [[0, 2], [2, 1], [1, 3], [3, 0], [4, 0], [4, 2], [4, 1], [4, 3], [5, 0], [5, 2], [5, 1], [5, 3]],
      faces: [[4, 0, 2], [4, 2, 1], [4, 1, 3], [4, 3, 0], [5, 2, 0], [5, 1, 2], [5, 3, 1], [5, 0, 3]]
    },
    desc: '<b>sp³d² hybrid.</b> 6 equal lobes along ±X, ±Y and ±Z at 90°, as in SF₆.'
  },
  dxy: {
    label: 'dxy', html: 'd<sub>xy</sub>', group: 'd', hint: 'Between X and Y',
    lobes: clover([S2, S2, 0], [-S2, S2, 0]), nodes: [Y, X], nodeText: '2 nodal planes (XZ, YZ)',
    desc: '<b>d<sub>xy</sub> orbital (l = 2).</b> 4 lobes in the XY plane, between the axes. Nodal planes: XZ and YZ.'
  },
  dxz: {
    label: 'dxz', html: 'd<sub>xz</sub>', group: 'd', hint: 'Between X and Z',
    lobes: clover([S2, 0, S2], [-S2, 0, S2]), nodes: [Z, X], nodeText: '2 nodal planes (XY, YZ)',
    desc: '<b>d<sub>xz</sub> orbital (l = 2).</b> 4 lobes in the XZ plane, between the axes. Nodal planes: XY and YZ.'
  },
  dyz: {
    label: 'dyz', html: 'd<sub>yz</sub>', group: 'd', hint: 'Between Y and Z',
    lobes: clover([0, S2, S2], [0, -S2, S2]), nodes: [Z, Y], nodeText: '2 nodal planes (XY, XZ)',
    desc: '<b>d<sub>yz</sub> orbital (l = 2).</b> 4 lobes in the YZ plane, between the axes. Nodal planes: XY and XZ.'
  },
  dx2y2: {
    label: 'dx²−y²', html: 'd<sub>x²−y²</sub>', group: 'd', hint: 'Along X and Y',
    lobes: clover(X, Y), nodes: [[S2, S2, 0], [S2, -S2, 0]], nodeText: '2 nodal planes at 45°',
    desc: '<b>d<sub>x²−y²</sub> orbital (l = 2).</b> 4 lobes along the X and Y axes. Nodal planes: the two at 45° between them.'
  },
  dz2: {
    label: 'dz²', html: 'd<sub>z²</sub>', group: 'd', hint: 'Along Z, with ring',
    lobes: pair(Z, 'd'),
    torus: true, cones: true, nodeText: '2 nodal cones (54.7°)',
    desc: '<b>d<sub>z²</sub> orbital (l = 2).</b> Two lobes along Z and a ring in the XY plane. Nodal surfaces: two cones at 54.7° from Z.'
  }
};

export const ORBITAL_GROUPS = [
  { id: 'hybrid', name: 'Hybrid' },
  { id: 'atomic', name: 's and p' },
  { id: 'd', name: 'd' }
];

export const orbitalData = (id) => ORBITALS[id] || ORBITALS.none;
export const hasNodes = (id) => !!orbitalData(id).nodeText;
export const isHybrid = (id) => orbitalData(id).group === 'hybrid';

/** Lobes that can hold a σ bond (everything except leftover p orbitals). */
export const sigmaLobes = (id) => orbitalData(id).lobes.filter((l) => l.kind !== 'free');

/** Named p axes that can take part in side-on (π) overlap. */
const P_AXES = {
  sp: { pz: Z, py: Y }, sp2: { pz: Z },
  px: { px: X }, py: { py: Y }, pz: { pz: Z },
  p_all: { pz: Z, py: Y, px: X }
};
export const pAxes = (id) => P_AXES[id] || {};
