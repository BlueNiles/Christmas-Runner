// Special houses along the street, one or two per holiday, made in Meshy:
// a witch's cottage at Halloween, an old farmhouse at Thanksgiving, and a gingerbread
// house and a snowy log cabin at Christmas. Each stands in the row of street houses
// (the plain house that would stand there is left out) and is lit like the rest of the street.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HOLIDAY, HOLIDAYS } from './holidays.js';

// at: metres into the holiday (well before the street starts turning into the next one)
// side: +1 right, -1 left of the track; height in metres
export const BONUS_HOUSES = [
  { id: 'witch', holiday: 'halloween', at: 300, side: -1, height: 11 },
  { id: 'farmhouse', holiday: 'thanksgiving', at: 330, side: 1, height: 9.5 },
  { id: 'gingerbread', holiday: 'christmas', at: 240, side: -1, height: 9 },
  { id: 'cabin', holiday: 'christmas', at: 470, side: 1, height: 8.8 },
];
const CLEAR = 16; // no plain street house this close (metres along the track), so each stands in its own yard

export class BonusHouses {
  constructor(scene, { frontX, base = 'assets/houses/' }) {
    this.frontX = frontX;
    this.items = BONUS_HOUSES.map((b) => ({ ...b, hi: HOLIDAYS.findIndex((h) => h.id === b.holiday), root: null }));
    const loader = new GLTFLoader();
    for (const it of this.items) {
      const url = globalThis.__runnerPrivateModels?.['bonus-' + it.id] || base + it.id + '.glb';
      loader.load(url, (g) => this._setup(it, g.scene, scene), undefined,
        (e) => console.warn('bonus house failed to load', it.id, e));
    }
  }

  _setup(it, model, scene) {
    model.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      if (old.map) { old.map.anisotropy = 8; old.map.needsUpdate = true; }
      o.material = new THREE.MeshLambertMaterial({
        map: old.map, color: old.map ? 0xffffff : old.color,
        emissive: old.map ? 0xffffff : 0x000000, emissiveMap: old.map || null, emissiveIntensity: 0.22,
      });
      old.dispose();
      o.matrixAutoUpdate = false; o.updateMatrix();
    });
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const k = it.height / size.y;
    const pivot = new THREE.Group();
    pivot.add(model);
    model.scale.setScalar(k);
    // model +z (its front) faces the track; its front edge lines up with the street's house fronts
    model.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -box.max.z * k);
    model.updateMatrix(); model.matrixAutoUpdate = false; model.updateMatrix();
    const root = new THREE.Group();
    root.add(pivot);
    pivot.rotation.y = -it.side * Math.PI / 2;
    pivot.position.x = it.side * this.frontX;
    root.visible = false;
    scene.add(root);
    it.root = root;
    it.width = Math.max(size.x, size.z) * k;
  }

  // Distance (from the run's start) of this house's nearest copy ahead of or around d.
  _distanceNear(it, d) {
    const cycle = HOLIDAYS.length * HOLIDAY.length;
    const first = it.hi * HOLIDAY.length + it.at;
    const n = Math.round((d - first) / cycle);
    return first + n * cycle;
  }

  // Is there a bonus house on this side at this z? (the plain street house is left out there)
  blocks(z, side) {
    const d = -z;
    for (const it of this.items) {
      if (it.side !== side) continue;
      if (Math.abs(d - this._distanceNear(it, d)) < CLEAR) return true;
    }
    return false;
  }

  update(runnerZ) {
    const d = -runnerZ;
    for (const it of this.items) {
      if (!it.root) continue;
      const at = this._distanceNear(it, d);
      const show = at - d > -40 && at - d < 260;
      it.root.visible = show;
      if (show) it.root.position.z = -at;
    }
  }

  get info() {
    return this.items.map((it) => ({ id: it.id, ready: !!it.root, visible: !!it.root?.visible, z: it.root?.position.z, width: it.width }));
  }
}
