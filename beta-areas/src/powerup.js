// The skateboard power-up: a glowing board that floats over the track now and then.
// Grab it to ride for a while: a little faster, and the board takes the hit if you crash
// (it breaks instead of you). Miles rides his own skull-art deck, and for longer.
import * as THREE from 'three';
import { makeRideBoard } from './skateboard.js';

const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(120,230,255,.7)'); r.addColorStop(1, 'rgba(120,230,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

export class BoardPickups {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.pool = [];
  }
  _make() {
    const g = new THREE.Group();
    const board = makeRideBoard();
    board.rotation.x = -Math.PI / 2.4; // stood up on its tail so it reads from the chase camera
    board.position.y = -0.3;
    const spin = new THREE.Group();
    spin.add(board);
    g.add(spin);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9fe8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.2, 2.2, 1);
    g.add(glow);
    g.userData.spin = spin;
    this.scene.add(g);
    return g;
  }
  spawn(x, z) {
    const mesh = this.pool.pop() || this._make();
    mesh.visible = true;
    mesh.position.set(x, 1.1, z);
    this.items.push({ x, z, mesh, t: Math.random() * 6 });
  }
  update(dt, behindZ) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      it.mesh.userData.spin.rotation.y = it.t * 2.2;
      it.mesh.position.y = 1.1 + Math.sin(it.t * 3) * 0.12;
      if (it.z > behindZ) this._remove(i);
    }
  }
  // returns true if the runner grabbed one
  collect(px, py, pz) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (Math.abs(it.x - px) < 1.0 && Math.abs(it.z - pz) < 1.1 && py < 2.6) { this._remove(i); return true; }
    }
    return false;
  }
  _remove(i) {
    const it = this.items[i];
    it.mesh.visible = false;
    this.pool.push(it.mesh);
    this.items.splice(i, 1);
  }
  clear() { while (this.items.length) this._remove(this.items.length - 1); }
}
