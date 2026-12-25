/**
 * Textbook examples. Each `build` fills an empty molecule and returns the atom to select.
 * Atoms given without a rotation are turned so their lobes point along their bonds.
 */
import { arrange, vec } from '../chemistry/geometry.js';
import { isHybrid } from '../chemistry/orbitals.js';

const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const S3 = 1 / Math.sqrt(3);
const TETRA = [[S3, S3, S3], [-S3, -S3, S3], [-S3, S3, -S3], [S3, -S3, -S3]];
const TRIGONAL = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

const add = (m, name, position, orbital, more = {}) => m.addAtom({ name, position: vec(position), orbital, ...more });
const hydrogen = (m, name, position, parent, more = {}) => {
  const h = add(m, name, position, 's', { element: 'H', ...more });
  m.addBond(parent.id, h.id, more.color || null);
  return h;
};
const pi = (m, a, b, axis = 'pz', label = null) => m.addLink({ a: a.id, b: b.id, axisA: axis, axisB: axis, label });
const pointAlongBonds = (m) => m.atoms.forEach((a) => isHybrid(a.orbital) && arrange(m, a, { move: false }));

export const PRESETS = [
  {
    id: 'ch4', formula: 'CH₄', name: 'Methane', note: 'sp³, tetrahedral', camera: [0, 2, 7.5],
    build(m) {
      const c = add(m, 'C', [0, 0, 0], 'sp3');
      TETRA.forEach((d, i) => hydrogen(m, `H${i + 1}`, d.map((v) => v * 1.95), c));
      return c;
    }
  },
  {
    id: 'c2h4', formula: 'C₂H₄', name: 'Ethylene', note: 'sp², one π bond', camera: [0, 3, 9],
    build(m) {
      const c1 = add(m, 'C1', [-1.2, 0, 0], 'sp2', { quaternion: turn(0, 0, 0) });
      const c2 = add(m, 'C2', [1.2, 0, 0], 'sp2', { quaternion: turn(0, 0, Math.PI) });
      m.addBond(c1.id, c2.id);
      const dx = 1.95 * 0.5;
      const dy = 1.95 * Math.sin(Math.PI / 3);
      hydrogen(m, 'H1', [-1.2 - dx, dy, 0], c1);
      hydrogen(m, 'H2', [-1.2 - dx, -dy, 0], c1);
      hydrogen(m, 'H3', [1.2 + dx, dy, 0], c2);
      hydrogen(m, 'H4', [1.2 + dx, -dy, 0], c2);
      pi(m, c1, c2);
      return c1;
    }
  },
  {
    id: 'c2h2', formula: 'C₂H₂', name: 'Acetylene', note: 'sp, two π bonds', camera: [0, 3, 9],
    build(m) {
      const c1 = add(m, 'C1', [-1.1, 0, 0], 'sp');
      const c2 = add(m, 'C2', [1.1, 0, 0], 'sp');
      m.addBond(c1.id, c2.id);
      hydrogen(m, 'H1', [-2.6, 0, 0], c1);
      hydrogen(m, 'H2', [2.6, 0, 0], c2);
      pi(m, c1, c2, 'pz');
      pi(m, c1, c2, 'py');
      return c1;
    }
  },
  {
    id: 'benzene', formula: 'C₆H₆', name: 'Benzene', note: 'Delocalized π ring', camera: [0, 4.5, 9.5],
    build(m) {
      const at = (r, t) => [Math.cos(t) * r, Math.sin(t) * r, 0];
      const ring = [];
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 3;
        const c = add(m, `C${i + 1}`, at(1.95, t), 'sp2', { radius: 0.40, quaternion: turn(0, 0, t) });
        ring.push(c);
        hydrogen(m, `H${i + 1}`, at(3.25, t), c);
      }
      ring.forEach((c, i) => m.addBond(c.id, ring[(i + 1) % 6].id));
      m.addLink({ ring: ring.map((c) => c.id), label: 'Delocalized π (6 e⁻)' });
      return ring[0];
    }
  },
  {
    id: 'chair', formula: 'C₆H₁₂', name: 'Cyclohexane, chair', note: 'Strain-free ring', camera: [0, 3.8, 8.5],
    build(m) {
      const ring = [];
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 3;
        const up = i % 2 === 0 ? 1 : -1;
        const [x, y, z] = [Math.cos(t) * 1.65, 0.38 * up, Math.sin(t) * 1.65];
        const c = add(m, `C${i + 1}`, [x, y, z], 'sp3', { radius: 0.40, outline: true });
        ring.push(c);
        hydrogen(m, `H${i + 1}_ax`, [x, y + 1.25 * up, z], c, { radius: 0.24 });
        hydrogen(m, `H${i + 1}_eq`, [x + Math.cos(t) * 1.2, y - 0.35 * up, z + Math.sin(t) * 1.2], c, { radius: 0.24 });
      }
      ring.forEach((c, i) => m.addBond(c.id, ring[(i + 1) % 6].id));
      pointAlongBonds(m);
      return ring[0];
    }
  },
  {
    id: 'boat', formula: 'C₆H₁₂', name: 'Cyclohexane, boat', note: 'Flagpole clash', camera: [0, 3.8, 8.5],
    build(m) {
      const ring = [
        [1.75, 0.55, 0], [1.15, -0.35, 0.95], [-1.15, -0.35, 0.95],
        [-1.75, 0.55, 0], [-1.15, -0.35, -0.95], [1.15, -0.35, -0.95]
      ].map((p, i) => add(m, `C${i + 1}`, p, 'sp3', { radius: 0.40, outline: true }));
      ring.forEach((c, i) => m.addBond(c.id, ring[(i + 1) % 6].id));
      hydrogen(m, 'H_flag1', [0.85, 1.45, 0], ring[0], { color: '#f87171' });
      hydrogen(m, 'H_flag2', [-0.85, 1.45, 0], ring[3], { color: '#f87171' });
      const small = { radius: 0.24 };
      hydrogen(m, 'H1_out', [2.70, 0.85, 0], ring[0], small);
      hydrogen(m, 'H4_out', [-2.70, 0.85, 0], ring[3], small);
      [[1, 1, 1], [2, -1, 1], [4, -1, -1], [5, 1, -1]].forEach(([c, sx, sz], i) => {
        hydrogen(m, `H_base${2 * i + 1}`, [1.45 * sx, -0.65, 1.90 * sz], ring[c], small);
        hydrogen(m, `H_base${2 * i + 2}`, [1.45 * sx, -1.35, 0.50 * sz], ring[c], small);
      });
      pointAlongBonds(m);
      return ring[0];
    }
  },
  {
    id: 'graphene', formula: 'C₄₂', name: 'Graphene', note: 'Three stacked sheets', camera: [0, 6, 13],
    build(m) {
      const r = 1.35;
      const dx = r * Math.sqrt(3);
      const half = dx / 2;
      const sheet = [
        [0, r], [0, -r], [half, r / 2], [-half, r / 2], [half, -r / 2], [-half, -r / 2],
        [dx, r], [dx, -r], [dx + half, r / 2], [dx + half, -r / 2],
        [-dx, r], [-dx, -r], [-dx - half, r / 2], [-dx - half, -r / 2]
      ];
      const layers = [2.8, 0, -2.8].map((y, layer) => sheet.map(([x, z], i) => add(m, `C_L${layer + 1}_${i + 1}`, [x, y, z], 'sp2', {
        radius: 0.32, quaternion: turn(-Math.PI / 2, 0, 0)
      })));
      layers.forEach((atoms, layer) => {
        let labelled = layer !== 1;
        atoms.forEach((a, i) => atoms.slice(i + 1).forEach((b) => {
          const d = a.position.distanceTo(b.position);
          if (d < 0.5 || d > r * 1.08) return;
          m.addBond(a.id, b.id);
          pi(m, a, b, 'pz', labelled ? '' : 'Conjugated π sheet');
          labelled = true;
        }));
      });
      m.atoms.forEach((a) => arrange(m, a, { move: false }));
      return layers[1][0];
    }
  },
  {
    id: 'pcl5', formula: 'PCl₅', name: 'Phosphorus pentachloride', note: 'sp³d, bipyramid', camera: [0, 3, 9.5],
    build(m) {
      const p = add(m, 'P', [0, 0, 0], 'sp3d', { outline: true });
      const cl = (name, position) => m.addBond(p.id, add(m, name, position, 'none').id);
      TRIGONAL.forEach((t, i) => cl(`Cl_eq${i + 1}`, [Math.cos(t) * 2.1, Math.sin(t) * 2.1, 0]));
      cl('Cl_ax1', [0, 0, 2.2]);
      cl('Cl_ax2', [0, 0, -2.2]);
      return p;
    }
  },
  {
    id: 'sf6', formula: 'SF₆', name: 'Sulfur hexafluoride', note: 'sp³d², octahedral', camera: [0, 3, 9.5],
    build(m) {
      const s = add(m, 'S', [0, 0, 0], 'sp3d2', { outline: true });
      [[2.1, 0, 0], [-2.1, 0, 0], [0, 2.1, 0], [0, -2.1, 0], [0, 0, 2.1], [0, 0, -2.1]]
        .forEach((p, i) => m.addBond(s.id, add(m, `F${i + 1}`, p, 'none').id));
      return s;
    }
  },
  {
    id: 'so2', formula: 'SO₂', name: 'Sulfur dioxide', note: 'Resonance, bent', camera: [0, 2.5, 8.5],
    build(m) {
      const s = add(m, 'S', [0, 0.5, 0], 'sp2', { quaternion: turn(0, 0, Math.PI / 2) });
      const x = 1.95 * Math.sin(Math.PI / 3);
      const y = 0.5 - 1.95 * 0.5;
      const o1 = add(m, 'O1', [-x, y, 0], 'sp2', { radius: 0.42, quaternion: turn(0, 0, Math.PI / 6) });
      const o2 = add(m, 'O2', [x, y, 0], 'sp2', { radius: 0.42, quaternion: turn(0, 0, (5 * Math.PI) / 6) });
      m.addBond(s.id, o1.id);
      m.addBond(s.id, o2.id);
      pi(m, s, o1, 'pz', 'π(pπ–pπ)');
      pi(m, s, o2, 'pz', 'π(pπ–dπ)');
      return s;
    }
  },
  {
    id: 'h2o', formula: 'H₂O', name: 'Water', note: 'sp³, two lone pairs', camera: [0, 1.5, 7.5],
    build(m) {
      const o = add(m, 'O', [0, 0, 0], 'sp3');
      hydrogen(m, 'H1', TETRA[1].map((v) => v * 1.95), o);
      hydrogen(m, 'H2', TETRA[3].map((v) => v * 1.95), o);
      return o;
    }
  },
  {
    id: 'h2', formula: 'H₂', name: 'Hydrogen', note: 's–s σ bond', camera: [0, 1.5, 6],
    build(m) {
      const h1 = add(m, 'H1', [-0.975, 0, 0], 's');
      hydrogen(m, 'H2', [0.975, 0, 0], h1);
      return h1;
    }
  },
  {
    id: 'o2', formula: 'O₂', name: 'Oxygen', note: 'sp², one π bond', camera: [0, 2, 7.5],
    build(m) {
      const o1 = add(m, 'O1', [-1.1, 0, 0], 'sp2', { quaternion: turn(0, 0, 0) });
      const o2 = add(m, 'O2', [1.1, 0, 0], 'sp2', { quaternion: turn(0, 0, Math.PI) });
      m.addBond(o1.id, o2.id);
      pi(m, o1, o2);
      return o1;
    }
  },
  {
    id: 'co2', formula: 'CO₂', name: 'Carbon dioxide', note: 'sp, two π bonds at 90°', camera: [0, 2.5, 8.5],
    build(m) {
      const c = add(m, 'C', [0, 0, 0], 'sp', { quaternion: turn(0, 0, 0) });
      const o1 = add(m, 'O1', [-2.1, 0, 0], 'sp2', { quaternion: turn(Math.PI / 2, 0, 0) });
      const o2 = add(m, 'O2', [2.1, 0, 0], 'sp2', { quaternion: turn(0, 0, Math.PI) });
      m.addBond(c.id, o1.id);
      m.addBond(c.id, o2.id);
      m.addLink({ a: c.id, b: o1.id, axisA: 'py', axisB: 'pz' });
      pi(m, c, o2);
      return c;
    }
  },
  {
    id: 'd', formula: '5 × d', name: 'The five d orbitals', note: 'With nodal surfaces', camera: [0, 4.2, 14.5],
    build(m) {
      const atoms = [['3d_xy', 'dxy'], ['3d_xz', 'dxz'], ['3d_yz', 'dyz'], ['3d_x2y2', 'dx2y2'], ['3d_z2', 'dz2']]
        .map(([name, orbital], i) => add(m, name, [(i - 2) * 3.6, 0, 0], orbital, { element: 'X', radius: 0.38, nodes: true }));
      return atoms[2];
    }
  }
];

/** How the Examples tab arranges them. */
export const PRESET_GROUPS = [
  { name: 'Single bonds', ids: ['h2', 'ch4', 'h2o'] },
  { name: 'Double and triple bonds', ids: ['c2h4', 'c2h2', 'o2', 'co2', 'so2'] },
  { name: 'Rings and sheets', ids: ['benzene', 'chair', 'boat', 'graphene'] },
  { name: 'More than four electron pairs', ids: ['pcl5', 'sf6'] },
  { name: 'Atomic orbitals', ids: ['d'] }
];

/** Names accepted by ?preset= and ?demo=, including those used by older links. */
export const PRESET_ALIASES = {
  'sp3-ch4': 'ch4', 'sp2-c2h4': 'c2h4', 'sp-c2h2': 'c2h2', 'd-orbitals': 'd', 'preset-so2': 'so2',
  antibonding: 'c2h4'
};
