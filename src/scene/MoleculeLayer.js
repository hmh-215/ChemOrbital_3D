/**
 * Draws a Molecule. `sync` compares each atom, bond and link with what is already on
 * screen and touches only what changed.
 */
import { buildOrbital, CloudMaterials } from './orbitalMeshes.js';
import { resolveLink } from '../chemistry/overlaps.js';
import { lobeLines, lobeRoles, pDirs } from '../chemistry/geometry.js';

const UP = new THREE.Vector3(0, 1, 0);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 32, 24);
const RING = new THREE.RingGeometry(1.3, 1.45, 48);
const STICK = new THREE.CylinderGeometry(0.055, 0.055, 1, 16, 1).translate(0, 0.5, 0);
const LABEL = '#8fb4ff';

/** Billboard text. Textures are cached because the same few labels repeat. */
const labelMaterials = new Map();
export function textSprite(text, color, height = 0.27) {
  const key = `${text}|${color}`;
  if (!labelMaterials.has(key)) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = '600 44px "Segoe UI", system-ui, sans-serif';
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + 44;
    canvas.height = 72;
    ctx.font = font;
    ctx.fillStyle = 'rgba(20, 24, 27, 0.86)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, canvas.width, 72, 20);
    else ctx.rect(0, 0, canvas.width, 72);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 38);
    const map = new THREE.CanvasTexture(canvas);
    map.minFilter = THREE.LinearFilter;
    const material = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
    material.userData.aspect = canvas.width / 72;
    labelMaterials.set(key, material);
  }
  const material = labelMaterials.get(key);
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(height * material.userData.aspect, height, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export class MoleculeLayer {
  constructor() {
    this.group = new THREE.Group();
    this.materials = new CloudMaterials();
    this.atoms = new Map();
    this.bonds = new Map();
    this.links = new Map();
    this.bondMaterials = new Map();
    this.nucleusMaterials = new Map();
    this.ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide, transparent: true, depthTest: false });
    this.guide = new THREE.LineDashedMaterial({ color: 0x8fb4ff, dashSize: 0.12, gapSize: 0.08 });
    this.hovered = null;
  }

  sync(molecule, selection, view) {
    this.materials.setOpacity(view.opacity);
    this._syncAtoms(molecule, selection, view);
    this._syncBonds(molecule);
    this._syncLinks(molecule, view);
  }

  // ---------------------------------------------------------------- atoms
  _syncAtoms(molecule, selection, view) {
    const seen = new Set();
    for (const atom of molecule.atoms) {
      seen.add(atom.id);
      let r = this.atoms.get(atom.id);
      if (!r) {
        r = { group: new THREE.Group(), nucleus: new THREE.Mesh(UNIT_SPHERE), ring: new THREE.Mesh(RING, this.ringMaterial), key: null, orbital: null };
        r.ring.renderOrder = 5;
        r.group.add(r.nucleus, r.ring);
        this.group.add(r.group);
        this.atoms.set(atom.id, r);
      }
      r.group.userData.atomId = atom.id;
      r.group.position.copy(atom.position);
      r.group.quaternion.copy(atom.quaternion);
      r.nucleus.scale.setScalar(atom.radius);
      r.nucleus.material = this._colored(this.nucleusMaterials, atom.color, 0.4);
      r.ring.scale.setScalar(atom.radius);
      r.ring.visible = selection.has(atom.id);

      const roles = lobeRoles(molecule, atom);
      const lines = lobeLines(molecule, atom);
      const key = [atom.orbital, roles, lines.join(';'), atom.outline, atom.nodes, view.scale, view.backLobes, view.freeP].join();
      if (key !== r.key) {
        if (r.orbital) r.group.remove(r.orbital);
        r.orbital = buildOrbital(atom.orbital, { outline: atom.outline, nodes: atom.nodes, roles, lines, view, materials: this.materials });
        r.group.add(r.orbital);
        r.key = key;
      }
    }
    for (const [id, r] of this.atoms) {
      if (seen.has(id)) continue;
      this.group.remove(r.group);
      this.atoms.delete(id);
    }
  }

  _colored(cache, color, roughness) {
    if (!cache.has(color)) cache.set(color, new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.1 }));
    return cache.get(color);
  }

  // ---------------------------------------------------------------- σ bonds
  _syncBonds(molecule) {
    const seen = new Set();
    for (const bond of molecule.bonds) {
      seen.add(bond.id);
      let mesh = this.bonds.get(bond.id);
      if (!mesh) {
        mesh = new THREE.Mesh(STICK);
        this.group.add(mesh);
        this.bonds.set(bond.id, mesh);
      }
      const a = molecule.atom(bond.a).position;
      const axis = molecule.atom(bond.b).position.clone().sub(a);
      const length = axis.length();
      mesh.material = this._colored(this.bondMaterials, bond.color || '#94a3b8', 0.4);
      mesh.visible = length > 0.001;
      mesh.position.copy(a);
      if (mesh.visible) mesh.quaternion.setFromUnitVectors(UP, axis.divideScalar(length));
      mesh.scale.set(1, length, 1);
    }
    for (const [id, mesh] of this.bonds) {
      if (seen.has(id)) continue;
      this.group.remove(mesh);
      this.bonds.delete(id);
    }
  }

  // ---------------------------------------------------------------- π and δ links
  _syncLinks(molecule, view) {
    const seen = new Set();
    for (const link of molecule.links) {
      seen.add(link.id);
      const spec = link.ring ? this._ringSpec(molecule, link) : resolveLink(molecule, link);
      const points = spec ? (spec.points || spec.pairs.flatMap((p) => [p.from, p.to])) : [];
      const key = `${view.labels}|${spec ? spec.type : ''}|${points.map((p) => p.toArray().map((n) => n.toFixed(3))).join()}`;
      const old = this.links.get(link.id);
      if (old && old.key === key) continue;
      if (old) this._dropLink(old);
      const group = new THREE.Group();
      if (spec) this._drawLink(group, molecule, link, spec, view);
      this.group.add(group);
      this.links.set(link.id, { key, group });
    }
    for (const [id, record] of this.links) {
      if (seen.has(id)) continue;
      this._dropLink(record);
      this.links.delete(id);
    }
  }

  _dropLink({ group }) {
    this.group.remove(group);
    group.traverse((o) => { if (o.userData.owned) o.geometry.dispose(); });
  }

  _own(object) {
    object.userData.owned = true;
    return object;
  }

  _ringSpec(molecule, link) {
    const atoms = link.ring.map((id) => molecule.atom(id));
    const normal = Object.values(pDirs(atoms[0]))[0];
    return { type: 'ring', normal, points: atoms.map((a) => a.position), dirs: atoms.map((a) => {
      const p = pDirs(a).pz;
      return p.dot(normal) < 0 ? p.negate() : p;
    }) };
  }

  _drawLink(group, molecule, link, spec, view) {
    const label = (text, position) => {
      if (!view.labels || !text) return;
      const sprite = textSprite(text, LABEL);
      sprite.position.copy(position);
      group.add(sprite);
    };

    if (spec.type === 'ring') {
      const center = spec.points.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(spec.points.length);
      for (const sign of [1, -1]) {
        const path = new THREE.CatmullRomCurve3(spec.points.map((p, i) => p.clone().addScaledVector(spec.dirs[i], 1.1 * sign)), true);
        group.add(this._own(new THREE.Mesh(new THREE.TubeGeometry(path, 72, 0.36, 14, true), this.materials.link)));
      }
      label(link.label, center.addScaledVector(spec.normal, 1.8));
      return;
    }

    const a = molecule.atom(link.a).position;
    const b = molecule.atom(link.b).position;
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const text = link.label === null || link.label === undefined ? spec.label : link.label;

    for (const { from, to } of spec.pairs) {
      const mid = from.clone().add(to).multiplyScalar(0.5);
      mid.add(mid.clone().sub(middle).normalize().multiplyScalar(0.18));
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 16, 0.34, 14, false);
      group.add(this._own(new THREE.Mesh(tube, this.materials.link)));
      const line = this._own(new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), this.guide));
      line.computeLineDistances();
      group.add(line);
    }
    label(text, middle.addScaledVector(spec.normal, 1.65));
  }

  // ---------------------------------------------------------------- picking and hover
  nuclei() {
    return [...this.atoms.values()].map((r) => r.nucleus);
  }

  lobes() {
    const out = [];
    for (const r of this.atoms.values()) r.orbital.children.forEach((c) => { if (c.userData.lobe) out.push(c); });
    return out;
  }

  atomId(object) {
    for (let o = object; o; o = o.parent) if (o.userData.atomId) return o.userData.atomId;
    return null;
  }

  /** Highlights the lobe under the pointer. Returns true when the highlight changed. */
  hover(mesh) {
    if (mesh === this.hovered) return false;
    if (this.hovered) this.hovered.material = this.hovered.userData.plain;
    if (mesh) {
      mesh.userData.plain = mesh.material;
      mesh.material = this.materials.hover;
    }
    this.hovered = mesh;
    return true;
  }

  faceCamera(camera) {
    for (const r of this.atoms.values()) {
      if (r.ring.visible) r.ring.quaternion.copy(r.group.quaternion).invert().multiply(camera.quaternion);
    }
  }
}
