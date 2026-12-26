import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original, procedural low-poly props. Every prop is ONE merged geometry with
// baked vertex colours, so it costs a single draw call (or one per instanced
// batch). No external art is used.

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Geo {
  constructor() { this.parts = []; }
  add(geo, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const keep = color == null && g.attributes.color; // null: keep the piece's own colours
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(keep && k === 'color')) g.deleteAttribute(k);
    g.clearGroups();
    if (!g.attributes.normal) g.computeVertexNormals();
    _m.compose(_p.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.fromArray(s));
    g.applyMatrix4(_m);
    if (keep) { this.parts.push(g); return this; }
    _c.set(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  // add a box from min/max corners (handy for planks and boards)
  boxMM(color, x0, y0, z0, x1, y1, z1) {
    return this.add(BOX, color, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0]);
  }
  build() {
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const SPH = new THREE.SphereGeometry(1, 10, 7);
export const SPH_LO = new THREE.IcosahedronGeometry(1, 0);
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
export const CYL_LO = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
export const SPH_MID = new THREE.SphereGeometry(1, 8, 6);
export const CONE = new THREE.ConeGeometry(1, 1, 8);
export const CONE4 = new THREE.ConeGeometry(1, 1, 4, 1, true);
export const TORUS = new THREE.TorusGeometry(1, 0.32, 5, 12);
// Gable roof: ridge along local X, triangle cross-section in Y/Z, base at y=0.
export const PRISM = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-0.5, 0, 0);
  return g;
})();

const WHITE = 0xffffff;

// ---------------------------------------------------------------- materials
export const litVC = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glowVC = new THREE.MeshBasicMaterial({ vertexColors: true });

// ---------------------------------------------------------------- environment props
// Houses face +Z (towards the track after rotation). Body/roof/door are white
// so per-instance colours tint them.
export function houseBodyGeo() { return new Geo().add(BOX, WHITE, [0, 0.5, 0]).build(); }
export function roofGeo() {
  return new Geo().add(PRISM, WHITE, [0, 0, 0]).add(BOX, 0x9a9aa0, [0, 0.02, 0.5], [1, 0.04, 0.06]).build();
}
export function roofSnowGeo() {
  return new Geo().add(PRISM, 0xf4f9ff, [0, 0.06, 0], [1.03, 0.92, 1.03]).build();
}
export function windowGeo() {
  // glowing pane with a cross mullion (dark) baked in
  return new Geo()
    .add(BOX, WHITE, [0, 0, 0], [1, 1, 0.04])
    .add(BOX, 0x231a2a, [0, 0, 0.03], [0.08, 1, 0.02])
    .add(BOX, 0x231a2a, [0, 0, 0.03], [1, 0.08, 0.02])
    .build();
}
export function doorGeo() {
  return new Geo().add(BOX, WHITE, [0, 0.95, 0], [1, 1.9, 0.08]).add(SPH_LO, 0xd8b25a, [0.32, 0.95, 0.06], [0.06, 0.06, 0.06]).build();
}
export function porchGeo() {
  return new Geo()
    .boxMM(0x6d6670, -1.1, 0, 0, 1.1, 0.18, 1.0)
    .boxMM(0x5e5862, -0.8, 0, 1.0, 0.8, 0.09, 1.45)
    .build();
}
export function turretGeo() {
  return new Geo()
    .add(CYL, WHITE, [0, 0.5, 0], [1, 1, 1])
    .build();
}
export function turretRoofGeo() { return new Geo().add(CONE, WHITE, [0, 0.5, 0]).build(); }
export function wreathGeo() {
  return new Geo()
    .add(TORUS, 0x1f6b3a, [0, 0, 0], [0.32, 0.32, 0.32])
    .add(SPH_LO, 0xd8303c, [0, -0.3, 0.06], [0.09, 0.07, 0.05])
    .build();
}
export function fenceGeo(len) {
  const g = new Geo();
  for (let z = -len / 2 + 0.5; z < len / 2; z += 1.0) {
    g.add(BOX, 0x1d1a22, [0, 0.55, z], [0.07, 1.1, 0.07]);
    g.add(CONE4, 0x1d1a22, [0, 1.17, z], [0.06, 0.16, 0.06]);
  }
  g.add(BOX, 0x1d1a22, [0, 0.95, 0], [0.06, 0.06, len]);
  g.add(BOX, 0x1d1a22, [0, 0.25, 0], [0.06, 0.06, len]);
  return g.build();
}
export function fenceSnowGeo(len) {
  return new Geo().add(BOX, 0xf4f9ff, [0, 1.0, 0], [0.16, 0.07, len]).build();
}
export function garlandGeo(len) {
  const g = new Geo();
  for (let z = -len / 2; z < len / 2; z += 0.5) g.add(SPH_LO, (z * 2) % 2 ? 0x1f6b3a : 0x28804a, [0, 1.0, z + 0.25], [0.12, 0.12, 0.3]);
  return g.build();
}
export function pumpkinGeo() {
  const g = new Geo();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    g.add(SPH_MID, i % 2 ? 0xe8761c : 0xf08a24, [Math.cos(a) * 0.08, 0.42, Math.sin(a) * 0.08], [0.46, 0.4, 0.5], [0, a, 0]);
  }
  g.add(CYL, 0x4f6b2f, [0, 0.86, 0], [0.06, 0.16, 0.06], [0.2, 0, 0.15]);
  return g.build();
}
export function pumpkinFaceGeo() {
  // flat glowing jack-o'-lantern face on the +Z side
  const tri = new THREE.CircleGeometry(1, 3);
  const g = new Geo();
  g.add(tri, 0xffc247, [-0.17, 0.52, 0.47], [0.1, 0.1, 1], [0, 0, Math.PI / 2]);
  g.add(tri, 0xffc247, [0.17, 0.52, 0.47], [0.1, 0.1, 1], [0, 0, Math.PI / 2]);
  g.add(tri, 0xffb030, [0, 0.42, 0.49], [0.05, 0.05, 1], [0, 0, -Math.PI / 2]);
  g.add(BOX, 0xff9a1f, [0, 0.3, 0.47], [0.36, 0.07, 0.02]);
  for (const x of [-0.11, 0.05]) g.add(BOX, 0xff9a1f, [x, 0.335, 0.47], [0.06, 0.05, 0.02]);
  tri.dispose();
  return g.build();
}
export function spookyTreeGeo() {
  const g = new Geo(), bark = 0x2a2026;
  g.add(CYL, bark, [0, 1.6, 0], [0.22, 3.2, 0.22], [0.05, 0, 0.04]);
  const branch = (x, y, z, len, rz, rx, th) => g.add(CYL, bark, [x, y, z], [th, len, th], [rx, 0, rz]);
  branch(0.55, 2.7, 0, 1.4, -0.95, 0, 0.09);
  branch(-0.6, 2.4, 0.1, 1.5, 1.05, 0.1, 0.1);
  branch(0.1, 3.3, 0.45, 1.2, 0.2, 0.9, 0.07);
  branch(-0.2, 3.45, -0.35, 1.1, 0.35, -0.9, 0.06);
  branch(1.1, 3.25, 0, 0.7, -0.3, 0, 0.05);
  branch(-1.2, 2.95, 0.15, 0.7, 0.4, 0, 0.05);
  return g.build();
}
export function graveGeo() {
  return new Geo()
    .add(BOX, 0x6f6c78, [0, 0.42, 0], [0.62, 0.84, 0.16])
    .add(CYL, 0x6f6c78, [0, 0.84, 0], [0.31, 0.16, 0.31], [Math.PI / 2, 0, 0])
    .add(BOX, 0x56535e, [0, 0.6, 0.085], [0.07, 0.34, 0.01])
    .add(BOX, 0x56535e, [0, 0.66, 0.085], [0.24, 0.07, 0.01])
    .add(BOX, 0x3a2f2a, [0, 0.02, 0.35], [0.6, 0.05, 0.6])
    .build();
}
export function xmasTreeGeo() {
  const g = new Geo();
  g.add(CYL, 0x5a3b2b, [0, 0.3, 0], [0.18, 0.6, 0.18]);
  const tiers = [[1.25, 1.1, 1.5], [1.0, 1.95, 1.35], [0.72, 2.7, 1.15], [0.45, 3.35, 0.9]];
  tiers.forEach(([r, y, h], i) => {
    g.add(CONE, i % 2 ? 0x1f7046 : 0x195f3b, [0, y, 0], [r, h, r]);
    g.add(CONE, 0xeef6ff, [0, y + h * 0.33, 0], [r * 0.45, h * 0.36, r * 0.45]);
  });
  return g.build();
}
export function starGeo() {
  return new Geo().add(new THREE.OctahedronGeometry(1), 0xffd75a, [0, 0, 0], [0.22, 0.28, 0.08]).build();
}
export function snowmanGeo() {
  return new Geo()
    .add(SPH_MID, 0xf4f8ff, [0, 0.45, 0], [0.52, 0.48, 0.52])
    .add(SPH_MID, 0xf4f8ff, [0, 1.12, 0], [0.38, 0.36, 0.38])
    .add(SPH_MID, 0xf4f8ff, [0, 1.62, 0], [0.27, 0.27, 0.27])
    .add(CONE, 0xf07a1e, [0, 1.62, 0.33], [0.05, 0.26, 0.05], [Math.PI / 2, 0, 0])
    .add(SPH_LO, 0x15151c, [-0.1, 1.7, 0.23], [0.035, 0.035, 0.035])
    .add(SPH_LO, 0x15151c, [0.1, 1.7, 0.23], [0.035, 0.035, 0.035])
    .add(CYL, 0x15151c, [0, 1.86, 0], [0.3, 0.05, 0.3])
    .add(CYL, 0x15151c, [0, 2.04, 0], [0.19, 0.34, 0.19])
    .add(CYL, 0xc8323c, [0, 1.36, 0], [0.31, 0.09, 0.31])
    .add(BOX, 0xc8323c, [0.2, 1.2, 0.22], [0.1, 0.32, 0.06], [0, 0, 0.2])
    .build();
}
export function giftBoxGeo() { return new Geo().add(BOX, WHITE, [0, 0.5, 0]).build(); }
export function ribbonGeo() {
  return new Geo()
    .add(BOX, 0xffe08a, [0, 0.5, 0], [1.02, 1.02, 0.16])
    .add(BOX, 0xffe08a, [0, 0.5, 0], [0.16, 1.02, 1.02])
    .add(TORUS, 0xffe08a, [0.12, 1.06, 0], [0.16, 0.16, 0.2], [0, Math.PI / 2, 0])
    .add(TORUS, 0xffe08a, [-0.12, 1.06, 0], [0.16, 0.16, 0.2], [0, Math.PI / 2, 0])
    .build();
}
export function caneGeo(scale = 1) {
  // a striped candy cane built from short alternating segments
  const g = new Geo();
  const r = 0.085 * scale, H = 0.85 * scale;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const y = -0.42 * scale + (i + 0.5) * (H / n);
    g.add(CYL_LO, i % 2 ? 0xe23246 : 0xfff6ea, [-0.14 * scale, y, 0], [r, H / n + 0.002, r]);
  }
  const R = 0.21 * scale, cx = 0.07 * scale, cy = 0.43 * scale;
  for (let i = 0; i < 7; i++) {
    const a = Math.PI - (i + 0.5) * (Math.PI / 7) * 1.15;
    g.add(CYL_LO, i % 2 ? 0xfff6ea : 0xe23246, [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0], [r, R * 0.52, r], [0, 0, a]);
  }
  return g.build();
}
export function lampGeo() {
  return new Geo()
    .add(CYL, 0x1d1b23, [0, 1.6, 0], [0.08, 3.2, 0.08])
    .add(CYL, 0x1d1b23, [0, 0.08, 0], [0.2, 0.16, 0.2])
    .add(BOX, 0x1d1b23, [0, 3.05, 0.3], [0.06, 0.06, 0.6])
    .add(CONE, 0x1d1b23, [0, 3.0, 0.6], [0.22, 0.24, 0.22])
    .add(SPH_LO, 0xffd99a, [0, 2.82, 0.6], [0.12, 0.12, 0.12])
    .build();
}
export function bulbGeo() { return new Geo().add(SPH_LO, WHITE, [0, 0, 0], [0.09, 0.11, 0.09]).build(); }
export function hillGeo() {
  // a distant silhouette ridge (rolling hills) for depth; tinted per season
  return new Geo().add(SPH, WHITE, [0, 0, 0], [1, 1, 1]).build();
}

// ---------------------------------------------------------------- collectibles
export function candyGeo() {
  // wrapped Halloween sweet: purple/orange striped centre with twisted ends
  const g = new Geo();
  g.add(SPH_MID, 0xff9d1c, [0, 0, 0], [0.26, 0.22, 0.22]);
  g.add(CYL_LO, 0x8a3fd1, [0, 0, 0], [0.225, 0.12, 0.225], [0, 0, Math.PI / 2]);
  g.add(CONE, 0xff9d1c, [-0.36, 0, 0], [0.16, 0.2, 0.16], [0, 0, -Math.PI / 2]);
  g.add(CONE, 0xff9d1c, [0.36, 0, 0], [0.16, 0.2, 0.16], [0, 0, Math.PI / 2]);
  return g.build();
}

// ---------------------------------------------------------------- obstacles
// All obstacles: origin at lane centre, ground level; hit boxes are unchanged
// from the original game (low: 0–1.0 m, high: 1.35–2.75 m, width 2.0 m).
export function lowHalloweenGeo() {
  const g = new Geo(), wood = 0x4a3428;
  for (const s of [-1, 1]) {
    g.add(BOX, wood, [s * 0.88, 0.48, 0.18], [0.1, 1.0, 0.1], [0.32, 0, 0]);
    g.add(BOX, wood, [s * 0.88, 0.48, -0.18], [0.1, 1.0, 0.1], [-0.32, 0, 0]);
  }
  // orange/black striped plank
  for (let i = 0; i < 8; i++) g.boxMM(i % 2 ? 0x1b1418 : 0xff7a1a, -1.0 + i * 0.25, 0.62, -0.06, -0.75 + i * 0.25, 0.96, 0.06);
  g.boxMM(0x2b201b, -1.0, 0.3, -0.05, 1.0, 0.4, 0.05);
  return g.build();
}
export function lowHalloweenGlowGeo() {
  // little glowing lanterns hanging from the plank
  const g = new Geo();
  for (const x of [-0.62, 0.62]) {
    g.add(SPH_LO, 0xffa53a, [x, 0.5, 0.12], [0.11, 0.13, 0.11]);
    g.add(BOX, 0x1b1418, [x, 0.59, 0.1], [0.02, 0.06, 0.02]);
  }
  return g.build();
}
export function lowChristmasGeo() {
  const g = new Geo();
  const boxes = [[-0.66, 0.6, 0.86, 0xc8323c, 0xffe08a], [0.0, 0.62, 0.98, 0x1f7a4d, 0xffffff], [0.66, 0.6, 0.8, 0x2b5fa8, 0xffd75a]];
  for (const [x, w, h, c, rb] of boxes) {
    g.add(BOX, c, [x, h / 2, 0], [w, h, 0.62]);
    g.add(BOX, rb, [x, h / 2, 0], [0.1, h + 0.01, 0.64]);
    g.add(BOX, rb, [x, h / 2, 0], [w + 0.01, 0.1, 0.64]);
    g.add(TORUS, rb, [x - 0.07, h + 0.04, 0], [0.1, 0.1, 0.12], [0, Math.PI / 2, 0]);
    g.add(TORUS, rb, [x + 0.07, h + 0.04, 0], [0.1, 0.1, 0.12], [0, Math.PI / 2, 0]);
  }
  return g.build();
}
export function highHalloweenGeo() {
  const g = new Geo(), post = 0x231a20;
  for (const s of [-1, 1]) {
    g.add(BOX, post, [s * 1.05, 1.45, 0], [0.16, 2.9, 0.16], [0, 0, s * 0.03]);
    g.add(CONE, post, [s * 1.05, 3.0, 0], [0.12, 0.3, 0.12]);
  }
  g.boxMM(0x3b2347, -1.0, 1.48, -0.06, 1.0, 2.62, 0.06);         // board
  g.boxMM(0xff7a1a, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);         // hazard edge (clear gap below)
  g.boxMM(0xff7a1a, -1.0, 2.62, -0.07, 1.0, 2.72, 0.07);
  // bats painted on the board
  const bat = (x, y, s) => {
    g.add(SPH_LO, 0x0d0a10, [x, y, 0.07], [0.09 * s, 0.07 * s, 0.02]);
    g.add(BOX, 0x0d0a10, [x - 0.17 * s, y + 0.03 * s, 0.07], [0.28 * s, 0.08 * s, 0.02], [0, 0, 0.35]);
    g.add(BOX, 0x0d0a10, [x + 0.17 * s, y + 0.03 * s, 0.07], [0.28 * s, 0.08 * s, 0.02], [0, 0, -0.35]);
  };
  bat(-0.5, 2.2, 1.2); bat(0.15, 1.9, 1); bat(0.55, 2.35, 0.8);
  return g.build();
}
export function highHalloweenGlowGeo() {
  // glowing eyes and lanterns on the gate
  const g = new Geo();
  for (const [x, y] of [[-0.62, 1.78], [-0.48, 1.78], [0.62, 1.8], [0.76, 1.8]]) g.add(SPH_LO, 0xffd24a, [x, y, 0.08], [0.045, 0.035, 0.02]);
  for (const s of [-1, 1]) g.add(SPH_LO, 0xff9a2a, [s * 1.05, 2.95, 0.12], [0.1, 0.12, 0.1]);
  return g.build();
}
export function highChristmasGeo() {
  const g = new Geo();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) g.add(CYL, i % 2 ? 0xe23246 : 0xfff6ea, [s * 1.05, 0.145 + i * 0.29, 0], [0.09, 0.29, 0.09]);
  }
  g.boxMM(0x1f6b3a, -1.0, 1.48, -0.1, 1.0, 2.62, 0.1);            // evergreen board
  for (let i = 0; i < 10; i++) g.add(SPH_LO, i % 2 ? 0x2a8a4f : 0x1a5a32, [-0.9 + i * 0.2, 1.5 + (i % 3) * 0.4, 0.1], [0.16, 0.16, 0.08]);
  g.boxMM(0xc8323c, -1.0, 1.95, -0.11, 1.0, 2.1, 0.11);           // ribbon band
  g.boxMM(0xffd75a, -1.0, 1.35, -0.11, 1.0, 1.48, 0.11);          // gold edge marks the gap
  g.add(TORUS, 0xc8323c, [-0.12, 2.25, 0.12], [0.14, 0.14, 0.12], [0, 0, 0.6]);
  g.add(TORUS, 0xc8323c, [0.12, 2.25, 0.12], [0.14, 0.14, 0.12], [0, 0, -0.6]);
  return g.build();
}
export function highChristmasGlowGeo() {
  const g = new Geo(), cols = [0xff4a4a, 0xffd24a, 0x4ad2ff, 0x6aff7a, 0xff7ad2];
  for (let i = 0; i < 11; i++) g.add(SPH_LO, cols[i % 5], [-0.95 + i * 0.19, 2.66 - (i % 2) * 0.05, 0.12], [0.055, 0.07, 0.055]);
  for (let i = 0; i < 9; i++) g.add(SPH_LO, cols[(i + 2) % 5], [-0.85 + i * 0.21, 1.56, 0.12], [0.05, 0.065, 0.05]);
  for (const s of [-1, 1]) g.add(SPH_LO, 0xffe9a0, [s * 1.05, 3.0, 0], [0.13, 0.13, 0.13]);
  return g.build();
}

// ---------------------------------------------------------------- trains
export const TRAIN_W = 2.1, TRAIN_H = 3.0;
// Body geometry (white, tinted by material colour) for a given length.
export function trainBodyGeo(L) {
  const bodyH = TRAIN_H - 0.35;
  return new Geo()
    .add(BOX, WHITE, [0, 0.35 + bodyH / 2, -L / 2], [TRAIN_W, bodyH, L])
    .add(BOX, 0xd8d8dc, [0, TRAIN_H - 0.08, -L / 2], [TRAIN_W - 0.25, 0.16, L - 0.3])
    .build();
}
// Unlit details: undercarriage, windows, roof and lights.
export function trainDetailGeo(L, theme, moving) {
  const g = new Geo();
  const christmas = theme === 'christmas', newyear = theme === 'newyear', powwow = theme === 'powwow';
  const win = christmas || newyear || powwow ? 0xffe2a0 : 0xbfe86a;
  const dark = 0x15141b;
  g.add(BOX, dark, [0, 0.175, -L / 2], [TRAIN_W - 0.3, 0.35, L - 0.6]);
  for (const s of [-1, 1]) {
    g.add(BOX, dark, [s * (TRAIN_W / 2 + 0.01), 1.1, -L / 2], [0.04, 0.12, L - 0.4]);
    for (let z = -1.4; z > -L + 1.2; z -= 2.0) g.add(BOX, win, [s * (TRAIN_W / 2 + 0.015), 2.05, z], [0.03, 0.7, 1.3]);
  }
  g.add(BOX, win, [0, 2.1, 0.01], [TRAIN_W - 0.5, 0.8, 0.04]);
  const lamp = moving ? 0xff3b2a : christmas ? 0xfff3b0 : 0xffa22a;
  for (const s of [-1, 1]) g.add(BOX, lamp, [s * 0.65, 0.9, 0.03], [0.34, 0.24, 0.05]);
  if (christmas) {
    g.add(BOX, 0xf6fbff, [0, TRAIN_H + 0.06, -L / 2], [TRAIN_W - 0.1, 0.14, L - 0.2]);
    const cols = [0xff4a4a, 0xffd24a, 0x4ad2ff, 0x6aff7a];
    let i = 0;
    for (let z = -0.3; z > -L; z -= 0.9) for (const s of [-1, 1]) g.add(SPH_LO, cols[i++ % 4], [s * (TRAIN_W / 2 + 0.03), TRAIN_H - 0.12, z], [0.06, 0.08, 0.06]);
  } else if (newyear) {
    // gold trim and gold and silver party lights along the roof
    g.add(BOX, 0xffcf4a, [0, TRAIN_H + 0.04, -L / 2], [TRAIN_W - 0.2, 0.08, L - 0.3]);
    const cols = [0xffcf4a, 0xdfe6ee, 0xff4ab0, 0x4ac8ff];
    let i = 0;
    for (let z = -0.3; z > -L; z -= 0.9) for (const s of [-1, 1]) g.add(SPH_LO, cols[i++ % 4], [s * (TRAIN_W / 2 + 0.03), TRAIN_H - 0.12, z], [0.06, 0.08, 0.06]);
  } else if (powwow) {
    // a painted band of bright geometric blocks along each side
    const cols = [0x2ac4b8, 0xffc21a, 0xd8342a, 0xf6f2ea, 0x2a5ad8];
    for (const s of [-1, 1]) for (let i = 0, z = -0.6; z > -L + 0.8; z -= 0.8, i++) g.add(BOX, cols[i % cols.length], [s * (TRAIN_W / 2 + 0.012), 1.45, z], [0.02, 0.36, 0.62]);
    g.add(BOX, 0x1c1a1e, [0, TRAIN_H - 0.02, -L / 2], [TRAIN_W - 0.3, 0.05, L - 0.4]);
  } else {
    // jack-o'-lantern face on the cab front
    g.add(BOX, 0x0f0c10, [0, TRAIN_H - 0.02, -L / 2], [TRAIN_W - 0.3, 0.05, L - 0.4]);
    g.add(BOX, 0xff9a1f, [0, 1.35, 0.035], [0.9, 0.12, 0.02]);
  }
  return g.build();
}

// ================================================================= new holidays
// ---------------------------------------------------------------- Day of the Dead
const MARIGOLD = [0xff9a0a, 0xffb81c, 0xff7a00];
export function marigoldPotGeo() {
  const g = new Geo();
  g.add(CYL, 0xb5553a, [0, 0.22, 0], [0.32, 0.44, 0.32]);
  g.add(CYL, 0x9a4630, [0, 0.45, 0], [0.36, 0.06, 0.36]);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = i ? 0.2 : 0;
    g.add(SPH_LO, MARIGOLD[i % 3], [Math.cos(a) * r, 0.58 + (i % 2) * 0.06, Math.sin(a) * r], [0.13, 0.11, 0.13]);
  }
  return g.build();
}
export function sugarSkullGeo() {
  // big decorated calavera on a little stand
  const g = new Geo(), bone = 0xf6f0e6;
  g.add(BOX, 0x6a2c86, [0, 0.2, 0], [0.7, 0.4, 0.6]);
  g.add(SPH_MID, bone, [0, 0.82, 0], [0.42, 0.4, 0.38]);
  g.add(BOX, bone, [0, 0.52, 0.06], [0.42, 0.22, 0.3]);
  for (const s of [-1, 1]) {
    g.add(SPH_LO, 0x1d9ad6, [s * 0.15, 0.86, 0.3], [0.1, 0.1, 0.06]);
    g.add(SPH_LO, 0xff3fa4, [s * 0.15, 1.02, 0.29], [0.05, 0.04, 0.04]);
    g.add(SPH_LO, 0xffc21a, [s * 0.3, 0.74, 0.22], [0.05, 0.05, 0.04]);
  }
  g.add(SPH_LO, 0x2a1a2a, [0, 0.72, 0.36], [0.05, 0.06, 0.04]);
  for (let i = -2; i <= 2; i++) g.add(BOX, 0x2a1a2a, [i * 0.06, 0.55, 0.22], [0.015, 0.1, 0.02]);
  return g.build();
}
export function candleGeo() {
  return new Geo()
    .add(CYL, 0xf3ead2, [0, 0.18, 0], [0.07, 0.36, 0.07])
    .add(CYL, 0xf3ead2, [0.14, 0.12, 0.05], [0.06, 0.24, 0.06])
    .add(CYL, 0xf3ead2, [-0.1, 0.1, 0.1], [0.055, 0.2, 0.055])
    .build();
}
export function ofrendaGeo() {
  // stepped altar covered in cloth, marigolds and photo frames
  const g = new Geo(), cloth = [0xd6246e, 0x7a2bb0, 0x16a0a8];
  for (let i = 0; i < 3; i++) {
    const w = 1.9 - i * 0.5, y = i * 0.42;
    g.add(BOX, cloth[i], [0, y + 0.21, -i * 0.22], [w, 0.42, 0.9 - i * 0.22]);
    for (let k = 0; k < 7 - i * 2; k++) g.add(SPH_LO, MARIGOLD[k % 3], [-w / 2 + 0.15 + k * ((w - 0.3) / Math.max(1, 6 - i * 2)), y + 0.45, 0.4 - i * 0.33], [0.1, 0.09, 0.1]);
  }
  for (const x of [-0.25, 0.25]) g.add(BOX, 0x3a2416, [x, 1.5, -0.42], [0.32, 0.4, 0.04]).add(BOX, 0xe8dcc0, [x, 1.5, -0.4], [0.24, 0.3, 0.02]);
  // marigold arch
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (i / 12);
    g.add(SPH_LO, MARIGOLD[i % 3], [Math.cos(a) * 1.05, 0.3 + Math.sin(a) * 1.75, -0.5], [0.13, 0.13, 0.13]);
  }
  return g.build();
}
// a string of paper flags (papel picado) along the fence top
export function papelGeo(len) {
  const g = new Geo(), cols = [0xff3fa4, 0xffc21a, 0x1dc6d6, 0x8a3fd1, 0xff6a1a, 0x5ad65a];
  g.add(BOX, 0x2a2030, [0, 1.42, 0], [0.02, 0.02, len]);
  let i = 0;
  for (let z = -len / 2 + 0.35; z < len / 2; z += 0.7) g.add(BOX, cols[i++ % cols.length], [0, 1.24, z], [0.02, 0.34, 0.46], [0, 0, (i % 2 ? 0.08 : -0.08)]);
  for (let z = -len / 2; z < len / 2; z += 1) g.add(BOX, 0x1d1a22, [0, 1.3, z], [0.05, 0.25, 0.05]);
  return g.build();
}
export function lowDeadGeo() {
  // flower-covered bench of marigold boxes
  const g = new Geo();
  for (const x of [-0.66, 0, 0.66]) {
    g.add(BOX, 0x16a0a8, [x, 0.3, 0], [0.6, 0.6, 0.6]);
    g.add(BOX, 0xd6246e, [x, 0.3, 0], [0.62, 0.12, 0.62]);
    for (let k = 0; k < 5; k++) g.add(SPH_LO, MARIGOLD[k % 3], [x + (k - 2) * 0.11, 0.7 + (k % 2) * 0.08, (k % 2 ? 0.1 : -0.1)], [0.12, 0.12, 0.12]);
  }
  return g.build();
}
export function lowDeadGlowGeo() {
  const g = new Geo();
  for (const x of [-0.33, 0.33]) g.add(SPH_LO, 0xffc46a, [x, 0.72, 0.2], [0.05, 0.09, 0.05]);
  return g.build();
}
export function highDeadGeo() {
  const g = new Geo(), cols = [0xff3fa4, 0xffc21a, 0x1dc6d6, 0x8a3fd1, 0xff6a1a];
  for (const s of [-1, 1]) {
    g.add(BOX, 0x6a2c86, [s * 1.05, 1.45, 0], [0.16, 2.9, 0.16]);
    for (let k = 0; k < 7; k++) g.add(SPH_LO, MARIGOLD[k % 3], [s * 1.05, 0.4 + k * 0.38, 0.08], [0.14, 0.14, 0.14]);
  }
  g.boxMM(0x6a2c86, -1.0, 1.48, -0.06, 1.0, 1.56, 0.06);
  for (let i = 0; i < 5; i++) g.add(BOX, cols[i], [-0.8 + i * 0.4, 2.08, 0], [0.38, 1.04, 0.03]);
  g.boxMM(0xffc21a, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);
  g.boxMM(0xffc21a, -1.0, 2.6, -0.07, 1.0, 2.72, 0.07);
  // cut-out skull on the middle flag
  g.add(SPH_LO, 0xf6f0e6, [0, 2.15, 0.03], [0.14, 0.14, 0.02]);
  return g.build();
}
export function highDeadGlowGeo() {
  const g = new Geo();
  for (const s of [-1, 1]) g.add(SPH_LO, 0xffc46a, [s * 1.05, 3.0, 0.05], [0.1, 0.13, 0.1]);
  return g.build();
}
export function sugarSkullCoinGeo() {
  const g = new Geo();
  g.add(SPH_MID, 0xf6f0e6, [0, 0.03, 0], [0.24, 0.24, 0.12]);
  g.add(BOX, 0xf6f0e6, [0, -0.16, 0], [0.22, 0.12, 0.1]);
  for (const s of [-1, 1]) g.add(SPH_LO, 0xff3fa4, [s * 0.09, 0.05, 0.1], [0.06, 0.06, 0.03]);
  g.add(SPH_LO, 0x1d9ad6, [0, 0.19, 0.1], [0.05, 0.04, 0.03]);
  return g.build();
}

// ---------------------------------------------------------------- Thanksgiving
export function hayBaleGeo() {
  const g = new Geo();
  g.add(BOX, 0xd9b45a, [0, 0.35, 0], [1.2, 0.7, 0.7]);
  for (const x of [-0.3, 0.3]) g.add(BOX, 0x9a6a2a, [x, 0.35, 0], [0.04, 0.72, 0.72]);
  return g.build();
}
export function cornStalksGeo() {
  // a tied bundle of dried corn stalks
  const g = new Geo();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.12;
    g.add(CYL, i % 2 ? 0xc9a24a : 0xb08a3a, [Math.cos(a) * r, 1.0, Math.sin(a) * r], [0.035, 2.0, 0.035], [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12]);
    g.add(BOX, 0xd9b45a, [Math.cos(a) * 0.28, 1.5 + (i % 3) * 0.2, Math.sin(a) * 0.28], [0.06, 0.5, 0.16], [0, a, 0.5]);
  }
  g.add(CYL, 0x7a3a1a, [0, 0.9, 0], [0.2, 0.08, 0.2]);
  return g.build();
}
export function scarecrowGeo() {
  const g = new Geo();
  g.add(CYL, 0x6a4a2a, [0, 0.9, 0], [0.05, 1.8, 0.05]);
  g.add(CYL, 0x6a4a2a, [0, 1.45, 0], [0.04, 1.4, 0.04], [0, 0, Math.PI / 2]);
  g.add(BOX, 0xb8442a, [0, 1.3, 0], [0.5, 0.6, 0.26]);
  for (const s of [-1, 1]) g.add(BOX, 0xb8442a, [s * 0.45, 1.42, 0], [0.42, 0.16, 0.16]);
  g.add(BOX, 0x3a5a9a, [0, 0.85, 0], [0.42, 0.35, 0.24]);
  g.add(SPH_MID, 0xe0c27a, [0, 1.82, 0], [0.2, 0.22, 0.2]);
  g.add(CYL, 0x8a6a2a, [0, 2.0, 0], [0.34, 0.03, 0.34]);
  g.add(CONE, 0x8a6a2a, [0, 2.13, 0], [0.16, 0.24, 0.16]);
  for (const s of [-1, 1]) g.add(SPH_LO, 0x1a1210, [s * 0.07, 1.85, 0.18], [0.03, 0.03, 0.02]);
  for (const s of [-1, 1]) g.add(CONE, 0xd9b45a, [s * 0.7, 1.42, 0], [0.06, 0.16, 0.06], [0, 0, -s * Math.PI / 2]);
  return g.build();
}
export function autumnTreeGeo() {
  const g = new Geo(), leaves = [0xd8541c, 0xe8892a, 0xc23a1f, 0xe2b03a];
  g.add(CYL, 0x5a3a26, [0, 1.2, 0], [0.2, 2.4, 0.2]);
  const blobs = [[0, 3.0, 0, 1.3], [0.7, 2.6, 0.3, 0.9], [-0.7, 2.7, -0.2, 0.95], [0.1, 2.5, -0.75, 0.85], [-0.2, 3.6, 0.3, 0.8]];
  blobs.forEach(([x, y, z, r], i) => g.add(SPH_LO, leaves[i % 4], [x, y, z], [r, r * 0.85, r]));
  return g.build();
}
export function lowThanksGeo() {
  const g = new Geo();
  for (const x of [-0.62, 0.62]) {
    g.add(BOX, 0xd9b45a, [x, 0.36, 0], [0.76, 0.72, 0.62]);
    for (const dx of [-0.18, 0.18]) g.add(BOX, 0x9a6a2a, [x + dx, 0.36, 0], [0.04, 0.74, 0.64]);
  }
  // little pumpkins and gourds on top
  g.add(SPH_MID, 0xe8761c, [-0.6, 0.86, 0], [0.2, 0.16, 0.2]);
  g.add(SPH_MID, 0xd9c23a, [0.2, 0.82, 0.05], [0.13, 0.12, 0.13]);
  g.add(SPH_MID, 0xf08a24, [0.66, 0.85, -0.05], [0.18, 0.15, 0.18]);
  return g.build();
}
export function highThanksGeo() {
  const g = new Geo(), wood = 0x7a4a26;
  for (const s of [-1, 1]) {
    g.add(BOX, wood, [s * 1.05, 1.45, 0], [0.16, 2.9, 0.16]);
    g.add(BOX, 0xd9b45a, [s * 1.05, 2.95, 0], [0.12, 0.5, 0.12], [0, 0, s * 0.3]);
  }
  for (let i = 0; i < 4; i++) g.boxMM(i % 2 ? 0x9a5a2a : 0x8a4a22, -1.0, 1.48 + i * 0.285, -0.06, 1.0, 1.48 + (i + 1) * 0.285, 0.06);
  g.boxMM(0xffb35c, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);
  g.boxMM(0xffb35c, -1.0, 2.62, -0.07, 1.0, 2.72, 0.07);
  // autumn leaves pinned to the boards
  const lc = [0xd8541c, 0xe8892a, 0xc23a1f, 0xe2b03a];
  for (let i = 0; i < 6; i++) g.add(SPH_LO, lc[i % 4], [-0.75 + i * 0.3, 1.75 + (i % 3) * 0.3, 0.08], [0.11, 0.08, 0.02], [0, 0, i]);
  return g.build();
}
export function candyCornGeo() {
  const g = new Geo();
  g.add(CONE, 0xffffff, [0, 0.16, 0], [0.13, 0.13, 0.13]);
  g.add(CYL, 0xff8a1a, [0, 0.03, 0], [0.18, 0.14, 0.18]);
  g.add(CYL, 0xffd21a, [0, -0.12, 0], [0.21, 0.16, 0.21]);
  return g.build();
}

// ---------------------------------------------------------------- Easter
export const EGG_COLORS = [0xff9ec7, 0x9fd8ff, 0xfff08a, 0xb8f59a, 0xd6b0ff, 0xffc49a];
export function eggGeo() {
  // tinted per instance; a white zig-zag band
  const g = new Geo();
  g.add(SPH_MID, WHITE, [0, 0.5, 0], [0.36, 0.5, 0.36]);
  g.add(CYL_LO, 0xffffff, [0, 0.5, 0], [0.37, 0.1, 0.37]);
  return g.build();
}
export function tulipsGeo() {
  const g = new Geo(), cols = [0xff4a7a, 0xffd21a, 0xff8a2a, 0xd65aff, 0xffffff];
  for (let i = 0; i < 9; i++) {
    const x = (i % 3 - 1) * 0.3 + (i * 0.37 % 0.1), z = (Math.floor(i / 3) - 1) * 0.3;
    const h = 0.4 + (i % 4) * 0.06;
    g.add(CYL, 0x3a9a3a, [x, h / 2, z], [0.02, h, 0.02]);
    g.add(SPH_LO, cols[i % cols.length], [x, h + 0.06, z], [0.08, 0.11, 0.08]);
  }
  g.add(BOX, 0x5a3a26, [0, 0.03, 0], [1.0, 0.06, 1.0]);
  return g.build();
}
export function blossomTreeGeo() {
  const g = new Geo(), pink = [0xffb7d5, 0xffd4e6, 0xff9fc6, 0xffffff];
  g.add(CYL, 0x6a4636, [0, 1.1, 0], [0.18, 2.2, 0.18], [0.06, 0, 0]);
  const blobs = [[0, 2.9, 0, 1.25], [0.8, 2.5, 0.2, 0.85], [-0.75, 2.6, -0.1, 0.9], [0.15, 2.4, -0.7, 0.8], [-0.1, 3.5, 0.25, 0.75]];
  blobs.forEach(([x, y, z, r], i) => g.add(SPH_LO, pink[i % 4], [x, y, z], [r, r * 0.8, r]));
  return g.build();
}
export function bunnyGeo() {
  const g = new Geo(), fur = 0xf4f0ec, pinkc = 0xffb7d5;
  g.add(SPH_MID, fur, [0, 0.42, 0], [0.42, 0.42, 0.38]);
  g.add(SPH_MID, fur, [0, 0.98, 0.06], [0.28, 0.27, 0.26]);
  for (const s of [-1, 1]) {
    g.add(SPH_MID, fur, [s * 0.11, 1.42, 0], [0.07, 0.25, 0.05], [0, 0, s * 0.15]);
    g.add(SPH_MID, pinkc, [s * 0.11, 1.42, 0.03], [0.04, 0.18, 0.03], [0, 0, s * 0.15]);
    g.add(SPH_LO, 0x2a1a20, [s * 0.1, 1.03, 0.29], [0.035, 0.04, 0.02]);
  }
  g.add(SPH_LO, pinkc, [0, 0.94, 0.32], [0.04, 0.03, 0.03]);
  g.add(SPH_MID, 0xffffff, [0, 0.3, -0.4], [0.13, 0.13, 0.13]);
  return g.build();
}
export function lowEasterGeo() {
  const g = new Geo();
  const eggs = [[-0.62, 0xff9ec7, 0.92], [0, 0x9fd8ff, 1.0], [0.62, 0xfff08a, 0.88]];
  for (const [x, c, h] of eggs) {
    g.add(SPH_MID, c, [x, h / 2, 0], [0.32, h / 2, 0.32]);
    g.add(CYL_LO, 0xffffff, [x, h * 0.5, 0], [0.33, 0.08, 0.33]);
    g.add(CYL_LO, 0xb8f59a, [x, h * 0.32, 0], [0.31, 0.06, 0.31]);
  }
  g.add(BOX, 0x7ac25a, [0, 0.04, 0], [2.0, 0.08, 0.7]);
  return g.build();
}
export function highEasterGeo() {
  const g = new Geo(), cols = [0xff9ec7, 0x9fd8ff, 0xfff08a, 0xb8f59a, 0xd6b0ff];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) g.add(CYL, i % 2 ? 0xffffff : 0xb8f59a, [s * 1.05, 0.145 + i * 0.29, 0], [0.09, 0.29, 0.09]);
    g.add(SPH_MID, cols[s > 0 ? 0 : 1], [s * 1.05, 3.05, 0], [0.16, 0.22, 0.16]);
  }
  g.boxMM(0xfff6ea, -1.0, 1.48, -0.06, 1.0, 2.62, 0.06);
  for (let i = 0; i < 5; i++) g.add(SPH_MID, cols[i], [-0.8 + i * 0.4, 2.05, 0.07], [0.14, 0.2, 0.04]);
  g.boxMM(0xd6b0ff, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);
  g.boxMM(0xd6b0ff, -1.0, 2.62, -0.07, 1.0, 2.72, 0.07);
  return g.build();
}
export function eggCoinGeo() {
  const g = new Geo();
  g.add(SPH_MID, 0xff9ec7, [0, 0, 0], [0.2, 0.27, 0.2]);
  g.add(CYL_LO, 0xfff08a, [0, 0.04, 0], [0.205, 0.07, 0.205]);
  g.add(CYL_LO, 0x9fd8ff, [0, -0.09, 0], [0.19, 0.05, 0.19]);
  return g.build();
}
