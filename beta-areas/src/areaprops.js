// Scenery for the adventure areas (built in code, coloured per vertex like props.js).
import * as THREE from 'three';
import { Geo, BOX, CYL, CONE, SPH_MID, SPH_LO, TORUS } from './props.js';

// ---------------------------------------------------------------- jungle
export function jungleTreeGeo() {
  const g = new Geo();
  // tall leaning trunk with a few rings
  g.add(CYL, 0x6a4a2a, [0, 3.2, 0], [0.32, 6.4, 0.32], [0, 0, 0.06]);
  for (let i = 0; i < 4; i++) g.add(CYL, 0x5a3e22, [0.02 * i, 1 + i * 1.4, 0], [0.36, 0.12, 0.36]);
  // layered canopy of big leaves
  const greens = [0x2f8a3a, 0x3fa646, 0x267a32, 0x4fb84e];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, rr = 1.2 + (i % 3) * 0.35;
    g.add(SPH_LO, greens[i % greens.length], [Math.cos(a) * rr + 0.35, 6.4 + (i % 2) * 0.5, Math.sin(a) * rr], [1.5, 0.75, 1.5], [0, a, 0.25]);
  }
  g.add(SPH_MID, 0x2f8a3a, [0.35, 6.9, 0], [1.6, 1.1, 1.6]);
  // hanging vines
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    g.add(CYL, 0x3a7a2a, [Math.cos(a) * 1.7 + 0.35, 5.3, Math.sin(a) * 1.7], [0.05, 2.2, 0.05]);
  }
  return g.build();
}
export function palmGeo() {
  const g = new Geo();
  for (let i = 0; i < 6; i++) g.add(CYL, i % 2 ? 0x8a6a3a : 0x7a5a30, [i * 0.08, 0.5 + i * 0.85, 0], [0.24 - i * 0.015, 0.9, 0.24 - i * 0.015], [0, 0, -0.08]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(BOX, i % 2 ? 0x3aa046 : 0x2f8a3a, [0.5 + Math.cos(a) * 1.3, 5.2, Math.sin(a) * 1.3], [2.8, 0.08, 0.7], [0, -a, -0.35]);
  }
  g.add(SPH_LO, 0x6a4a2a, [0.5, 5.25, 0], [0.35, 0.3, 0.35]);
  return g.build();
}
export function fernGeo() {
  const g = new Geo();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(BOX, i % 2 ? 0x3aa046 : 0x4cbc52, [Math.cos(a) * 0.55, 0.45, Math.sin(a) * 0.55], [1.2, 0.05, 0.32], [0, -a, -0.55]);
  }
  g.add(SPH_LO, 0xff5a8a, [0.2, 0.55, 0.1], [0.16, 0.16, 0.16]); // a jungle flower
  return g.build();
}
export function ruinGeo() {
  const g = new Geo();
  const stone = [0x7a8a6a, 0x6a7a5a, 0x8a9a7a];
  // two mossy pillars and a broken lintel
  for (const x of [-1.6, 1.6]) {
    for (let i = 0; i < 4; i++) g.add(BOX, stone[i % 3], [x + (i % 2) * 0.05, 0.55 + i * 1.05, 0], [1.0, 1.0, 1.0], [0, (i % 2) * 0.1, 0]);
    g.add(BOX, 0x3f8a3a, [x, 4.25, 0], [1.1, 0.2, 1.1]); // moss
  }
  g.add(BOX, stone[1], [-0.3, 4.5, 0], [3.4, 0.8, 1.0], [0, 0, 0.12]);
  g.add(BOX, 0x3f8a3a, [-0.3, 4.95, 0], [3.4, 0.15, 1.05], [0, 0, 0.12]);
  // carved face
  g.add(BOX, 0x5a6a4a, [-1.6, 2.1, 0.52], [0.6, 0.18, 0.05]);
  g.add(BOX, 0x5a6a4a, [-1.6, 1.6, 0.52], [0.3, 0.3, 0.05]);
  return g.build();
}

// ---------------------------------------------------------------- desert
export function cactusGeo() {
  const g = new Geo();
  const c = 0x4a9a4a, d = 0x3a8a3e;
  g.add(CYL, c, [0, 1.8, 0], [0.38, 3.6, 0.38]);
  g.add(SPH_MID, c, [0, 3.6, 0], [0.38, 0.38, 0.38]);
  // arms
  g.add(CYL, d, [0.62, 1.6, 0], [0.22, 0.25, 0.22], [0, 0, Math.PI / 2]);
  g.add(CYL, d, [0.82, 2.2, 0], [0.22, 1.3, 0.22]);
  g.add(SPH_MID, d, [0.82, 2.85, 0], [0.22, 0.22, 0.22]);
  g.add(CYL, d, [-0.55, 2.2, 0], [0.2, 0.2, 0.2], [0, 0, Math.PI / 2]);
  g.add(CYL, d, [-0.72, 2.7, 0], [0.2, 1.0, 0.2]);
  g.add(SPH_MID, d, [-0.72, 3.2, 0], [0.2, 0.2, 0.2]);
  g.add(SPH_LO, 0xff6aa0, [0, 3.98, 0], [0.14, 0.1, 0.14]); // flower on top
  return g.build();
}
export function rockGeo() {
  const g = new Geo();
  g.add(SPH_LO, 0xb07a4a, [0, 0.5, 0], [1.4, 1.0, 1.1], [0.3, 0.5, 0.1]);
  g.add(SPH_LO, 0x9a6a3e, [0.9, 0.3, 0.4], [0.8, 0.6, 0.7], [0.2, 1.2, 0.3]);
  return g.build();
}
export function storefrontGeo() {
  const g = new Geo();
  const wood = [0xb07a4a, 0x9a6a3e, 0xc88a52];
  // tall false front with a sign board, a porch roof and posts
  g.add(BOX, wood[0], [0, 2.6, 0], [6, 5.2, 0.4]);
  g.add(BOX, wood[1], [0, 5.5, 0], [6.4, 0.6, 0.5]);
  g.add(BOX, 0xe8d2a0, [0, 4.4, 0.24], [3.6, 0.9, 0.08]);          // sign
  g.add(BOX, 0x6a3a22, [0, 4.4, 0.29], [3.0, 0.18, 0.02]);         // painted letters (a stripe)
  g.add(BOX, 0x3a2416, [-1.3, 1.15, 0.22], [1.2, 2.3, 0.06]);      // doors
  g.add(BOX, 0x3a2416, [1.6, 1.6, 0.22], [1.4, 1.1, 0.06]);        // window
  g.add(BOX, 0xffd88a, [1.6, 1.6, 0.24], [1.2, 0.9, 0.02]);
  g.add(BOX, wood[2], [0, 2.7, 1.3], [6.2, 0.15, 2.6], [-0.12, 0, 0]); // porch roof
  for (const x of [-2.9, 0, 2.9]) g.add(CYL, wood[1], [x, 1.3, 2.5], [0.12, 2.6, 0.12]);
  g.add(BOX, wood[1], [0, 0.12, 1.3], [6.2, 0.24, 2.6]);                // boardwalk
  g.add(BOX, 0x9a6a3e, [-2.2, 0.5, 2.3], [0.6, 0.8, 0.6]);               // barrel-ish crate
  return g.build();
}
export function mesaGeo() {
  const g = new Geo();
  g.add(CYL, 0xc87a4a, [0, 6, 0], [1, 12, 1]);
  g.add(CYL, 0xd88a5a, [0, 12.2, 0], [1.05, 0.6, 1.05]);
  return g.build();
}

// ---------------------------------------------------------------- space / moon base
export function domeGeo() {
  const g = new Geo();
  g.add(CYL, 0xd8dce6, [0, 0.4, 0], [3.2, 0.8, 3.2]);
  const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  g.add(dome, 0x9fd8ff, [0, 0.8, 0], [3.0, 2.6, 3.0]);
  for (let i = 0; i < 6; i++) { // frame ribs
    const a = (i / 6) * Math.PI;
    g.add(TORUS, 0xe8ecf2, [0, 0.8, 0], [3.02, 2.62, 3.02], [Math.PI / 2, 0, a]);
  }
  g.add(BOX, 0xe8ecf2, [0, 0.9, 3.0], [1.2, 1.6, 1.4]); // airlock
  g.add(BOX, 0x2a3a5a, [0, 0.9, 3.72], [0.7, 1.1, 0.05]);
  return g.build();
}
export function antennaGeo() {
  const g = new Geo();
  g.add(CYL, 0xc8ccd6, [0, 3, 0], [0.12, 6, 0.12]);
  for (const y of [1.5, 3, 4.5]) g.add(BOX, 0x9aa0aa, [0, y, 0], [0.9, 0.06, 0.06], [0, y, 0]);
  // satellite dish
  const dish = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3.2);
  g.add(dish, 0xe8ecf2, [0, 6.2, 0], [1.4, 0.7, 1.4], [-0.8, 0, 0]);
  g.add(CYL, 0x9aa0aa, [0, 6.6, 0.25], [0.05, 0.9, 0.05], [-0.8, 0, 0]);
  return g.build();
}
export function craterGeo() {
  const g = new Geo();
  g.add(TORUS, 0x8a8a92, [0, 0, 0], [3, 3, 1.6], [Math.PI / 2, 0, 0]);
  g.add(CYL, 0x6a6a72, [0, -0.05, 0], [2.6, 0.1, 2.6]);
  return g.build();
}
export function moonRockGeo() {
  const g = new Geo();
  g.add(SPH_LO, 0x9a9aa2, [0, 0.4, 0], [1.1, 0.8, 0.9], [0.4, 0.3, 0.2]);
  g.add(SPH_LO, 0x7a7a84, [0.8, 0.25, 0.3], [0.6, 0.45, 0.5], [0.1, 1.1, 0.3]);
  return g.build();
}
export function beaconGeo() {
  const g = new Geo();
  g.add(CYL, 0xc8ccd6, [0, 0.9, 0], [0.1, 1.8, 0.1]);
  g.add(SPH_MID, 0x6ad8ff, [0, 1.9, 0], [0.16, 0.16, 0.16]);
  return g.build();
}
// a pale blue planet hanging in the black sky
export function earthTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(110, 100, 20, 128, 128, 128);
  grd.addColorStop(0, '#5aa8ff'); grd.addColorStop(0.85, '#1f5ab8'); grd.addColorStop(1, 'rgba(31,90,184,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.fillStyle = '#4fb85a';
  for (const [x, y, rx, ry] of [[90, 90, 40, 26], [160, 150, 34, 44], [120, 190, 22, 14], [180, 80, 18, 12]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.5, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [x, y, rx, ry] of [[70, 130, 50, 8], [150, 110, 44, 7], [120, 60, 36, 6], [170, 190, 30, 6]]) { g.beginPath(); g.ellipse(x, y, rx, ry, -0.2, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
void CONE;

// ---------------------------------------------------------------- barriers
// low: jump over (about 1 m tall, 2 m wide); high: a bar to slide under (1.35 m up and higher)
export function lowJungleGeo() { // a fallen mossy log
  const g = new Geo();
  g.add(CYL, 0x6a4a2a, [0, 0.42, 0], [0.42, 2.1, 0.42], [0, 0, Math.PI / 2]);
  g.add(CYL, 0x8a6a42, [1.06, 0.42, 0], [0.36, 0.03, 0.36], [0, 0, Math.PI / 2]);
  g.add(CYL, 0x8a6a42, [-1.06, 0.42, 0], [0.36, 0.03, 0.36], [0, 0, Math.PI / 2]);
  g.add(BOX, 0x3f8a3a, [-0.2, 0.8, 0], [1.2, 0.12, 0.5]);
  g.add(SPH_LO, 0x4cbc52, [0.6, 0.85, 0.15], [0.22, 0.16, 0.22]);
  g.add(SPH_LO, 0xff5a8a, [0.62, 0.98, 0.18], [0.09, 0.08, 0.09]);
  return g.build();
}
export function highJungleGeo() { // a vine-hung stone arch
  const g = new Geo();
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.add(BOX, i % 2 ? 0x7a8a6a : 0x8a9a7a, [s * 1.08, 0.5 + i * 1.0, 0], [0.4, 0.98, 0.5]);
  g.boxMM(0x7a8a6a, -1.3, 1.4, -0.25, 1.3, 2.0, 0.25);
  g.boxMM(0x3f8a3a, -1.3, 2.0, -0.27, 1.3, 2.15, 0.27);
  for (let i = 0; i < 7; i++) g.add(CYL, 0x3a8a2a, [-0.9 + i * 0.3, 1.25, 0.2], [0.04, 0.35 + (i % 3) * 0.08, 0.04]);
  g.add(BOX, 0x5a6a4a, [0, 1.7, 0.26], [0.5, 0.25, 0.02]); // carved idol face
  return g.build();
}
export function lowDesertGeo() { // a crate and barrel
  const g = new Geo();
  g.boxMM(0xb07a4a, -1.0, 0, -0.35, 0.1, 0.95, 0.35);
  g.boxMM(0x8a5a32, -1.02, 0.45, -0.37, 0.12, 0.52, 0.37);
  g.add(CYL, 0x9a6a3e, [0.55, 0.47, 0], [0.4, 0.94, 0.4]);
  g.add(CYL, 0x5a5a5a, [0.55, 0.2, 0], [0.42, 0.06, 0.42]);
  g.add(CYL, 0x5a5a5a, [0.55, 0.74, 0], [0.42, 0.06, 0.42]);
  return g.build();
}
export function highDesertGeo() { // a ranch gate with a sign
  const g = new Geo();
  for (const s of [-1, 1]) g.add(CYL, 0x8a5a32, [s * 1.05, 1.5, 0], [0.12, 3.0, 0.12]);
  g.boxMM(0xc88a52, -1.2, 2.55, -0.08, 1.2, 2.75, 0.08);
  g.boxMM(0xe8d2a0, -0.95, 1.4, -0.05, 0.95, 2.3, 0.05);
  g.boxMM(0x8a3a22, -0.7, 1.75, 0.05, 0.7, 1.95, 0.07);
  g.add(SPH_LO, 0xf2ead8, [0, 2.95, 0], [0.3, 0.2, 0.2]); // cow skull
  return g.build();
}
export function lowSpaceGeo() { // a cargo crate with hazard stripes
  const g = new Geo();
  g.boxMM(0xd8dce6, -1.0, 0, -0.35, 1.0, 0.9, 0.35);
  for (let i = 0; i < 5; i++) g.boxMM(i % 2 ? 0x222222 : 0xffc21a, -1.0 + i * 0.4, 0.68, 0.36, -0.6 + i * 0.4, 0.84, 0.38);
  g.add(BOX, 0x4ad8ff, [0, 0.4, 0.37], [0.5, 0.12, 0.02]);
  return g.build();
}
export function lowSpaceGlowGeo() {
  const g = new Geo();
  g.add(BOX, 0x6ae8ff, [0, 0.4, 0.38], [0.48, 0.1, 0.01]);
  return g.build();
}
export function highSpaceGeo() { // a laser gate: two posts and a beam
  const g = new Geo();
  for (const s of [-1, 1]) {
    g.add(CYL, 0xc8ccd6, [s * 1.08, 1.5, 0], [0.14, 3.0, 0.14]);
    g.add(BOX, 0x4a4a55, [s * 1.08, 1.9, 0], [0.34, 0.5, 0.34]);
  }
  g.boxMM(0x9aa0aa, -1.2, 2.7, -0.1, 1.2, 2.85, 0.1);
  return g.build();
}
export function highSpaceGlowGeo() {
  const g = new Geo();
  for (const y of [1.55, 1.9, 2.25]) g.add(CYL, 0xff3a5a, [0, y, 0], [0.05, 2.0, 0.05], [0, 0, Math.PI / 2]);
  return g.build();
}

// ---------------------------------------------------------------- coins
export function bananaCoinGeo() {
  const g = new Geo();
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    g.add(SPH_MID, 0xffd83a, [Math.sin(a) * 0.22, Math.cos(a) * 0.22 - 0.18, 0], [0.08, 0.1, 0.08]);
  }
  g.add(CYL, 0x6a4a2a, [-0.2, 0.02, 0], [0.03, 0.08, 0.03]);
  return g.build();
}
export function nuggetCoinGeo() {
  const g = new Geo();
  g.add(SPH_LO, 0xffc21a, [0, 0, 0], [0.22, 0.17, 0.18], [0.3, 0.6, 0.2]);
  g.add(SPH_LO, 0xffd86a, [0.1, 0.07, 0.05], [0.1, 0.08, 0.09], [0.6, 0.2, 0.4]);
  return g.build();
}
export function crystalCoinGeo() {
  const g = new Geo();
  const oct = new THREE.OctahedronGeometry(1, 0);
  g.add(oct, 0x7ae0ff, [0, 0, 0], [0.16, 0.28, 0.16]);
  g.add(oct, 0xd8a0ff, [0.13, -0.08, 0], [0.07, 0.13, 0.07], [0, 0, 0.5]);
  return g.build();
}

// ---------------------------------------------------------------- moving hazards
export function boulderGeo() { // rolls down the track at you (jungle)
  const g = new Geo();
  const ico = new THREE.IcosahedronGeometry(1, 1);
  g.add(ico, 0x8a8a7a, [0, 0, 0], [0.62, 0.6, 0.6]);
  g.add(SPH_LO, 0x4cbc52, [0.2, 0.42, 0.2], [0.3, 0.14, 0.3]);  // moss
  g.add(SPH_LO, 0x3f8a3a, [-0.3, -0.1, 0.42], [0.22, 0.2, 0.12]);
  return g.build();
}
export function tumbleweedGeo() { // bounces along (desert)
  const g = new Geo();
  for (let i = 0; i < 9; i++) g.add(TORUS, i % 2 ? 0xb08a52 : 0x9a7442, [0, 0, 0], [0.5, 0.5, 0.5], [i * 0.7, i * 1.3, i * 0.4]);
  return g.build();
}
export function meteorGeo() { // falls out of the sky and stays as a smoking rock (space)
  const g = new Geo();
  const ico = new THREE.IcosahedronGeometry(1, 1);
  g.add(ico, 0x5a4a44, [0, 0.45, 0], [0.7, 0.5, 0.6], [0.3, 0.5, 0]);
  g.add(SPH_LO, 0x3a302c, [0.45, 0.25, 0.2], [0.35, 0.28, 0.3]);
  return g.build();
}
export function meteorGlowGeo() {
  const g = new Geo();
  g.add(SPH_LO, 0xff7a2a, [0, 0.5, 0], [0.5, 0.36, 0.45]);
  return g.build();
}
export function warnRingGeo() {
  const g = new Geo();
  g.add(TORUS, 0xff3a3a, [0, 0.06, 0], [0.9, 0.9, 0.4], [Math.PI / 2, 0, 0]);
  g.add(CYL, 0xff5a3a, [0, 0.04, 0], [0.5, 0.02, 0.5]);
  return g.build();
}
