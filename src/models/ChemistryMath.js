/**
 * ChemistryMath.js
 * Domain chemistry mathematics and geometric alignment algorithms.
 *
 * Re-exports from modular sub-packages:
 * - ./math/FormulaMath.js: Element parsing and Hill-system molecular formula calculation
 * - ./math/OrbitalLobes.js: Unhybridized p/d orientation axes and 3D directional lobes
 * - ./math/BondAlignment.js: 3D Euler angles, rotation slider snap points, and attachment auto-rotation
 * - ./math/OverlapDetection.js: Overlap compatibility and orbital orientation for p-p, p-d, and d-d bonding
 */

export * from './math/FormulaMath.js';
export * from './math/OrbitalLobes.js';
export * from './math/BondAlignment.js';
export * from './math/OverlapDetection.js';
