/** Side panel: the examples, and the editor for whatever is selected. */
import { $, el, press, pressOnly, setValue } from './dom.js';
import { orbitalIcon } from './orbitalIcon.js';
import { ELEMENTS } from '../chemistry/elements.js';
import { ORBITALS, ORBITAL_GROUPS, orbitalData, hasNodes } from '../chemistry/orbitals.js';
import { resolveLink } from '../chemistry/overlaps.js';
import { PRESETS, PRESET_GROUPS } from '../editor/presets.js';

const AXES = ['x', 'y', 'z'];

/** The value shared by every item, or undefined when they differ. */
const shared = (items, get) => {
  const first = get(items[0]);
  return items.every((i) => get(i) === first) ? first : undefined;
};

export class Panel {
  constructor(editor) {
    this.editor = editor;
    this.turnStep = 15;
    this._buildExamples();
    this._buildOrbitals();
    this._buildTurn();
    $('atom-element').append(...Object.entries(ELEMENTS).map(([symbol, d]) => el('option', { value: symbol, text: `${symbol}  ${d.name}` })));
    this._bind();
    this.showTab('edit');
  }

  showTab(name) {
    this.openSheet(true);
    for (const button of document.querySelectorAll('[data-tab]')) {
      const on = button.dataset.tab === name;
      button.setAttribute('aria-selected', String(on));
      $(`pane-${button.dataset.tab}`).hidden = !on;
    }
  }

  /** On a phone the panel is a sheet that folds down to its tabs. */
  openSheet(open) {
    document.body.classList.toggle('sheet-closed', !open);
    $('sheet').setAttribute('aria-expanded', String(open));
  }

  _bindSheet() {
    const tabs = document.querySelector('.tabs');
    let from = null;
    let swiped = false;
    tabs.addEventListener('pointerdown', (e) => {
      from = e.clientY;
      swiped = false;
    });
    window.addEventListener('pointerup', (e) => {
      if (from === null) return;
      const dy = e.clientY - from;
      from = null;
      if (e.pointerType === 'mouse' || Math.abs(dy) < 24) return;
      swiped = true;
      this.openSheet(dy < 0);
    });
    window.addEventListener('pointercancel', () => { from = null; });
    tabs.addEventListener('click', (e) => {
      if (swiped) return;
      if (e.target.dataset.tab) this.showTab(e.target.dataset.tab);
      else if (e.target.closest('#sheet')) this.openSheet(document.body.classList.contains('sheet-closed'));
    });
  }

  // ---------------------------------------------------------------- construction
  _buildExamples() {
    const card = (p) => el('button', { class: 'example', on: { click: () => this.editor.loadPreset(p.id) } },
      [el('strong', { text: p.formula }), el('span', { text: p.name }), el('small', { text: p.note })]);
    $('examples').append(...PRESET_GROUPS.map((group) => el('div', { class: 'example-group' }, [
      el('h2', { text: group.name }),
      ...group.ids.map((id) => card(PRESETS.find((p) => p.id === id)))
    ])));
  }

  _buildOrbitals() {
    for (const group of ORBITAL_GROUPS) {
      const items = Object.entries(ORBITALS).filter(([, o]) => o.group === group.id);
      $('orbitals').append(el('div', { class: `orbital-group${items.length === 6 ? ' six' : ''}`, 'aria-label': group.name },
        items.map(([id, o]) => el('button', {
          class: 'orbital', html: `${orbitalIcon(id)}<span>${o.html}</span>`, title: o.hint, data: { orbital: id },
          on: { click: () => this.editor.setOrbital(id) }
        }))));
    }
  }

  _buildTurn() {
    const button = (axis, sign, text) => el('button', {
      class: 'btn', text, 'aria-label': `Turn ${axis.toUpperCase()} ${sign > 0 ? 'forward' : 'back'}`,
      on: { click: () => this.editor.rotateBy(this.editor.axis(axis), sign * THREE.MathUtils.degToRad(this.turnStep)) }
    });
    $('turn').append(...AXES.map((axis) => el('div', { class: 'turn-axis' },
      [el('b', { text: axis.toUpperCase() }), button(axis, -1, '−'), button(axis, 1, '+')])));
    $('turn-step').addEventListener('click', (event) => {
      if (!event.target.dataset.step) return;
      this.turnStep = Number(event.target.dataset.step);
      this.render();
    });
  }

  /** One slider for each bond of the selected atom, or for the bond between two selected atoms. */
  _renderLengths(atoms) {
    const e = this.editor;
    const m = e.molecule;
    const [atom, second] = atoms;
    const others = atoms.length === 1 ? m.neighbors(atom.id) : atoms.length === 2 && m.bond(atom.id, second.id) ? [second] : [];
    $('length-box').hidden = !others.length;
    const box = $('lengths');
    const key = [atom, ...others].map((a) => `${a.id}|${a.name}`).join();
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.replaceChildren(...others.map((n) => {
        const input = el('input', { type: 'range', min: 60, max: 180, step: 5, data: { to: n.id } });
        input.addEventListener('input', () => {
          e.beginGesture();
          e.setBondRatio(m.atom(atom.id), m.atom(n.id), Number(input.value) / 100);
        });
        input.addEventListener('change', () => e.endGesture());
        return el('label', { class: 'slider' }, [`${atom.name}–${n.name}`, el('output'), input]);
      }));
    }
    let rings = 0;
    for (const input of box.querySelectorAll('input')) {
      const other = m.atom(input.dataset.to);
      const percent = Math.round(100 * e.bondRatio(atom, other));
      input.disabled = e._inRing(atom, other);
      if (input.disabled) rings++;
      setValue(input, percent);
      input.previousSibling.textContent = `${percent}%`;
    }
    $('length-note').textContent = rings ? 'Bonds inside a ring cannot be stretched here.' : '100% is the usual length.';
  }

  _bind() {
    const e = this.editor;
    const click = (id, run) => $(id).addEventListener('click', run);
    this._bindSheet();
    click('select-all', () => e.selectAll());
    click('duplicate', () => e.duplicateSelected());
    click('delete', () => e.deleteSelected());
    click('clear', () => e.clear());
    click('bond-near', () => e.bondSelected());
    click('unbond', () => e.unbondSelected());
    click('overlap', () => e.showOverlaps());
    click('overlap-clear', () => e.clearOverlaps());
    click('fill', () => e.fillHydrogens());
    click('fill-all', () => e.fillHydrogens());
    click('align', () => e.restoreShape());

    $('bond-order').addEventListener('click', (event) => {
      const { order } = event.target.dataset;
      const [a, b] = e.selected;
      if (order && b) e.setBondOrder(a, b, Number(order));
    });
    $('outline').addEventListener('change', (event) => e.setProps({ outline: event.target.checked }));
    $('nodes').addEventListener('change', (event) => e.setProps({ nodes: event.target.checked }));
    $('atom-element').addEventListener('change', (event) => {
      e.setElement(event.target.value);
      event.target.blur(); // hand the keyboard back to the shortcuts
    });

    const name = $('atom-name');
    name.addEventListener('change', () => e.rename(name.value));
    name.addEventListener('keydown', (event) => { if (event.key === 'Enter') name.blur(); });
    name.addEventListener('blur', () => { if (e.primary) name.value = e.primary.name; });

    for (const [id, read] of [['atom-color', (v) => ({ color: v })], ['atom-radius', (v) => ({ radius: Number(v) })]]) {
      $(id).addEventListener('input', (event) => {
        e.beginGesture();
        e.setProps(read(event.target.value));
      });
      $(id).addEventListener('change', () => e.endGesture());
    }

    $('roster').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-atom]');
      if (chip) e.select(chip.dataset.atom, { toggle: event.ctrlKey || event.metaKey });
    });
    $('roster').addEventListener('dblclick', (event) => {
      const chip = event.target.closest('[data-atom]');
      const atom = chip && e.molecule.atom(chip.dataset.atom);
      if (!atom) return;
      if (event.shiftKey) e.selectElement(atom.element, { add: event.ctrlKey || event.metaKey });
      else e.emit('camera', { focus: atom.position });
    });
  }

  // ---------------------------------------------------------------- rendering
  render() {
    const e = this.editor;
    const atoms = e.selected;
    $('empty').hidden = atoms.length > 0;
    $('editor').hidden = atoms.length === 0;
    if (atoms.length) this._renderEditor(atoms);
    else $('fill-all').disabled = !e.molecule.atoms.some((a) => e.hydrogensNeeded(a) > 0);
    this._renderRoster();
  }

  _renderEditor(atoms) {
    const e = this.editor;
    const one = atoms.length === 1 ? atoms[0] : null;
    $('atom-name').hidden = !one;
    $('many').hidden = !!one;
    $('many').textContent = `${atoms.length} atoms`;
    if (one) setValue($('atom-name'), one.name);
    $('atom-element').value = shared(atoms, (a) => a.element) || '';

    this._renderBond(atoms);

    const orbital = shared(atoms, (a) => a.orbital);
    pressOnly($('orbitals'), 'orbital', orbital);
    $('about').innerHTML = orbital ? orbitalData(orbital).desc : 'The selected atoms have different orbitals. Picking one applies it to all of them.';

    const shaped = atoms.filter((a) => orbitalData(a.orbital).shape);
    const noded = atoms.filter((a) => hasNodes(a.orbital));
    this._switch('outline', shaped, (a) => a.outline, (o) => `${o.shape.name}, ${o.shape.angle}`);
    this._switch('nodes', noded, (a) => a.nodes, (o) => o.nodeText);
    const needed = atoms.reduce((n, a) => n + e.hydrogensNeeded(a), 0);
    $('fill').disabled = needed === 0;
    $('fill').textContent = needed ? `Fill with ${needed} H` : 'Fill with H';

    $('align-box').hidden = e.shapeState() !== 'off';
    const partner = one && e.twistPartner(one);
    $('turn-note').textContent = partner
      ? `X twists around the ${one.name}–${partner.name} bond. Y and Z turn the whole molecule.`
      : 'Bonded atoms turn along.';
    pressOnly($('turn-step'), 'step', this.turnStep);
    this._renderLengths(atoms);

    setValue($('atom-color'), atoms[0].color);
    setValue($('atom-radius'), atoms[0].radius);
    $('radius-out').textContent = atoms[0].radius.toFixed(2);
  }

  _switch(id, atoms, get, describe) {
    const input = $(id);
    input.disabled = !atoms.length;
    input.checked = atoms.length > 0 && atoms.every(get);
    input.indeterminate = !input.checked && atoms.some(get);
    const orbital = atoms.length ? shared(atoms, (a) => a.orbital) : null;
    $(`${id}-name`).textContent = orbital ? describe(orbitalData(orbital)) : '';
  }

  _renderBond(atoms) {
    const m = this.editor.molecule;
    $('bond-section').hidden = atoms.length < 2;
    if (atoms.length < 2) return;
    const [a, b] = atoms;
    const pairOnly = atoms.length === 2;
    $('bond-order').hidden = !pairOnly;
    $('bond-many').hidden = pairOnly;

    const ids = new Set(atoms.map((x) => x.id));
    const links = m.links.filter((l) => !l.ring && ids.has(l.a) && ids.has(l.b));
    const states = links.map((l) => resolveLink(m, l));
    const count = (test) => states.filter(test).length;
    const broken = count((s) => !s);
    const bonding = states.length - broken;

    if (pairOnly) {
      const max = this.editor.maxOrder(a, b);
      pressOnly($('bond-order'), 'order', Math.min(3, m.bondOrder(a.id, b.id)));
      for (const button of $('bond-order').children) button.disabled = Number(button.dataset.order) > max;
    }
    const parts = [];
    if (bonding) parts.push(`${bonding} side-on overlap${bonding > 1 ? 's' : ''}`);
    if (broken) parts.push(`${broken} broken (orbitals not parallel)`);
    const status = $('bond-status');
    status.textContent = parts.join(', ');
    status.hidden = !parts.length;
    status.className = `status ${broken ? 'bad' : 'good'}`;
    $('overlap-clear').disabled = !links.length;
  }

  _renderRoster() {
    const { molecule, selection } = this.editor;
    $('atom-count').textContent = `(${molecule.atoms.length})`;
    $('clear').disabled = !molecule.atoms.length;
    const roster = $('roster');
    const key = molecule.atoms.map((a) => `${a.id}|${a.name}|${a.color}|${a.orbital}`).join();
    if (roster.dataset.key !== key) {
      roster.dataset.key = key;
      roster.replaceChildren(...molecule.atoms.map((a) => {
        const dot = el('span', { class: 'dot' });
        dot.style.background = a.color;
        return el('button', { class: 'chip', data: { atom: a.id } }, [dot, `${a.name} · ${orbitalData(a.orbital).label}`]);
      }));
    }
    for (const chip of roster.children) press(chip, selection.has(chip.dataset.atom));
  }
}
