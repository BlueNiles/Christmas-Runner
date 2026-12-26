// Barriers made in Meshy for some holidays. Each file is one small textured mesh.
// It is fitted into the same box as the barrier drawn in code, so hitboxes and the
// gap to slide under the high barrier stay exactly the same. Until a file has
// loaded (or if it fails) the barrier drawn in code is used.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Box each barrier is fitted into: width (x), height (y), depth (z), all in metres.
// The low barrier is cleared by jumping; the high one by sliding under it.
// The gates' heights are set per model so the bottom of the banner sits at the top of
// the slide gap (1.35 m), where the hitbox starts.
const FIT = {
  low: { w: 2.1, h: 1.0, d: 0.7 },
  high: { w: 2.3, h: 3.15, d: 0.34 },
  'newyear-high': { w: 2.3, h: 2.28, d: 0.34 },
  'powwow-high': { w: 2.3, h: 3.0, d: 0.34 },
};
export const MESHY_BARRIERS = ['newyear-low', 'newyear-high', 'powwow-low', 'powwow-high'];

export class MeshyBarriers {
  constructor({ base = 'assets/obstacles/', models = {} } = {}) {
    this.items = new Map(); // 'low'+'newyear' -> { geo, mat }
    const loader = new GLTFLoader();
    this.loaded = Promise.all(MESHY_BARRIERS.map((key) =>
      loader.loadAsync(models[key] || `${base}${key}.glb`)
        .then((g) => this._add(key, g.scene))
        .catch((e) => console.warn('Barrier model not loaded, using the built-in one:', key, e))));
  }

  _add(key, root) {
    const [theme, type] = key.split('-');
    let src = null;
    root.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) return;
    root.updateMatrixWorld(true);
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.geometry.attributes)) {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      geo.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
    geo.setIndex(src.geometry.index);
    geo.applyMatrix4(src.matrixWorld);
    geo.computeBoundingBox();
    const b = geo.boundingBox, s = b.getSize(new THREE.Vector3());
    // Lie wide along X: if the model came out turned, turn it.
    if (s.z > s.x) { geo.rotateY(Math.PI / 2); geo.computeBoundingBox(); b.copy(geo.boundingBox); b.getSize(s); }
    const fit = FIT[key] || FIT[type];
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.scale(fit.w / s.x, fit.h / s.y, fit.d / s.z);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const map = src.material.map || null;
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
    const mat = new THREE.MeshLambertMaterial({ map, emissive: map ? 0xffffff : 0, emissiveMap: map, emissiveIntensity: 0.22 });
    this.items.set(type + theme, { geo, mat });
  }

  get(kind) { return this.items.get(kind) || null; }
}
