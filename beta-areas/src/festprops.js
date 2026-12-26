// Scenery for the two newest seasons, built in code like props.js (coloured per vertex):
// New Year's Eve (balloons, countdown clocks, party hats, fireworks) and the Powwow
// festival (a dance arbor, big drums, star quilts, ribbon poles and vendor tents).
// The powwow pieces are a general, festive celebration: no sacred items (no headdresses,
// eagle feathers or the like), just the colour, music and gathering everyone can share.
import * as THREE from 'three';
import { Geo, BOX, CYL, CONE, SPH_MID, SPH_LO, TORUS } from './props.js';

const GOLD = 0xffcf4a, SILVER = 0xdfe6ee, NAVY = 0x1b2450, PURPLE = 0x7a4ad8, MAGENTA = 0xff4ab0, SKY = 0x4ac8ff;

// ================================================================= New Year's
export const NY_BALLOONS = [GOLD, SILVER, PURPLE, MAGENTA, SKY];
export function balloonsGeo() {
  const g = new Geo(), cols = [GOLD, SILVER, PURPLE, GOLD, MAGENTA, SKY, SILVER];
  const spots = [[0, 2.5, 0], [0.42, 2.25, 0.15], [-0.4, 2.3, -0.1], [0.15, 2.9, -0.25], [-0.2, 2.85, 0.3], [0.5, 2.75, -0.3], [-0.5, 2.7, 0.25]];
  spots.forEach(([x, y, z], i) => {
    g.add(SPH_MID, cols[i], [x, y, z], [0.3, 0.36, 0.3]);
    g.add(CONE, cols[i], [x, y - 0.38, z], [0.06, 0.08, 0.06], [Math.PI, 0, 0]);
    // string down to the weight
    const len = Math.hypot(x, y - 0.45, z);
    g.add(CYL, 0xf2f2f2, [x / 2, (y - 0.45) / 2 + 0.2, z / 2], [0.008, len, 0.008], [Math.atan2(z, y - 0.45) * 0.9, 0, -Math.atan2(x, y - 0.45) * 0.9]);
  });
  g.add(BOX, GOLD, [0, 0.12, 0], [0.24, 0.24, 0.24]);
  return g.build();
}
export function partyHatGeo() {
  // a big striped party hat with a pom-pom, for the yards (tinted per instance)
  const g = new Geo();
  g.add(CONE, 0xffffff, [0, 0.55, 0], [0.38, 1.1, 0.38]);
  for (let i = 0; i < 3; i++) g.add(CYL, GOLD, [0, 0.2 + i * 0.3, 0], [0.33 - i * 0.1, 0.06, 0.33 - i * 0.1]);
  g.add(SPH_LO, GOLD, [0, 1.14, 0], [0.12, 0.12, 0.12]);
  return g.build();
}
export function countdownClockGeo() {
  // a tall street clock, both hands almost at twelve
  const g = new Geo();
  g.add(CYL, NAVY, [0, 1.4, 0], [0.09, 2.8, 0.09]);
  g.add(CYL, GOLD, [0, 0.08, 0], [0.32, 0.16, 0.32]);
  g.add(CYL, GOLD, [0, 3.05, 0], [0.62, 0.22, 0.62], [Math.PI / 2, 0, 0]);
  g.add(CYL, 0xfffbe8, [0, 3.05, 0.02], [0.52, 0.24, 0.52], [Math.PI / 2, 0, 0]);
  for (const f of [1, -1]) {
    g.add(BOX, 0x1a1a1a, [0, 3.2, f * 0.15], [0.05, 0.32, 0.02]);
    g.add(BOX, 0x1a1a1a, [0.03, 3.17, f * 0.15], [0.04, 0.24, 0.02], [0, 0, -0.25]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(BOX, i % 3 ? 0x5a5a5a : GOLD, [Math.sin(a) * 0.42, 3.05 + Math.cos(a) * 0.42, f * 0.15], [0.04, 0.08, 0.02], [0, 0, -a]); }
  }
  g.add(SPH_LO, GOLD, [0, 3.72, 0], [0.12, 0.16, 0.12]);
  return g.build();
}
export function launcherGeo() {
  // a little crate of firework tubes
  const g = new Geo();
  g.add(BOX, 0x8a2a2a, [0, 0.2, 0], [0.7, 0.4, 0.5]);
  const cols = [GOLD, SKY, MAGENTA, SILVER, PURPLE, GOLD];
  for (let i = 0; i < 6; i++) g.add(CYL, cols[i], [-0.22 + (i % 3) * 0.22, 0.55, -0.11 + Math.floor(i / 3) * 0.22], [0.08, 0.32, 0.08]);
  return g.build();
}
export function lowNewYearGeo() {
  // a low party table piled with gold and silver party hats
  const g = new Geo();
  g.add(BOX, NAVY, [0, 0.42, 0], [2.0, 0.1, 0.7]);
  for (const x of [-0.85, 0.85]) for (const z of [-0.25, 0.25]) g.add(CYL, GOLD, [x, 0.2, z], [0.04, 0.4, 0.04]);
  const cols = [GOLD, SILVER, MAGENTA, PURPLE, SKY];
  for (let i = 0; i < 5; i++) {
    const x = -0.76 + i * 0.38;
    g.add(CONE, cols[i], [x, 0.71, 0], [0.16, 0.5, 0.16]);
    g.add(SPH_LO, i % 2 ? GOLD : SILVER, [x, 0.98, 0], [0.06, 0.06, 0.06]);
  }
  return g.build();
}
export function highNewYearGeo() {
  // a midnight-blue banner of gold stars on two striped poles
  const g = new Geo();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) g.add(CYL, i % 2 ? GOLD : SILVER, [s * 1.05, 0.145 + i * 0.29, 0], [0.09, 0.29, 0.09]);
    g.add(SPH_MID, GOLD, [s * 1.05, 3.05, 0], [0.16, 0.16, 0.16]);
  }
  g.boxMM(NAVY, -1.0, 1.48, -0.06, 1.0, 2.62, 0.06);
  for (let i = 0; i < 5; i++) star(g, -0.8 + i * 0.4, 2.05 + (i % 2 ? 0.18 : -0.12), 0.08, 0.13, i % 2 ? SILVER : GOLD);
  g.boxMM(GOLD, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);
  g.boxMM(GOLD, -1.0, 2.62, -0.07, 1.0, 2.72, 0.07);
  return g.build();
}
function star(g, x, y, z, r, c) {
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.add(CONE, c, [x + Math.sin(a) * r * 0.55, y + Math.cos(a) * r * 0.55, z], [r * 0.32, r * 1.1, 0.03], [0, 0, -a]); }
  g.add(CYL, c, [x, y, z], [r * 0.45, 0.04, r * 0.45], [Math.PI / 2, 0, 0]);
}
export function starCoinGeo() {
  // a spinning gold star with a silver middle
  const g = new Geo();
  star(g, 0, 0, 0, 0.26, GOLD);
  g.add(CYL, SILVER, [0, 0, 0], [0.1, 0.07, 0.1], [Math.PI / 2, 0, 0]);
  return g.build();
}

// ================================================================= Powwow
const TURQ = 0x2ac4b8, RED = 0xd8342a, YEL = 0xffc21a, ORANGE = 0xff7a1a, BLACK = 0x1c1a1e, WHITE = 0xf6f2ea, BLUE = 0x2a5ad8;
export const PW_COLORS = [TURQ, RED, YEL, ORANGE, BLUE, MAGENTA];
export function arborGeo() {
  // a shade arbor: four posts, cross beams and a leafy roof, like around a dance arena
  const g = new Geo(), W = 3.0, D = 2.4, H = 2.5;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(CYL, 0x8a6a46, [x, H / 2, z], [0.09, H, 0.09]);
  for (const z of [-D / 2, D / 2]) g.add(BOX, 0x7a5a3a, [0, H, z], [W + 0.3, 0.12, 0.12]);
  for (const x of [-W / 2, 0, W / 2]) g.add(BOX, 0x7a5a3a, [x, H + 0.08, 0], [0.12, 0.1, D + 0.3]);
  const greens = [0x5a8a3a, 0x6a9a42, 0x4e7a32];
  for (let i = 0; i < 14; i++) g.add(SPH_LO, greens[i % 3], [-W / 2 + (i % 7) * (W / 6), H + 0.22, -D / 4 + Math.floor(i / 7) * (D / 2)], [0.42, 0.16, 0.5]);
  // ribbons hanging from the front beam
  for (let i = 0; i < 9; i++) g.add(BOX, PW_COLORS[i % PW_COLORS.length], [-W / 2 + 0.15 + i * (W - 0.3) / 8, H - 0.4, D / 2 + 0.07], [0.07, 0.7, 0.01]);
  return g.build();
}
export function drumGeo() {
  // a big powwow drum on a low stand, with drumsticks resting on top
  const g = new Geo();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; g.add(CYL, 0x6a4a2a, [Math.cos(a) * 0.55, 0.18, Math.sin(a) * 0.55], [0.04, 0.36, 0.04]); }
  g.add(CYL, 0x8a5a32, [0, 0.52, 0], [0.75, 0.36, 0.75]);
  g.add(CYL, 0xf2e2c2, [0, 0.71, 0], [0.74, 0.02, 0.74]);
  g.add(CYL, RED, [0, 0.42, 0], [0.76, 0.06, 0.76]);
  g.add(CYL, TURQ, [0, 0.6, 0], [0.76, 0.05, 0.76]);
  for (const a of [0.3, 1.9]) g.add(CYL, 0xd8c8a8, [Math.cos(a) * 0.25, 0.76, Math.sin(a) * 0.25], [0.02, 0.7, 0.02], [Math.PI / 2, a, 0]);
  return g.build();
}
export function starQuiltGeo() {
  // an eight-pointed star quilt hung on a frame (tinted per instance for the star colour)
  const g = new Geo();
  for (const x of [-0.95, 0.95]) g.add(CYL, 0x7a5a3a, [x, 1.0, 0], [0.04, 2.0, 0.04]);
  g.add(BOX, 0x7a5a3a, [0, 1.95, 0], [2.0, 0.06, 0.06]);
  g.boxMM(WHITE, -0.85, 0.35, -0.02, 0.85, 1.92, 0.02);
  const cols = [RED, YEL, TURQ, BLUE];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let j = 0; j < 3; j++) g.add(BOX, cols[(k + j) % 4], [Math.sin(a) * (0.16 + j * 0.17), 1.13 + Math.cos(a) * (0.16 + j * 0.17), 0.03], [0.14 - j * 0.02, 0.14 - j * 0.02, 0.01], [0, 0, -a + Math.PI / 4]);
  }
  g.add(BOX, YEL, [0, 1.13, 0.035], [0.12, 0.12, 0.01], [0, 0, Math.PI / 4]);
  return g.build();
}
export function ribbonPoleGeo() {
  const g = new Geo();
  g.add(CYL, WHITE, [0, 1.6, 0], [0.05, 3.2, 0.05]);
  g.add(SPH_LO, YEL, [0, 3.25, 0], [0.09, 0.09, 0.09]);
  for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(BOX, PW_COLORS[i], [Math.cos(a) * 0.22, 2.4, Math.sin(a) * 0.22], [0.05, 1.6, 0.01], [Math.sin(a) * 0.25, a, Math.cos(a) * 0.25]); }
  return g.build();
}
export function vendorTentGeo() {
  // a canopy stand with a striped top (tinted per instance)
  const g = new Geo();
  for (const x of [-1.1, 1.1]) for (const z of [-0.9, 0.9]) g.add(CYL, 0xcfcfcf, [x, 1.1, z], [0.04, 2.2, 0.04]);
  g.add(CONE, 0xffffff, [0, 2.55, 0], [1.75, 0.8, 1.75], [0, Math.PI / 4, 0]);
  g.add(BOX, 0x8a6a46, [0, 0.85, 0.75], [2.1, 0.08, 0.5]);
  for (let i = 0; i < 4; i++) g.add(SPH_LO, PW_COLORS[i], [-0.7 + i * 0.45, 0.97, 0.75], [0.1, 0.08, 0.1]);
  return g.build();
}
export function lowPowwowGeo() {
  // a row of three hand drums on a low bench
  const g = new Geo();
  g.add(BOX, 0x7a5a3a, [0, 0.3, 0], [2.0, 0.1, 0.6]);
  for (const x of [-0.85, 0.85]) g.add(BOX, 0x6a4a2a, [x, 0.13, 0], [0.12, 0.26, 0.5]);
  const rims = [RED, TURQ, YEL];
  for (let i = 0; i < 3; i++) {
    const x = -0.62 + i * 0.62;
    g.add(CYL, 0x8a5a32, [x, 0.56, 0], [0.28, 0.42, 0.28]);
    g.add(CYL, 0xf2e2c2, [x, 0.78, 0], [0.27, 0.02, 0.27]);
    g.add(CYL, rims[i], [x, 0.5, 0], [0.29, 0.06, 0.29]);
  }
  return g.build();
}
export function highPowwowGeo() {
  // a welcome gate: ribbon-wrapped poles and a star-quilt banner
  const g = new Geo();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) g.add(CYL, PW_COLORS[(i + (s > 0 ? 0 : 3)) % PW_COLORS.length], [s * 1.05, 0.145 + i * 0.29, 0], [0.09, 0.29, 0.09]);
    g.add(SPH_MID, YEL, [s * 1.05, 3.05, 0], [0.15, 0.15, 0.15]);
  }
  g.boxMM(WHITE, -1.0, 1.48, -0.06, 1.0, 2.62, 0.06);
  const cols = [RED, YEL, TURQ, BLUE];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let j = 0; j < 2; j++) g.add(BOX, cols[(k + j) % 4], [Math.sin(a) * (0.13 + j * 0.15), 2.05 + Math.cos(a) * (0.13 + j * 0.15), 0.07], [0.12, 0.12, 0.01], [0, 0, -a + Math.PI / 4]);
  }
  for (let i = 0; i < 12; i++) g.add(BOX, PW_COLORS[i % PW_COLORS.length], [-0.92 + i * 0.167, 1.48 - 0.05, 0.075], [0.08, 0.1, 0.01]);
  g.boxMM(TURQ, -1.0, 1.35, -0.07, 1.0, 1.48, 0.07);
  g.boxMM(TURQ, -1.0, 2.62, -0.07, 1.0, 2.72, 0.07);
  return g.build();
}
export function medallionCoinGeo() {
  // a beadwork medallion: rings of colour around a bright centre
  const g = new Geo();
  const rings = [[0.25, RED], [0.2, YEL], [0.15, TURQ], [0.09, WHITE]];
  rings.forEach(([r, c], i) => g.add(CYL, c, [0, 0, i * 0.012], [r, 0.05, r], [Math.PI / 2, 0, 0]));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.add(SPH_LO, BLACK, [Math.cos(a) * 0.225, Math.sin(a) * 0.225, 0.03], [0.022, 0.022, 0.022]); }
  return g.build();
}
export function bannerGeo(L) {
  // colourful triangle flags strung along the fence
  const g = new Geo();
  for (let z = -L / 2 + 0.5; z < L / 2; z += 0.6) {
    const c = PW_COLORS[Math.floor((z + L) / 0.6) % PW_COLORS.length];
    g.add(CONE, c, [0, 1.12, z], [0.03, 0.34, 0.22], [Math.PI, 0, 0]);
  }
  g.add(BOX, 0xf2f2f2, [0, 1.3, 0], [0.02, 0.02, L]);
  return g.build();
}
void TORUS; void THREE;
