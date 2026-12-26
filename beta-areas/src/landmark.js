// The family's real house as a landmark on the street, with a front door that
// swings open. Later a character can come out of that door and chase the runners:
// doorExit() gives the spot and direction to spawn them from.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { houseDistance, HOLIDAY, edgeAt, HOLIDAYS, RACE_HOME_SLOT } from './holidays.js';
import { makeChloeGrave, flickerChloe } from './chloe.js';

export const LANDMARK = {
  // The house stands at the end of every holiday (see holidays.js); sides alternate,
  // starting on the right.
  scale: 9.5,     // model units -> metres (front door ~2 m tall)
  openAhead: 38,  // the door bursts open when the runner is this far before the house
  clearBefore: 85, clearAfter: 15, // no trains in the house-side lane over this stretch
};

export const slotDistance = (n) => houseDistance(n);
// (the house at the end of the race home always stands on the right, where the family gathers)
export const slotSide = (n) => (n === RACE_HOME_SLOT || n % 2 === 0 ? 1 : -1);
// The house only stands between two holidays; adventure areas are reached by tunnel.
export const slotHasHouse = (n) => edgeAt(n) === 'house';
// index of the appearance nearest to distance d
export function nearestSlot(d) {
  return Math.max(0, Math.round((d - HOLIDAY.houseAt) / HOLIDAY.length));
}
// Should a train be kept out of this lane at distance d (it would hide the house)?
export function trainBlocksHouse(lane, d, trainLen = 26) {
  const n = nearestSlot(d), D = slotDistance(n);
  if (!slotHasHouse(n)) return false;
  const houseLane = slotSide(n) > 0 ? 2 : 0;
  return lane === houseLane && d + trainLen > D - LANDMARK.clearBefore && d < D + LANDMARK.clearAfter;
}

const OPEN_ANGLE = 1.75; // radians, door swings out towards the porch

export class Landmark {
  constructor(scene, { url, frontX, pathMat }) {
    this.scene = scene;
    this.frontX = frontX; // distance from the track centre to house fronts
    this.root = new THREE.Group();
    this.root.name = 'landmark-house';
    this.root.visible = false;
    scene.add(this.root);
    this.slot = 0;
    this.door = { angle: 0, vel: 0, target: 0 };
    this.ready = false;
    this.halfLen = 9.5; // along the track, updated from the model
    this._v = new THREE.Vector3();
    new GLTFLoader().load(url, (g) => this._setup(g.scene, pathMat), undefined,
      (e) => console.warn('house model failed to load', e));
  }

  _setup(model, pathMat) {
    const S = LANDMARK.scale, side = 1; // built on the right; the root turns it round for the left
    // Lambert like the rest of the street; a little self-light so it reads at night.
    model.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      if (old.name === 'Doorway') {
        o.material = new THREE.MeshBasicMaterial({ color: 0x1a0e07 });
        this.doorwayMat = o.material;
        this.doorway = o;
      } else {
        // Sharp at the low, grazing angles the street is seen from.
        if (old.map) { old.map.anisotropy = 8; old.map.needsUpdate = true; }
        o.material = new THREE.MeshLambertMaterial({
          map: old.map, color: old.map ? 0xffffff : old.color,
          emissive: old.map ? 0xffffff : 0x000000, emissiveMap: old.map || null, emissiveIntensity: 0.22,
        });
        if (o.name === 'House') this._addSnow(o.material);
      }
      old.dispose();
      o.matrixAutoUpdate = o.name === 'DoorLeaf' || o.name === 'DoorHinge' ? o.matrixAutoUpdate : false;
      o.updateMatrix();
    });
    this.hinge = model.getObjectByName('DoorHinge');
    const box = new THREE.Box3().setFromObject(model);
    const pivot = new THREE.Group();
    pivot.add(model);
    pivot.scale.setScalar(S);
    pivot.rotation.y = -side * Math.PI / 2; // model +z (its front) faces the track
    // garage front on the house line, lowest point on the ground
    pivot.position.set(side * (this.frontX + box.max.z * S), -box.min.y * S, 0);
    this.root.add(pivot);
    this.pivot = pivot;
    this.halfLen = Math.max(-box.min.x, box.max.x) * S;
    this.box = box;

    // driveway from the garage to the fence, and a walk from the porch to it
    const mat = pathMat || new THREE.MeshLambertMaterial({ color: 0xbdbab2 });
    const toWorld = (mx, mz) => { // model x/z -> root-local (x across, z along track)
      this._v.set(mx, 0, mz).applyEuler(pivot.rotation).multiplyScalar(S).add(pivot.position);
      return this._v.clone();
    };
    const gA = toWorld(-0.86, box.max.z), gB = toWorld(-0.2, box.max.z);
    const fenceX = side * (this.frontX - 6 + 0.2);
    const drive = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 1), mat);
    drive.scale.set(Math.abs(gA.x - fenceX), 1, Math.abs(gA.z - gB.z));
    drive.position.set((gA.x + fenceX) / 2, 0.035, (gA.z + gB.z) / 2);
    // front walk: from the porch step, along the garage wall, out to the driveway
    const porch = toWorld(0.22, 0.06), gEdge = toWorld(-0.2, box.max.z);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(1, 0.065, 1), mat);
    walk.scale.set(Math.abs(porch.x - gEdge.x), 1, 1.4);
    walk.position.set((porch.x + gEdge.x) / 2, 0.033, porch.z - 1.2);
    this.root.add(drive, walk);
    // Chloe's grave: in front of the last bush on the right of the yard (as seen from the
    // street), at the house where the street has turned to Day of the Dead.
    const CHLOE = { x: 0.9, z: 0.17 };           // model units
    this.chloe = makeChloeGrave();
    this.chloe.position.copy(toWorld(CHLOE.x, CHLOE.z)); this.chloe.position.y = 0;
    this.chloe.rotation.y = pivot.rotation.y;     // its +z (foot of the grave) towards the street
    this.root.add(this.chloe);
    // where Perro sits: beside the grave on the porch side, looking at her stone
    this.chloeSit = toWorld(CHLOE.x - 0.115, CHLOE.z - 0.02); this.chloeSit.y = 0;
    this.chloeStone = toWorld(CHLOE.x, CHLOE.z - 0.1); this.chloeStone.y = 0;
    this.ready = true;
    this.place();
  }

  // Snow settles on the roof as the street turns to Christmas (upward-facing surfaces).
  _addSnow(mat) {
    this.snow = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSnow = this.snow;
      sh.vertexShader = 'varying float vUp;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>',
        '#include <defaultnormal_vertex>\n vUp = normalize(mat3(modelMatrix) * objectNormal).y;');
      sh.fragmentShader = 'uniform float uSnow;\nvarying float vUp;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n float snowK = uSnow * smoothstep(0.5, 0.78, vUp);\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), snowK);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.2, 0.21, 0.23), snowK);');
    };
  }

  slotDistance(n = this.slot) { return slotDistance(n); }
  get side() { return slotSide(this.slot); }
  get hasHouse() { return slotHasHouse(this.slot); }

  // world layout asks this so no procedural house is built on top of ours
  blocks(z, side) {
    const d = -z, n = nearestSlot(d);
    return slotHasHouse(n) && side === slotSide(n) && Math.abs(d - slotDistance(n)) < this.halfLen + 5;
  }

  place() {
    this.root.position.z = -this.slotDistance();
    this.root.rotation.y = this.side > 0 ? 0 : Math.PI; // turn round to stand on the left
    this.root.visible = this.ready && slotHasHouse(this.slot);
    if (this.chloe) this.chloe.visible = this.hasChloe;
    this.root.updateMatrixWorld(true);
    this.closeDoor(true);
  }

  // Jump to the first appearance ahead of distance d (restart/teleport)
  reset(playerZ) {
    const d = -playerZ;
    let n = 0;
    while (slotDistance(n) + 40 < d) n++;
    this.slot = n;
    this.place();
  }

  openDoor() { this.door.target = OPEN_ANGLE; }
  closeDoor(instant = false) {
    this.door.target = 0;
    if (instant) { this.door.angle = 0; this.door.vel = 0; this._applyDoor(); }
  }
  get doorOpen() { return this.door.angle > 1.0; }

  // Where a chasing character should appear: just outside the doorway, facing out.
  // Chloe's grave is in the yard of the house that leads into Day of the Dead
  get hasChloe() { return slotHasHouse(this.slot) && (this.forceChloe || HOLIDAYS[(this.slot + 1) % HOLIDAYS.length].id === 'dead'); }
  chloeSpots() {
    if (!this.ready || !this.hasChloe) return null;
    this.root.updateMatrixWorld(true);
    return { sit: this.root.localToWorld(this.chloeSit.clone()), stone: this.root.localToWorld(this.chloeStone.clone()),
      grave: this.chloe.getWorldPosition(new THREE.Vector3()) };
  }

  doorExit() {
    if (!this.ready) return null;
    const S = LANDMARK.scale;
    const forward = new THREE.Vector3(-this.side, 0, 0); // towards the track
    let p;
    if (this.doorway) {
      // the dark doorway behind the door: its centre at ground level, stepped out a little
      this.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(this.doorway);
      p = bb.getCenter(new THREE.Vector3());
      p.y = bb.min.y;
      p.addScaledVector(forward, 0.9);
    } else {
      p = new THREE.Vector3(0.2185, this.box.min.y, -0.06).applyMatrix4(this.pivot.children[0].matrixWorld);
    }
    p.y = Math.max(0, p.y);
    return { position: p, forward, scale: S };
  }

  _applyDoor() {
    if (this.hinge) { this.hinge.rotation.y = this.door.angle; this.hinge.updateMatrix(); this.hinge.updateMatrixWorld(true); }
  }

  update(dt, playerZ, season = 0) {
    if (!this.ready) return;
    const d = -playerZ, D = this.slotDistance();
    if (d > D + 40) { this.slot++; this.place(); return; }
    if (!slotHasHouse(this.slot)) return; // a tunnel here, no house
    if (this.chloe?.visible) flickerChloe(this.chloe, performance.now() / 1000);
    if (!this.manual && d > D - LANDMARK.openAhead && this.door.target === 0 && d < D) this.openDoor();
    // springy swing: bursts open, small bounce, settles
    const k = this.door.target > 0 ? 70 : 30, c = this.door.target > 0 ? 9 : 11;
    const a = (this.door.target - this.door.angle) * k - this.door.vel * c;
    this.door.vel += a * dt;
    this.door.angle = Math.min(OPEN_ANGLE + 0.12, Math.max(0, this.door.angle + this.door.vel * dt));
    if (Math.abs(this.door.vel) > 1e-4 || Math.abs(this.door.target - this.door.angle) > 1e-4) this._applyDoor();
    // snow on the roof at Christmas; warm hall light inside
    if (this.snow) this.snow.value = Math.min(1, Math.max(0, (season - 0.4) / 0.45));
    if (this.doorwayMat) this.doorwayMat.color.setRGB(0.024 - season * 0.004, 0.012 + season * 0.004, 0.006);
  }
}
