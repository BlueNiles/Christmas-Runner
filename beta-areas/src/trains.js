// Holiday trains made in Meshy: an engine, a coach and a freight car for each theme.
// Every car type is one InstancedMesh, so all trains on screen cost at most one draw
// call per car type. A train in the game is still a plain Group (the obstacle code
// moves it); its cars are empty "proxy" objects whose matrices are copied into the
// instanced meshes each frame.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const THEMES = ['halloween', 'dead', 'christmas', 'easter', 'jungle', 'desert', 'space'];
const TYPES = ['engine', 'coach', 'freight'];
const MAX_CARS = 40; // per car type
// Holidays without their own Meshy set borrow cars that fit (null: simple box trains).
const BORROW = {
  powwow: null, newyear: null, // the simple trains, painted for the season (see props.trainDetailGeo)
  thanksgiving: { engine: 'halloween-engine', coach: 'halloween-freight', freight: 'halloween-freight' },
};

export class TrainFleet {
  constructor(scene, { width, height, base = 'assets/trains/', models = {} }) {
    this.W = width; this.H = height;
    this.meshes = {};   // `${theme}-${type}` -> InstancedMesh
    this.natural = {};  // `${theme}-${type}` -> length in metres at the game's train width
    this.groups = new Set();
    this.ready = false;
    const loader = new GLTFLoader();
    const jobs = [];
    for (const theme of THEMES) for (const type of TYPES) {
      const key = `${theme}-${type}`;
      jobs.push(loader.loadAsync(models[key] || `${base}${key}.glb`).then((g) => this._add(scene, key, g.scene)));
    }
    this.loaded = Promise.all(jobs).then(() => { this.ready = true; })
      .catch((e) => console.warn('Trains: using the simple built-in trains', e));
  }

  _add(scene, key, root) {
    let src = null;
    root.traverse((o) => { if (o.isMesh && !src) src = o; });
    root.updateMatrixWorld(true);
    // The files store quantized (int16) vertices; expand to floats before transforming.
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.geometry.attributes)) {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      geo.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
    geo.setIndex(src.geometry.index);
    geo.applyMatrix4(src.matrixWorld);
    // Lay the car along -Z, centred on X, wheels on y = 0, front end at z = 0,
    // and scale it to unit length, the game's width and the game's height.
    geo.computeBoundingBox();
    const b = geo.boundingBox, s = b.getSize(new THREE.Vector3());
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.rotateY(Math.PI / 2);                 // length now runs along Z
    geo.translate(0, 0, -s.x / 2);            // front at z = 0, car extends to -z
    geo.scale(this.W / s.z, this.H / s.y, 1 / s.x);
    geo.computeBoundingSphere();
    this.natural[key] = s.x * (this.W / s.z);
    const map = src.material.map || null;
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
    const mat = new THREE.MeshLambertMaterial({
      map, emissive: map ? 0xffffff : 0, emissiveMap: map, emissiveIntensity: 0.2,
    });
    const im = new THREE.InstancedMesh(geo, mat, MAX_CARS);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.visible = false; im.frustumCulled = false; im.name = 'Train-' + key;
    scene.add(im);
    this.meshes[key] = im;
  }

  // Fill `group` (front at local z = 0, extending to -L) with cars. Returns false
  // until the models are loaded, so the caller can show the simple trains instead.
  build(group, L, moving, theme, rand = Math.random) {
    this.clear(group);
    if (!this.ready) return false;
    let keyOf = (t) => `${theme}-${t}`;
    if (!THEMES.includes(theme)) {
      const b = BORROW[theme];
      if (b === null) return false;
      keyOf = b ? (t) => b[t] : (t) => `halloween-${t}`;
    }
    const len = (t) => this.natural[keyOf(t)];
    const other = () => (rand() < 0.5 ? 'coach' : 'freight');
    // Moving trains always lead with an engine; parked ones sometimes.
    const head = moving || rand() < 0.35 ? ['engine'] : [];
    let best = null;
    for (let n = 1; n <= 5; n++) {
      const cars = [...head];
      const fill = rand() < 0.5 ? other() : null; // one kind of car, or a mix
      while (cars.length < head.length + n) cars.push(fill || other());
      const nat = cars.reduce((s, t) => s + len(t), 0);
      const k = L / nat; // how much each car is stretched along its length
      const cost = Math.abs(Math.log(k / 1.2));
      if (!best || cost < best.cost) best = { cars, k, cost };
    }
    const gap = 0.25;
    const k = (L - gap * (best.cars.length - 1)) / best.cars.reduce((s, t) => s + len(t), 0);
    let z = 0;
    best.cars.forEach((type, i) => {
      const p = new THREE.Object3D();
      const l = len(type) * k;
      p.userData.trainKey = keyOf(type);
      p.position.z = z;
      // engines at the back of a parked train face away
      if (type === 'engine' && i > 0) { p.rotation.y = Math.PI; p.position.z = z - l; }
      p.scale.set(1, 1, l);
      group.add(p);
      z -= l + gap;
    });
    group.userData.cars = best.cars;
    this.groups.add(group);
    return true;
  }

  clear(group) {
    for (let i = group.children.length - 1; i >= 0; i--)
      if (group.children[i].userData.trainKey) group.remove(group.children[i]);
    group.userData.cars = null;
    this.groups.delete(group);
  }

  // Copy every visible proxy into its instanced mesh. Call once per frame.
  sync() {
    if (!this.ready) return;
    for (const k in this.meshes) this.meshes[k].count = 0;
    for (const g of this.groups) {
      if (!g.visible || !g.parent) continue;
      g.updateMatrixWorld(true);
      for (const p of g.children) {
        const key = p.userData.trainKey;
        if (!key) continue;
        const im = this.meshes[key];
        if (im.count >= MAX_CARS) continue;
        im.setMatrixAt(im.count++, p.matrixWorld);
      }
    }
    for (const k in this.meshes) {
      const im = this.meshes[k];
      im.visible = im.count > 0;
      if (im.count) im.instanceMatrix.needsUpdate = true;
    }
  }

  stats() {
    const o = {};
    for (const k in this.meshes) o[k] = this.meshes[k].count;
    return o;
  }
}
