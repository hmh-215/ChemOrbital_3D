/**
 * MOService
 * Coordinates Molecular Orbital (MO) diagram generation and 3D visual synchronization.
 */
import {
  buildAtomicOrbitalDiagram,
  buildDiatomicMODiagram,
  buildPolyatomicMODiagram
} from '../../models/MolecularOrbitalEngine.js';

export class MOService {
  /**
   * Computes the MO diagram payload for current scene composition or selection.
   * @param {Object} params
   * @param {Array<AtomModel>} params.atoms
   * @param {Array<AtomModel>} params.selectedAtoms
   * @param {string} params.moViewMode - 'auto', 'molecular', 'localized'
   * @param {string|null} params.activePresetKey
   * @param {number} params.molecularCharge
   * @returns {Object|null}
   */
  static getMODiagramData({ atoms, selectedAtoms = [], moViewMode = 'auto', activePresetKey = null, molecularCharge = 0 }) {
    if (!atoms || atoms.length === 0) {
      return null;
    }

    // 1. If 1 atom is selected in localized mode, or only 1 atom exists on board:
    if (selectedAtoms.length === 1 && (moViewMode === 'localized' || atoms.length === 1)) {
      const atom = selectedAtoms[0];
      const effCharge = atoms.length === 1 ? molecularCharge : (atom.charge || 0);
      return buildAtomicOrbitalDiagram(atom, effCharge);
    }
    if (atoms.length === 1) {
      return buildAtomicOrbitalDiagram(atoms[0], molecularCharge);
    }

    // 2. If 2 atoms are selected, and mode is 'auto' or 'localized', compute localized bond MO!
    if (moViewMode === 'localized' || (moViewMode === 'auto' && selectedAtoms.length === 2)) {
      if (selectedAtoms.length >= 2) {
        return buildDiatomicMODiagram(selectedAtoms[0], selectedAtoms[1], molecularCharge);
      }
    }

    // 3. If active preset matches polyatomic SALC presets:
    if (activePresetKey) {
      const pKey = activePresetKey;
      if (pKey === 'preset-h2') {
        const hAtoms = atoms.filter(a => a.element === 'H' || a.name.startsWith('H'));
        if (hAtoms.length >= 2) {
          return buildDiatomicMODiagram(hAtoms[0], hAtoms[1], molecularCharge);
        }
      }
      if (pKey === 'preset-o2') {
        const oAtoms = atoms.filter(a => a.element === 'O' || a.name.startsWith('O'));
        if (oAtoms.length >= 2) {
          return buildDiatomicMODiagram(oAtoms[0], oAtoms[1], molecularCharge);
        }
      }
      if (
        pKey === 'preset-co2' ||
        pKey === 'preset-so2' ||
        pKey === 'preset-h2o' ||
        pKey === 'preset-sp2-c2h4' ||
        pKey === 'preset-sp-c2h2' ||
        pKey === 'preset-sp3-ch4'
      ) {
        return buildPolyatomicMODiagram(pKey, atoms, molecularCharge);
      }
    }

    // 4. Automatic chemical formula composition detection:
    const elemCounts = {};
    for (const a of atoms) {
      const el = (a.element || a.name.replace(/[0-9]/g, '')).trim();
      elemCounts[el] = (elemCounts[el] || 0) + 1;
    }
    const numAtoms = atoms.length;

    if (elemCounts['H'] === 2 && numAtoms === 2) {
      return buildDiatomicMODiagram(atoms[0], atoms[1], molecularCharge);
    }
    if (elemCounts['O'] === 2 && numAtoms === 2) {
      return buildDiatomicMODiagram(atoms[0], atoms[1], molecularCharge);
    }
    if (elemCounts['C'] === 1 && elemCounts['O'] === 2 && numAtoms === 3) {
      return buildPolyatomicMODiagram('co2', atoms, molecularCharge);
    }
    if (elemCounts['C'] === 4 && elemCounts['H'] === 6 && numAtoms === 10) {
      return buildPolyatomicMODiagram('butadiene', atoms, molecularCharge);
    }
    if (elemCounts['S'] === 1 && elemCounts['O'] === 2 && numAtoms === 3) {
      return buildPolyatomicMODiagram('so2', atoms, molecularCharge);
    }
    if (elemCounts['O'] === 1 && elemCounts['H'] === 2 && numAtoms === 3) {
      return buildPolyatomicMODiagram('h2o', atoms, molecularCharge);
    }
    if (elemCounts['C'] === 2 && elemCounts['H'] === 4 && numAtoms === 6) {
      return buildPolyatomicMODiagram('c2h4', atoms, molecularCharge);
    }
    if (elemCounts['C'] === 2 && elemCounts['H'] === 2 && numAtoms === 4) {
      return buildPolyatomicMODiagram('c2h2', atoms, molecularCharge);
    }
    if (elemCounts['C'] === 1 && elemCounts['H'] === 4 && numAtoms === 5) {
      return buildPolyatomicMODiagram('ch4', atoms, molecularCharge);
    }

    // 5. Fallback: If 2 atoms exist in total, use diatomic
    if (atoms.length === 2) {
      return buildDiatomicMODiagram(atoms[0], atoms[1], molecularCharge);
    }

    // 6. Default: Polyatomic generic
    return buildPolyatomicMODiagram('ch4', atoms, molecularCharge);
  }

  /**
   * Distributes a net molecular charge across diatomic target atoms.
   * @param {Array<AtomModel>} targetAtoms
   * @param {number} q
   */
  static applyChargeDistribution(targetAtoms, q) {
    if (!targetAtoms || targetAtoms.length !== 2) return;
    if (q === -2) { targetAtoms[0].charge = -1; targetAtoms[1].charge = -1; }
    else if (q === -1) { targetAtoms[0].charge = -1; targetAtoms[1].charge = 0; }
    else if (q === 0) { targetAtoms[0].charge = 0; targetAtoms[1].charge = 0; }
    else if (q === 1) { targetAtoms[0].charge = 1; targetAtoms[1].charge = 0; }
    else if (q === 2) { targetAtoms[0].charge = 1; targetAtoms[1].charge = 1; }
    else if (q === 3) { targetAtoms[0].charge = 2; targetAtoms[1].charge = 1; }
    else if (q === -3) { targetAtoms[0].charge = -2; targetAtoms[1].charge = -1; }
    else if (q >= 4) { targetAtoms[0].charge = 2; targetAtoms[1].charge = 2; }
    else if (q <= -4) { targetAtoms[0].charge = -2; targetAtoms[1].charge = -2; }
  }

  /**
   * Synchronizes 3D scene visual feedback with the MO bond order state.
   * Handles diatomic repulsion, broken bond cylinder, opposite wave phases, and nodal plane rendering.
   * @param {Object} params
   * @param {Array<AtomModel>} params.atoms
   * @param {Array<AtomModel>} params.selectedAtoms
   * @param {Array<BondModel>} params.bonds
   * @param {Object} params.moData
   * @param {Function} params.emit
   */
  static syncMOWith3D({ atoms, selectedAtoms, bonds, moData, emit }) {
    if (!moData) return;
    const isBroken = (moData.bondOrder <= 0.05);

    // Diatomic or 2-atom system (e.g. H2, O2, or localized bond)
    let a1 = null;
    let a2 = null;
    if (atoms.length === 2) {
      a1 = atoms[0];
      a2 = atoms[1];
    } else if (selectedAtoms.length === 2) {
      a1 = selectedAtoms[0];
      a2 = selectedAtoms[1];
    }

    if (!a1 || !a2) return;

    // 1. Update bond broken status
    bonds.forEach(b => {
      if ((b.atomAId === a1.id && b.atomBId === a2.id) || (b.atomAId === a2.id && b.atomBId === a1.id)) {
        b.setBroken(isBroken);
      }
    });

    // 2. Handle s-s diatomic (H2)
    if (a1.orbitalType === 's' && a2.orbitalType === 's') {
      if (isBroken) {
        bonds.forEach(b => {
          if ((b.atomAId === a1.id && b.atomBId === a2.id) || (b.atomAId === a2.id && b.atomBId === a1.id)) {
            b.setBroken(true);
          }
        });

        // Antibonding state:
        // Opposite phases: a1 is +1 (Red), a2 is -1 (Blue)
        a1.setPhase(1);
        a2.setPhase(-1);

        if (!a1._eqPos || !a2._eqPos) {
          const d = a1.position.distanceTo(a2.position);
          if (d >= 2.8) {
            const mid = a1.position.clone().add(a2.position).multiplyScalar(0.5);
            const dir = a2.position.clone().sub(a1.position).normalize();
            a1._eqPos = mid.clone().sub(dir.clone().multiplyScalar(0.75));
            a2._eqPos = mid.clone().add(dir.clone().multiplyScalar(0.75));
          } else {
            a1._eqPos = a1.position.clone();
            a2._eqPos = a2.position.clone();
          }
        }

        const bondDir = a2._eqPos.clone().sub(a1._eqPos).normalize();
        const midPoint = a1._eqPos.clone().add(a2._eqPos).multiplyScalar(0.5);

        // Repulsion: push outward to distance ~3.1
        a1.position.copy(midPoint.clone().sub(bondDir.clone().multiplyScalar(1.55)));
        a2.position.copy(midPoint.clone().add(bondDir.clone().multiplyScalar(1.55)));

        // Show vertical Nodal Plane (ψ = 0) at midpoint
        emit('nodalPlaneUpdated', {
          visible: true,
          position: midPoint,
          normal: bondDir,
          label: 'σ*(1s - 1s) Nodal Plane (ψ = 0)',
          color: '#38bdf8'
        });
      } else {
        // Bonding state (BO > 0):
        // Both positive phase (+1, Red)
        a1.setPhase(1);
        a2.setPhase(1);

        // Restore equilibrium distance
        if (a1._eqPos) a1.position.copy(a1._eqPos);
        if (a2._eqPos) a2.position.copy(a2._eqPos);

        // Hide Nodal Plane
        emit('nodalPlaneUpdated', { visible: false });
      }

      emit('atomUpdated', a1);
      emit('atomUpdated', a2);
      emit('bondsUpdated');
    } else {
      // General diatomic (e.g. O2)
      if (isBroken) {
        if (!a1._eqPos || !a2._eqPos) {
          const d = a1.position.distanceTo(a2.position);
          if (d >= 2.8) {
            const mid = a1.position.clone().add(a2.position).multiplyScalar(0.5);
            const dir = a2.position.clone().sub(a1.position).normalize();
            a1._eqPos = mid.clone().sub(dir.clone().multiplyScalar(0.8));
            a2._eqPos = mid.clone().add(dir.clone().multiplyScalar(0.8));
          } else {
            a1._eqPos = a1.position.clone();
            a2._eqPos = a2.position.clone();
          }
        }

        const bondDir = a2._eqPos.clone().sub(a1._eqPos).normalize();
        const midPoint = a1._eqPos.clone().add(a2._eqPos).multiplyScalar(0.5);

        a1.position.copy(midPoint.clone().sub(bondDir.clone().multiplyScalar(1.65)));
        a2.position.copy(midPoint.clone().add(bondDir.clone().multiplyScalar(1.65)));

        emit('nodalPlaneUpdated', {
          visible: true,
          position: midPoint,
          normal: bondDir,
          label: 'Antibonding Nodal Plane (BO = 0.0)',
          color: '#f472b6'
        });
      } else {
        if (a1._eqPos) a1.position.copy(a1._eqPos);
        if (a2._eqPos) a2.position.copy(a2._eqPos);
        emit('nodalPlaneUpdated', { visible: false });
      }

      emit('atomUpdated', a1);
      emit('atomUpdated', a2);
      emit('bondsUpdated');
    }
  }
}
