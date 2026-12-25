/** Keyboard shortcuts. Listed for the user in the dialog in index.html. */
import { $ } from './dom.js';
import { TURN_STEP } from '../editor/Editor.js';

const TOOL_KEYS = { v: 'select', r: 'rotate', b: 'build', l: 'bond', m: 'box' };
const ELEMENT_KEYS = { h: 'H', c: 'C', n: 'N', o: 'O', f: 'F', p: 'P', s: 'S' };
const ORBITAL_KEYS = { 0: 'none', 1: 'sp', 2: 'sp2', 3: 'sp3', 4: 'sp3d', 5: 'sp3d2' };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/**
 * The letter or digit pressed. Vietnamese and other non-English layouts report another
 * character, or none, so those fall back to the position of the key.
 */
function keyOf(e) {
  if (/^[ -~]$/.test(e.key)) return e.key.toLowerCase();
  const [, name] = /^(?:Key|Digit)(\w)$/.exec(e.code) || [];
  return name ? name.toLowerCase() : e.key.toLowerCase();
}

/** Fields where keys mean typing. Sliders, checkboxes and menus leave Ctrl shortcuts working. */
const TYPING = 'input[type=text], textarea';

export function bindShortcuts(editor, scene) {
  /** Arrow keys act in screen directions, whatever the camera angle. */
  const arrow = ([x, y]) => {
    const m = scene.camera.matrixWorld;
    const right = new THREE.Vector3().setFromMatrixColumn(m, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(m, 1);
    if (editor.tool === 'rotate') {
      editor.rotateBy(x ? up : right, (x || -y) * THREE.MathUtils.degToRad(TURN_STEP));
    } else {
      editor.moveBy(right.multiplyScalar(x * 0.2).add(up.multiplyScalar(y * 0.2)));
    }
  };

  window.addEventListener('keydown', (e) => {
    if ($('shortcuts').open || e.target.closest(TYPING)) return;
    if (e.target.closest('select') && !e.ctrlKey && !e.metaKey) return;
    const key = keyOf(e);
    const has = editor.selection.size > 0;
    let run = null;

    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') run = () => (e.shiftKey ? editor.redo() : editor.undo());
      else if (key === 'y') run = () => editor.redo();
      else if (key === 'a') run = () => editor.selectAll();
      else if (key === 'd') run = () => editor.duplicateSelected();
    } else if (e.altKey) {
      return;
    } else if (e.key === '?') run = () => $('shortcuts').showModal();
    else if (key === 'h' && e.shiftKey) run = () => editor.fillHydrogens();
    else if (key === 'c' && e.shiftKey) run = () => editor.pickElement('Cl');
    else if (e.shiftKey) return;
    else if (key === 'a' && has) run = () => editor.restoreShape();
    else if (TOOL_KEYS[key]) run = () => editor.setTool(TOOL_KEYS[key]);
    else if (ELEMENT_KEYS[key]) run = () => editor.pickElement(ELEMENT_KEYS[key]);
    else if (ORBITAL_KEYS[key] && has) run = () => editor.setOrbital(ORBITAL_KEYS[key]);
    else if (ARROWS[e.key] && has && e.target.type !== 'range') run = () => arrow(ARROWS[e.key]);
    else if (e.key === 'Delete' || e.key === 'Backspace') run = () => editor.deleteSelected();
    else if (e.key === 'Escape') run = () => editor.select(null);
    else if (e.key === 'Home') run = () => editor.emit('camera', 'fit');

    if (run) {
      e.preventDefault();
      run();
    }
  });
}
