// The family's real house as a landmark on the street, with a front door that
// swings open. Later a character can come out of that door and chase the runners:
// doorExit() gives the spot and direction to spawn them from.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const LANDMARK = {
  first: 150,     // metres from the start of the first appearance
  every: 900,     // then again every this many metres
  side: 1,        // +1 right of the track, -1 left
  scale: 9.5,     // model units -> metres (front door ~2 m tall)
  openAhead: 38,  // the door bursts open when the runner is this far before the house
};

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
    const S = LANDMARK.scale, side = LANDMARK.side;
    // Lambert like the rest of the street; a little self-light so it reads at night.
    model.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      if (old.name === 'Doorway') {
        o.material = new THREE.MeshBasicMaterial({ color: 0x1a0e07 });
        this.doorwayMat = o.material;
      } else {
        o.material = new THREE.MeshLambertMaterial({
          map: old.map, color: old.map ? 0xffffff : old.color,
          emissive: old.map ? 0xffffff : 0x000000, emissiveMap: old.map || null, emissiveIntensity: 0.22,
        });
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
    this.ready = true;
    this.place();
  }

  slotDistance(n = this.slot) { return LANDMARK.first + n * LANDMARK.every; }

  // world layout asks this so no procedural house is built on top of ours
  blocks(z, side) {
    if (side !== LANDMARK.side) return false;
    const d = -z;
    const n = Math.round((d - LANDMARK.first) / LANDMARK.every);
    if (n < 0) return Math.abs(d - LANDMARK.first) < this.halfLen + 5;
    return Math.abs(d - this.slotDistance(n)) < this.halfLen + 5;
  }

  place() {
    this.root.position.z = -this.slotDistance();
    this.root.visible = this.ready;
    this.root.updateMatrixWorld(true);
    this.closeDoor(true);
  }

  // Jump to the first appearance ahead of distance d (restart/teleport)
  reset(playerZ) {
    const d = -playerZ;
    this.slot = Math.max(0, Math.ceil((d - LANDMARK.first - 30) / LANDMARK.every));
    this.place();
  }

  openDoor() { this.door.target = OPEN_ANGLE; }
  closeDoor(instant = false) {
    this.door.target = 0;
    if (instant) { this.door.angle = 0; this.door.vel = 0; this._applyDoor(); }
  }
  get doorOpen() { return this.door.angle > 1.0; }

  // Where a chasing character should appear: just outside the doorway, facing out.
  doorExit() {
    if (!this.ready) return null;
    const b = this.box, S = LANDMARK.scale;
    const p = new THREE.Vector3(0.2185, b.min.y, -0.06).applyMatrix4(this.pivot.children[0].matrixWorld);
    const forward = new THREE.Vector3(-LANDMARK.side, 0, 0); // towards the track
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
    if (d > D - LANDMARK.openAhead && this.door.target === 0 && d < D) this.openDoor();
    // springy swing: bursts open, small bounce, settles
    const k = this.door.target > 0 ? 70 : 30, c = this.door.target > 0 ? 9 : 11;
    const a = (this.door.target - this.door.angle) * k - this.door.vel * c;
    this.door.vel += a * dt;
    this.door.angle = Math.min(OPEN_ANGLE + 0.12, Math.max(0, this.door.angle + this.door.vel * dt));
    if (Math.abs(this.door.vel) > 1e-4 || Math.abs(this.door.target - this.door.angle) > 1e-4) this._applyDoor();
    // warm hall light inside: amber at Halloween, cosy at Christmas
    if (this.doorwayMat) this.doorwayMat.color.setRGB(0.024 - season * 0.004, 0.012 + season * 0.004, 0.006);
  }
}
