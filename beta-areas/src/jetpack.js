// Space only: a jetpack floats over the track now and then. Grab it and you fly above the
// trains and everything else for a few seconds, through a trail of star crystals.
import * as THREE from 'three';

const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,180,90,.75)'); r.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const steel = new THREE.MeshLambertMaterial({ color: 0xdfe4ee });
const red = new THREE.MeshLambertMaterial({ color: 0xe8443a });
const dark = new THREE.MeshLambertMaterial({ color: 0x3a3f4a });
const gold = new THREE.MeshLambertMaterial({ color: 0xffc83a });

// Two tanks, nozzles, a frame and a little fin; about 0.6 m tall. Local +Z is its back.
export function makeJetpack() {
  const g = new THREE.Group();
  for (const x of [-0.13, 0.13]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 12), steel); tank.position.set(x, 0, 0); g.add(tank);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), red); cap.position.set(x, 0.23, 0); g.add(cap);
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.1, 10), dark); noz.position.set(x, -0.28, 0); g.add(noz);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.06), dark); frame.position.set(0, 0, -0.12); g.add(frame);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.24), gold); stripe.position.set(0, 0.06, 0); g.add(stripe);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.12), red); fin.position.set(0, 0.12, 0.13); g.add(fin);
  // flames (shown while flying)
  const flames = [];
  for (const x of [-0.13, 0.13]) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.set(x, -0.45, 0); f.scale.set(0.3, 0.55, 1); f.visible = false; g.add(f); flames.push(f);
  }
  g.userData.flames = flames;
  return g;
}

export class JetpackPickups {
  constructor(scene) { this.scene = scene; this.items = []; this.pool = []; }
  _make() {
    const g = new THREE.Group();
    const spin = new THREE.Group();
    spin.add(makeJetpack());
    spin.scale.setScalar(1.6);
    g.add(spin);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd28a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.2, 2.2, 1);
    g.add(glow);
    g.userData.spin = spin;
    this.scene.add(g);
    return g;
  }
  spawn(x, z) {
    const mesh = this.pool.pop() || this._make();
    mesh.visible = true;
    mesh.position.set(x, 1.2, z);
    this.items.push({ x, z, mesh, t: Math.random() * 6 });
  }
  update(dt, behindZ) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      it.mesh.userData.spin.rotation.y = it.t * 2.2;
      it.mesh.position.y = 1.2 + Math.sin(it.t * 3) * 0.15;
      if (it.z > behindZ) this._remove(i);
    }
  }
  collect(px, py, pz) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (Math.abs(it.x - px) < 1.0 && Math.abs(it.z - pz) < 1.1 && py < 2.6) { this._remove(i); return true; }
    }
    return false;
  }
  _remove(i) { const it = this.items[i]; it.mesh.visible = false; this.pool.push(it.mesh); this.items.splice(i, 1); }
  clear() { while (this.items.length) this._remove(this.items.length - 1); }
}
