/**
 * Editor: the one place that changes state. Views call its methods and redraw on 'change'.
 *
 * Every method that edits the molecule runs inside `transact`, which records exactly one
 * undo step and emits exactly one 'change', however many atoms it touches.
 *
 * Events: 'change', 'toast' ({ message, tone }), 'camera' ({ position, target } or 'fit' / { focus })
 */
import { EventEmitter } from '../core/EventEmitter.js';
import { History } from '../core/History.js';
import { Molecule } from '../chemistry/Molecule.js';
import { ELEMENTS, elementData, usualBonds, bondLength } from '../chemistry/elements.js';
import { ORBITALS, orbitalData, sigmaLobes, pAxes, isHybrid, hasNodes } from '../chemistry/orbitals.js';
import {
  arrange, attachment, direction, followRotation, freeLobes, lobeDirs, matchLobes, pDirs, rotateAtoms, vec
} from '../chemistry/geometry.js';
import { findOverlaps, resolveLink } from '../chemistry/overlaps.js';
import { PRESETS } from './presets.js';

export const TOOLS = ['select', 'rotate', 'build', 'bond', 'box'];
/** Degrees that the ring handles and arrow keys turn by. */
export const TURN_STEP = 15;
const PI_HYBRID = ['sp3', 'sp2', 'sp'];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export class Editor extends EventEmitter {
  constructor() {
    super();
    this.molecule = new Molecule();
    this.history = new History();
    this.selection = new Set();
    this.tool = 'select';
    this.build = { element: 'C', orbital: 'sp3' };
    this.buildOrbitals = Object.fromEntries(Object.entries(ELEMENTS).map(([k, e]) => [k, e.orbitals[0]]));
    this.view = { scale: 1, opacity: 0.22, backLobes: false, freeP: true, labels: true };
    this.light = false;
    this._depth = 0;
    this._gesture = null;
    this._poses = null;
  }

  // ---------------------------------------------------------------- state
  get selected() {
    return this.molecule.atoms.filter((a) => this.selection.has(a.id));
  }

  /** First atom that was selected. */
  get primary() {
    for (const id of this.selection) return this.molecule.atom(id);
    return null;
  }

  transact(edit) {
    if (this._depth || this._gesture) {
      const result = edit();
      if (!this._depth) this._changed();
      return result;
    }
    const before = this.molecule.serialize();
    this._depth++;
    let result;
    try {
      result = edit();
    } finally {
      this._depth--;
      if (this.molecule.serialize() !== before) this.history.push(before);
      this._changed();
    }
    return result;
  }

  /** Groups a drag into one undo step. */
  beginGesture() {
    if (this._gesture) return;
    this._gesture = this.molecule.serialize();
    this._poses = this._savePoses();
  }

  endGesture() {
    const before = this._gesture;
    this._gesture = null;
    this._poses = null;
    if (before && this.molecule.serialize() !== before) {
      this.history.push(before);
      this._changed();
    }
  }

  /** Puts everything back as it was when the drag began. */
  cancelGesture() {
    const before = this._gesture;
    this._gesture = null;
    this._poses = null;
    if (before && this.molecule.serialize() !== before) {
      this.molecule.restore(before);
      this._changed();
    }
  }

  _changed() {
    for (const id of this.selection) if (!this.molecule.atom(id)) this.selection.delete(id);
    // A link needs its p axes; changing an orbital can take them away.
    this.molecule.links = this.molecule.links.filter((l) => {
      if (l.ring) return l.ring.every((id) => pAxes(this.molecule.atom(id).orbital).pz);
      const a = this.molecule.atom(l.a).orbital;
      const b = this.molecule.atom(l.b).orbital;
      if (l.axisA) return pAxes(a)[l.axisA] && pAxes(b)[l.axisB];
      return ORBITALS[a].group === 'd' || ORBITALS[b].group === 'd';
    });
    this.emit('change');
  }

  _travel(json) {
    if (!json) return false;
    this.molecule.restore(json);
    this._changed();
    return true;
  }

  undo() {
    if (this._gesture) return false;
    return this._travel(this.history.undo(this.molecule.serialize()));
  }

  redo() {
    if (this._gesture) return false;
    return this._travel(this.history.redo(this.molecule.serialize()));
  }

  toast(message, tone = 'info') {
    this.emit('toast', { message, tone });
  }

  // ---------------------------------------------------------------- tools and view
  setTool(tool) {
    this.tool = tool;
    this.emit('change');
  }

  setBuild(element, orbital = this.buildOrbitals[element]) {
    this.build = { element, orbital };
    this.buildOrbitals[element] = orbital;
    this.setTool('build');
  }

  /** Picks an element to build with. Picking it again moves on to its next orbital. */
  pickElement(element) {
    const { orbitals } = elementData(element);
    const again = this.tool === 'build' && this.build.element === element;
    this.setBuild(element, again ? orbitals[(orbitals.indexOf(this.build.orbital) + 1) % orbitals.length] : undefined);
  }

  setView(patch) {
    Object.assign(this.view, patch);
    this.emit('change');
  }

  setLight(light) {
    this.light = light;
    this.emit('change');
  }

  // ---------------------------------------------------------------- selection
  select(ids, { toggle = false, add = false } = {}) {
    const list = ids === null ? [] : [].concat(ids);
    if (!toggle && !add) this.selection.clear();
    for (const id of list) {
      if (toggle && this.selection.has(id)) this.selection.delete(id);
      else this.selection.add(id);
    }
    if (!this._depth) this.emit('change');
  }

  selectAll() {
    this.select(this.molecule.atoms.map((a) => a.id));
  }

  selectElement(element, options) {
    this.select(this.molecule.atoms.filter((a) => a.element === element).map((a) => a.id), options);
  }

  // ---------------------------------------------------------------- building
  /** Places an unbonded atom at a point. */
  placeAtom(position, { element, orbital } = this.build) {
    return this.transact(() => {
      const atom = this.molecule.addAtom({ element, orbital, position });
      this.select(atom.id);
      return atom;
    });
  }

  /** Bonds a new atom along a free lobe of `parent`. */
  attachAtom(parent, dir, { element, orbital } = this.build) {
    return this.transact(() => {
      const atom = this.molecule.addAtom({ element, orbital, ...attachment(this.molecule, parent, dir, element, orbital) });
      this.molecule.addBond(parent.id, atom.id);
      return atom;
    });
  }

  /**
   * Where the next atom on `atom` would go, or why it cannot. `near` is a world
   * direction used to choose among the free lobes.
   */
  attachPoint(atom, near) {
    if (atom.orbital === 'none') return { reason: `Give ${atom.name} an orbital first` };
    if (atom.orbital === 's') {
      return this.molecule.neighbors(atom.id).length
        ? { reason: `${atom.name} already has its one bond` }
        : { dir: near.clone().normalize() };
    }
    const free = freeLobes(this.molecule, atom);
    const single = elementData(atom.element).valence === 1 && this.molecule.neighbors(atom.id).length > 0;
    if (!free.length || single) return { reason: `${atom.name} has no free lobe left` };
    return { dir: free.reduce((best, d) => (d.dot(near) > best.dot(near) ? d : best)) };
  }

  /** Build-tool click on an atom or one of its lobes. */
  buildOn(atom, near) {
    if (atom.orbital === 'none') {
      return this.transact(() => {
        atom.orbital = elementData(atom.element).orbitals[0];
        this.select(atom.id);
        return atom;
      });
    }
    const point = this.attachPoint(atom, near);
    if (point.reason) {
      this.toast(point.reason, 'warn');
      return null;
    }
    return this.transact(() => {
      const added = this.attachAtom(atom, point.dir);
      this.select(added.id);
      return added;
    });
  }

  hydrogensNeeded(atom) {
    if (atom.element === 'H' || !elementData(atom.element).valence) return 0;
    const orbital = atom.orbital === 'none' ? elementData(atom.element).orbitals[0] : atom.orbital;
    const lobes = sigmaLobes(orbital).length - this.molecule.neighbors(atom.id).length;
    return Math.max(0, Math.min(lobes, usualBonds(atom.element, orbital) - this.molecule.usedValence(atom.id)));
  }

  /** Completes the usual number of bonds with hydrogen, on the selection or on every atom. */
  fillHydrogens() {
    const targets = this.selection.size ? this.selected : [...this.molecule.atoms];
    let added = 0;
    this.transact(() => {
      for (const atom of targets) {
        const count = this.hydrogensNeeded(atom);
        if (count && atom.orbital === 'none') atom.orbital = elementData(atom.element).orbitals[0];
        for (let i = 0; i < count; i++) {
          const [dir] = freeLobes(this.molecule, atom);
          this.attachAtom(atom, dir, { element: 'H', orbital: 's' });
          added++;
        }
      }
    });
    this.toast(added ? `Added ${plural(added, 'hydrogen')}` : 'No atom here needs more hydrogens');
    return added;
  }

  deleteSelected() {
    const ids = [...this.selection];
    if (!ids.length) return;
    this.transact(() => ids.forEach((id) => this.molecule.removeAtom(id)));
    this.toast(`Deleted ${plural(ids.length, 'atom')}`);
  }

  /** Copies the selection with the bonds and π links inside it. */
  duplicateSelected() {
    const atoms = this.selected;
    if (!atoms.length) return;
    this.transact(() => {
      const box = new THREE.Box3().setFromPoints(this.molecule.atoms.map((a) => a.position));
      const left = Math.min(...atoms.map((a) => a.position.x));
      const shift = new THREE.Vector3(box.max.x - left + 3, 0, 0);
      const map = new Map();
      for (const a of atoms) {
        const copy = this.molecule.addAtom({ ...a, name: undefined, position: a.position.clone().add(shift) });
        map.set(a.id, copy.id);
      }
      for (const b of [...this.molecule.bonds]) {
        if (map.has(b.a) && map.has(b.b)) this.molecule.addBond(map.get(b.a), map.get(b.b), b.color, b.usual);
      }
      for (const { id, ...l } of [...this.molecule.links]) {
        if (l.ring) {
          if (l.ring.every((x) => map.has(x))) this.molecule.addLink({ ...l, ring: l.ring.map((x) => map.get(x)) });
        } else if (map.has(l.a) && map.has(l.b)) {
          this.molecule.addLink({ ...l, a: map.get(l.a), b: map.get(l.b) });
        }
      }
      this.select([...map.values()]);
    });
    this.emit('camera', 'fit');
  }

  clear() {
    this.transact(() => this.molecule.clear());
  }

  loadPreset(id) {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return false;
    this.transact(() => {
      this.molecule.clear();
      const focus = preset.build(this.molecule);
      this.select(focus ? focus.id : null);
    });
    this.emit('camera', { position: vec(preset.camera), target: new THREE.Vector3() });
    return true;
  }

  // ---------------------------------------------------------------- orbitals
  setOrbital(orbital) {
    const skipped = [];
    this.transact(() => {
      for (const atom of this.selected) {
        const neighbors = this.molecule.neighbors(atom.id).length;
        if (isHybrid(orbital) && neighbors > sigmaLobes(orbital).length) {
          skipped.push(atom.name);
          continue;
        }
        atom.orbital = orbital;
        if (isHybrid(orbital)) arrange(this.molecule, atom);
      }
    });
    if (skipped.length) {
      const text = skipped.length > 3 ? `${skipped.length} atoms have` : `${skipped.join(', ')} ${skipped.length > 1 ? 'have' : 'has'}`;
      this.toast(`${text} too many bonds for ${orbitalData(orbital).label}`, 'warn');
    }
  }

  /**
   * Gives the selected atoms their ideal shape again: attached groups swing back onto the lobes,
   * bonds return to their usual length and p orbitals line up for π bonds. Rings keep their shape.
   */
  restoreShape() {
    const state = this.shapeState();
    if (state !== 'off') {
      this.toast(state ? 'The shape is already ideal' : 'Select a bonded atom first', state ? 'info' : 'warn');
      return;
    }
    this.transact(() => this._shapeTargets().forEach((a) => this._idealize(a)));
    this.toast('Restored the ideal shape');
  }

  /** 'off' when restoring would improve a selected atom, 'on' when not, null when nothing is bonded. */
  shapeState() {
    const atoms = this._shapeTargets();
    if (!atoms.length) return null;
    const strain = () => atoms.reduce((sum, a) => sum + this._strain(a), 0);
    const before = strain();
    if (before < 1) return 'on';
    const poses = this._savePoses();
    atoms.forEach((a) => this._idealize(a));
    const after = strain();
    for (const a of this.molecule.atoms) {
      a.position.copy(poses.get(a.id).position);
      a.quaternion.copy(poses.get(a.id).quaternion);
    }
    return before - after > 1 ? 'off' : 'on';
  }

  /** The selected atoms, and for an end atom also the atom it is bonded to. */
  _shapeTargets() {
    const out = new Set();
    for (const atom of this.selected) {
      const neighbors = this.molecule.neighbors(atom.id);
      if (neighbors.length === 1) out.add(neighbors[0]);
      if (neighbors.length) out.add(atom);
    }
    return [...out];
  }

  _idealize(atom) {
    if (isHybrid(atom.orbital)) arrange(this.molecule, atom);
    for (const n of this.molecule.neighbors(atom.id)) this._stretch(atom, n, 1);
  }

  /** How far an atom is from its ideal shape: degrees off, plus percent off each bond length.
   * Up to 10° passes, since real rings are never exactly tetrahedral. */
  _strain(atom) {
    const bent = isHybrid(atom.orbital) ? this._misfit(atom) : 0;
    const stretched = this.molecule.neighbors(atom.id)
      .filter((n) => !this._inRing(atom, n))
      .reduce((sum, n) => sum + 100 * Math.abs(this.bondRatio(atom, n) - 1), 0);
    return (bent < 10 ? 0 : bent) + (stretched < 1 ? 0 : stretched);
  }

  /** Degrees between an atom's orbitals and its bonds, plus the twist of its p orbitals. */
  _misfit(atom) {
    const degrees = (cos) => THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, cos))));
    const neighbors = this.molecule.neighbors(atom.id);
    const dirs = neighbors.map((n) => direction(atom, n));
    const lobes = lobeDirs(atom);
    const sigma = Math.max(...matchLobes(dirs, lobes).map((j, i) => (j < 0 ? 180 : degrees(dirs[i].dot(lobes[j])))));

    const links = this.molecule.linksOf(atom.id).filter((l) => !l.ring);
    if (links.length) {
      const bad = links.filter((l) => !resolveLink(this.molecule, l));
      return sigma + 90 * bad.length;
    }
    const [mine] = Object.values(pDirs(atom));
    const partner = mine && neighbors.map((n) => Object.values(pDirs(n))).find((p) => p.length);
    return sigma + (partner ? degrees(Math.max(...partner.map((p) => Math.abs(p.dot(mine))))) : 0);
  }

  /** Changes a property on every selected atom. */
  setProps(patch) {
    this.transact(() => {
      for (const atom of this.selected) {
        if (patch.outline !== undefined && !orbitalData(atom.orbital).shape) continue;
        if (patch.nodes !== undefined && !hasNodes(atom.orbital)) continue;
        Object.assign(atom, patch);
      }
    });
  }

  rename(name) {
    const atom = this.primary;
    if (!atom || !name.trim()) return;
    this.transact(() => { atom.name = name.trim().slice(0, 16); });
  }

  setElement(element) {
    this.transact(() => {
      const data = elementData(element);
      for (const atom of this.selected) {
        const autoNamed = new RegExp(`^${atom.element}\\d*$`).test(atom.name);
        atom.element = element;
        atom.color = data.color;
        atom.radius = data.radius;
        if (autoNamed) {
          atom.name = '';
          atom.name = this.molecule.freeName(element);
        }
        if (atom.orbital !== 'none' && !data.orbitals.includes(atom.orbital)) {
          const bonds = this.molecule.neighbors(atom.id).length;
          atom.orbital = data.orbitals.find((o) => sigmaLobes(o).length >= bonds) || data.orbitals[0];
          arrange(this.molecule, atom);
        }
      }
    });
  }

  // ---------------------------------------------------------------- moving and turning
  centroid(atoms = this.selected) {
    const c = new THREE.Vector3();
    atoms.forEach((a) => c.add(a.position));
    return c.divideScalar(atoms.length || 1);
  }

  _savePoses() {
    return new Map(this.molecule.atoms.map((a) => [a.id, { position: a.position.clone(), quaternion: a.quaternion.clone() }]));
  }

  /** Moves the selected atoms. Their bonds stretch, and the orbitals at both ends turn with the bonds. */
  moveBy(delta) {
    this.transact(() => {
      const start = this._poses || this._savePoses();
      this.selected.forEach((a) => a.position.add(delta));
      const affected = new Set();
      for (const b of this.molecule.bonds) {
        if (this.selection.has(b.a) !== this.selection.has(b.b)) affected.add(b.a).add(b.b);
      }
      affected.forEach((id) => this._follow(this.molecule.atom(id), start));
    });
  }

  /** Turns an orbital by as much as its bonds have turned since `start`. */
  _follow(atom, start) {
    const old = start.get(atom.id);
    const from = [];
    const to = [];
    for (const n of this.molecule.neighbors(atom.id)) {
      const before = start.get(n.id).position.clone().sub(old.position);
      const now = n.position.clone().sub(atom.position);
      if (before.lengthSq() < 1e-6 || now.lengthSq() < 1e-6) continue;
      from.push(before.normalize());
      to.push(now.normalize());
    }
    if (from.length) atom.quaternion.copy(old.quaternion).premultiply(followRotation(from, to)).normalize();
  }

  /**
   * Turns the selection about its centre, and everything bonded to it turns along. Turning one
   * atom about one of its own bonds is a twist: the group across that bond stays still.
   */
  rotateBy(axis, radians) {
    const atoms = this.selected;
    if (!atoms.length) return;
    const ids = new Set(atoms.flatMap((a) => [...this.molecule.fragment(a.id)]));
    if (atoms.length === 1) {
      const [atom] = atoms;
      for (const n of this.molecule.neighbors(atom.id)) {
        if (Math.abs(direction(atom, n).dot(axis)) < 0.9999 || this._inRing(atom, n)) continue;
        this.molecule.fragment(n.id, atom.id).forEach((id) => ids.delete(id));
      }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(axis, radians);
    this.transact(() => rotateAtoms(this.molecule, ids, this.centroid(atoms), q));
  }

  /** True when the bond between two neighbors is part of a ring. */
  _inRing(atom, neighbor) {
    return this.molecule.fragment(neighbor.id, atom.id).has(atom.id);
  }

  /** The bond that the X axis of a single selected atom follows: a π bond first, then the largest group. */
  twistPartner(atom) {
    const m = this.molecule;
    const rank = (n) => 1e4 * m.linksBetween(atom.id, n.id).length + m.fragment(n.id, atom.id).size;
    const open = m.neighbors(atom.id).filter((n) => !this._inRing(atom, n));
    return open.reduce((best, n) => (!best || rank(n) > rank(best) ? n : best), null);
  }

  /** Orientation of the turning axes: X along the main bond of a single atom, or the scene's axes for a group. */
  frame() {
    if (this.selection.size !== 1) return new THREE.Quaternion();
    const atom = this.primary;
    const partner = this.twistPartner(atom);
    if (!partner) return atom.quaternion.clone();
    const x = direction(atom, partner);
    const own = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)].map((v) => v.applyQuaternion(atom.quaternion));
    const z = Math.abs(own[0].dot(x)) < 0.9 ? own[0] : own[1];
    z.addScaledVector(x, -z.dot(x)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
  }

  /** World direction of a turning axis. */
  axis(name) {
    return new THREE.Vector3(name === 'x' ? 1 : 0, name === 'y' ? 1 : 0, name === 'z' ? 1 : 0).applyQuaternion(this.frame());
  }

  // ---------------------------------------------------------------- bond length
  /** Length of a bond compared with the usual one: 1 is the usual length. */
  bondRatio(a, b) {
    return a.position.distanceTo(b.position) / this._usualLength(a, b);
  }

  _usualLength(a, b) {
    return this.molecule.bond(a.id, b.id).usual || bondLength(a.element, b.element);
  }

  /** Slides `other`, with everything attached to it, along its bond to `atom`. Ring bonds cannot slide. */
  setBondRatio(atom, other, ratio) {
    if (this._inRing(atom, other)) return false;
    this.transact(() => this._stretch(atom, other, ratio));
    return true;
  }

  _stretch(atom, other, ratio) {
    const ids = this.molecule.fragment(other.id, atom.id);
    if (ids.has(atom.id)) return;
    const shift = direction(atom, other).multiplyScalar((ratio - this.bondRatio(atom, other)) * this._usualLength(atom, other));
    ids.forEach((id) => this.molecule.atom(id).position.add(shift));
  }

  /** Bond lengths of a single selected atom, for the readout while dragging. */
  lengthText() {
    if (this.selection.size !== 1) return '';
    const atom = this.primary;
    return this.molecule.neighbors(atom.id).map((n) => `${atom.name}–${n.name} ${Math.round(100 * this.bondRatio(atom, n))}%`).join(', ');
  }

  // ---------------------------------------------------------------- bonds
  /** Highest bond order two atoms can have. */
  maxOrder(a, b) {
    return 1 + Math.min(elementData(a.element).maxPi, elementData(b.element).maxPi);
  }

  /** Bond tool: bonds two atoms, or steps an existing bond single → double → triple → single. */
  cycleBond(a, b) {
    const order = this.molecule.bondOrder(a.id, b.id);
    this.setBondOrder(a, b, order >= this.maxOrder(a, b) ? 1 : order + 1);
  }

  /**
   * Sets a bond to none, single, double or triple. For π bonds this picks the hybridization,
   * drops hydrogens that no longer fit, lines up the p orbitals and draws the π clouds.
   */
  setBondOrder(a, b, order) {
    const m = this.molecule;
    const problem = this._bondProblem(a, b, order);
    if (problem) {
      this.toast(problem, 'warn');
      return false;
    }
    this.transact(() => {
      if (order === 0) {
        m.removeBond(a.id, b.id);
        return;
      }
      if (!m.bond(a.id, b.id)) this._join(a, b);
      if (m.bondOrder(a.id, b.id) === order) return;

      m.links = m.links.filter((l) => !m.linksBetween(a.id, b.id).includes(l));
      for (const [atom, other] of [[a, b], [b, a]]) {
        const pi = m.linksOf(atom.id).length + order - 1;
        const orbital = this._piHybrid(atom, pi);
        if (order > 1 || isHybrid(atom.orbital)) {
          this._dropHydrogens(atom, other, order, orbital);
          atom.orbital = orbital;
        }
      }
      arrange(m, a, { anchor: b.id });
      this._linkPi(a, b, order - 1);
      arrange(m, b, { anchor: a.id });
    });
    return true;
  }

  _piHybrid(atom, pi) {
    if (atom.element === 'S' && pi) return 'sp2'; // SO₂ stays bent
    if (!pi && ['sp3d', 'sp3d2'].includes(atom.orbital)) return atom.orbital;
    return PI_HYBRID[pi];
  }

  _bondProblem(a, b, order) {
    if (a.id === b.id) return 'Pick two different atoms';
    if (order === 0) return null;
    const m = this.molecule;
    if (order > this.maxOrder(a, b)) return `${a.element} and ${b.element} cannot form a ${order === 2 ? 'double' : 'triple'} bond here`;
    const bonded = !!m.bond(a.id, b.id);
    for (const [atom, other] of [[a, b], [b, a]]) {
      const pi = m.linksOf(atom.id).length - m.linksBetween(a.id, b.id).length + order - 1;
      if (pi > elementData(atom.element).maxPi) return `${atom.name} has no p orbital left for another π bond`;
      if (order > 1) {
        const heavy = m.neighbors(atom.id).filter((n) => n.element !== 'H' && n.id !== other.id).length + 1;
        if (heavy > sigmaLobes(this._piHybrid(atom, pi)).length) return `${atom.name} already has too many bonds`;
      } else if (!bonded) {
        const count = m.neighbors(atom.id).length;
        const lobes = sigmaLobes(atom.orbital).length;
        const full = atom.element === 'H' || ELEMENTS[atom.element]?.valence === 1 ? count >= 1 : lobes > 0 && count >= lobes;
        if (full) return `${atom.name} has no free lobe left`;
      }
    }
    return null;
  }

  _dropHydrogens(atom, other, order, orbital) {
    const m = this.molecule;
    const hydrogens = m.neighbors(atom.id).filter((n) => n.element === 'H' && n.id !== other.id);
    const lobes = sigmaLobes(orbital).length;
    const limit = usualBonds(atom.element, orbital);
    while (hydrogens.length && (m.neighbors(atom.id).length > lobes || m.usedValence(atom.id) + order - 1 > limit)) {
      m.removeAtom(hydrogens.pop().id);
    }
  }

  /** Adds the σ bond. Separate pieces snap together lobe to lobe; a ring closure moves nothing. */
  _join(a, b) {
    const m = this.molecule;
    const piece = m.fragment(b.id);
    if (!piece.has(a.id)) {
      const toB = direction(a, b);
      if (toB.lengthSq() < 0.5) toB.set(1, 0, 0);
      const nearest = (atom, dir) => {
        const free = atom.orbital === 's' || atom.orbital === 'none' ? [] : freeLobes(m, atom);
        return free.length ? free.reduce((x, d) => (d.dot(dir) > x.dot(dir) ? d : x)) : dir.clone();
      };
      const out = nearest(a, toB);
      const back = out.clone().negate();
      const lobe = nearest(b, back);
      rotateAtoms(m, piece, b.position.clone(), new THREE.Quaternion().setFromUnitVectors(lobe, back));

      const shift = a.position.clone().addScaledVector(out, bondLength(a.element, b.element)).sub(b.position);
      piece.forEach((id) => m.atom(id).position.add(shift));
      this._settleTwist(a, b, out, piece);
    }
    m.addBond(a.id, b.id);
  }

  /** Spins a newly joined piece about the bond: p orbitals parallel, otherwise staggered. */
  _settleTwist(a, b, axis, piece) {
    const pA = Object.values(pDirs(a))[0];
    const pB = Object.values(pDirs(b))[0];
    const others = (atom, dir) => lobeDirs(atom).filter((l) => l.dot(dir) < 0.9);
    const lobesA = others(a, axis);
    const lobesB = others(b, axis.clone().negate());
    let best = 0;
    let bestScore = -Infinity;
    for (let s = 0; s < 72; s++) {
      const angle = (s * Math.PI) / 36;
      const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
      const score = pA && pB
        ? pA.dot(pB.clone().applyQuaternion(q))
        : -lobesB.reduce((sum, l) => sum + Math.max(0, ...lobesA.map((k) => k.dot(l.clone().applyQuaternion(q)))), 0);
      if (score > bestScore + 1e-6) {
        bestScore = score;
        best = angle;
      }
    }
    if (best) rotateAtoms(this.molecule, piece, b.position.clone(), new THREE.Quaternion().setFromAxisAngle(axis, best));
  }

  /** Links `count` pairs of p axes that are not already used by another π bond. */
  _linkPi(a, b, count) {
    const m = this.molecule;
    const free = (atom) => {
      const used = m.linksOf(atom.id).map((l) => (l.a === atom.id ? l.axisA : l.axisB));
      const all = Object.keys(pAxes(atom.orbital));
      const left = all.filter((n) => !used.includes(n));
      return left.length ? left : all;
    };
    for (let i = 0; i < count; i++) {
      const dirsA = pDirs(a);
      const dirsB = pDirs(b);
      let best = null;
      for (const axisA of free(a)) {
        for (const axisB of free(b)) {
          const cos = Math.abs(dirsA[axisA].dot(dirsB[axisB]));
          if (!best || cos > best.cos + 1e-6) best = { axisA, axisB, cos };
        }
      }
      m.addLink({ a: a.id, b: b.id, axisA: best.axisA, axisB: best.axisB });
    }
  }

  /** Bonds every selected pair that is close enough, or exactly the two selected atoms. */
  bondSelected() {
    const atoms = this.selected;
    if (atoms.length === 2) return this.setBondOrder(atoms[0], atoms[1], 1);
    let count = 0;
    this.transact(() => {
      atoms.forEach((a, i) => atoms.slice(i + 1).forEach((b) => {
        if (this.molecule.bond(a.id, b.id) || a.position.distanceTo(b.position) >= 3.5) return;
        if (this._bondProblem(a, b, 1)) return;
        this.molecule.addBond(a.id, b.id);
        count++;
      }));
    });
    this.toast(count ? `Added ${plural(count, 'bond')}` : 'No unbonded neighbors close enough', count ? 'info' : 'warn');
    return count > 0;
  }

  unbondSelected() {
    const atoms = this.selected;
    this.transact(() => {
      atoms.forEach((a, i) => atoms.slice(i + 1).forEach((b) => this.molecule.removeBond(a.id, b.id)));
    });
  }

  /** Shows π, p–d or δ overlap wherever the selected orbitals line up as they stand. */
  showOverlaps() {
    const m = this.molecule;
    const atoms = this.selected;
    const anyBond = atoms.some((a, i) => atoms.slice(i + 1).some((b) => m.bond(a.id, b.id)));
    let count = 0;
    this.transact(() => {
      atoms.forEach((a, i) => atoms.slice(i + 1).forEach((b) => {
        if (anyBond ? !m.bond(a.id, b.id) : atoms.length > 2 && a.position.distanceTo(b.position) > 2.5) return;
        const have = m.linksBetween(a.id, b.id);
        for (const link of findOverlaps(a, b)) {
          if (have.some((l) => l.axisA === undefined || [l.axisA, l.axisB].sort().join() === [link.axisA, link.axisB].sort().join())) continue;
          m.addLink(link);
          count++;
        }
      }));
    });
    if (count) this.toast(`Added ${plural(count, 'side-on overlap')}`);
    else this.toast('No new side-on overlap. Turn the orbitals until their lobes are parallel.', 'warn');
    return count;
  }

  clearOverlaps() {
    const ids = this.selection;
    this.transact(() => {
      this.molecule.links = this.molecule.links.filter((l) => (l.ring ? !l.ring.some((id) => ids.has(id)) : !(ids.has(l.a) && ids.has(l.b))));
    });
  }
}

