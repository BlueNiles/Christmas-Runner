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
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.clearGroups();
    if (!g.attributes.normal) g.computeVertexNormals();
    _m.compose(_p.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.fromArray(s));
    g.applyMatrix4(_m);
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
  const christmas = theme === 'christmas';
  const win = christmas ? 0xffe2a0 : 0xbfe86a;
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
  } else {
    // jack-o'-lantern face on the cab front
    g.add(BOX, 0x0f0c10, [0, TRAIN_H - 0.02, -L / 2], [TRAIN_W - 0.3, 0.05, L - 0.4]);
    g.add(BOX, 0xff9a1f, [0, 1.35, 0.035], [0.9, 0.12, 0.02]);
  }
  return g.build();
}
