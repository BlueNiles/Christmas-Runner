import * as THREE from 'three';
import * as P from './props.js';

// =====================================================================
// Season: Halloween → gradual transition → Christmas, by distance (metres)
// =====================================================================
export const SEASON = { start: 200, end: 560 };
const smooth = (f) => f * f * (3 - 2 * f);
export function seasonAt(distance) {
  const f = Math.min(1, Math.max(0, (distance - SEASON.start) / (SEASON.end - SEASON.start)));
  return smooth(f);
}
export function seasonName(distance) {
  return distance < SEASON.start ? 'Halloween' : distance >= SEASON.end ? 'Christmas' : 'Winter magic';
}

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
    moon: C(0xffd9a0), hills: C(0x24183a),
  },
  christmas: {
    skyTop: C(0x0d1f45), skyBottom: C(0x4d78a8), fog: C(0x5f86b2), fogNear: 30, fogFar: 135,
    hemiSky: C(0xe6f2ff), hemiGround: C(0x8aa0bb), hemiI: 1.7, moonLight: C(0xdfeeff), moonI: 1.7,
    lawn: C(0xeaf3fb), path: C(0xc9d6e2), bed: C(0x7c8898), gravel: C(0xe8f0f8), ramp: C(0xd2dce6),
    moon: C(0xf2f6ff), hills: C(0x2a4470),
  },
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
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
      vertexShader: `
        attribute float aSize; attribute float aSeed; attribute vec3 color;
        uniform float uTime; uniform float uScale;
        varying vec3 vColor; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_Position = projectionMatrix * mv;
          float flick = 0.82 + 0.18*sin(uTime*(2.0+fract(aSeed*7.0)*5.0) + aSeed*40.0);
          gl_PointSize = aSize * uScale / -mv.z;
          vColor = color * flick;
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
    };
    this.glows = new Glows(scene, 180, T);

    this.snow = new Weather(scene, { count: 650, map: snowTex(), colors: [0xffffff, 0xf2f8ff], box: [30, 13, 70], fall: 1.6, sway: 0.9, size: 0.16 });
    this.leaves = new Weather(scene, { count: 110, map: leafTex(), colors: [0xe8731c, 0xc9461f, 0xf2a22a, 0x9a3b1c, 0xd8b03a], box: [26, 8, 60], fall: 0.9, sway: 1.6, size: 0.32, spin: 2.2 });
    this.bats = new Weather(scene, { count: 14, map: batTex(), colors: [0x120d18], box: [40, 7, 90], fall: 0, sway: 0.4, size: 0.9, frames: 2, yMin: 6, flap: 1 });
    this._o = new THREE.Vector3();
  }

  // ---------------------------------------------------------------- layout
  layoutTile(t, zCenter) {
    this.tileZ[t] = zCenter;
    const L = this.tileLen, lw = this.laneW;
    const dist = -zCenter; // metres from start
    const f = seasonAt(dist);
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
    for (const side of [-1, 1]) {
      put(this.b.path, side * (ex + 1.4), 0.03, zCenter);
      put(this.b.fence, side * ex, 0, zCenter);
      const snowy = f > 0.45;
      if (snowy) put(this.b.fenceSnow, side * ex, 0, zCenter);
      if (f > 0.7) {
        put(this.b.garland, side * ex, 0.02, zCenter);
        for (let z = -L / 2 + 1; z < L / 2; z += 4) {
          const c = BULB_X[Math.floor(r() * BULB_X.length)];
          put(this.b.bulb, side * ex, 0.92, zCenter + z, 1, 1, 1, 0, c);
          G.put(t, side * ex, 0.92, zCenter + z, c, 0.55);
        }
      }
      // street lamps
      for (const lz of [-L / 4, L / 4]) {
        const lx = side * (ex + 2.8);
        put(this.b.lamp, lx, 0, zCenter + lz, 1, 1, 1, side > 0 ? -Math.PI / 2 : Math.PI / 2);
        G.put(t, lx - side * 0.6, 2.85, zCenter + lz, f > 0.5 ? 0xffd28a : 0xffa04a, 2.6);
      }
    }

    // houses: two per side
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const xmas = r() < f;
        const zc = zCenter - L / 2 + 10 + k * 20 + (r() - 0.5) * 3;
        if (this.skipHouse?.(zc, side)) continue; // a landmark house stands here
        const W = 6.5 + r() * 2.5, D = 7, H = 3.6 + (r() < 0.5 ? 1.6 : 0) + r() * 0.5;
        const front = side * (ex + 6.0); // front face x
        const cx = front + side * D / 2;
        const ry = -side * Math.PI / 2;  // local +Z faces the track
        const bodyC = xmas ? pick(HOUSE_X, r) : pick(HOUSE_H, r);
        const roofC = xmas ? pick(ROOF_X, r) : pick(ROOF_H, r);
        const crooked = xmas ? 0 : (r() - 0.5) * 0.12;
        put(this.b.house, cx, 0, zc, W, H, D, ry, bodyC);
        const roofH = 1.8 + r() * 1.2;
        put(this.b.roof, cx, H, zc, W + 0.7, roofH, D + 0.8, ry, roofC, 0, crooked);
        if (r() < f * 1.1) put(this.b.roofSnow, cx, H, zc, W + 0.75, roofH, D + 0.85, ry, undefined, 0, crooked);
        // local → world helpers (u along track width of the house, v height, w outwards from front)
        const wx = (w) => front - side * w;
        const wz = (u) => zc + side * u; // u along house width (local x)
        // door + porch
        const du = (r() - 0.5) * W * 0.3;
        put(this.b.porch, wx(0), 0, wz(du), 1, 1, 1, ry);
        put(this.b.door, wx(0.04), 0.15, wz(du), 1, 1, 1, ry, xmas ? pick(DOOR_X, r) : pick(DOOR_H, r));
        if (xmas) put(this.b.wreath, wx(0.12), 1.5, wz(du), 1, 1, 1, ry);
        // windows
        const floors = H > 4.5 ? 2 : 1;
        for (let fl = 0; fl < floors; fl++) {
          const wy = fl === 0 ? 1.55 : 3.6;
          for (const u of [-W * 0.32, W * 0.32, ...(fl === 1 ? [0] : [])]) {
            if (fl === 0 && Math.abs(u - du) < 1.2) continue;
            const c = xmas ? pick(WIN_X, r) : pick(WIN_H, r);
            put(this.b.window, wx(0.03), wy, wz(u), 1.0, 1.15, 1, ry, c);
            if (c !== 0x1a1626) G.put(t, wx(0.4), wy, wz(u), c, xmas ? 1.6 : 1.9);
          }
        }
        // haunted turret
        if (!xmas && r() < 0.5) {
          const tu = side * (r() < 0.5 ? -1 : 1) * (W / 2);
          const tH = H + 1.8 + r();
          put(this.b.turret, wx(-0.6), 0, wz(tu), 1.2, tH, 1.2, 0, bodyC);
          put(this.b.turretRoof, wx(-0.6), tH, wz(tu), 1.55, 2.4, 1.55, 0, roofC, crooked * 2);
          G.put(t, wx(0.7), tH - 1.0, wz(tu), 0xb8ff7a, 1.4);
        }
        // string lights on the eaves: orange/purple at Halloween, colourful at Christmas
        if (xmas || r() < 0.4) {
          const n = Math.round(W / 0.7);
          const pal = xmas ? BULB_X : BULB_H;
          for (let i = 0; i <= n; i++) {
            const u = -W / 2 - 0.3 + (i / n) * (W + 0.6);
            const c = pal[i % pal.length];
            const y = H - 0.12 - Math.sin((i / n) * Math.PI * 4) ** 2 * 0.12;
            put(this.b.bulb, wx(0.45), y, wz(u), 1, 1, 1, 0, c);
            if (i % 2 === 0) G.put(t, wx(0.55), y, wz(u), c, 0.75);
          }
        }
        // yard decorations between porch and fence
        const yardW = (a) => front - side * (1.4 + a * 3.2);
        if (xmas) {
          if (r() < 0.75) {
            const tz = wz((du > 0 ? -1 : 1) * W * 0.32);
            const tx = yardW(0.4);
            put(this.b.xtree, tx, 0, tz, 0.9, 0.9, 0.9, r() * 6);
            put(this.b.star, tx, 3.95 * 0.9, tz, 1, 1, 1, ry);
            G.put(t, tx, 3.95 * 0.9, tz, 0xffd75a, 2.2);
            for (let i = 0; i < 9; i++) {
              const a = i * 2.39, h = 0.9 + (i / 9) * 2.4, rad = (1.15 - (i / 9) * 0.85) * 0.9;
              const c = BULB_X[i % BULB_X.length];
              put(this.b.bulb, tx + Math.cos(a) * rad, h * 0.9 + 0.2, tz + Math.sin(a) * rad, 1, 1, 1, 0, c);
              G.put(t, tx + Math.cos(a) * rad, h * 0.9 + 0.2, tz + Math.sin(a) * rad, c, 0.6);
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
        } else {
          const pumpkins = 1 + Math.floor(r() * 3 * (1 - f * 0.6));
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
      // scattered extras in the transition: lone pumpkins fade out, gifts fade in
      const lz = zCenter + (r() - 0.5) * L * 0.8, lx = side * (ex + 1.4 + (r() - 0.5));
      if (r() < (1 - f) * 0.9) {
        put(this.b.pumpkin, lx, 0.06, lz, 0.6, 0.6, 0.6, -side * Math.PI / 2);
        put(this.b.face, lx, 0.06, lz, 0.6, 0.6, 0.6, -side * Math.PI / 2);
        G.put(t, lx - side * 0.25, 0.3, lz, 0xffa53a, 1.0);
      } else if (r() < f) {
        put(this.b.gift, lx, 0.06, lz, 0.5, 0.5, 0.5, r(), pick(GIFT, r));
        put(this.b.ribbon, lx, 0.06, lz, 0.5, 0.5, 0.5, 0);
      }
      // distant hills for depth
      put(this.b.hill, side * (48 + r() * 10), -6, zCenter + (r() - 0.5) * 10, 26 + r() * 10, 16 + r() * 8, 24);
    }

    for (const b of Object.values(this.b)) b.end(t);
    G.end(t);
  }

  // ---------------------------------------------------------------- per frame
  setSeason(f, force = false) {
    if (!force && Math.abs(f - this.mix) < 0.002) return;
    this.mix = f;
    const H = LOOK.halloween, X = LOOK.christmas, lerp = (k) => _col.copy(H[k]).lerp(X[k], f);
    this.skyMat.uniforms.uTop.value.copy(lerp('skyTop'));
    this.skyMat.uniforms.uBottom.value.copy(lerp('skyBottom'));
    const fog = this.scene.fog;
    fog.color.copy(lerp('fog'));
    fog.near = H.fogNear + (X.fogNear - H.fogNear) * f;
    fog.far = H.fogFar + (X.fogFar - H.fogFar) * f;
    this.scene.background.copy(fog.color);
    this.hemi.color.copy(lerp('hemiSky'));
    this.hemi.groundColor.copy(lerp('hemiGround'));
    this.hemi.intensity = H.hemiI + (X.hemiI - H.hemiI) * f;
    this.moonLight.color.copy(lerp('moonLight'));
    this.moonLight.intensity = H.moonI + (X.moonI - H.moonI) * f;
    this.lawnMat.color.copy(lerp('lawn'));
    this.pathMat.color.copy(lerp('path'));
    this.gravelMat.color.copy(lerp('gravel'));
    this.bedMat.color.copy(lerp('bed'));
    this.rampMat.color.copy(lerp('ramp'));
    this.moonMat.color.copy(lerp('moon'));
    this.hillMat.color.copy(lerp('hills'));
  }

  update(t, dt, camera, playerZ, f, pixelScale) {
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.moon.position.set(camera.position.x - 70, camera.position.y + 70 - f * 18, camera.position.z - 230);
    this.moon.scale.setScalar(64 - f * 22);
    this.moonLight.position.set(camera.position.x - 6, 14, playerZ + 8);
    this.moonLight.target.position.set(camera.position.x, 0, playerZ - 10);
    this.glows.mat.uniforms.uTime.value = t;
    this.glows.mat.uniforms.uScale.value = pixelScale;
    this._o.set(camera.position.x * 0.5, 0, camera.position.z);
    const leafAmt = Math.max(0, 1 - f * 1.6), snowAmt = Math.min(1, Math.max(0, (f - 0.12) * 1.4));
    this.snow.update(t, this._o, snowAmt * 0.95, pixelScale);
    this.leaves.update(t, this._o, leafAmt, pixelScale);
    this.bats.update(t, this._o, Math.max(0, 1 - f * 2.5) * 0.95, pixelScale);
    this.starMat.opacity = 0.35 + f * 0.55;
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
