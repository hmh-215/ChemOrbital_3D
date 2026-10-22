/**
 * OrbitalLobes.js
 * Extracts orbital lobes, unhybridized p/d orientation axes, and directional vectors.
 */

/**
 * Extracts all p-orbital orientation axes in world space for an atom
 */
export function getAtomUnhybridAxes(atom) {
  const axes = [];
  const type = atom.orbitalType;
  if (type === 'sp2') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'pz' });
  } else if (type === 'sp') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'pz' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'py' });
  } else if (type === 'pz') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'pz' });
  } else if (type === 'py') {
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'py' });
  } else if (type === 'px') {
    axes.push({ local: new THREE.Vector3(1, 0, 0), name: 'px' });
  } else if (type === 'p_all' || type === 'p') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'pz' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'py' });
    axes.push({ local: new THREE.Vector3(1, 0, 0), name: 'px' });
  } else if (type === 'dxz') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'dxz_z' });
    axes.push({ local: new THREE.Vector3(1, 0, 0), name: 'dxz_x' });
  } else if (type === 'dyz') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'dyz_z' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'dyz_y' });
  } else if (type === 'dxy') {
    axes.push({ local: new THREE.Vector3(1, 0, 0), name: 'dxy_x' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'dxy_y' });
  } else if (type === 'dx2y2') {
    axes.push({ local: new THREE.Vector3(1, 0, 0), name: 'dx2y2_x' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'dx2y2_y' });
  } else if (type === 'dz2') {
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'dz2_z' });
  } else if (type === 'sp3d' || type === 'sp3d2') {
    // Hypervalent valence d-orbitals for lateral pi-bonding
    axes.push({ local: new THREE.Vector3(0, 0, 1), name: 'd_pi_z' });
    axes.push({ local: new THREE.Vector3(0, 1, 0), name: 'd_pi_y' });
  }
  return axes.map(a => ({
    name: a.name,
    // World direction of positive (+/Red) lobe
    worldPosDir: a.local.clone().applyEuler(atom.rotation).normalize()
  }));
}

/**
 * Extracts directional electron lobes with phases, peak positions, and orbital types
 */
export function getAtomOrbitalLobes(atom) {
  if (!atom || !atom.orbitalType || atom.orbitalType === 'none' || atom.orbitalType === 's') {
    return [];
  }

  const type = atom.orbitalType;
  const rot = atom.rotation;
  const pAtom = atom.position;
  const hLobe = 1.05; // peak distance of lobe center

  const lobes = [];

  const addLobe = (localDir, phase, name, kind) => {
    const dirNorm = localDir.clone().normalize();
    const worldDir = dirNorm.clone().applyEuler(rot).normalize();
    const worldPeak = pAtom.clone().add(worldDir.clone().multiplyScalar(hLobe));
    lobes.push({
      localDir: dirNorm,
      worldDir,
      worldPeak,
      phase, // +1 (red) or -1 (blue)
      name,
      kind, // 'p', 'd', 'hybrid'
      orbitalType: type
    });
  };

  // p-orbitals
  if (type === 'px') {
    addLobe(new THREE.Vector3( 1, 0, 0),  1, 'px+', 'p');
    addLobe(new THREE.Vector3(-1, 0, 0), -1, 'px-', 'p');
  } else if (type === 'py') {
    addLobe(new THREE.Vector3(0,  1, 0),  1, 'py+', 'p');
    addLobe(new THREE.Vector3(0, -1, 0), -1, 'py-', 'p');
  } else if (type === 'pz') {
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'pz+', 'p');
    addLobe(new THREE.Vector3(0, 0, -1), -1, 'pz-', 'p');
  } else if (type === 'p' || type === 'p_all') {
    addLobe(new THREE.Vector3( 1, 0, 0),  1, 'px+', 'p');
    addLobe(new THREE.Vector3(-1, 0, 0), -1, 'px-', 'p');
    addLobe(new THREE.Vector3(0,  1, 0),  1, 'py+', 'p');
    addLobe(new THREE.Vector3(0, -1, 0), -1, 'py-', 'p');
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'pz+', 'p');
    addLobe(new THREE.Vector3(0, 0, -1), -1, 'pz-', 'p');
  } else if (type === 'sp') {
    // Unhybridized pz and py
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'pz+', 'p');
    addLobe(new THREE.Vector3(0, 0, -1), -1, 'pz-', 'p');
    addLobe(new THREE.Vector3(0,  1, 0),  1, 'py+', 'p');
    addLobe(new THREE.Vector3(0, -1, 0), -1, 'py-', 'p');
  } else if (type === 'sp2') {
    // Unhybridized pz
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'pz+', 'p');
    addLobe(new THREE.Vector3(0, 0, -1), -1, 'pz-', 'p');
    // Hypervalent Period 3+ elements have valence d-orbitals for lateral pi-bonding
    if (['S', 'P', 'Cl', 'As', 'Se', 'Br'].includes(atom.element)) {
      const s = Math.SQRT1_2;
      [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].forEach((ang, idx) => {
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        addLobe(new THREE.Vector3(s * cosA, s * sinA,  s),  1, `d_pi_eq${idx + 1}_fwd+`, 'd');
        addLobe(new THREE.Vector3(s * cosA, s * sinA, -s), -1, `d_pi_eq${idx + 1}_fwd-`, 'd');
        addLobe(new THREE.Vector3(-s * cosA, -s * sinA, -s),  1, `d_pi_eq${idx + 1}_back+`, 'd');
        addLobe(new THREE.Vector3(-s * cosA, -s * sinA,  s), -1, `d_pi_eq${idx + 1}_back-`, 'd');
      });
    }
  } else if (type === 'sp3') {
    const tetraDirs = [
      new THREE.Vector3( 1,  1,  1).normalize(),
      new THREE.Vector3(-1, -1,  1).normalize(),
      new THREE.Vector3(-1,  1, -1).normalize(),
      new THREE.Vector3( 1, -1, -1).normalize()
    ];
    tetraDirs.forEach((dir, idx) => {
      addLobe(dir, 1, `sp3_${idx + 1}`, 'hybrid');
    });
  } else if (type === 'sp3d') {
    // 5 hybrid lobes (3 equatorial at 120°, 2 axial at 90°)
    const eqAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
    eqAngles.forEach((ang, idx) => {
      addLobe(new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0), 1, `sp3d_eq${idx + 1}`, 'hybrid');
    });
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'sp3d_ax_top', 'hybrid');
    addLobe(new THREE.Vector3(0, 0, -1), -1, 'sp3d_ax_bot', 'hybrid');
    // Valence d-orbitals for lateral pi-bonding:
    const s = Math.SQRT1_2;
    eqAngles.forEach((ang, idx) => {
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      addLobe(new THREE.Vector3(s * cosA, s * sinA,  s),  1, `d_pi_eq${idx + 1}_fwd+`, 'd');
      addLobe(new THREE.Vector3(s * cosA, s * sinA, -s), -1, `d_pi_eq${idx + 1}_fwd-`, 'd');
      addLobe(new THREE.Vector3(-s * cosA, -s * sinA, -s),  1, `d_pi_eq${idx + 1}_back+`, 'd');
      addLobe(new THREE.Vector3(-s * cosA, -s * sinA,  s), -1, `d_pi_eq${idx + 1}_back-`, 'd');
    });
  } else if (type === 'sp3d2') {
    [
      { dir: new THREE.Vector3( 1, 0, 0), phase: 1 },
      { dir: new THREE.Vector3(-1, 0, 0), phase: 1 },
      { dir: new THREE.Vector3( 0, 1, 0), phase: 1 },
      { dir: new THREE.Vector3( 0,-1, 0), phase: 1 },
      { dir: new THREE.Vector3( 0, 0, 1), phase: 1 },
      { dir: new THREE.Vector3( 0, 0,-1), phase: -1 }
    ].forEach((l, idx) => {
      addLobe(l.dir, l.phase, `sp3d2_${idx + 1}`, 'hybrid');
    });
    const s = Math.SQRT1_2;
    const eqDirs = [
      new THREE.Vector3( 1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3( 0, 1, 0), new THREE.Vector3( 0,-1, 0)
    ];
    eqDirs.forEach((dir, idx) => {
      addLobe(new THREE.Vector3(s * dir.x, s * dir.y,  s),  1, `d_pi_eq${idx + 1}_fwd+`, 'd');
      addLobe(new THREE.Vector3(s * dir.x, s * dir.y, -s), -1, `d_pi_eq${idx + 1}_fwd-`, 'd');
      addLobe(new THREE.Vector3(-s * dir.x, -s * dir.y, -s),  1, `d_pi_eq${idx + 1}_back+`, 'd');
      addLobe(new THREE.Vector3(-s * dir.x, -s * dir.y,  s), -1, `d_pi_eq${idx + 1}_back-`, 'd');
    });
  }
  // d-orbitals
  else if (type === 'dxy') {
    const s = Math.SQRT1_2;
    addLobe(new THREE.Vector3( s,  s, 0),  1, 'dxy1+', 'd');
    addLobe(new THREE.Vector3(-s, -s, 0),  1, 'dxy2+', 'd');
    addLobe(new THREE.Vector3(-s,  s, 0), -1, 'dxy3-', 'd');
    addLobe(new THREE.Vector3( s, -s, 0), -1, 'dxy4-', 'd');
  } else if (type === 'dxz') {
    const s = Math.SQRT1_2;
    addLobe(new THREE.Vector3( s, 0,  s),  1, 'dxz1+', 'd');
    addLobe(new THREE.Vector3(-s, 0, -s),  1, 'dxz2+', 'd');
    addLobe(new THREE.Vector3(-s, 0,  s), -1, 'dxz3-', 'd');
    addLobe(new THREE.Vector3( s, 0, -s), -1, 'dxz4-', 'd');
  } else if (type === 'dyz') {
    const s = Math.SQRT1_2;
    addLobe(new THREE.Vector3(0,  s,  s),  1, 'dyz1+', 'd');
    addLobe(new THREE.Vector3(0, -s, -s),  1, 'dyz2+', 'd');
    addLobe(new THREE.Vector3(0, -s,  s), -1, 'dyz3-', 'd');
    addLobe(new THREE.Vector3(0,  s, -s), -1, 'dyz4-', 'd');
  } else if (type === 'dx2y2') {
    addLobe(new THREE.Vector3( 1,  0, 0),  1, 'dx2y2_1+', 'd');
    addLobe(new THREE.Vector3(-1,  0, 0),  1, 'dx2y2_2+', 'd');
    addLobe(new THREE.Vector3( 0,  1, 0), -1, 'dx2y2_3-', 'd');
    addLobe(new THREE.Vector3( 0, -1, 0), -1, 'dx2y2_4-', 'd');
  } else if (type === 'dz2') {
    addLobe(new THREE.Vector3(0, 0,  1),  1, 'dz2_top+', 'd');
    addLobe(new THREE.Vector3(0, 0, -1),  1, 'dz2_bot+', 'd');
  }

  return lobes;
}

/**
 * Returns an array of THREE.Vector3 local lobe unit vectors for an orbital type.
 */
export function getOrbitalLobeDirections(orbitalType) {
  if (!orbitalType || orbitalType === 'none' || orbitalType === 's') {
    return [];
  }

  if (orbitalType === 'px') {
    return [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];
  }
  if (orbitalType === 'py') {
    return [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)];
  }
  if (orbitalType === 'pz') {
    return [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
  }
  if (orbitalType === 'p' || orbitalType === 'p_all') {
    return [
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)
    ];
  }

  if (orbitalType === 'sp') {
    return [
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)
    ];
  }

  if (orbitalType === 'sp2') {
    return [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(Math.cos(2 * Math.PI / 3), Math.sin(2 * Math.PI / 3), 0),
      new THREE.Vector3(Math.cos(4 * Math.PI / 3), Math.sin(4 * Math.PI / 3), 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1)
    ];
  }

  if (orbitalType === 'sp3') {
    const s = 1 / Math.sqrt(3);
    return [
      new THREE.Vector3(s, s, s),
      new THREE.Vector3(-s, -s, s),
      new THREE.Vector3(-s, s, -s),
      new THREE.Vector3(s, -s, -s)
    ];
  }

  if (orbitalType === 'sp3d') {
    return [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(Math.cos(2 * Math.PI / 3), Math.sin(2 * Math.PI / 3), 0),
      new THREE.Vector3(Math.cos(4 * Math.PI / 3), Math.sin(4 * Math.PI / 3), 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1)
    ];
  }

  if (orbitalType === 'sp3d2') {
    return [
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)
    ];
  }

  if (orbitalType === 'dxy') {
    const s = Math.SQRT1_2;
    return [
      new THREE.Vector3(s, s, 0), new THREE.Vector3(-s, s, 0),
      new THREE.Vector3(-s, -s, 0), new THREE.Vector3(s, -s, 0)
    ];
  }
  if (orbitalType === 'dxz') {
    const s = Math.SQRT1_2;
    return [
      new THREE.Vector3(s, 0, s), new THREE.Vector3(-s, 0, s),
      new THREE.Vector3(-s, 0, -s), new THREE.Vector3(s, 0, -s)
    ];
  }
  if (orbitalType === 'dyz') {
    const s = Math.SQRT1_2;
    return [
      new THREE.Vector3(0, s, s), new THREE.Vector3(0, -s, s),
      new THREE.Vector3(0, -s, -s), new THREE.Vector3(0, s, -s)
    ];
  }
  if (orbitalType === 'dx2y2') {
    return [
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)
    ];
  }
  if (orbitalType === 'dz2') {
    return [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
  }

  return [];
}
