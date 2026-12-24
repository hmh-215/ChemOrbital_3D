/**
 * Handles on the selection: three arrows to move, or three rings to turn.
 * Axis colors avoid red and blue, which are reserved for σ and π orbitals.
 */
import { textSprite } from './MoleculeLayer.js';

const AXES = {
  x: { color: '#f2994a', dir: new THREE.Vector3(1, 0, 0) },
  y: { color: '#6fcf97', dir: new THREE.Vector3(0, 1, 0) },
  z: { color: '#bb9af7', dir: new THREE.Vector3(0, 0, 1) }
};
const LENGTH = 2.15;
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

export class Gizmo {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.parts = { move: new THREE.Group(), rotate: new THREE.Group() };
    this.group.add(this.parts.move, this.parts.rotate);
    this.pickers = { move: [], rotate: [] };
    this.materials = {};
    this.hot = null;

    for (const [name, { color, dir }] of Object.entries(AXES)) {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false });
      this.materials[name] = material;
      const upTo = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const forwardTo = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const put = (mode, geometry, mat, along, q) => {
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.quaternion.copy(q);
        mesh.position.copy(dir).multiplyScalar(along);
        mesh.renderOrder = 8;
        this.parts[mode].add(mesh);
        return mesh;
      };
      const handle = (mode, geometry, along, q) => {
        const mesh = put(mode, geometry, HIDDEN, along, q);
        mesh.userData.handle = { mode, axis: name };
        this.pickers[mode].push(mesh);
      };

      put('move', new THREE.CylinderGeometry(0.018, 0.018, LENGTH, 8), material, LENGTH / 2, upTo);
      put('move', new THREE.ConeGeometry(0.11, 0.32, 20), material, LENGTH + 0.1, upTo);
      handle('move', new THREE.CylinderGeometry(0.2, 0.2, 1.1, 8), LENGTH - 0.2, upTo);

      put('rotate', new THREE.TorusGeometry(LENGTH, 0.022, 8, 96), material, 0, forwardTo);
      handle('rotate', new THREE.TorusGeometry(LENGTH, 0.13, 6, 48), 0, forwardTo);

      for (const mode of ['move', 'rotate']) {
        const label = textSprite(name.toUpperCase(), color, 0.22);
        label.position.copy(dir).multiplyScalar(LENGTH + (mode === 'move' ? 0.5 : 0.25));
        this.parts[mode].add(label);
      }
    }
  }

  /** mode: 'move', 'rotate' or null */
  place(mode, position, quaternion) {
    this.mode = mode;
    this.group.visible = !!mode;
    if (!mode) return;
    this.parts.move.visible = mode === 'move';
    this.parts.rotate.visible = mode === 'rotate';
    this.group.position.copy(position);
    this.group.quaternion.copy(quaternion);
    this.group.updateMatrixWorld(true);
  }

  pick(raycaster) {
    if (!this.mode) return null;
    const [hit] = raycaster.intersectObjects(this.pickers[this.mode], false);
    return hit ? hit.object.userData.handle : null;
  }

  highlight(axis) {
    if (axis === this.hot) return false;
    this.hot = axis;
    for (const [name, material] of Object.entries(this.materials)) material.color.set(name === axis ? '#ffffff' : AXES[name].color);
    return true;
  }
}
