/**
 * WebGL view and pointer input. Frames are drawn only when something changed.
 *
 * Every tool: right-drag to change the camera angle, middle-drag to pan, wheel to zoom.
 * Dragging empty space pans, or changes the camera angle with the Turn tool.
 * Shift-drag to box-select, Ctrl-click to add to the selection.
 *
 * Touch: one finger does what the left button does, but moves an atom only when it is selected.
 * Two fingers always change the camera angle and zoom, and undo what the first had begun.
 * Hold an atom to add it to the selection; double-tap to center on it or to fit the view.
 */
import { MoleculeLayer } from './MoleculeLayer.js';
import { Gizmo } from './Gizmo.js';
import { TURN_STEP } from '../editor/Editor.js';
import { attachment, freeLobes, vec } from '../chemistry/geometry.js';
import { elementData } from '../chemistry/elements.js';

const CLICK_SLOP = 5;
const TOUCH_SLOP = 10;
const TOUCH_REACH = 12; // pixels a finger may miss a target by
const HOLD_MS = 450;
const DOUBLE_TAP_MS = 320;
const FOV = 45;
const THEME = { dark: 0x17191c, light: 0xf4f5f3 };

export class SceneView {
  constructor(container, editor, { marquee, readout }) {
    this.container = container;
    this.editor = editor;
    this.marquee = marquee;
    this.readout = readout;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(THEME.dark);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500);
    this.camera.position.set(0, 3, 10);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.canvas = this.renderer.domElement;
    container.prepend(this.canvas);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa4ad, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 0.7);
    key.position.set(6, 10, 8);
    this.camera.add(key); // lit from over the viewer's shoulder at every angle
    this.scene.add(this.camera);

    this.layer = new MoleculeLayer();
    this.gizmo = new Gizmo();
    this.scene.add(this.layer.group, this.gizmo.group);

    this.ghost = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.6 }));
    this.wire = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
      new THREE.LineBasicMaterial({ color: 0xffd166, depthTest: false })
    );
    this.wire.frustumCulled = false;
    this.wire.renderOrder = 9;
    this.ghost.visible = this.wire.visible = false;
    this.scene.add(this.ghost, this.wire);

    this.raycaster = new THREE.Raycaster();
    this.drag = null;
    this.fingers = new Set();
    this.lastTap = null;
    this.dirty = true;
    this.stale = true;

    // Bound on the container's capture phase so it runs before OrbitControls sees the event.
    container.addEventListener('pointerdown', (e) => this._down(e), true);
    window.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    window.addEventListener('pointercancel', (e) => {
      this.fingers.delete(e.pointerId);
      if (this.drag && this.drag.id === e.pointerId) this._abort();
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerleave', () => this._clearHover());
    this.canvas.addEventListener('dblclick', (e) => this._double(e));

    this.controls = new THREE.OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 80;
    this.controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    this.controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    this.controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

    editor.on('change', () => { this.stale = true; });
    editor.on('camera', (request) => this._moveCamera(request));
    new ResizeObserver(() => this._resize()).observe(container);
    this._resize();

    const loop = () => {
      requestAnimationFrame(loop);
      this.update();
    };
    loop();
  }

  // ---------------------------------------------------------------- drawing
  update() {
    if (this.stale) this._sync();
    const moved = this.controls.update();
    if (moved || this.dirty) this._render();
  }

  _sync() {
    const e = this.editor;
    this.stale = false;
    this.layer.hover(null);
    this.layer.sync(e.molecule, e.selection, e.view);
    this.scene.background.setHex(e.light ? THEME.light : THEME.dark);

    const mode = e.selection.size ? { select: 'move', rotate: 'rotate' }[e.tool] : null;
    this.gizmo.place(mode || null, e.centroid(), mode === 'rotate' ? e.frame() : new THREE.Quaternion());
    if (e.tool !== 'build') this._hideGhost();
    if (!this.drag) this.canvas.style.cursor = '';
    this.dirty = true;
  }

  _render() {
    this.dirty = false;
    this.layer.faceCamera(this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  _resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    // The angle applies to the shorter side, so a tall phone canvas does not crop the molecule.
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / Math.min(1, w / h)));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this._render();
  }

  _moveCamera(request) {
    if (request === 'fit') this.fit();
    else if (request.focus) this.controls.target.copy(request.focus);
    else {
      this.camera.position.copy(request.position);
      this.controls.target.copy(request.target);
      // Examples are framed for a wide view; step back when the canvas is narrow.
      const narrow = Math.max(1, 1.25 / Math.max(1, this.camera.aspect));
      this.camera.position.sub(request.target).multiplyScalar(narrow).add(request.target);
    }
    this.dirty = true;
  }

  /** Frames the whole molecule, keeping the current viewing direction. */
  fit() {
    const atoms = this.editor.molecule.atoms;
    const box = new THREE.Box3().setFromPoints(atoms.length ? atoms.map((a) => a.position) : [new THREE.Vector3()]);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const distance = (sphere.radius + 2) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect)));
    const back = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).addScaledVector(back, distance);
    this.dirty = true;
  }

  // ---------------------------------------------------------------- picking
  _aim(e) {
    const rect = this.canvas.getBoundingClientRect();
    return this._aimAt({ x: e.clientX - rect.left, y: e.clientY - rect.top }, rect);
  }

  _aimAt(at, rect = this.canvas.getBoundingClientRect()) {
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera({ x: (at.x / rect.width) * 2 - 1, y: 1 - (at.y / rect.height) * 2 }, this.camera);
    return at;
  }

  /** What is under the pointer: { atom, lobe, mesh, near } or null. The nucleus wins over lobes. */
  _pick() {
    if (this.stale) this._sync();
    this.layer.group.updateMatrixWorld(true);
    const [nucleus] = this.raycaster.intersectObjects(this.layer.nuclei(), false);
    const [lobe] = nucleus ? [] : this.raycaster.intersectObjects(this.layer.lobes(), false);
    const hit = nucleus || lobe;
    if (!hit) return null;
    const atom = this.editor.molecule.atom(this.layer.atomId(hit.object));
    const info = lobe ? hit.object.userData.lobe : null;
    const near = info && info.d
      ? vec(info.d).applyQuaternion(atom.quaternion)
      : (info ? hit.point.clone().sub(atom.position) : this.camera.position.clone().sub(atom.position)).normalize();
    return { atom, lobe: info, mesh: lobe ? hit.object : null, near };
  }

  /** Runs `find` at the pointer and then, for a finger, at points around it. */
  _reach(at, touch, find) {
    let found = find();
    for (let i = 0; touch && !found && i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      this._aimAt({ x: at.x + Math.cos(angle) * TOUCH_REACH, y: at.y + Math.sin(angle) * TOUCH_REACH });
      found = find();
    }
    this._aimAt(at);
    return found;
  }

  _pickNear(at, touch) {
    const direct = this._pick();
    if (!touch || (direct && (!direct.lobe || this.editor.tool === 'build'))) return direct;
    const nucleus = () => { const p = this._pick(); return p && !p.lobe ? p : null; };
    return this._reach(at, touch, nucleus) || direct;
  }

  /** Point under the pointer on the plane through `through` that faces the camera. */
  _onPlane(through) {
    const normal = this.camera.getWorldDirection(new THREE.Vector3());
    return this.raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, through), new THREE.Vector3());
  }

  /** Distance along an axis line at the point closest to the pointer ray. */
  _onAxis(origin, axis) {
    const { origin: o, direction: d } = this.raycaster.ray;
    const w = origin.clone().sub(o);
    const b = axis.dot(d);
    const denominator = 1 - b * b;
    return denominator < 1e-4 ? null : (b * d.dot(w) - axis.dot(w)) / denominator;
  }

  // ---------------------------------------------------------------- pointer input
  _down(e) {
    if (e.target !== this.canvas) return;
    // Finish typing in the panel first, so shortcuts work again.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const touch = e.pointerType === 'touch';
    if (touch) {
      if (e.isPrimary) this.fingers.clear();
      this.fingers.add(e.pointerId);
      if (this.fingers.size > 1) {
        this._abort();
        return;
      }
    }
    if (this.drag) return;
    this.controls.enabled = true;
    if (e.button !== 0) return;
    const at = this._aim(e);
    const { tool } = this.editor;
    const base = { id: e.pointerId, touch, start: at, moved: false, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey };

    if (this.stale) this._sync();
    const pick = this._pickNear(at, touch);
    const onNucleus = pick && !pick.lobe;
    const handle = this._reach(at, touch && !onNucleus, () => this.gizmo.pick(this.raycaster));
    // A finger drags the view unless it starts on something already chosen for editing.
    const grabs = onNucleus && (!touch || this.editor.selection.has(pick.atom.id));
    if (touch && pick) base.hold = setTimeout(() => this._hold(), HOLD_MS);
    if (tool === 'box' || e.shiftKey) this.drag = { ...base, kind: 'box', pick };
    else if (handle) this.drag = { ...base, kind: handle.mode, axis: handle.axis };
    else if (tool === 'select' && grabs && !base.ctrl) this.drag = { ...base, kind: 'atom', pick };
    else if (tool === 'bond' && (touch ? onNucleus : pick)) this.drag = { ...base, kind: 'bond', pick };
    else {
      // The Move tool moves the view, the Turn tool turns it.
      const turns = tool === 'rotate';
      this.controls.mouseButtons.LEFT = turns ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
      this.controls.touches.ONE = turns ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN;
      this.drag = { ...base, kind: 'view', pick };
      return;
    }
    this.controls.enabled = false;
  }

  _move(e) {
    if (!this.drag) {
      if (e.target === this.canvas && e.pointerType !== 'touch') this._hover(e);
      return;
    }
    if (e.pointerId !== this.drag.id || this.drag.kind === 'held') return;
    const at = this._aim(e);
    const d = this.drag;
    if (!d.moved) {
      if (Math.hypot(at.x - d.start.x, at.y - d.start.y) < (d.touch ? TOUCH_SLOP : CLICK_SLOP)) return;
      d.moved = true;
      clearTimeout(d.hold);
      // Measure from where the button went down, so the grabbed point stays under the pointer.
      this._aimAt(d.start);
      this._begin(d);
      if (d.kind === 'rotate') this._dragRotate(d, e, d.start);
      this._aimAt(at);
    }
    if (d.kind === 'box') this._dragBox(at);
    else if (d.kind === 'bond') this._dragBond(d, at);
    else if (d.kind === 'atom') this._dragAtom(d);
    else if (d.kind === 'move') this._dragMove(d);
    else if (d.kind === 'rotate') this._dragRotate(d, e, at);
  }

  _begin(d) {
    const e = this.editor;
    this._clearHover();
    if (d.kind === 'atom') {
      if (!e.selection.has(d.pick.atom.id)) e.select(d.pick.atom.id);
      d.anchor = d.pick.atom.position.clone();
      d.last = this._onPlane(d.anchor);
    } else if (d.kind === 'move') {
      d.origin = e.centroid();
      d.dir = new THREE.Vector3(d.axis === 'x' ? 1 : 0, d.axis === 'y' ? 1 : 0, d.axis === 'z' ? 1 : 0);
      d.from = this._onAxis(d.origin, d.dir);
      d.done = 0;
    } else if (d.kind === 'rotate') {
      d.origin = e.centroid();
      d.dir = e.axis(d.axis);
      d.done = 0;
      d.raw = 0;
      d.last = null;
    }
    if (['atom', 'move', 'rotate'].includes(d.kind)) e.beginGesture();
  }

  _dragAtom(d) {
    const point = this._onPlane(d.anchor);
    if (!point || !d.last) return;
    this.editor.moveBy(point.clone().sub(d.last));
    d.last = point;
    this._say(this.editor.lengthText());
  }

  _dragMove(d) {
    const t = this._onAxis(d.origin, d.dir);
    if (t === null || d.from === null) return;
    const wanted = Math.round((t - d.from) * 10) / 10;
    if (wanted === d.done) return;
    this.editor.moveBy(d.dir.clone().multiplyScalar(wanted - d.done));
    d.done = wanted;
    this._say(`${d.axis.toUpperCase()} ${wanted > 0 ? '+' : ''}${wanted.toFixed(1)}  ${this.editor.lengthText()}`);
  }

  _dragRotate(d, e, at) {
    const view = this.camera.getWorldDirection(new THREE.Vector3());
    let change = 0;
    if (Math.abs(view.dot(d.dir)) > 0.2) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(d.dir, d.origin);
      const point = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      const arm = point.sub(d.origin);
      if (d.last) change = Math.atan2(new THREE.Vector3().crossVectors(d.last, arm).dot(d.dir), d.last.dot(arm));
      d.last = arm;
    } else {
      // Ring seen edge-on: drag along it on screen instead.
      const tangent = d.dir.clone().cross(view).transformDirection(this.camera.matrixWorldInverse);
      if (d.last) change = ((at.x - d.last.x) * tangent.x - (at.y - d.last.y) * tangent.y) * 0.01;
      d.last = at;
    }
    d.raw += change;
    const step = THREE.MathUtils.degToRad(e.altKey ? 1 : TURN_STEP);
    const wanted = Math.round(d.raw / step) * step;
    if (Math.abs(wanted - d.done) < 1e-6) return;
    this.editor.rotateBy(d.dir, wanted - d.done);
    d.done = wanted;
    const degrees = Math.round(THREE.MathUtils.radToDeg(wanted));
    this._say(`${d.axis.toUpperCase()} ${degrees > 0 ? '+' : ''}${degrees}°`);
  }

  _dragBond(d, at) {
    const pick = this._pickNear(at, d.touch);
    d.target = pick && pick.atom.id !== d.pick.atom.id ? pick.atom : null;
    const from = d.pick.atom.position;
    this._wire(from, d.target ? d.target.position : this._onPlane(from));
    this._say(d.target ? this._bondHint(d.pick.atom, d.target) : 'Drop on another atom');
  }

  _bondHint(a, b) {
    const order = this.editor.molecule.bondOrder(a.id, b.id);
    const next = order >= this.editor.maxOrder(a, b) ? 1 : order + 1;
    return `${a.name}–${b.name}: ${['', 'single', 'double', 'triple'][next]} bond`;
  }

  _dragBox(at) {
    const { start } = this.drag;
    Object.assign(this.marquee.style, {
      left: `${Math.min(start.x, at.x)}px`, top: `${Math.min(start.y, at.y)}px`,
      width: `${Math.abs(at.x - start.x)}px`, height: `${Math.abs(at.y - start.y)}px`
    });
    this.marquee.hidden = false;
  }

  _up(e) {
    this.fingers.delete(e.pointerId);
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this._move(e); // the release point counts even when no move event reported it
    const at = this._aim(e);
    this._cancel();
    if (d.moved) {
      if (d.kind === 'box') this._finishBox(d, at);
      else if (d.kind === 'bond' && d.target) this.editor.cycleBond(d.pick.atom, d.target);
      return;
    }
    if (['move', 'rotate', 'held'].includes(d.kind)) return;
    if (d.touch && this._doubleTap(d)) return;
    this._click(d);
  }

  /** A finger resting on an atom adds it to the selection, or takes it out. */
  _hold() {
    const d = this.drag;
    if (!d || d.moved) return;
    d.kind = 'held';
    this.controls.enabled = false;
    this.editor.select(d.pick.atom.id, { toggle: true });
    if (navigator.vibrate) navigator.vibrate(15);
  }

  _doubleTap(d) {
    const last = this.lastTap;
    const now = performance.now();
    this.lastTap = { time: now, at: d.start };
    if (this.editor.tool === 'build' || this.editor.tool === 'bond' || !last) return false;
    if (now - last.time > DOUBLE_TAP_MS || Math.hypot(d.start.x - last.at.x, d.start.y - last.at.y) > 28) return false;
    this.lastTap = null;
    this._moveCamera(d.pick ? { focus: d.pick.atom.position } : 'fit');
    return true;
  }

  /** Drops the current drag and undoes its effect. */
  _abort() {
    this.editor.cancelGesture();
    this._cancel();
  }

  _cancel() {
    const d = this.drag;
    if (d) clearTimeout(d.hold);
    this.drag = null;
    this.controls.enabled = true;
    this.marquee.hidden = true;
    this.wire.visible = false;
    this._say('');
    if (d && ['atom', 'move', 'rotate'].includes(d.kind)) this.editor.endGesture();
    this.dirty = true;
  }

  _finishBox(d, at) {
    const rect = this.canvas.getBoundingClientRect();
    const [x0, x1] = [Math.min(d.start.x, at.x), Math.max(d.start.x, at.x)];
    const [y0, y1] = [Math.min(d.start.y, at.y), Math.max(d.start.y, at.y)];
    const inside = this.editor.molecule.atoms.filter((a) => {
      const p = a.position.clone().project(this.camera);
      const x = ((p.x + 1) / 2) * rect.width;
      const y = ((1 - p.y) / 2) * rect.height;
      return p.z < 1 && x >= x0 && x <= x1 && y >= y0 && y <= y1;
    });
    this.editor.select(inside.map((a) => a.id), { add: d.ctrl });
  }

  _click(d) {
    const e = this.editor;
    const atom = d.pick ? d.pick.atom : null;
    if (d.ctrl || d.shift) {
      if (atom) e.select(atom.id, { toggle: true });
    } else if (e.tool === 'build') {
      if (atom) this._build(d.pick);
      else e.placeAtom(this._onPlane(this.controls.target));
    } else if (e.tool === 'bond' && atom) {
      const source = e.selection.size === 1 ? e.primary : null;
      if (source && source !== atom) e.cycleBond(source, atom);
      e.select(source && source !== atom ? null : atom.id);
    } else {
      e.select(atom ? atom.id : null);
    }
  }

  _build(pick) {
    if (pick.lobe && pick.lobe.kind === 'free') {
      this.editor.toast('This p orbital makes π bonds. Use the Bond tool to form a double bond.', 'warn');
      return;
    }
    if (this._occupied(pick)) this.editor.select(pick.atom.id);
    else this.editor.buildOn(pick.atom, pick.near);
  }

  /** A lobe that already has a neighbor on it selects its atom instead of building. */
  _occupied(pick) {
    if (!pick.lobe || !pick.lobe.d) return false;
    return !freeLobes(this.editor.molecule, pick.atom).some((l) => l.dot(pick.near) > 0.99);
  }

  _double(e) {
    if (this.editor.tool === 'build' && !e.shiftKey) return;
    this._aim(e);
    const pick = this._pick();
    if (!pick) return;
    if (e.shiftKey) this.editor.selectElement(pick.atom.element, { add: e.ctrlKey || e.metaKey });
    else this._moveCamera({ focus: pick.atom.position });
  }

  // ---------------------------------------------------------------- hover feedback
  _hover(e) {
    const { tool } = this.editor;
    this._aim(e);
    const handle = this.gizmo.pick(this.raycaster);
    if (this.gizmo.highlight(handle ? handle.axis : null)) this.dirty = true;
    const pick = handle ? null : this._pick();

    if (tool === 'build') this._hoverBuild(pick);
    else if (tool === 'bond') this._say(pick && this.editor.selection.size === 1 && this.editor.primary !== pick.atom ? this._bondHint(this.editor.primary, pick.atom) : '');

    let cursor = '';
    if (handle) cursor = 'grab';
    else if (tool === 'box') cursor = 'crosshair';
    else if (pick && !(tool === 'build' && !this.ghost.visible)) cursor = tool === 'select' && !pick.lobe ? 'move' : 'pointer';
    this.canvas.style.cursor = cursor;
  }

  _hoverBuild(pick) {
    this._hideGhost();
    if (!pick) return;
    const { element, orbital } = this.editor.build;
    if (pick.atom.orbital === 'none' || (pick.lobe && pick.lobe.kind === 'free') || this._occupied(pick)) return;
    const point = this.editor.attachPoint(pick.atom, pick.near);
    if (point.reason) return;
    const place = attachment(this.editor.molecule, pick.atom, point.dir, element, orbital);
    const data = elementData(element);
    this.ghost.position.copy(place.position);
    this.ghost.scale.setScalar(data.radius);
    this.ghost.material.color.set(data.color);
    this.ghost.visible = true;
    this._wire(pick.atom.position, place.position);
    if (pick.mesh) this.layer.hover(pick.mesh);
    this.dirty = true;
  }

  _hideGhost() {
    if (!this.ghost.visible && !this.layer.hovered) return;
    this.ghost.visible = false;
    this.wire.visible = false;
    this.layer.hover(null);
    this.dirty = true;
  }

  _clearHover() {
    this._hideGhost();
    if (this.gizmo.highlight(null)) this.dirty = true;
    if (!this.drag) this._say('');
  }

  _wire(from, to) {
    if (!to) return;
    const position = this.wire.geometry.attributes.position;
    position.setXYZ(0, from.x, from.y, from.z);
    position.setXYZ(1, to.x, to.y, to.z);
    position.needsUpdate = true;
    this.wire.visible = true;
    this.dirty = true;
  }

  _say(text) {
    this.readout.textContent = text;
    this.readout.hidden = !text;
  }
}
