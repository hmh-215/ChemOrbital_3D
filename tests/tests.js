/**
 * Dependency-free tests for the chemistry and editor code.
 * Serve the project folder and open /tests/ in a browser.
 */
import { Editor } from '../src/editor/Editor.js';
import { PRESETS, PRESET_GROUPS } from '../src/editor/presets.js';
import { ORBITALS, sigmaLobes } from '../src/chemistry/orbitals.js';
import { parseElement } from '../src/chemistry/elements.js';
import { describeMolecule } from '../src/chemistry/formula.js';
import { direction, lobeDirs, lobeLines, lobeRoles, matchLobes } from '../src/chemistry/geometry.js';
import { resolveLink } from '../src/chemistry/overlaps.js';

const tests = [];
const test = (name, run) => tests.push({ name, run });
const ok = (value, message) => { if (!value) throw new Error(message || 'expected a truthy value'); };
const eq = (a, b, message = '') => { if (a !== b) throw new Error(`${message} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const near = (a, b, tolerance = 0.01, message = '') => { if (!(Math.abs(a - b) <= tolerance)) throw new Error(`${message} expected about ${b}, got ${a}`); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const angle = (center, a, b) => THREE.MathUtils.radToDeg(direction(center, a).angleTo(direction(center, b)));
const formula = (e) => describeMolecule(e.molecule).formula;
const turn = (e, axis, degrees) => e.rotateBy(e.axis(axis), THREE.MathUtils.degToRad(degrees));
const links = (e) => e.molecule.links.map((l) => resolveLink(e.molecule, l));

/** Worst alignment (cosine) between any bond and the lobe it should sit on. */
function worstFit(molecule, atom) {
  const lobes = lobeDirs(atom);
  const dirs = molecule.neighbors(atom.id).map((n) => direction(atom, n));
  if (!lobes.length || !dirs.length) return 1;
  return Math.min(...matchLobes(dirs, lobes).map((j, i) => (j < 0 ? -1 : dirs[i].dot(lobes[j]))));
}
function noClashes(molecule) {
  molecule.atoms.forEach((a, i) => molecule.atoms.slice(i + 1).forEach((b) => {
    ok(a.position.distanceTo(b.position) > 0.9, `${a.name} and ${b.name} overlap`);
  }));
}
function start(element = 'C', orbital = 'sp3') {
  const e = new Editor();
  const atom = e.placeAtom(V(0, 0, 0), { element, orbital });
  return { e, atom };
}

test('element symbols keep their case', () => {
  eq(parseElement('Cl_eq1'), 'Cl');
  eq(parseElement('H_ax1'), 'H');
  eq(parseElement('C12'), 'C');
});

test('every orbital has unit lobes that are not duplicated', () => {
  for (const [id, o] of Object.entries(ORBITALS)) {
    o.lobes.forEach((l, i) => {
      near(Math.hypot(...l.d), 1, 1e-6, id);
      o.lobes.slice(i + 1).forEach((k) => ok(Math.hypot(...l.d.map((v, n) => v - k.d[n])) > 0.5, `${id} repeats a lobe`));
    });
  }
});

const EXPECTED = {
  ch4: 'CH₄', c2h4: 'CH₂=CH₂', c2h2: 'HC≡CH', benzene: 'C₆H₆', chair: 'C₆H₁₂', boat: 'C₆H₁₂',
  graphene: 'C₄₂', pcl5: 'PCl₅', sf6: 'SF₆', so2: 'SO₂', h2o: 'H₂O', h2: 'H₂', o2: 'O₂', co2: 'CO₂', d: '5 × d'
};
for (const preset of PRESETS) {
  test(`example ${preset.id}: formula, lobes on bonds, bonding overlaps`, () => {
    const e = new Editor();
    e.loadPreset(preset.id);
    eq(formula(e), EXPECTED[preset.id]);
    noClashes(e.molecule);
    const limit = preset.id === 'boat' ? 0.75 : 0.9;
    for (const a of e.molecule.atoms) ok(worstFit(e.molecule, a) > limit, `${a.name} lobes miss its bonds (${worstFit(e.molecule, a).toFixed(2)})`);
    for (const l of e.molecule.links) if (!l.ring) eq(resolveLink(e.molecule, l)?.type, 'pi', l.axisA);
  });
}

test('fill with H on a bare carbon makes methane', () => {
  const { e, atom } = start('C', 'none');
  eq(e.fillHydrogens(), 4);
  eq(formula(e), 'CH₄');
  const [a, b] = e.molecule.neighbors(atom.id);
  near(angle(atom, a, b), 109.47);
  eq(e.fillHydrogens(), 0);
});

for (const [element, orbital, expected] of [['N', 'sp3', 'NH₃'], ['O', 'sp3', 'H₂O'], ['S', 'sp3', 'H₂S'], ['P', 'sp3', 'H₃P'], ['S', 'sp3d2', 'H₆S'], ['F', 'pz', 'HF']]) {
  test(`fill with H on ${element} (${orbital}) gives ${expected}`, () => {
    const { e } = start(element, orbital);
    e.fillHydrogens();
    eq(formula(e), expected);
    noClashes(e.molecule);
  });
}

test('building on a full atom adds nothing', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  eq(e.buildOn(atom, V(1, 1, 1)), null);
  eq(e.buildOn(e.molecule.atoms[1], V(1, 0, 0)), null);
  eq(e.molecule.atoms.length, 5);
});

test('a lobe never gets two atoms', () => {
  const { e, atom } = start();
  for (let i = 0; i < 4; i++) ok(e.buildOn(atom, V(1, 1, 1)));
  noClashes(e.molecule);
});

test('attached sp³ carbon is staggered', () => {
  const { e, atom } = start();
  const c2 = e.buildOn(atom, V(1, 1, 1));
  e.select(null);
  e.fillHydrogens();
  eq(formula(e), 'CH₃–CH₃');
  const axis = direction(atom, c2);
  const flat = (from, to) => { const d = direction(from, to); return d.addScaledVector(axis, -d.dot(axis)).normalize(); };
  const hs = (x) => e.molecule.neighbors(x.id).filter((n) => n.element === 'H');
  near(THREE.MathUtils.radToDeg(Math.min(...hs(c2).map((h) => flat(atom, hs(atom)[0]).angleTo(flat(c2, h))))), 60, 1);
});

function ethane() {
  const { e, atom } = start();
  const c2 = e.buildOn(atom, V(1, 1, 1));
  e.select(null);
  e.fillHydrogens();
  return { e, a: atom, b: c2 };
}

test('double bond turns ethane into planar ethylene', () => {
  const { e, a, b } = ethane();
  ok(e.setBondOrder(a, b, 2));
  eq(formula(e), 'CH₂=CH₂');
  eq(a.orbital + b.orbital, 'sp2sp2');
  eq(links(e).map((l) => l.type).join(), 'pi');
  const hs = e.molecule.atoms.filter((x) => x.element === 'H');
  const normal = V(0, 0, 0).crossVectors(direction(a, b), direction(a, e.molecule.neighbors(a.id).find((n) => n.element === 'H'))).normalize();
  hs.forEach((h) => near(h.position.clone().sub(a.position).dot(normal), 0, 0.01, 'planar'));
  near(angle(a, b, e.molecule.neighbors(a.id).find((n) => n.element === 'H')), 120);
});

test('triple bond makes linear acetylene, single brings back sp³', () => {
  const { e, a, b } = ethane();
  e.setBondOrder(a, b, 3);
  eq(formula(e), 'HC≡CH');
  eq(links(e).map((l) => l.type).join(), 'pi,pi');
  near(angle(a, b, e.molecule.neighbors(a.id).find((n) => n.element === 'H')), 180, 0.1);
  e.setBondOrder(a, b, 1);
  eq(a.orbital, 'sp3');
  e.select(null);
  e.fillHydrogens();
  eq(formula(e), 'CH₃–CH₃');
  noClashes(e.molecule);
});

test('carbon dioxide from two double bonds is linear', () => {
  const { e, atom } = start();
  const o1 = e.attachAtom(atom, lobeDirs(atom)[0], { element: 'O', orbital: 'sp3' });
  const o2 = e.attachAtom(atom, lobeDirs(atom)[1], { element: 'O', orbital: 'sp3' });
  ok(e.setBondOrder(atom, o1, 2));
  ok(e.setBondOrder(atom, o2, 2));
  eq(formula(e), 'CO₂');
  eq(atom.orbital, 'sp');
  near(angle(atom, o1, o2), 180, 0.1);
  eq(links(e).map((l) => l && l.type).join(), 'pi,pi');
});

test('sulfur dioxide stays bent', () => {
  const { e, atom } = start('S', 'sp3');
  const o1 = e.attachAtom(atom, lobeDirs(atom)[0], { element: 'O', orbital: 'sp3' });
  const o2 = e.attachAtom(atom, lobeDirs(atom)[1], { element: 'O', orbital: 'sp3' });
  e.setBondOrder(atom, o1, 2);
  e.setBondOrder(atom, o2, 2);
  eq(formula(e), 'SO₂');
  near(angle(atom, o1, o2), 120, 0.1);
  eq(links(e).map((l) => l && l.type).join(), 'pi,pi');
});

test('butadiene: both double bonds stay bonding', () => {
  const { e, atom: c1 } = start();
  const c2 = e.buildOn(c1, V(1, 0, 0));
  const c3 = e.buildOn(c2, V(1, 0, 0));
  const c4 = e.buildOn(c3, V(1, 0, 0));
  e.setBondOrder(c1, c2, 2);
  e.setBondOrder(c3, c4, 2);
  e.select(null);
  e.fillHydrogens();
  eq(formula(e), 'C₄H₆');
  eq(links(e).map((l) => l && l.type).join(), 'pi,pi');
  noClashes(e.molecule);
});

test('impossible bonds are refused without changing anything', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  const before = e.molecule.serialize();
  eq(e.setBondOrder(atom, e.molecule.atoms[1], 2), false);
  eq(e.setBondOrder(e.molecule.atoms[1], e.molecule.atoms[2], 1), false);
  eq(e.molecule.serialize(), before);
});

test('bonding two separate pieces snaps them together', () => {
  const e = new Editor();
  const a = e.placeAtom(V(0, 0, 0), { element: 'C', orbital: 'sp3' });
  const b = e.placeAtom(V(6, 2, 1), { element: 'C', orbital: 'sp3' });
  ok(e.setBondOrder(a, b, 1));
  near(a.position.distanceTo(b.position), 2.4);
  near(worstFit(e.molecule, a), 1, 1e-3);
  near(worstFit(e.molecule, b), 1, 1e-3);
});

test('a quarter turn breaks a π bond and a half turn restores it', () => {
  const e = new Editor();
  e.loadPreset('c2h4');
  e.select(e.molecule.atoms.find((a) => a.name === 'C2').id);
  turn(e, 'x', 90);
  eq(links(e)[0], null);
  eq(e.shapeState(), 'off');
  turn(e, 'x', 90);
  eq(links(e)[0].type, 'pi');
  turn(e, 'x', 90);
  e.restoreShape();
  eq(links(e)[0].type, 'pi');
});

test('lobes are colored by the bond they make', () => {
  const e = new Editor();
  e.loadPreset('c2h4');
  eq(lobeRoles(e.molecule, e.molecule.atoms[0]).join(), 'sigma,sigma,sigma,pi,pi');
  const { e: f, atom } = start('F', 'pz');
  eq(lobeRoles(f.molecule, atom).join(), 'pi,pi');
  f.fillHydrogens();
  eq(formula(f), 'HF');
  eq(lobeRoles(f.molecule, atom).join(), 'sigma,sigma');
});

test('every example is in exactly one group', () => {
  eq(PRESET_GROUPS.flatMap((g) => g.ids).sort().join(), PRESETS.map((p) => p.id).sort().join());
});

test('p–d and δ overlaps are found', () => {
  const e = new Editor();
  const s = e.placeAtom(V(0, 0, 0), { element: 'S', orbital: 'dxz' });
  const o = e.placeAtom(V(2.4, 0, 0), { element: 'O', orbital: 'pz' });
  e.select([s.id, o.id]);
  eq(e.showOverlaps(), 1);
  eq(links(e)[0].type, 'pi');
  const f = new Editor();
  const a = f.placeAtom(V(0, 0, 0), { element: 'S', orbital: 'dxy' });
  const b = f.placeAtom(V(0, 0, 2.4), { element: 'S', orbital: 'dxy' });
  f.select([a.id, b.id]);
  eq(f.showOverlaps(), 1);
  eq(links(f)[0].type, 'delta');
  f.select(b.id);
  turn(f, 'z', 90);
  eq(links(f)[0].type, 'delta');
  turn(f, 'z', 45);
  eq(links(f)[0], null);
});

test('changing hybridization moves attached groups to the new angles', () => {
  const { e, atom } = start();
  e.buildOn(atom, V(1, 1, 1));
  e.buildOn(atom, V(-1, -1, 1));
  const [n1, n2] = e.molecule.neighbors(atom.id);
  e.select(atom.id);
  e.setOrbital('sp2');
  near(angle(atom, n1, n2), 120, 0.1);
  e.setOrbital('sp');
  near(angle(atom, n1, n2), 180, 0.1);
  e.setOrbital('sp3');
  near(angle(atom, n1, n2), 109.47, 0.1);
});

test('changing hybridization in a ring does not move ring atoms', () => {
  const e = new Editor();
  e.loadPreset('chair');
  const ring = e.molecule.atoms.filter((a) => a.element === 'C');
  const before = ring.map((a) => a.position.clone());
  e.select(ring[0].id);
  e.setOrbital('sp3');
  ring.forEach((a, i) => near(a.position.distanceTo(before[i]), 0, 1e-6));
});

test('too many bonds for a hybridization is refused', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  e.select(atom.id);
  e.setOrbital('sp2');
  eq(atom.orbital, 'sp3');
});

test('each action is one undo step, and undo and redo restore exactly', () => {
  const { e, a, b } = ethane();
  const steps = e.history.past.length;
  const before = e.molecule.serialize();
  e.setBondOrder(a, b, 2);
  eq(e.history.past.length, steps + 1);
  const after = e.molecule.serialize();
  e.undo();
  eq(e.molecule.serialize(), before);
  e.redo();
  eq(e.molecule.serialize(), after);
});

test('a drag is one undo step and selecting is none', () => {
  const { e, atom } = start();
  const steps = e.history.past.length;
  e.select(null);
  e.select(atom.id);
  e.beginGesture();
  for (let i = 0; i < 10; i++) e.moveBy(V(0.1, 0, 0));
  e.endGesture();
  eq(e.history.past.length, steps + 1);
  e.undo();
  near(e.molecule.atoms[0].position.x, 0, 1e-6);
});

test('a group turns rigidly about its centre', () => {
  const e = new Editor();
  e.loadPreset('c2h4');
  e.selectAll();
  const d = () => e.molecule.atoms[0].position.distanceTo(e.molecule.atoms[5].position);
  const before = d();
  turn(e, 'y', 15);
  near(d(), before, 1e-6);
  eq(links(e)[0].type, 'pi');
});

test('duplicate keeps bonds, π links and unique names', () => {
  const e = new Editor();
  e.loadPreset('c2h4');
  e.selectAll();
  e.duplicateSelected();
  eq(e.molecule.atoms.length, 12);
  eq(e.molecule.bonds.length, 10);
  eq(links(e).filter((l) => l.type === 'pi').length, 2);
  eq(new Set(e.molecule.atoms.map((a) => a.name)).size, 12);
  noClashes(e.molecule);
});

test('deleting a ring atom removes the delocalized ring', () => {
  const e = new Editor();
  e.loadPreset('benzene');
  e.select(e.molecule.atoms[0].id);
  e.deleteSelected();
  eq(e.molecule.links.length, 0);
  eq(e.selection.size, 0);
});

test('changing the element renames, recolors and keeps the bonds', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  e.select(e.molecule.atoms[1].id);
  e.setElement('Cl');
  eq(formula(e), 'CH₃Cl');
  eq(e.primary.name, 'Cl1');
  eq(sigmaLobes(atom.orbital).length, 4);
});

const distances = (m) => m.bonds.map((b) => m.atom(b.a).position.distanceTo(m.atom(b.b).position));
const fits = (m) => Math.min(...m.atoms.map((a) => worstFit(m, a)));

test('turning an atom carries everything bonded to it', () => {
  for (const id of ['ch4', 'c2h4', 'benzene', 'chair', 'sf6', 'h2o']) {
    const e = new Editor();
    e.loadPreset(id);
    const m = e.molecule;
    const [atom] = m.atoms;
    const fit = fits(m);
    const before = distances(m);
    const pairs = m.atoms.map((a) => a.position.distanceTo(m.atoms[1].position));
    const places = m.atoms.map((a) => a.position.clone());
    e.select(atom.id);
    turn(e, 'y', 35);
    turn(e, 'z', 50);
    distances(m).forEach((d, i) => near(d, before[i], 1e-6, id));
    m.atoms.forEach((a, i) => near(a.position.distanceTo(m.atoms[1].position), pairs[i], 1e-6, id));
    near(fits(m), fit, 1e-6, id);
    near(atom.position.distanceTo(places[0]), 0, 1e-6, id);
    ok(m.neighbors(atom.id).some((n) => n.position.distanceTo(places[m.atoms.indexOf(n)]) > 0.5), `${id} neighbors should move`);
  }
});

test('turning about a bond twists only this side of it', () => {
  const { e, a, b } = ethane();
  e.fillHydrogens();
  const m = e.molecule;
  e.select(a.id);
  const mine = m.neighbors(a.id).filter((n) => n !== b);
  const theirs = m.neighbors(b.id);
  const before = new Map(m.atoms.map((x) => [x.id, x.position.clone()]));
  turn(e, 'x', 60);
  mine.forEach((n) => ok(n.position.distanceTo(before.get(n.id)) > 0.5));
  theirs.forEach((n) => near(n.position.distanceTo(before.get(n.id)), 0, 1e-6));
  ok(fits(m) > 0.999);
});

test('turning leaves other molecules alone', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  const other = e.placeAtom(V(9, 0, 0), { element: 'O', orbital: 'sp3' });
  e.select(atom.id);
  turn(e, 'y', 90);
  near(other.position.distanceTo(V(9, 0, 0)), 0, 1e-9);
});

test('moving an atom stretches its bond and the lobes follow', () => {
  const { e, atom: a } = start();
  const b = e.buildOn(a, V(1, 1, 1));
  const m = e.molecule;
  e.select(b.id);
  const home = b.position.clone();
  const poses = m.atoms.map((x) => x.quaternion.clone());
  e.beginGesture();
  for (let i = 0; i < 12; i++) e.moveBy(V(-0.1, 0.25, 0.1));
  ok(e.bondRatio(a, b) > 1.1);
  ok(worstFit(m, a) > 0.999 && worstFit(m, b) > 0.999, 'both lobes should stay on the bond');
  e.moveBy(home.sub(b.position));
  m.atoms.forEach((x, i) => near(Math.abs(x.quaternion.dot(poses[i])), 1, 1e-6));
  e.endGesture();
});

test('a lobe is drawn on its bond even when the angle is not ideal', () => {
  const { e, atom } = start();
  e.fillHydrogens();
  const h = e.molecule.neighbors(atom.id)[0];
  e.select(h.id);
  e.moveBy(V(0.9, 0.4, 0));
  const drawn = lobeLines(e.molecule, atom).map((d, i) => (d ? V(...d).applyQuaternion(atom.quaternion) : lobeDirs(atom)[i]));
  for (const n of e.molecule.neighbors(atom.id)) {
    ok(Math.max(...drawn.map((d) => d.dot(direction(atom, n)))) > 0.9995);
  }
});

test('bond length slides the whole group, but not a ring bond', () => {
  const { e, a, b } = ethane();
  e.fillHydrogens();
  const gap = b.position.distanceTo(e.molecule.neighbors(b.id)[1].position);
  ok(e.setBondRatio(a, b, 1.5));
  near(e.bondRatio(a, b), 1.5, 1e-6);
  near(b.position.distanceTo(e.molecule.neighbors(b.id)[1].position), gap, 1e-6);
  e.loadPreset('benzene');
  const [c] = e.molecule.atoms;
  const next = e.molecule.neighbors(c.id).find((n) => n.element === 'C');
  eq(e.setBondRatio(c, next, 1.5), false);
});

test('restoring the shape is offered only when it helps', () => {
  const e = new Editor();
  for (const { id } of PRESETS) {
    e.loadPreset(id);
    e.selectAll();
    // The boat really is strained: its flagpole hydrogens are bent.
    eq(e.shapeState() === 'off', id === 'boat', id);
  }
  e.loadPreset('ch4');
  const m = e.molecule;
  const [carbon, h, h2] = m.atoms;
  e.select(h.id);
  e.moveBy(V(0.8, 0.5, 0.3));
  eq(e.shapeState(), 'off');
  e.restoreShape();
  eq(e.shapeState(), 'on');
  near(angle(carbon, h, h2), 109.47, 0.1);
  distances(m).forEach((d) => near(d, 1.95, 1e-6));
  e.loadPreset('boat');
  e.selectAll();
  e.restoreShape();
  noClashes(m);
  e.clear();
  e.placeAtom(V(0, 0, 0), { element: 'C', orbital: 'sp3' });
  eq(e.shapeState(), null);
});

test('a cancelled drag leaves no trace', () => {
  const { e } = start();
  const before = e.molecule.serialize();
  const steps = e.history.past.length;
  e.beginGesture();
  e.moveBy(V(1, 0, 0));
  e.cancelGesture();
  eq(e.molecule.serialize(), before);
  eq(e.history.past.length, steps);
});

test('picking an element again goes to its next orbital', () => {
  const e = new Editor();
  e.pickElement('C');
  eq(e.build.orbital, 'sp3');
  e.pickElement('C');
  eq(e.build.orbital, 'sp2');
  e.pickElement('C');
  e.pickElement('C');
  eq(e.build.orbital, 'sp3');
});

const log = document.getElementById('log');
let failed = 0;
for (const { name, run } of tests) {
  const row = document.createElement('div');
  try {
    run();
    row.className = 'pass';
    row.textContent = `✓ ${name}`;
  } catch (err) {
    failed++;
    row.className = 'fail';
    row.textContent = `✗ ${name}`;
    const detail = document.createElement('pre');
    detail.textContent = err.message + (err.message.includes('expected') ? '' : `\n${err.stack}`);
    row.append(detail);
  }
  log.append(row);
}
document.getElementById('summary').textContent = failed ? `${failed} of ${tests.length} tests failed` : `All ${tests.length} tests passed`;
window.testResults = { total: tests.length, failed };
