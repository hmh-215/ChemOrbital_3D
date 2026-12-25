/**
 * Molecule: atoms, σ bonds and π/δ links, with no knowledge of the UI or WebGL.
 *
 * Atom:  { id, name, element, color, radius, orbital, outline, nodes, position, quaternion }
 * Bond:  { id, a, b, color }
 * Link:  { id, a, b, axisA, axisB, label }  one side-on overlap between two atoms. Whether it is
 *        whether they still overlap is worked out from the current orientation (see overlaps.js).
 *        { id, ring: [atomId...] } is a delocalized ring.
 */
import { elementData, parseElement } from './elements.js';

const round = (n) => Math.round(n * 1e6) / 1e6;

export class Molecule {
  constructor() {
    this.clear();
  }

  clear() {
    this.atoms = [];
    this.bonds = [];
    this.links = [];
    this.nextId = 1;
  }

  _id(prefix) {
    return `${prefix}${this.nextId++}`;
  }

  // --- atoms ---
  atom(id) {
    return this.atoms.find((a) => a.id === id) || null;
  }

  addAtom({ name, element, color, radius, orbital = 'none', outline = false, nodes = false, position, quaternion } = {}) {
    const symbol = element || parseElement(name || 'C');
    const data = elementData(symbol);
    const atom = {
      id: this._id('a'),
      name: name || this.freeName(symbol),
      element: symbol,
      color: color || data.color,
      radius: radius !== undefined ? radius : data.radius,
      orbital,
      outline,
      nodes,
      position: position ? position.clone() : new THREE.Vector3(),
      quaternion: quaternion ? quaternion.clone() : new THREE.Quaternion()
    };
    this.atoms.push(atom);
    return atom;
  }

  freeName(symbol) {
    const used = new Set(this.atoms.map((a) => a.name));
    let n = 1;
    while (used.has(symbol + n)) n++;
    return symbol + n;
  }

  removeAtom(id) {
    this.atoms = this.atoms.filter((a) => a.id !== id);
    this.bonds = this.bonds.filter((b) => b.a !== id && b.b !== id);
    this.links = this.links.filter((l) => (l.ring ? !l.ring.includes(id) : l.a !== id && l.b !== id));
  }

  // --- bonds ---
  bond(a, b) {
    return this.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)) || null;
  }

  /** `usual` is the length that counts as 100%: how far apart the atoms are when they bond. */
  addBond(a, b, color = null, usual = this.atom(a).position.distanceTo(this.atom(b).position)) {
    if (a === b) return null;
    const existing = this.bond(a, b);
    if (existing) return existing;
    const bond = { id: this._id('b'), a, b, color, usual };
    this.bonds.push(bond);
    return bond;
  }

  removeBond(a, b) {
    const bond = this.bond(a, b);
    if (!bond) return false;
    this.bonds = this.bonds.filter((x) => x !== bond);
    this.links = this.links.filter((l) => !this._joins(l, a, b) && !(l.ring && l.ring.includes(a) && l.ring.includes(b)));
    return true;
  }

  neighbors(id) {
    const out = [];
    for (const b of this.bonds) {
      if (b.a === id) out.push(this.atom(b.b));
      else if (b.b === id) out.push(this.atom(b.a));
    }
    return out;
  }

  // --- π / δ links ---
  _joins(link, a, b) {
    return !link.ring && ((link.a === a && link.b === b) || (link.a === b && link.b === a));
  }

  linksBetween(a, b) {
    return this.links.filter((l) => this._joins(l, a, b));
  }

  linksOf(id) {
    return this.links.filter((l) => !l.ring && (l.a === id || l.b === id));
  }

  addLink(link) {
    const full = { id: this._id('l'), ...link };
    this.links.push(full);
    return full;
  }

  /** 0 when not bonded, otherwise 1 plus the number of π links. */
  bondOrder(a, b) {
    return this.bond(a, b) ? 1 + this.linksBetween(a, b).length : 0;
  }

  /** Total bond order around one atom. */
  usedValence(id) {
    return this.neighbors(id).reduce((sum, n) => sum + this.bondOrder(id, n.id), 0);
  }

  // --- connectivity ---
  /** Ids reachable from `id`; `blocked` is an atom the walk may not pass through. */
  fragment(id, blocked = null) {
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length) {
      const current = queue.pop();
      for (const n of this.neighbors(current)) {
        if (n.id === blocked && current === id) continue;
        if (!seen.has(n.id)) {
          seen.add(n.id);
          if (n.id !== blocked) queue.push(n.id);
        }
      }
    }
    return seen;
  }

  // --- serialization (used for undo/redo) ---
  serialize() {
    return JSON.stringify({
      nextId: this.nextId,
      atoms: this.atoms.map((a) => ({
        ...a,
        position: a.position.toArray().map(round),
        quaternion: a.quaternion.toArray().map(round)
      })),
      bonds: this.bonds,
      links: this.links
    });
  }

  restore(json) {
    const data = JSON.parse(json);
    this.nextId = data.nextId;
    this.atoms = data.atoms.map((a) => ({
      ...a,
      position: new THREE.Vector3().fromArray(a.position),
      quaternion: new THREE.Quaternion().fromArray(a.quaternion)
    }));
    this.bonds = data.bonds;
    this.links = data.links;
  }
}
