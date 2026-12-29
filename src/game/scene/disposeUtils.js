const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap',
];

function disposeMaterial(mat, skipSet) {
  if (!mat || (skipSet && skipSet.has(mat))) return;
  for (let i = 0; i < TEXTURE_KEYS.length; i += 1) {
    const tex = mat[TEXTURE_KEYS[i]];
    if (tex && typeof tex.dispose === 'function' && (!skipSet || !skipSet.has(tex))) {
      tex.dispose();
    }
  }
  if (typeof mat.dispose === 'function') {
    mat.dispose();
  }
}

/**
 * Recursively disposes GPU geometries, materials, and textures owned by an Object3D subtree.
 * Pass `skipSet` to preserve module-level shared singleton geometries/materials.
 */
export function disposeObject3D(root, skipSet = null) {
  if (!root || typeof root.traverse !== 'function') return;
  const disposedGeos = new Set();
  const disposedMats = new Set();

  root.traverse((obj) => {
    if (!obj) return;
    const geo = obj.geometry;
    if (geo && typeof geo.dispose === 'function' && !disposedGeos.has(geo) && (!skipSet || !skipSet.has(geo))) {
      disposedGeos.add(geo);
      geo.dispose();
    }

    const mat = obj.material;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i += 1) {
        const m = mat[i];
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          disposeMaterial(m, skipSet);
        }
      }
    } else if (mat && !disposedMats.has(mat)) {
      disposedMats.add(mat);
      disposeMaterial(mat, skipSet);
    }
  });
}
