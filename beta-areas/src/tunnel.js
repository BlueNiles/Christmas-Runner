// The tunnel between the holidays and the adventure areas (and between the areas).
// You run in out of one world, it gets dark with lights flashing past, the scenery is
// swapped while you can't see it, and you burst out into the next area.
import * as THREE from 'three';
import { tunnelNear, HOLIDAYS, HOLIDAY } from './holidays.js';

const LIGHT_EVERY = 5; // metres between wall lights

export class Tunnel {
  constructor(scene, { halfWidth, height = 8.4 }) {
    this.scene = scene;
    this.halfWidth = halfWidth; this.height = height;
    this.root = new THREE.Group();
    this.root.name = 'tunnel';
    this.root.visible = false;
    scene.add(this.root);
    this.current = null; // the tunnel being shown: {n, at, start, end}
    this._build();
  }

  _build() {
    const W = this.halfWidth, H = this.height;
    // the inside: a tall half-tube, seen from inside, long enough for any tunnel
    const len = 200;
    const shell = new THREE.CylinderGeometry(1, 1, len, 28, 1, true, -Math.PI / 2, Math.PI);
    shell.rotateX(-Math.PI / 2); // the upper half: an arch over the track
    shell.scale(W, H, 1);
    this.wallMat = new THREE.MeshLambertMaterial({ color: 0x4a4650, side: THREE.BackSide, map: ribTexture() });
    this.wallMat.map.repeat.set(1, len / 4);
    this.shell = new THREE.Mesh(shell, this.wallMat);
    this.root.add(this.shell);
    // stone entrance at each end: a thick arched frame facing outwards
    const shape = new THREE.Shape();
    const R = 1.0;
    shape.moveTo(-W - 3.5, 0); shape.lineTo(-W - 3.5, H + 2.6); shape.lineTo(W + 3.5, H + 2.6); shape.lineTo(W + 3.5, 0); shape.lineTo(-W - 3.5, 0);
    const hole = new THREE.Path();
    hole.moveTo(-W * R, 0);
    hole.absellipse(0, 0, W * R, H, Math.PI, 0, true);
    hole.lineTo(-W * R, 0);
    shape.holes.push(hole);
    const portal = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false, curveSegments: 20 });
    this.portalMat = new THREE.MeshLambertMaterial({ color: 0x8a8070, map: stoneTexture() });
    this.portalA = new THREE.Mesh(portal, this.portalMat);
    this.portalB = new THREE.Mesh(portal, this.portalMat);
    this.root.add(this.portalA, this.portalB);
    // wall lights: little glowing panels on both walls
    const n = Math.floor(len / LIGHT_EVERY) * 2;
    this.lights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.45, 1.6), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }), n);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let z = -len / 2 + 2; z < len / 2 && i < n; z += LIGHT_EVERY) {
      for (const s of [-1, 1]) {
        const a = 0.55; // height on the curved wall
        m.makeTranslation(s * W * Math.cos(a) * 0.97, H * Math.sin(a) * 0.97, z);
        this.lights.setMatrixAt(i++, m);
      }
    }
    this.lights.count = i;
    this.lights.frustumCulled = false;
    this.root.add(this.lights);
    // a row of ceiling lamps down the middle
    this.ceiling = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.15, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff4d8 }), Math.floor(len / LIGHT_EVERY));
    i = 0;
    for (let z = -len / 2 + 4.5; z < len / 2; z += LIGHT_EVERY) { m.makeTranslation(0, H - 0.25, z); this.ceiling.setMatrixAt(i++, m); }
    this.ceiling.count = i;
    this.ceiling.frustumCulled = false;
    this.root.add(this.ceiling);
    this.length = len;
  }

  // Place the tunnel for the stretch of track ahead; returns how dark it is for the
  // runner at distance d (0 outside, 1 deep inside).
  update(d) {
    const t = tunnelNear(d + 150) || tunnelNear(d);
    if (!t || d > t.end + 30 || d < t.start - 160) { this.root.visible = false; this.current = null; return 0; }
    if (this.current?.n !== t.n) {
      this.current = t;
      const L = t.end - t.start, mid = (t.start + t.end) / 2;
      this.shell.scale.z = L / this.length;
      this.shell.position.z = -mid;
      this.lights.position.z = -mid; this.lights.scale.z = 1;
      this.ceiling.position.z = -mid;
      this.lights.visible = this.ceiling.visible = true;
      this._clip(L);
      this.portalA.position.set(0, 0, -t.start);   // entrance wall, on the runner's side
      this.portalB.position.set(0, 0, -t.end);     // exit wall, beyond the tunnel
      this.portalB.rotation.y = Math.PI;
    }
    this.root.visible = true;
    // dark inside, brightening over the first/last few metres
    const ramp = 9;
    return Math.max(0, Math.min(1, (d - t.start) / ramp, (t.end - d) / ramp));
  }

  // lights only along the tunnel's own length
  _clip(L) {
    const half = L / 2, m = new THREE.Matrix4(), p = new THREE.Vector3();
    let keep = 0;
    const src = this._lightsAll ||= Array.from({ length: this.lights.count }, (_, k) => { const mm = new THREE.Matrix4(); this.lights.getMatrixAt(k, mm); return mm; });
    for (const mm of src) { p.setFromMatrixPosition(mm); if (Math.abs(p.z) < half - 1) this.lights.setMatrixAt(keep++, mm); }
    this.lights.count = keep; this.lights.instanceMatrix.needsUpdate = true;
    const csrc = this._ceilAll ||= Array.from({ length: this.ceiling.count }, (_, k) => { const mm = new THREE.Matrix4(); this.ceiling.getMatrixAt(k, mm); return mm; });
    keep = 0;
    for (const mm of csrc) { p.setFromMatrixPosition(mm); if (Math.abs(p.z) < half - 1) this.ceiling.setMatrixAt(keep++, mm); }
    this.ceiling.count = keep; this.ceiling.instanceMatrix.needsUpdate = true;
    void m;
  }

  // Name and colour of the area the tunnel leads into (for the welcome card).
  nextOf(t) {
    const h = HOLIDAYS[(t.n + 1) % HOLIDAYS.length];
    return { name: h.area ? h.name.replace(/^the /, 'The ') : h.name, color: h.color, id: h.id };
  }
}
void HOLIDAY;

function ribTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8590'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#6e6a76'; g.fillRect(0, 0, 64, 10);      // a rib every few metres
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 64, 10 + Math.random() * 54, 3, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function stoneTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6a6256'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    const off = (y / 16) % 2 ? 16 : 0;
    for (let x = -16; x < 128; x += 32) {
      const v = 150 + Math.random() * 50;
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.86})`;
      g.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.15, 0.15);
  return t;
}
