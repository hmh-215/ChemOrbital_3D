/**
 * Builds orbital objects from the orbital table. Geometries and materials are shared,
 * so changing opacity touches a handful of materials instead of rebuilding every lobe.
 */
import { orbitalData } from '../chemistry/orbitals.js';
import { vec } from '../chemistry/geometry.js';

/** Same colors as --sigma and --pi in tokens.css. */
const ROLE = { sigma: 0xe5484d, pi: 0x3e7bfa };
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/** Teardrop lobe along +Y: widens smoothly from the nucleus and closes in a round head. */
function lobeGeometry(length, radius, power) {
  const profile = (t) => Math.pow(t, power) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 5)));
  const steps = 32;
  const t = Array.from({ length: steps + 1 }, (_, i) => Math.sin((i / steps) * (Math.PI / 2))); // denser near the tip
  const widest = Math.max(...t.map(profile));
  return new THREE.LatheGeometry(t.map((v) => new THREE.Vector2((radius * profile(v)) / widest, v * length)), 32);
}

const LOBES = {
  hybrid: lobeGeometry(1.65, 0.62, 1.45),
  p: lobeGeometry(1.55, 0.58, 1.35),
  d: lobeGeometry(1.50, 0.54, 1.40),
  free: lobeGeometry(1.50, 0.50, 1.35),
  back: lobeGeometry(0.42, 0.20, 1.35)
};
const S_SPHERE = new THREE.SphereGeometry(0.68, 32, 24);
const TORUS = new THREE.TorusGeometry(0.65, 0.18, 18, 40);

/** Translucent material that is denser at the silhouette, so overlapping lobes stay readable. */
function cloudMaterial(color) {
  const material = new THREE.MeshStandardMaterial({
    color, transparent: true, roughness: 0.35, metalness: 0, side: THREE.DoubleSide, depthWrite: false
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      gl_FragColor.a = clamp(gl_FragColor.a * mix(0.75, 2.4, rim * rim), 0.0, 1.0);`);
  };
  return material;
}

export class CloudMaterials {
  constructor() {
    const both = () => ({ sigma: cloudMaterial(ROLE.sigma), pi: cloudMaterial(ROLE.pi) });
    this.lobe = both();
    this.free = both();
    this.link = cloudMaterial(ROLE.pi);
    this.hover = cloudMaterial(0xffd166);
    this.hover.opacity = 0.6;
  }

  setOpacity(opacity) {
    const strong = Math.min(1, Math.max(0.2, opacity * 1.2));
    this.lobe.sigma.opacity = this.lobe.pi.opacity = Math.min(1, opacity);
    this.free.sigma.opacity = this.free.pi.opacity = this.link.opacity = strong;
  }
}

const planeGeometry = new THREE.PlaneGeometry(3.6, 3.6);
const planeEdges = new THREE.EdgesGeometry(planeGeometry);
const nodeFill = new THREE.MeshBasicMaterial({ color: 0x9aa5b1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const nodeLine = new THREE.LineBasicMaterial({ color: 0x9aa5b1, transparent: true, opacity: 0.8 });
const outlineLine = new THREE.LineDashedMaterial({ color: 0x4fb286, dashSize: 0.14, gapSize: 0.08 });
const outlineFill = new THREE.MeshBasicMaterial({ color: 0x4fb286, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });

const CONE_H = 1.55;
const CONE_R = CONE_H * Math.SQRT2; // half-angle 54.74°
const coneGeometry = new THREE.ConeGeometry(CONE_R, CONE_H, 48, 1, true).translate(0, -CONE_H / 2, 0);
const coneRim = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 49 }, (_, i) => {
  const t = (i / 48) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(t) * CONE_R, -CONE_H, Math.sin(t) * CONE_R);
}));

function nodalSurfaces(data) {
  const group = new THREE.Group();
  for (const normal of data.nodes || []) {
    const plane = new THREE.Group();
    plane.add(new THREE.Mesh(planeGeometry, nodeFill), new THREE.LineSegments(planeEdges, nodeLine));
    plane.quaternion.setFromUnitVectors(FORWARD, vec(normal));
    group.add(plane);
  }
  if (data.cones) {
    for (const z of [1, -1]) {
      const cone = new THREE.Group();
      cone.add(new THREE.Mesh(coneGeometry, nodeFill), new THREE.Line(coneRim, nodeLine));
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, z));
      group.add(cone);
    }
  }
  return group;
}

const outlineCache = new Map();
function outline(id, data) {
  if (!outlineCache.has(id)) {
    const tips = data.lobes.filter((l) => l.kind === 'hybrid').map((l) => vec(l.d).multiplyScalar(1.65));
    const edges = new THREE.BufferGeometry().setFromPoints(data.shape.edges.flat().map((i) => tips[i]));
    const faces = new THREE.BufferGeometry().setFromPoints(data.shape.faces.flat().map((i) => tips[i]));
    outlineCache.set(id, { edges, faces, hasFaces: data.shape.faces.length > 0 });
  }
  const cached = outlineCache.get(id);
  const group = new THREE.Group();
  const lines = new THREE.LineSegments(cached.edges, outlineLine);
  lines.computeLineDistances();
  group.add(lines);
  if (cached.hasFaces) group.add(new THREE.Mesh(cached.faces, outlineFill));
  return group;
}

function lobe(geometry, dir, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.quaternion.setFromUnitVectors(UP, vec(dir));
  return mesh;
}

/** Orbital cloud for one atom, in the atom's own frame, colored by `roles` and drawn along `lines`. Pickable meshes carry `userData.lobe`. */
export function buildOrbital(id, { outline: showOutline, nodes, roles, lines, view, materials }) {
  const data = orbitalData(id);
  const group = new THREE.Group();

  if (id === 's') {
    const sphere = new THREE.Mesh(S_SPHERE, materials.lobe.sigma);
    sphere.userData.lobe = { kind: 's' };
    group.add(sphere);
  }
  data.lobes.forEach((l, i) => {
    if (l.kind === 'free' && !view.freeP) return;
    const line = lines[i] || l.d;
    const mesh = lobe(LOBES[l.kind], line, (l.kind === 'free' ? materials.free : materials.lobe)[roles[i]]);
    mesh.userData.lobe = { kind: l.kind, d: l.d };
    group.add(mesh);
    if (l.kind === 'hybrid' && view.backLobes) group.add(lobe(LOBES.back, line.map((v) => -v), materials.lobe.sigma));
  });
  if (data.torus) group.add(new THREE.Mesh(TORUS, materials.lobe[roles[0]]));
  if (nodes) group.add(nodalSurfaces(data));
  if (showOutline && data.shape) group.add(outline(id, data));

  group.scale.setScalar(view.scale);
  return group;
}
