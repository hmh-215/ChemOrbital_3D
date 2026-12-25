/** Top bar, tool rail, build dock, formula and messages: everything around the canvas. */
import { $, el, press, pressOnly, setValue } from './dom.js';
import { ELEMENTS } from '../chemistry/elements.js';
import { ORBITALS } from '../chemistry/orbitals.js';
import { describeMolecule } from '../chemistry/formula.js';

const HINTS = {
  select: 'Drag an atom to move it, or empty space to move the view. Right-drag to change the camera angle.',
  rotate: 'Drag a ring to turn the atom with everything bonded to it, or empty space to change the camera angle.',
  build: 'Click a lobe to bond the new atom there, or empty space to place it alone.',
  bond: 'Drag from one atom to another. Repeat to go from single to double to triple.',
  box: 'Drag a box around atoms to select them.'
};

const TOUCH_HINTS = {
  select: 'Drag a selected atom to move it, or empty space to move the view. Two fingers change the angle.',
  rotate: 'Tap an atom, then drag a ring. Drag empty space to change the camera angle.',
  build: 'Tap a lobe to bond an atom there, or empty space to place one.',
  bond: 'Drag from atom to atom, or tap one and then the other.',
  box: 'Drag a box around atoms. Two fingers still change the camera angle.'
};
const touchFirst = matchMedia('(pointer: coarse)');

export class Workspace {
  constructor(editor) {
    this.editor = editor;
    this._toastTimer = 0;
    this._buildDock();
    this._bind();
    editor.on('toast', ({ message, tone }) => this._toast(message, tone));
  }

  _buildDock() {
    for (const [symbol, data] of Object.entries(ELEMENTS)) {
      const dot = el('span', { class: 'dot' });
      dot.style.background = data.color;
      $('elements').append(el('button', {
        class: 'element', title: `${data.name}. Pick it again for its next orbital`, data: { element: symbol },
        on: { click: () => this.editor.pickElement(symbol) }
      }, [dot, symbol]));
    }
  }

  _bind() {
    const e = this.editor;
    $('tools').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tool]');
      if (button) e.setTool(button.dataset.tool);
    });
    $('build-orbitals').addEventListener('click', (event) => {
      const button = event.target.closest('[data-orbital]');
      if (button) e.setBuild(e.build.element, button.dataset.orbital);
    });
    $('undo').addEventListener('click', () => e.undo());
    $('redo').addEventListener('click', () => e.redo());
    $('fit').addEventListener('click', () => e.emit('camera', 'fit'));
    $('dock-fill').addEventListener('click', () => e.fillHydrogens());
    $('help').addEventListener('click', () => $('shortcuts').showModal());
    $('theme').addEventListener('click', () => {
      e.setLight(!e.light);
      try { localStorage.setItem('chemorbital-theme', e.light ? 'light' : 'dark'); } catch { /* storage may be blocked */ }
    });

    $('view-scale').addEventListener('input', (event) => e.setView({ scale: Number(event.target.value) }));
    $('view-opacity').addEventListener('input', (event) => e.setView({ opacity: Number(event.target.value) }));
    for (const key of ['freeP', 'backLobes', 'labels']) {
      $(`view-${key}`).addEventListener('change', (event) => e.setView({ [key]: event.target.checked }));
    }
    document.addEventListener('pointerdown', (event) => {
      if (!$('view-menu').contains(event.target)) $('view-menu').open = false;
    }, true);
  }

  render() {
    const e = this.editor;
    document.documentElement.dataset.theme = e.light ? 'light' : 'dark';
    $('theme').textContent = e.light ? 'Dark' : 'Light';
    $('undo').disabled = !e.history.canUndo;
    $('redo').disabled = !e.history.canRedo;

    pressOnly($('tools'), 'tool', e.tool);
    $('hint').textContent = (touchFirst.matches ? TOUCH_HINTS : HINTS)[e.tool];
    $('dock').hidden = e.tool !== 'build';
    for (const node of $('elements').children) press(node, e.tool === 'build' && node.dataset.element === e.build.element);

    const options = ELEMENTS[e.build.element].orbitals;
    const box = $('build-orbitals');
    if (box.dataset.for !== e.build.element) {
      box.dataset.for = e.build.element;
      box.replaceChildren(...options.map((id) => el('button', { html: ORBITALS[id].html, title: ORBITALS[id].hint, data: { orbital: id } })));
    }
    pressOnly(box, 'orbital', e.build.orbital);
    box.hidden = options.length < 2;

    const info = describeMolecule(e.molecule);
    $('formula').textContent = info.formula;
    $('formula-name').textContent = info.title;

    const v = e.view;
    setValue($('view-scale'), v.scale);
    setValue($('view-opacity'), v.opacity);
    $('scale-out').textContent = `${v.scale.toFixed(2)}×`;
    $('opacity-out').textContent = `${Math.round(v.opacity * 100)}%`;
    for (const key of ['freeP', 'backLobes', 'labels']) $(`view-${key}`).checked = v[key];
  }

  _toast(message, tone) {
    const node = $('toast');
    node.textContent = message;
    node.className = `toast show ${tone === 'warn' ? 'warn' : ''}`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => node.classList.remove('show'), tone === 'warn' ? 4200 : 2400);
  }
}
