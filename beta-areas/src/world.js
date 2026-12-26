import * as THREE from 'three';
import * as P from './props.js';
import * as A from './areaprops.js';
import * as F from './festprops.js';

import { holidayAt, holidayWeights, snowAt, HOLIDAYS } from './holidays.js';

// Kept for older code and tests: how Christmassy a distance is (0..1).
export const seasonAt = snowAt;
export const seasonName = (distance) => holidayAt(distance).name;

// Deterministic per-slot random so a tile looks the same every time it is laid out.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const C = (h) => new THREE.Color(h);
const LOOK = {
  halloween: {
    skyTop: C(0x1a0f2e), skyBottom: C(0x5a3a6e), fog: C(0x4a3560), fogNear: 18, fogFar: 105,
    hemiSky: C(0xd8c4ff), hemiGround: C(0x4b3a3a), hemiI: 1.55, moonLight: C(0xffc58a), moonI: 1.6,
    lawn: C(0x5b4632), path: C(0x6f6672), bed: C(0x4d3a33), gravel: C(0x8b7a6e), ramp: C(0x7a7f88),
    moon: C(0xffd9a0), hills: C(0x24183a), moonSize: 64, moonY: 70, stars: 0.35, glow: 1, sun: 0,
  },
  dead: {
    skyTop: C(0x2a0f3e), skyBottom: C(0xc2457a), fog: C(0x7a3a74), fogNear: 22, fogFar: 115,
    hemiSky: C(0xffc8e6), hemiGround: C(0x5a3a4a), hemiI: 1.65, moonLight: C(0xffb07a), moonI: 1.6,
    lawn: C(0x6a4a3a), path: C(0x8a6a72), bed: C(0x5a4038), gravel: C(0x9a7a72), ramp: C(0x9a6a8a),
    moon: C(0xffe2b8), hills: C(0x3a1846), moonSize: 58, moonY: 62, stars: 0.6, glow: 1.1, sun: 0,
  },
  thanksgiving: {
    skyTop: C(0x4a5aa0), skyBottom: C(0xffa65a), fog: C(0xd98a5a), fogNear: 30, fogFar: 135,
    hemiSky: C(0xffe6c2), hemiGround: C(0x7a5a3a), hemiI: 1.8, moonLight: C(0xffc27a), moonI: 1.9,
    lawn: C(0x9a7a3a), path: C(0xb09a82), bed: C(0x6a5040), gravel: C(0xb09a82), ramp: C(0xb08a62),
    moon: C(0xffb45a), hills: C(0x7a4a3a), moonSize: 90, moonY: 22, stars: 0, glow: 0.7, sun: 1,
  },
  christmas: {
    skyTop: C(0x0d1f45), skyBottom: C(0x4d78a8), fog: C(0x5f86b2), fogNear: 30, fogFar: 135,
    hemiSky: C(0xe6f2ff), hemiGround: C(0x8aa0bb), hemiI: 1.7, moonLight: C(0xdfeeff), moonI: 1.7,
    lawn: C(0xeaf3fb), path: C(0xc9d6e2), bed: C(0x7c8898), gravel: C(0xe8f0f8), ramp: C(0xd2dce6),
    moon: C(0xf2f6ff), hills: C(0x2a4470), moonSize: 42, moonY: 52, stars: 0.9, glow: 1, sun: 0,
  },
  easter: {
    skyTop: C(0x4a9ae8), skyBottom: C(0xcfeaff), fog: C(0xbfe0f5), fogNear: 40, fogFar: 150,
    hemiSky: C(0xffffff), hemiGround: C(0x8ac07a), hemiI: 2.1, moonLight: C(0xfff6dc), moonI: 2.1,
    lawn: C(0x8fd06a), path: C(0xe6ddd0), bed: C(0x9a8a7a), gravel: C(0xd8d0c2), ramp: C(0xe8dcef),
    moon: C(0xfff6c8), hills: C(0x6aa86a), moonSize: 46, moonY: 80, stars: 0, glow: 0.45, sun: 1,
  },
  powwow: { // a bright, golden late-autumn afternoon at the festival grounds
    skyTop: C(0x3a8ad8), skyBottom: C(0xffd9a0), fog: C(0xe8c49a), fogNear: 36, fogFar: 150,
    hemiSky: C(0xfff2dc), hemiGround: C(0x9a7a4a), hemiI: 2.0, moonLight: C(0xffe0b0), moonI: 2.0,
    lawn: C(0xb8a85a), path: C(0xc8ac86), bed: C(0x8a6a4a), gravel: C(0xc0a888), ramp: C(0xc8a070),
    moon: C(0xffe6a8), hills: C(0x9a6a4a), moonSize: 70, moonY: 40, stars: 0, glow: 0.55, sun: 1,
  },
  newyear: { // a clear, frosty midnight full of fireworks
    skyTop: C(0x070a24), skyBottom: C(0x3a2a78), fog: C(0x2e2a5e), fogNear: 30, fogFar: 135,
    hemiSky: C(0xe0dcff), hemiGround: C(0x6a6aa0), hemiI: 1.65, moonLight: C(0xe8e4ff), moonI: 1.6,
    lawn: C(0xd8e2f2), path: C(0xb8c2d6), bed: C(0x6a7088), gravel: C(0xd6dcec), ramp: C(0xc0c8dc),
    moon: C(0xf6f2ff), hills: C(0x24225a), moonSize: 34, moonY: 58, stars: 1, glow: 1.25, sun: 0,
  },
  // ---- adventure areas
  jungle: {
    skyTop: C(0x2f8a7a), skyBottom: C(0xd2f0a8), fog: C(0x7ab08a), fogNear: 24, fogFar: 118,
    hemiSky: C(0xf0ffe0), hemiGround: C(0x3a6a32), hemiI: 1.9, moonLight: C(0xfff0c8), moonI: 1.9,
    lawn: C(0x3f8f3a), path: C(0x8a6a48), bed: C(0x5a4232), gravel: C(0x7a6a4e), ramp: C(0x8a7a58),
    moon: C(0xfff2b0), hills: C(0x24602e), moonSize: 50, moonY: 75, stars: 0, glow: 0.55, sun: 1,
  },
  desert: {
    skyTop: C(0x3a86d6), skyBottom: C(0xffdca8), fog: C(0xf0cc98), fogNear: 40, fogFar: 165,
    hemiSky: C(0xfff6e0), hemiGround: C(0xb08050), hemiI: 2.0, moonLight: C(0xfff0d0), moonI: 2.2,
    lawn: C(0xe2bc7c), path: C(0xc89c6a), bed: C(0xa27a52), gravel: C(0xd8b888), ramp: C(0xc8966a),
    moon: C(0xffe8a0), hills: C(0xc4784a), moonSize: 72, moonY: 62, stars: 0, glow: 0.4, sun: 1,
  },
  space: {
    skyTop: C(0x020308), skyBottom: C(0x141a34), fog: C(0x0e1226), fogNear: 45, fogFar: 170,
    hemiSky: C(0xd8e4ff), hemiGround: C(0x40404a), hemiI: 1.6, moonLight: C(0xf4f8ff), moonI: 2.0,
    lawn: C(0x8e8e96), path: C(0x6c6c76), bed: C(0x55555e), gravel: C(0x9a9aa4), ramp: C(0x7a8090),
    moon: C(0xfffaf0), hills: C(0x3a3a44), moonSize: 16, moonY: 90, stars: 1, glow: 1.1, sun: 0, earth: 1,
  },
};
for (const k in LOOK) LOOK[k].earth ??= 0;
const AREA_IDS = new Set(HOLIDAYS.filter((h) => h.area).map((h) => h.id));
// House, roof, door and window colours, and eave light colours, per holiday.
const PAL = {
  dead: { house: [0xe2457a, 0x2ab0b8, 0xf2a33a, 0x8a4fd1, 0xf5d24a, 0x3aa86a], roof: [0xb5553a, 0x9a4630, 0xc2643a],
    door: [0x1d7a8a, 0x6a2c86, 0x9a3a2a], win: [0xffc46a, 0xffb04a, 0xffd88a], bulb: [0xff3fa4, 0xffc21a, 0x1dc6d6, 0x8a3fd1, 0xff6a1a] },
  thanksgiving: { house: [0xc98a4a, 0x8a5a3a, 0xd9c29a, 0xa84a2a, 0x6a7a4a, 0xe0b880], roof: [0x4a2e22, 0x5a3a2a, 0x3a3028],
    door: [0x7a2a1a, 0x3a4a2a, 0x5a3a22], win: [0xffc46a, 0xffd88a], bulb: [0xffa53a, 0xffd25a, 0xff7a2a] },
  powwow: { house: [0xd8b48a, 0xe8d2b0, 0xb88a5a, 0xf0e2c8, 0xc89a6a, 0xa8b8a0], roof: [0x7a4a2a, 0x5a4a3a, 0x8a5a3a, 0x3a5a5a],
    door: [0x2ac4b8, 0xd8342a, 0x2a5ad8, 0xffc21a], win: [0xfff2d0, 0xffe6b0], bulb: [0x2ac4b8, 0xd8342a, 0xffc21a, 0xff7a1a, 0x2a5ad8] },
  newyear: { house: [0x2a3a6a, 0x3a2a5a, 0xe6e2f0, 0x4a4a5e, 0x1e2e4a, 0xd6d0e6], roof: [0x1a1a2e, 0x2a2440, 0x3a3a52],
    door: [0xffcf4a, 0xc0c8d8, 0x7a4ad8, 0xff4ab0], win: [0xffe6a8, 0xfff2d0, 0xe6dcff], bulb: [0xffcf4a, 0xdfe6ee, 0x7a4ad8, 0xff4ab0, 0x4ac8ff] },
  easter: { house: [0xffd6e6, 0xd6efff, 0xfff4c2, 0xdcf5d0, 0xe8dcff, 0xffe6d0], roof: [0x9a7ab8, 0x6aa0c8, 0xd88aa8, 0x7ab88a],
    door: [0xff8ab8, 0x6ab0e8, 0xffd25a, 0x8ad07a], win: [0xfff8e0, 0xeaf6ff], bulb: [0xff9ec7, 0x9fd8ff, 0xfff08a, 0xb8f59a] },
};

const HOUSE_H = [0x3b3046, 0x4a3a3a, 0x2f3a44, 0x463b52, 0x3d3530, 0x553e4f];
const ROOF_H = [0x1d1620, 0x2a1f2b, 0x231d26, 0x302530];
const HOUSE_X = [0xb8473f, 0xe6dccb, 0x4f7da6, 0x6d9a6a, 0xd9b27c, 0x9c5c78, 0xf1e7d6];
const ROOF_X = [0x5a2a2a, 0x3a4a5a, 0x4a3a30, 0x2f4a3a];
const DOOR_H = [0x2a1a1a, 0x3a1f3f, 0x1f2a24];
const DOOR_X = [0xc8323c, 0x1f7a4d, 0x2b5fa8, 0x8a3a2a];
const WIN_H = [0xffa640, 0xff8d2a, 0xb8ff7a, 0x1a1626, 0xffa640];
const WIN_X = [0xffd98a, 0xffe7a8, 0xffcf7a];
const BULB_H = [0xff8a1a, 0xb04aff, 0xff8a1a, 0x7aff5a];
const BULB_X = [0xff3b3b, 0xffd24a, 0x3bc8ff, 0x5aff6a, 0xff6ad2];
const GIFT = [0xc8323c, 0x1f7a4d, 0x2b5fa8, 0xd9a93a, 0x8a3fd1, 0xf1f1f1];

// Instanced batch shared by all tiles. Each tile keeps its own list of
// instances; the GPU buffer is re-packed when a tile changes so only real
// instances are drawn (no hidden zero-scale placeholders).
class Batch {
  constructor(scene, geo, mat, perTile, tiles, { color = false, name = '' } = {}) {
    this.perTile = perTile;
    this.tiles = tiles;
    this.mesh = new THREE.InstancedMesh(geo, mat, perTile * tiles);
    this.mesh.name = name;
    this.mesh.frustumCulled = false; // instances span the whole visible track
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mats = Array.from({ length: tiles }, () => new Float32Array(perTile * 16));
    this.cols = color ? Array.from({ length: tiles }, () => new Float32Array(perTile * 3)) : null;
    if (color) { this.mesh.setColorAt(0, new THREE.Color()); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    this.n = new Array(tiles).fill(0);
    scene.add(this.mesh);
  }
  begin(tile) { this.n[tile] = 0; }
  put(tile, matrix, color) {
    const k = this.n[tile];
    if (k >= this.perTile) return false;
    matrix.toArray(this.mats[tile], k * 16);
    if (this.cols && color !== undefined) color.toArray(this.cols[tile], k * 3);
    this.n[tile] = k + 1;
    return true;
  }
  end() {
    const im = this.mesh.instanceMatrix.array, ic = this.mesh.instanceColor?.array;
    let total = 0;
    for (let t = 0; t < this.tiles; t++) {
      const n = this.n[t];
      if (!n) continue;
      im.set(this.mats[t].subarray(0, n * 16), total * 16);
      if (ic) ic.set(this.cols[t].subarray(0, n * 3), total * 3);
      total += n;
    }
    this.mesh.count = total;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (ic) this.mesh.instanceColor.needsUpdate = true;
  }
}

// Additive glow sprites (lanterns, bulbs, windows): one draw call, world-space.
class Glows {
  constructor(scene, perTile, tiles) {
    this.perTile = perTile;
    const n = perTile * tiles;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.seed = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uGlow: { value: 1 } },
      vertexShader: `
        attribute float aSize; attribute float aSeed; attribute vec3 color;
        uniform float uTime; uniform float uScale; uniform float uGlow;
        varying vec3 vColor; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_Position = projectionMatrix * mv;
          float flick = 0.82 + 0.18*sin(uTime*(2.0+fract(aSeed*7.0)*5.0) + aSeed*40.0);
          gl_PointSize = aSize * uScale / -mv.z;
          vColor = color * flick * uGlow;
          vA = 1.0 - smoothstep(70.0, 125.0, -mv.z);
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.2) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor * a, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    scene.add(this.points);
    this.cursor = [];
  }
  begin(t) { this.cursor[t] = 0; }
  put(t, x, y, z, color, size) {
    const k = this.cursor[t];
    if (k >= this.perTile) return;
    const i = t * this.perTile + k;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    _col.set(color);
    this.col[i * 3] = _col.r; this.col[i * 3 + 1] = _col.g; this.col[i * 3 + 2] = _col.b;
    this.size[i] = size; this.seed[i] = Math.random();
    this.cursor[t] = k + 1;
  }
  end(t) {
    for (let k = this.cursor[t]; k < this.perTile; k++) this.size[t * this.perTile + k] = 0;
    for (const a of ['position', 'color', 'aSize', 'aSeed']) this.geo.attributes[a].needsUpdate = true;
  }
}
const _col = new THREE.Color();

// Falling weather (snow, leaves) and bats: GPU-animated points, zero CPU per frame.
function spriteTexture(draw, w = 64, h = 64) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const snowTex = () => spriteTexture((g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const leafTex = () => spriteTexture((g, w) => {
  // an almond-shaped autumn leaf with a stem and a centre vein
  g.translate(w / 2, w / 2);
  g.rotate(-0.6);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(-0.42 * w, 0);
  g.quadraticCurveTo(-0.05 * w, -0.36 * w, 0.38 * w, 0);
  g.quadraticCurveTo(-0.05 * w, 0.36 * w, -0.42 * w, 0);
  g.fill();
  g.strokeStyle = 'rgba(70,35,15,.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-0.48 * w, 0); g.lineTo(0.34 * w, 0); g.stroke();
  for (const x of [-0.2, 0, 0.18]) { g.beginPath(); g.moveTo(x * w, 0); g.lineTo((x + 0.1) * w, -0.12 * w); g.moveTo(x * w, 0); g.lineTo((x + 0.1) * w, 0.12 * w); g.stroke(); }
});
const batTex = () => spriteTexture((g, w, h) => {
  // two frames side by side: wings up, wings down
  for (let f = 0; f < 2; f++) {
    g.save(); g.translate(f * h + h / 2, h / 2); g.fillStyle = '#fff';
    const up = f === 0 ? -1 : 0.6;
    g.beginPath(); g.ellipse(0, 0, 5, 7, 0, 0, Math.PI * 2); g.fill();
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(0, -2); g.quadraticCurveTo(s * 14, up * 14 - 4, s * 28, up * 10);
      g.lineTo(s * 20, up * 6 + 4); g.lineTo(s * 13, up * 4 + 6); g.lineTo(s * 6, 5); g.closePath(); g.fill();
    }
    g.restore();
  }
}, 128, 64);

// Fireworks bursting high over the street (New Year's): a few shells at a time, each a
// ball of sparks that spreads, droops and fades. All in one points draw.
class Fireworks {
  constructor(scene, map, shells = 6, sparks = 56) {
    this.S = shells; this.N = sparks;
    const n = shells * sparks;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.PointsMaterial({ size: 1.6, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.visible = false;
    scene.add(this.points);
    this.dirs = Array.from({ length: n }, () => { const v = new THREE.Vector3().randomDirection(); return v.multiplyScalar(0.75 + Math.random() * 0.25); });
    this.shells = Array.from({ length: shells }, (_, i) => ({ t: -i * 0.55, life: 2.2, c: new THREE.Color(), at: new THREE.Vector3(), size: 10 }));
    this._c = new THREE.Color();
  }
  update(dt, camera, amount) {
    this.points.visible = amount > 0.05;
    if (!this.points.visible) return;
    const cols = [0xffcf4a, 0xff4ab0, 0x4ac8ff, 0x8aff6a, 0xdfe6ee, 0xb07aff, 0xff7a3a];
    for (let s = 0; s < this.S; s++) {
      const sh = this.shells[s];
      sh.t += dt;
      if (sh.t > sh.life) { // a new shell somewhere up ahead
        sh.t = -Math.random() * 0.8; sh.life = 1.8 + Math.random() * 0.8; sh.size = 8 + Math.random() * 7;
        sh.c.set(cols[Math.floor(Math.random() * cols.length)]);
        sh.at.set(camera.position.x + (Math.random() - 0.5) * 70, 26 + Math.random() * 18, camera.position.z - 60 - Math.random() * 70);
      }
      const k = Math.max(0, sh.t) / sh.life, spread = (1 - Math.pow(1 - Math.min(1, k * 1.6), 3)) * sh.size;
      const fade = sh.t < 0 ? 0 : (1 - k) * (1 - k) * amount;
      for (let i = 0; i < this.N; i++) {
        const j = s * this.N + i, d = this.dirs[j];
        this.pos[j * 3] = sh.at.x + d.x * spread; this.pos[j * 3 + 1] = sh.at.y + d.y * spread - k * k * 6; this.pos[j * 3 + 2] = sh.at.z + d.z * spread;
        this._c.copy(sh.c).multiplyScalar(fade * (i % 5 === 0 ? 1.4 : 1));
        this.col[j * 3] = this._c.r; this.col[j * 3 + 1] = this._c.g; this.col[j * 3 + 2] = this._c.b;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

class Weather {
  constructor(scene, { count, map, colors, box, fall, sway, size, frames = 1, spin = 0, yMin = 0, flap = 0 }) {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos.set([Math.random(), Math.random(), Math.random()], i * 3);
      seed.set([fall * (0.6 + Math.random() * 0.8), Math.random() * 6.283, sway * (0.5 + Math.random()), Math.random() * 6.283], i * 4);
      _col.set(colors[i % colors.length]);
      col.set([_col.r, _col.g, _col.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
        uSize: { value: size }, uScale: { value: 400 }, uOpacity: { value: 0 }, uMap: { value: map },
        uFrames: { value: frames }, uSpin: { value: spin }, uYMin: { value: yMin }, uFlap: { value: flap },
      },
      vertexShader: `
        attribute vec4 aSeed; attribute vec3 color;
        uniform float uTime, uSize, uScale, uSpin, uYMin, uFlap; uniform vec3 uOrigin, uBox;
        varying vec3 vColor; varying float vRot, vFade, vFrame;
        void main(){
          float t = uTime;
          vec3 w;
          w.y = uYMin + mod(position.y*uBox.y - t*aSeed.x, uBox.y);
          w.x = uOrigin.x + (position.x-0.5)*uBox.x + sin(t*aSeed.z + aSeed.y)*0.7 + uFlap*sin(t*0.3+aSeed.y)*6.0;
          float base = uOrigin.z - 0.85*uBox.z;
          w.z = base + mod(position.z*uBox.z - base, uBox.z);
          vec4 mv = modelViewMatrix * vec4(w,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * uScale / -mv.z;
          vColor = color;
          vRot = aSeed.w + t*uSpin*(0.5+fract(aSeed.y));
          vFade = (1.0 - smoothstep(45.0, 80.0, -mv.z)) * smoothstep(0.6, 2.5, -mv.z);
          vFrame = step(0.5, fract(t*(6.0+aSeed.z) + aSeed.y));
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uOpacity, uFrames;
        varying vec3 vColor; varying float vRot, vFade, vFrame;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float s = sin(vRot), k = cos(vRot);
          c = mat2(k,-s,s,k) * c + 0.5;
          if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) discard;
          if (uFrames > 1.5) c.x = (c.x + vFrame) * 0.5;
          vec4 tx = texture2D(uMap, c);
          float a = tx.a * uOpacity * vFade;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vColor * tx.rgb, a);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.points.visible = false;
    scene.add(this.points);
  }
  update(t, origin, opacity, scale) {
    this.points.visible = opacity > 0.01;
    const u = this.mat.uniforms;
    u.uTime.value = t; u.uOrigin.value.copy(origin); u.uOpacity.value = opacity; u.uScale.value = scale;
  }
}

// =====================================================================
// World
// =====================================================================
export class World {
  constructor(scene, { tileLen, numTiles, laneW, gravelTex }) {
    this.scene = scene;
    this.tileLen = tileLen;
    this.numTiles = numTiles;
    this.laneW = laneW;
    this.tileZ = new Array(numTiles).fill(0);
    this.mix = -1;
    const T = numTiles, L = tileLen;

    // lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.6);
    this.moonLight = new THREE.DirectionalLight(0xffffff, 1.6);
    this.moonLight.position.set(-6, 14, 8);
    scene.add(this.hemi, this.moonLight, this.moonLight.target);

    // sky dome (follows camera)
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() } },
      vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 uTop,uBottom; varying float vY; void main(){ gl_FragColor=vec4(mix(uBottom,uTop,smoothstep(-0.02,0.55,vY)),1.0); \n#include <colorspace_fragment>\n}',
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 10), this.skyMat);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    scene.add(this.sky);
    // moon
    const moonTex = spriteTexture((g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.34, 'rgba(255,255,255,1)');
      r.addColorStop(0.37, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
      g.fillStyle = 'rgba(160,150,170,.35)';
      for (const [x, y, rr] of [[0.42, 0.44, 0.06], [0.56, 0.55, 0.045], [0.47, 0.6, 0.03], [0.58, 0.42, 0.025]]) { g.beginPath(); g.arc(x * w, y * w, rr * w, 0, 7); g.fill(); }
    }, 128, 128);
    this.moonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false });
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.moonMat);
    this.moon.scale.setScalar(60);
    this.moon.renderOrder = -1;
    this.moon.frustumCulled = false;
    scene.add(this.moon);
    // daytime sun for Thanksgiving's sunset and Easter's spring day
    const sunTex = spriteTexture((g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,1)');
      r.addColorStop(0.36, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    }, 128, 128);
    this.sunMat = new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, opacity: 0 });
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.sunMat);
    this.sun.renderOrder = -1;
    this.sun.frustumCulled = false;
    scene.add(this.sun);
    // stars
    const sp = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 0.9;
      sp.set([Math.cos(a) * Math.cos(e) * 280, Math.sin(e) * 280, Math.sin(a) * Math.cos(e) * 280], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -1;
    scene.add(this.stars);

    // shared materials whose colours follow the season
    this.lawnMat = new THREE.MeshLambertMaterial({ map: groundTexture(), color: 0xffffff });
    this.pathMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.bedMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.gravelMat = new THREE.MeshLambertMaterial({ map: gravelTex, color: 0xffffff });
    this.railMat = new THREE.MeshLambertMaterial({ color: 0xb9bec6 });
    this.sleeperMat = new THREE.MeshLambertMaterial({ color: 0x4a3428 });
    this.rampMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.hillMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tintMat = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    const tint = tintMat(), glow = new THREE.MeshBasicMaterial({ vertexColors: true });

    // ground strips: one instance per tile
    const lane3 = laneW * 3;
    this.edgeX = lane3 / 2 + 0.9; // fence line
    const groundGeo = new THREE.PlaneGeometry(90, L).rotateX(-Math.PI / 2);
    const bedGeo = new THREE.BoxGeometry(lane3 + 0.6, 0.04, L).translate(0, 0.02, 0);
    const pathGeo = new THREE.BoxGeometry(2.4, 0.06, L);
    const railGeo = new THREE.BoxGeometry(0.1, 0.14, L).translate(0, 0.1, 0);
    const sleeperGeo = new THREE.BoxGeometry(1.9, 0.1, 0.35).translate(0, 0.05, 0);
    this.b = {
      ground: new Batch(scene, groundGeo, this.lawnMat, 1, T, { name: 'ground' }),
      bed: new Batch(scene, bedGeo, this.gravelMat, 1, T, { name: 'bed' }),
      path: new Batch(scene, pathGeo, this.pathMat, 2, T, { name: 'path' }),
      rail: new Batch(scene, railGeo, this.railMat, 6, T, { name: 'rails' }),
      sleeper: new Batch(scene, sleeperGeo, this.sleeperMat, 60, T, { name: 'sleepers' }),
      fence: new Batch(scene, P.fenceGeo(L), tint, 2, T, { name: 'fence' }),
      fenceSnow: new Batch(scene, P.fenceSnowGeo(L), tint, 2, T),
      garland: new Batch(scene, P.garlandGeo(L), tint, 2, T),
      house: new Batch(scene, P.houseBodyGeo(), tint, 4, T, { color: true, name: 'houses' }),
      roof: new Batch(scene, P.roofGeo(), tint, 4, T, { color: true }),
      roofSnow: new Batch(scene, P.roofSnowGeo(), tint, 4, T),
      porch: new Batch(scene, P.porchGeo(), tint, 4, T),
      door: new Batch(scene, P.doorGeo(), tint, 4, T, { color: true }),
      window: new Batch(scene, P.windowGeo(), glow, 28, T, { color: true }),
      turret: new Batch(scene, P.turretGeo(), tint, 2, T, { color: true }),
      turretRoof: new Batch(scene, P.turretRoofGeo(), tint, 2, T, { color: true }),
      wreath: new Batch(scene, P.wreathGeo(), tint, 4, T),
      bulb: new Batch(scene, P.bulbGeo(), glow, 130, T, { color: true }),
      pumpkin: new Batch(scene, P.pumpkinGeo(), tint, 14, T),
      face: new Batch(scene, P.pumpkinFaceGeo(), glow, 14, T),
      spooky: new Batch(scene, P.spookyTreeGeo(), tint, 4, T),
      grave: new Batch(scene, P.graveGeo(), tint, 8, T),
      xtree: new Batch(scene, P.xmasTreeGeo(), tint, 4, T),
      star: new Batch(scene, P.starGeo(), glow, 4, T),
      snowman: new Batch(scene, P.snowmanGeo(), tint, 3, T),
      gift: new Batch(scene, P.giftBoxGeo(), tint, 10, T, { color: true }),
      ribbon: new Batch(scene, P.ribbonGeo(), tint, 10, T),
      cane: new Batch(scene, P.caneGeo(1), tint, 8, T),
      lamp: new Batch(scene, P.lampGeo(), tint, 4, T),
      hill: new Batch(scene, P.hillGeo(), this.hillMat, 4, T),
      // Day of the Dead
      papel: new Batch(scene, P.papelGeo(L), tint, 2, T, { name: 'papel' }),
      marigold: new Batch(scene, P.marigoldPotGeo(), tint, 10, T),
      skull: new Batch(scene, P.sugarSkullGeo(), tint, 4, T),
      candle: new Batch(scene, P.candleGeo(), tint, 16, T),
      ofrenda: new Batch(scene, P.ofrendaGeo(), tint, 3, T),
      // Thanksgiving
      hay: new Batch(scene, P.hayBaleGeo(), tint, 8, T),
      corn: new Batch(scene, P.cornStalksGeo(), tint, 8, T),
      scarecrow: new Batch(scene, P.scarecrowGeo(), tint, 3, T),
      atree: new Batch(scene, P.autumnTreeGeo(), tint, 4, T),
      // Easter
      egg: new Batch(scene, P.eggGeo(), tint, 16, T, { color: true }),
      tulips: new Batch(scene, P.tulipsGeo(), tint, 8, T),
      blossom: new Batch(scene, P.blossomTreeGeo(), tint, 4, T),
      bunny: new Batch(scene, P.bunnyGeo(), tint, 3, T),
      // Powwow
      arbor: new Batch(scene, F.arborGeo(), tint, 2, T),
      drum: new Batch(scene, F.drumGeo(), tint, 4, T),
      quilt: new Batch(scene, F.starQuiltGeo(), tint, 4, T),
      ribbon2: new Batch(scene, F.ribbonPoleGeo(), tint, 8, T),
      tent: new Batch(scene, F.vendorTentGeo(), tint, 3, T, { color: true }),
      banner: new Batch(scene, F.bannerGeo(L), tint, 2, T),
      // New Year's
      balloons: new Batch(scene, F.balloonsGeo(), tint, 6, T),
      hat: new Batch(scene, F.partyHatGeo(), tint, 10, T, { color: true }),
      clock: new Batch(scene, F.countdownClockGeo(), tint, 3, T),
      launcher: new Batch(scene, F.launcherGeo(), tint, 6, T),
      // Jungle
      jtree: new Batch(scene, A.jungleTreeGeo(), tint, 6, T),
      palm: new Batch(scene, A.palmGeo(), tint, 6, T),
      fern: new Batch(scene, A.fernGeo(), tint, 14, T),
      ruin: new Batch(scene, A.ruinGeo(), tint, 3, T),
      // Desert
      cactus: new Batch(scene, A.cactusGeo(), tint, 10, T),
      rock: new Batch(scene, A.rockGeo(), tint, 10, T),
      store: new Batch(scene, A.storefrontGeo(), tint, 4, T, { color: true }),
      mesa: new Batch(scene, A.mesaGeo(), tint, 3, T),
      // Space
      dome: new Batch(scene, A.domeGeo(), tint, 4, T),
      antenna: new Batch(scene, A.antennaGeo(), tint, 4, T),
      crater: new Batch(scene, A.craterGeo(), tint, 6, T),
      mrock: new Batch(scene, A.moonRockGeo(), tint, 10, T),
      beacon: new Batch(scene, A.beaconGeo(), tint, 10, T),
    };
    this.glows = new Glows(scene, 180, T);

    this.snow = new Weather(scene, { count: 650, map: snowTex(), colors: [0xffffff, 0xf2f8ff], box: [30, 13, 70], fall: 1.6, sway: 0.9, size: 0.16 });
    this.leaves = new Weather(scene, { count: 110, map: leafTex(), colors: [0xe8731c, 0xc9461f, 0xf2a22a, 0x9a3b1c, 0xd8b03a], box: [26, 8, 60], fall: 0.9, sway: 1.6, size: 0.32, spin: 2.2 });
    this.bats = new Weather(scene, { count: 14, map: batTex(), colors: [0x120d18], box: [40, 7, 90], fall: 0, sway: 0.4, size: 0.9, frames: 2, yMin: 6, flap: 1 });
    this.petals = new Weather(scene, { count: 120, map: leafTex(), colors: [0xff9a0a, 0xffb81c, 0xff7a00, 0xff3fa4], box: [26, 8, 60], fall: 0.7, sway: 1.4, size: 0.22, spin: 2.6 });
    this.blossoms = new Weather(scene, { count: 160, map: leafTex(), colors: [0xffb7d5, 0xffd4e6, 0xffffff], box: [26, 8, 60], fall: 0.6, sway: 1.8, size: 0.2, spin: 3 });
    this.jleaves = new Weather(scene, { count: 120, map: leafTex(), colors: [0x3fa646, 0x2f8a3a, 0x7ad05a, 0xc8e86a], box: [26, 8, 60], fall: 0.5, sway: 1.8, size: 0.3, spin: 2 });
    this.dust = new Weather(scene, { count: 220, map: snowTex(), colors: [0xf0d0a0, 0xe0b880, 0xffe6c0], box: [30, 4, 70], fall: 0.15, sway: 3.2, size: 0.09 });
    this.confetti = new Weather(scene, { count: 170, map: leafTex(), colors: [0xffcf4a, 0xdfe6ee, 0xff4ab0, 0x4ac8ff, 0x7a4ad8], box: [26, 8, 60], fall: 0.8, sway: 1.6, size: 0.16, spin: 4 });
    this.fireworks = new Fireworks(scene, spriteTexture((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }, 32, 32));
    this.moondust = new Weather(scene, { count: 160, map: snowTex(), colors: [0xd8e4ff, 0xffffff, 0x9fd8ff], box: [30, 9, 70], fall: -0.12, sway: 0.5, size: 0.07 });
    // Earth, hanging in the black sky over the moon base
    this.earthMat = new THREE.MeshBasicMaterial({ map: A.earthTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0 });
    this.earth = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.earthMat);
    this.earth.renderOrder = -1; this.earth.visible = false;
    scene.add(this.earth);
    this._o = new THREE.Vector3();
    this.look = { moonSize: 64, moonY: 70, stars: 0.35, glow: 1, sun: 0 };
  }

  // ---------------------------------------------------------------- layout
  layoutTile(t, zCenter) {
    this.tileZ[t] = zCenter;
    const L = this.tileLen, lw = this.laneW;
    const dist = -zCenter; // metres from start
    const h = holidayAt(dist);
    const snow = snowAt(dist);
    const pickTheme = (r) => (r < h.f ? h.next : h.cur);
    const r = rng(Math.floor(zCenter / L) * 7919 + 17);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const put = (b, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, color, rz = 0, rx = 0) => {
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
      return b.put(t, m, color === undefined ? undefined : _col.set(color));
    };
    for (const b of Object.values(this.b)) b.begin(t);
    this.glows.begin(t);
    const G = this.glows;

    // ground, bed, rails, sleepers
    put(this.b.ground, 0, 0, zCenter);
    put(this.b.bed, 0, 0, zCenter);
    for (let l = 0; l < 3; l++) {
      const x = (l - 1) * lw;
      put(this.b.rail, x - 0.72, 0, zCenter); put(this.b.rail, x + 0.72, 0, zCenter);
      for (let k = 0; k < 20; k++) put(this.b.sleeper, x, 0, zCenter - L / 2 + (k + 0.5) * (L / 20));
    }
    const ex = this.edgeX;
    const tileTheme = h.f < 0.5 ? h.cur : h.next;
    for (const side of [-1, 1]) {
      put(this.b.path, side * (ex + 1.4), 0.03, zCenter);
      put(this.b.fence, side * ex, 0, zCenter);
      if (snow > 0.45) put(this.b.fenceSnow, side * ex, 0, zCenter);
      if (snow > 0.7) {
        put(this.b.garland, side * ex, 0.02, zCenter);
        for (let z = -L / 2 + 1; z < L / 2; z += 4) {
          const c = BULB_X[Math.floor(r() * BULB_X.length)];
          put(this.b.bulb, side * ex, 0.92, zCenter + z, 1, 1, 1, 0, c);
          G.put(t, side * ex, 0.92, zCenter + z, c, 0.55);
        }
      }
      if (tileTheme === 'dead') put(this.b.papel, side * ex, 0, zCenter);
      if (tileTheme === 'powwow') put(this.b.banner, side * ex, 0, zCenter);
      if (tileTheme === 'newyear') { // gold and silver lights along the fence
        for (let z = -L / 2 + 1; z < L / 2; z += 3) {
          const c = F.NY_BALLOONS[Math.floor(r() * F.NY_BALLOONS.length)];
          put(this.b.bulb, side * ex, 0.95, zCenter + z, 1, 1, 1, 0, c);
          G.put(t, side * ex, 0.95, zCenter + z, c, 0.6);
        }
      }
      // street lamps
      const lampC = { halloween: 0xffa04a, dead: 0xffb46a, thanksgiving: 0xffc27a, powwow: 0xffd28a, christmas: 0xffd28a, newyear: 0xe8dcff, easter: 0xfff2c8, jungle: 0xffb05a, desert: 0xffd08a, space: 0x8ad8ff }[tileTheme];
      for (const lz of [-L / 4, L / 4]) {
        const lx = side * (ex + 2.8);
        put(this.b.lamp, lx, 0, zCenter + lz, 1, 1, 1, side > 0 ? -Math.PI / 2 : Math.PI / 2);
        G.put(t, lx - side * 0.6, 2.85, zCenter + lz, lampC, 2.6);
      }
    }

    // houses: two per side
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const theme = pickTheme(r());
        if (AREA_IDS.has(theme)) { this.areaSlot(theme, t, put, G, r, side, zCenter - L / 2 + 10 + k * 20 + (r() - 0.5) * 3); continue; }
        const xmas = theme === 'christmas', spooky = theme === 'halloween';
        const pal = PAL[theme];
        const zc = zCenter - L / 2 + 10 + k * 20 + (r() - 0.5) * 3;
        if (this.skipHouse?.(zc, side)) continue; // a landmark house stands here
        const W = 6.5 + r() * 2.5, D = 7, H = 3.6 + (r() < 0.5 ? 1.6 : 0) + r() * 0.5;
        const front = side * (ex + 6.0); // front face x
        const cx = front + side * D / 2;
        const ry = -side * Math.PI / 2;  // local +Z faces the track
        const bodyC = pal ? pick(pal.house, r) : xmas ? pick(HOUSE_X, r) : pick(HOUSE_H, r);
        const roofC = pal ? pick(pal.roof, r) : xmas ? pick(ROOF_X, r) : pick(ROOF_H, r);
        const crooked = spooky ? (r() - 0.5) * 0.12 : 0;
        put(this.b.house, cx, 0, zc, W, H, D, ry, bodyC);
        const roofH = 1.8 + r() * 1.2;
        put(this.b.roof, cx, H, zc, W + 0.7, roofH, D + 0.8, ry, roofC, 0, crooked);
        if (r() < snow * 1.1) put(this.b.roofSnow, cx, H, zc, W + 0.75, roofH, D + 0.85, ry, undefined, 0, crooked);
        // local → world helpers (u along track width of the house, v height, w outwards from front)
        const wx = (w) => front - side * w;
        const wz = (u) => zc + side * u; // u along house width (local x)
        // door + porch
        const du = (r() - 0.5) * W * 0.3;
        put(this.b.porch, wx(0), 0, wz(du), 1, 1, 1, ry);
        put(this.b.door, wx(0.04), 0.15, wz(du), 1, 1, 1, ry, pal ? pick(pal.door, r) : xmas ? pick(DOOR_X, r) : pick(DOOR_H, r));
        if (xmas) put(this.b.wreath, wx(0.12), 1.5, wz(du), 1, 1, 1, ry);
        // windows
        const floors = H > 4.5 ? 2 : 1;
        for (let fl = 0; fl < floors; fl++) {
          const wy = fl === 0 ? 1.55 : 3.6;
          for (const u of [-W * 0.32, W * 0.32, ...(fl === 1 ? [0] : [])]) {
            if (fl === 0 && Math.abs(u - du) < 1.2) continue;
            const c = pal ? pick(pal.win, r) : xmas ? pick(WIN_X, r) : pick(WIN_H, r);
            put(this.b.window, wx(0.03), wy, wz(u), 1.0, 1.15, 1, ry, c);
            if (c !== 0x1a1626) G.put(t, wx(0.4), wy, wz(u), c, spooky ? 1.9 : 1.6);
          }
        }
        // haunted turret
        if (spooky && r() < 0.5) {
          const tu = side * (r() < 0.5 ? -1 : 1) * (W / 2);
          const tH = H + 1.8 + r();
          put(this.b.turret, wx(-0.6), 0, wz(tu), 1.2, tH, 1.2, 0, bodyC);
          put(this.b.turretRoof, wx(-0.6), tH, wz(tu), 1.55, 2.4, 1.55, 0, roofC, crooked * 2);
          G.put(t, wx(0.7), tH - 1.0, wz(tu), 0xb8ff7a, 1.4);
        }
        // string lights on the eaves
        if (xmas || theme === 'dead' || r() < 0.4) {
          const n = Math.round(W / 0.7);
          const bp = pal ? pal.bulb : xmas ? BULB_X : BULB_H;
          for (let i = 0; i <= n; i++) {
            const u = -W / 2 - 0.3 + (i / n) * (W + 0.6);
            const c = bp[i % bp.length];
            const y = H - 0.12 - Math.sin((i / n) * Math.PI * 4) ** 2 * 0.12;
            put(this.b.bulb, wx(0.45), y, wz(u), 1, 1, 1, 0, c);
            if (i % 2 === 0) G.put(t, wx(0.55), y, wz(u), c, 0.75);
          }
        }
        // yard decorations between porch and fence
        const yardW = (a) => front - side * (1.4 + a * 3.2);
        const otherSide = wz((du > 0 ? -1 : 1) * W * 0.32);
        if (xmas) {
          if (r() < 0.75) {
            const tz = otherSide;
            const tx = yardW(0.4);
            put(this.b.xtree, tx, 0, tz, 0.9, 0.9, 0.9, r() * 6);
            put(this.b.star, tx, 3.95 * 0.9, tz, 1, 1, 1, ry);
            G.put(t, tx, 3.95 * 0.9, tz, 0xffd75a, 2.2);
            for (let i = 0; i < 9; i++) {
              const a = i * 2.39, hh = 0.9 + (i / 9) * 2.4, rad = (1.15 - (i / 9) * 0.85) * 0.9;
              const c = BULB_X[i % BULB_X.length];
              put(this.b.bulb, tx + Math.cos(a) * rad, hh * 0.9 + 0.2, tz + Math.sin(a) * rad, 1, 1, 1, 0, c);
              G.put(t, tx + Math.cos(a) * rad, hh * 0.9 + 0.2, tz + Math.sin(a) * rad, c, 0.6);
            }
            for (let i = 0; i < 2 + (r() * 2 | 0); i++) {
              const gs = 0.35 + r() * 0.3;
              const gx = tx + (r() - 0.5) * 1.6, gz = tz + (r() - 0.5) * 1.6;
              put(this.b.gift, gx, 0, gz, gs, gs, gs, r(), pick(GIFT, r));
              put(this.b.ribbon, gx, 0, gz, gs, gs, gs, 0);
            }
          }
          if (r() < 0.55) put(this.b.snowman, yardW(0.7), 0, wz(du + (r() < 0.5 ? 2 : -2)), 1, 1, 1, ry);
          for (const cz of [-1.1, 1.1]) put(this.b.cane, side * (ex + 0.8), 0.42 * 1.8, wz(du) + cz, 1.8, 1.8, 1.8, ry + (cz > 0 ? Math.PI : 0));
        } else if (theme === 'dead') {
          if (r() < 0.5) {
            const ox = yardW(0.45), oz = otherSide;
            put(this.b.ofrenda, ox, 0, oz, 1, 1, 1, ry);
            for (let i = 0; i < 3; i++) {
              const cz = oz + (i - 1) * 0.55;
              put(this.b.candle, ox - side * 0.6, 0.42, cz, 1, 1, 1, 0);
              G.put(t, ox - side * 0.6, 0.85, cz, 0xffc46a, 0.9);
            }
          } else if (r() < 0.7) put(this.b.skull, yardW(0.4), 0, otherSide, 1.3, 1.3, 1.3, ry);
          for (const pz of [-0.95, 0.95]) put(this.b.marigold, wx(-0.45), 0, wz(du) + pz, 1, 1, 1, 0);
          for (let i = 0; i < 4; i++) {
            const cx2 = yardW(0.05 + r() * 0.25), cz2 = wz(du + (r() - 0.5) * W * 0.7);
            put(this.b.candle, cx2, 0, cz2, 1, 1, 1, r() * 6);
            G.put(t, cx2, 0.42, cz2, 0xffc46a, 0.8);
          }
        } else if (theme === 'thanksgiving') {
          put(this.b.hay, yardW(0.15), 0, wz(du + (du > 0 ? -1.6 : 1.6)), 1, 1, 1, ry);
          for (let i = 0; i < 2 + (r() * 2 | 0); i++) {
            const ps = 0.7 + r() * 0.5;
            put(this.b.pumpkin, yardW(0.05 + r() * 0.15), 0, wz(du + (i - 1) * 0.8), ps, ps, ps, r() * 6);
          }
          for (const pz of [-1.0, 1.0]) put(this.b.corn, wx(-0.4), 0, wz(du) + pz, 0.8, 0.8, 0.8, r() * 6);
          if (r() < 0.45) put(this.b.scarecrow, yardW(0.6), 0, otherSide, 1, 1, 1, ry);
          if (r() < 0.7) put(this.b.atree, yardW(0.85), 0, zc + (k ? -1 : 1) * (W / 2 + 1.5), 1, 0.9 + r() * 0.3, 1, r() * 6);
        } else if (theme === 'newyear') {
          const bz = otherSide, bx = yardW(0.35 + r() * 0.3);
          put(this.b.balloons, bx, 0, bz, 1, 0.9 + r() * 0.3, 1, r() * 6);
          if (r() < 0.55) put(this.b.clock, yardW(0.75), 0, wz(du + (du > 0 ? -2.4 : 2.4)), 1, 1, 1, ry);
          for (let i = 0; i < 2 + (r() * 3 | 0); i++) {
            const hs = 0.6 + r() * 0.5;
            put(this.b.hat, yardW(0.05 + r() * 0.3), 0, wz((r() - 0.5) * W * 0.8), hs, hs, hs, r() * 6, pick(F.NY_BALLOONS, r), (r() - 0.5) * 0.3);
          }
          if (r() < 0.6) { const lx2 = yardW(0.6 + r() * 0.3), lz2 = wz((r() - 0.5) * W * 0.6); put(this.b.launcher, lx2, 0, lz2, 1, 1, 1, r() * 6); G.put(t, lx2, 0.8, lz2, 0xffcf4a, 0.9); }
        } else if (theme === 'powwow') {
          const yard = r();
          if (yard < 0.38) put(this.b.arbor, yardW(0.5), 0, otherSide, 1, 1, 1, ry);
          else if (yard < 0.62) put(this.b.tent, yardW(0.5), 0, otherSide, 1, 1, 1, ry, pick(F.PW_COLORS, r));
          else put(this.b.drum, yardW(0.4), 0, otherSide, 1, 1, 1, r() * 6);
          if (r() < 0.6) put(this.b.quilt, yardW(0.2), 0, wz(du + (du > 0 ? -2.2 : 2.2)), 1, 1, 1, ry);
          for (const pz of [-1.3, 1.3]) put(this.b.ribbon2, wx(-0.6), 0, wz(du) + pz, 0.8, 0.8, 0.8, r() * 6);
          if (r() < 0.5) put(this.b.atree, yardW(0.85), 0, zc + (k ? -1 : 1) * (W / 2 + 1.5), 1, 0.9 + r() * 0.3, 1, r() * 6);
        } else if (theme === 'easter') {
          if (r() < 0.7) put(this.b.blossom, yardW(0.8), 0, zc + (k ? -1 : 1) * (W / 2 + 1.5), 1, 0.9 + r() * 0.3, 1, r() * 6);
          if (r() < 0.5) put(this.b.bunny, yardW(0.4), 0, otherSide, 1, 1, 1, ry);
          for (let i = 0; i < 3 + (r() * 3 | 0); i++) {
            const es = 0.35 + r() * 0.3;
            put(this.b.egg, yardW(0.1 + r() * 0.5), 0, wz((r() - 0.5) * W * 0.8), es, es, es, r() * 6, pick(P.EGG_COLORS, r), (r() - 0.5) * 0.4);
          }
          for (const pz of [-1.2, 1.2]) put(this.b.tulips, wx(-0.5), 0, wz(du) + pz, 1, 1, 1, 0);
        } else {
          const pumpkins = 1 + Math.floor(r() * 3);
          for (let i = 0; i < pumpkins; i++) {
            const pz = wz(du + (i - 1) * 0.75 + (r() - 0.5) * 0.3), px = yardW(0.05 + r() * 0.2);
            const ps = 0.8 + r() * 0.5;
            put(this.b.pumpkin, px, 0, pz, ps, ps, ps, ry + (r() - 0.5) * 0.5);
            put(this.b.face, px, 0, pz, ps, ps, ps, ry);
            G.put(t, px - side * 0.4 * ps, 0.45 * ps, pz, 0xffa53a, 1.5);
          }
          const graves = Math.floor(r() * 3);
          for (let i = 0; i < graves; i++) put(this.b.grave, yardW(0.55 + r() * 0.3), 0, wz((r() - 0.5) * W * 0.8), 1, 0.9 + r() * 0.3, 1, ry + (r() - 0.5) * 0.4, undefined, (r() - 0.5) * 0.15);
          if (r() < 0.7) put(this.b.spooky, yardW(0.85), 0, zc + (k ? -1 : 1) * (W / 2 + 1.5), 1, 0.9 + r() * 0.4, 1, r() * 6);
        }
      }
      // a scattered extra beside the path
      const lz = zCenter + (r() - 0.5) * L * 0.8, lx = side * (ex + 1.4 + (r() - 0.5));
      const xt = pickTheme(r()), roll = r();
      if (xt === 'halloween' && roll < 0.9) {
        put(this.b.pumpkin, lx, 0.06, lz, 0.6, 0.6, 0.6, -side * Math.PI / 2);
        put(this.b.face, lx, 0.06, lz, 0.6, 0.6, 0.6, -side * Math.PI / 2);
        G.put(t, lx - side * 0.25, 0.3, lz, 0xffa53a, 1.0);
      } else if (xt === 'christmas' && roll < 0.8) {
        put(this.b.gift, lx, 0.06, lz, 0.5, 0.5, 0.5, r(), pick(GIFT, r));
        put(this.b.ribbon, lx, 0.06, lz, 0.5, 0.5, 0.5, 0);
      } else if (xt === 'dead' && roll < 0.8) {
        put(this.b.marigold, lx, 0.06, lz, 0.8, 0.8, 0.8, 0);
        put(this.b.candle, lx, 0.06, lz + 0.5, 1, 1, 1, 0);
        G.put(t, lx, 0.48, lz + 0.5, 0xffc46a, 0.8);
      } else if (xt === 'thanksgiving' && roll < 0.8) {
        put(this.b.hay, lx, 0.03, lz, 0.8, 0.8, 0.8, -side * Math.PI / 2);
        put(this.b.pumpkin, lx, 0.6, lz, 0.5, 0.5, 0.5, r() * 6);
      } else if (xt === 'newyear' && roll < 0.8) {
        put(this.b.hat, lx, 0.04, lz, 0.5, 0.5, 0.5, r() * 6, pick(F.NY_BALLOONS, r));
      } else if (xt === 'powwow' && roll < 0.7) {
        put(this.b.ribbon2, lx, 0, lz, 0.7, 0.7, 0.7, r() * 6);
      } else if (xt === 'easter' && roll < 0.8) {
        put(this.b.egg, lx, 0.04, lz, 0.45, 0.45, 0.45, r() * 6, pick(P.EGG_COLORS, r));
      } else if (xt === 'jungle') {
        put(this.b.fern, lx, 0.03, lz, 0.8, 0.8, 0.8, r() * 6);
      } else if (xt === 'desert' && roll < 0.8) {
        put(this.b.rock, lx + side * 0.4, 0, lz, 0.4, 0.4, 0.4, r() * 6);
      } else if (xt === 'space') {
        put(this.b.beacon, lx, 0, lz);
        G.put(t, lx, 1.9, lz, 0x6ad8ff, 1.2);
      }
      if (xt === 'desert' && r() < 0.6) put(this.b.mesa, side * (34 + r() * 14), 0, zCenter + (r() - 0.5) * 20, 4 + r() * 4, 0.6 + r() * 0.6, 4 + r() * 4);
      if (xt === 'space' && r() < 0.8) put(this.b.crater, side * (ex + 5 + r() * 8), 0.02, zCenter + (r() - 0.5) * L * 0.8, 0.6 + r() * 0.7, 1, 0.6 + r() * 0.7);
      // distant hills for depth
      put(this.b.hill, side * (48 + r() * 10), -6, zCenter + (r() - 0.5) * 10, 26 + r() * 10, 16 + r() * 8, 24);
    }

    for (const b of Object.values(this.b)) b.end(t);
    G.end(t);
  }

  // One house plot's worth of scenery in an adventure area (there are no houses there).
  areaSlot(theme, t, put, G, r, side, zc) {
    const ex = this.edgeX, ry = -side * Math.PI / 2;
    const at = (w) => side * (ex + w); // w: metres out from the fence
    if (theme === 'jungle') {
      put(this.b.jtree, at(5 + r() * 4), 0, zc + (r() - 0.5) * 6, 1, 0.85 + r() * 0.4, 1, r() * 6);
      put(this.b.palm, at(2.5 + r() * 2), 0, zc + 6 + r() * 3, 1, 0.9 + r() * 0.3, 1, r() * 6);
      if (r() < 0.6) put(this.b.jtree, at(11 + r() * 4), 0, zc - 6, 1.2, 1.1, 1.2, r() * 6);
      for (let i = 0; i < 3; i++) put(this.b.fern, at(1.6 + r() * 4), 0, zc + (r() - 0.5) * 16, 1, 0.8 + r() * 0.5, 1, r() * 6);
      if (r() < 0.25) put(this.b.ruin, at(6.5), 0, zc, 1, 1, 1, ry);
    } else if (theme === 'desert') {
      if (r() < 0.55) {
        put(this.b.store, at(6.2), 0, zc, 1, 1, 1, ry, pick([0xffffff, 0xf2d2b0, 0xd8b8a0, 0xe8c8a8], r));
      } else {
        put(this.b.cactus, at(3 + r() * 3), 0, zc + (r() - 0.5) * 8, 1, 0.8 + r() * 0.5, 1, r() * 6);
        put(this.b.cactus, at(7 + r() * 4), 0, zc + (r() - 0.5) * 10, 1, 0.9 + r() * 0.6, 1, r() * 6);
        put(this.b.rock, at(5 + r() * 4), 0, zc + (r() - 0.5) * 10, 0.7 + r() * 0.6, 0.6 + r() * 0.6, 0.7 + r() * 0.6, r() * 6);
      }
      if (r() < 0.5) put(this.b.cactus, at(1.8), 0, zc + 8, 0.6, 0.6, 0.6, r() * 6);
    } else { // space
      if (r() < 0.55) {
        put(this.b.dome, at(7), 0, zc, 1, 1, 1, ry);
        G.put(t, at(7) - side * 3.6, 1.0, zc, 0x9fd8ff, 1.6);
      } else {
        put(this.b.antenna, at(4 + r() * 3), 0, zc + (r() - 0.5) * 8, 1, 1, 1, r() * 6);
        G.put(t, at(4), 6.2, zc, 0xff5a5a, 0.9);
      }
      for (let i = 0; i < 2; i++) put(this.b.mrock, at(2 + r() * 8), 0, zc + (r() - 0.5) * 16, 0.6 + r() * 0.8, 0.5 + r() * 0.8, 0.6 + r() * 0.8, r() * 6);
    }
  }

  // ---------------------------------------------------------------- per frame
  // h: holidayAt(distance). Blends the sky, fog, light and ground colours.
  setSeason(h, force = false) {
    const key = h.n * 2 + h.f;
    if (!force && Math.abs(key - this.mix) < 0.002) return;
    this.mix = key;
    const H = LOOK[h.cur], X = LOOK[h.next], f = h.f, lerp = (k) => _col.copy(H[k]).lerp(X[k], f);
    const num = (k) => H[k] + (X[k] - H[k]) * f;
    this.skyMat.uniforms.uTop.value.copy(lerp('skyTop'));
    this.skyMat.uniforms.uBottom.value.copy(lerp('skyBottom'));
    const fog = this.scene.fog;
    fog.color.copy(lerp('fog'));
    fog.near = num('fogNear');
    fog.far = num('fogFar');
    this.scene.background.copy(fog.color);
    this.hemi.color.copy(lerp('hemiSky'));
    this.hemi.groundColor.copy(lerp('hemiGround'));
    this.hemi.intensity = num('hemiI');
    this.moonLight.color.copy(lerp('moonLight'));
    this.moonLight.intensity = num('moonI');
    this.lawnMat.color.copy(lerp('lawn'));
    this.pathMat.color.copy(lerp('path'));
    this.gravelMat.color.copy(lerp('gravel'));
    this.bedMat.color.copy(lerp('bed'));
    this.rampMat.color.copy(lerp('ramp'));
    this.moonMat.color.copy(lerp('moon'));
    this.hillMat.color.copy(lerp('hills'));
    for (const k of ['moonSize', 'moonY', 'stars', 'glow', 'sun', 'earth']) this.look[k] = num(k);
    this.earthMat.opacity = this.look.earth;
    this.sunMat.color.copy(lerp('moon'));
    this.sunMat.opacity = this.look.sun;
    this.moonMat.opacity = 1 - this.look.sun;
    this._base = { hemi: this.hemi.intensity, moon: this.moonLight.intensity, fog: fog.color.clone(), far: fog.far };
    this._dim = -1;
    this.setDim(this._dimWanted || 0);
  }

  // Darken the world inside a tunnel (k: 0 outside .. 1 deep inside).
  setDim(k) {
    this._dimWanted = k;
    if (!this._base || Math.abs(k - this._dim) < 0.005) return;
    this._dim = k;
    const b = this._base, fog = this.scene.fog;
    this.hemi.intensity = b.hemi * (1 - 0.72 * k);
    this.moonLight.intensity = b.moon * (1 - 0.9 * k);
    fog.color.copy(b.fog).multiplyScalar(1 - 0.85 * k);
    fog.far = b.far + (220 - b.far) * k; // the tunnel lights stay visible far ahead
    this.scene.background.copy(fog.color);
  }

  // w: holidayWeights(distance)
  update(t, dt, camera, playerZ, w, pixelScale) {
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.moon.position.set(camera.position.x - 70, camera.position.y + this.look.moonY, camera.position.z - 230);
    this.moon.scale.setScalar(this.look.moonSize);
    this.moon.visible = this.look.sun < 0.98;
    this.sun.position.copy(this.moon.position);
    this.sun.scale.setScalar(this.look.moonSize * 1.2);
    this.sun.visible = this.look.sun > 0.02;
    this.moonLight.position.set(camera.position.x - 6, 14, playerZ + 8);
    this.moonLight.target.position.set(camera.position.x, 0, playerZ - 10);
    this.glows.mat.uniforms.uTime.value = t;
    this.glows.mat.uniforms.uScale.value = pixelScale;
    this.glows.mat.uniforms.uGlow.value = this.look.glow;
    this._o.set(camera.position.x * 0.5, 0, camera.position.z);
    const snowAmt = Math.min(1, Math.max(0, (w.christmas + w.newyear - 0.12) * 1.4)); // snowing at Christmas and New Year's
    this.snow.update(t, this._o, snowAmt * 0.95, pixelScale);
    this.leaves.update(t, this._o, Math.min(1, w.halloween + w.thanksgiving + w.powwow * 0.6), pixelScale);
    this.confetti.update(t, this._o, w.newyear * 0.9, pixelScale);
    this.fireworks.update(dt, camera, w.newyear);
    this.bats.update(t, this._o, Math.max(0, w.halloween * 1.6 - 0.6) * 0.95, pixelScale);
    this.petals.update(t, this._o, w.dead, pixelScale);
    this.blossoms.update(t, this._o, w.easter, pixelScale);
    this.jleaves.update(t, this._o, w.jungle, pixelScale);
    this.dust.update(t, this._o, w.desert, pixelScale);
    this.moondust.update(t, this._o, w.space, pixelScale);
    this.earth.visible = this.look.earth > 0.02;
    if (this.earth.visible) {
      this.earth.position.set(camera.position.x + 60, camera.position.y + 55, camera.position.z - 220);
      this.earth.scale.setScalar(70);
      this.earth.lookAt(camera.position);
    }
    this.starMat.opacity = this.look.stars;
    this.stars.visible = this.look.stars > 0.02;
  }
}

function pick(arr, r) { return arr[Math.floor(r() * arr.length) % arr.length]; }

function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const v = 175 + Math.random() * 80;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 3);
  }
  // leaf litter: lighter blotches that read as leaves in autumn and drifts in winter
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.35})`;
    g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 2 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 6);
  t.anisotropy = 4;
  return t;
}
