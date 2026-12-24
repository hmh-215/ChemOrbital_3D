/** Small drawings of orbitals, projected from the same lobe table as the 3D view. */
import { orbitalData } from '../chemistry/orbitals.js';

/** σ color for hybrids and s, π color for unhybridized orbitals. */
const fill = (kind) => (kind === 'hybrid' ? 'var(--sigma)' : 'var(--pi)');

/** Three-quarter view: X to the right, Z up, Y into the page. */
function project([x, y, z]) {
  return { x: 0.9 * x + 0.5 * y, y: -(0.95 * z - 0.22 * x + 0.5 * y), depth: 0.8 * y - 0.45 * x };
}

export function orbitalIcon(id) {
  const data = orbitalData(id);
  const shapes = [];
  if (id === 's') shapes.push('<circle r="11" fill="var(--sigma)" opacity=".85"/>');
  const lobes = data.lobes.map((l) => ({ ...l, p: project(l.d) })).sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, kind } of lobes) {
    const length = Math.max(6, Math.hypot(p.x, p.y) * 17);
    const width = kind === 'free' || lobes.length > 4 ? 3.4 : 5;
    const angle = (Math.atan2(p.y, p.x) * 180) / Math.PI;
    shapes.push(`<path transform="rotate(${angle.toFixed(1)})" d="M0 0C${length * 0.35} ${-width * 1.5} ${length} ${-width * 1.4} ${length} 0S${length * 0.35} ${width * 1.5} 0 0Z" fill="${fill(kind)}" opacity="${kind === 'free' ? 0.6 : 0.92}" stroke="var(--raised)" stroke-width=".8"/>`);
  }
  if (data.torus) shapes.push('<ellipse rx="10" ry="3.6" fill="none" stroke="var(--pi)" stroke-width="3.4"/>');
  shapes.push('<circle r="2.2" fill="var(--ink)"/>');
  return `<svg viewBox="-19 -19 38 38" aria-hidden="true">${shapes.join('')}</svg>`;
}
