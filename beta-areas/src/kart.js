// Holiday Kart: go-kart racing with the family on a Christmas town track, 3 laps against
// 3 computer drivers. A page of its own (kart.html); it shares the family's models, the
// house and the player's saved runner and name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { skinnedBounds, samplePose, clipFromPoses } from './character.js';
import { YARD_GROUPS } from './finale.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NEON } from './kart_tracks.js';

// ------------------------------------------------------------------ the family
const PM = globalThis.__runnerPrivateModels || {};
const FAMILY = {
  L: { name: 'L', url: PM.L || 'assets/player.glb' }, Cruz: { name: 'Cruz', url: PM.Cruz || 'assets/cruz.glb' },
  Miles: { name: 'Miles', url: PM.Miles || 'assets/miles.glb' }, Hoka: { name: 'Hoka', url: PM.Hoka || 'assets/hoka.glb' },
  Maria: { name: 'Maria', url: PM.Maria || 'assets/maria.glb' }, Lupe: { name: 'Lupe', url: PM.Lupe || 'assets/lupe.glb' },
  Pillo: { name: 'Pillo', url: PM.Pillo || 'assets/pillo.glb' }, Hannia: { name: 'Hannia', url: PM.Hannia || 'assets/hannia.glb' },
  Rico: { name: 'Rico Pancho', url: PM.Rico || 'assets/rico.glb' }, Nicole: { name: 'Nicole', url: PM.Nicole || 'assets/nicole.glb' },
  Isaiah: { name: 'Isaiah', url: PM.Isaiah || 'assets/isaiah.glb' }, Abel: { name: 'Abel', url: PM.Abel || 'assets/abel.glb' },
};
const HEIGHT = Object.fromEntries(YARD_GROUPS.flat().map((m) => [m.id, m.h || 1.72]));
const ls = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const me = (() => { try { return JSON.parse(ls('holidayRushPlayer', 'null')); } catch { return null; } })();
const myId = FAMILY[ls('holidayRushCharacter', 'L')] ? ls('holidayRushCharacter', 'L') : 'L';

// which track: ?track=neon or the last one picked
const TRACK = (() => { const q = new URLSearchParams(location.search).get('track') || ls('holidayKartTrack', 'town'); return q === 'neon' ? 'neon' : 'town'; })();
const IS_NEON = TRACK === 'neon';
export const KART = {
  laps: IS_NEON ? 2 : 3,
  top: 23,              // top speed, m/s
  accel: 1.25,          // how quickly speed approaches the target (per second)
  turn: 1.45,           // turning rate at full lock (rad/s)
  driftTurn: 2.05,
  driftAfter: 0.45,     // hold a hard turn this long at speed to start drifting
  boostSpeed: 1.38,     // top speed multiplier while boosting
  road: 11,             // road width, m
  aiSkill: [0.9, 0.97],
};
const KART_COLORS = [0xe8322c, 0x2f7de8, 0x2bb24c, 0xf2b01e, 0x9b4de0, 0xff7ab8];
// Karts from the Meshy community (all CC0). Logos on 4, 6 and 17 were painted over with our own
// numbers (tools/kart_repaint.py). seat = [x, y] in the model's own units: where the driver sits
// (x along the kart, front is -x) and the cockpit floor height.
const KART_MODELS = [
  { file: 'k02', name: 'Orange Blaze', css: '#ff8a1e', seat: [0.2, -0.12] },
  { file: 'k04', name: 'Red Rocket 4', css: '#e8322c', seat: [0.1, -0.2] },
  { file: 'k06', name: 'Blue Wave 6', css: '#2f7de8', seat: [0.2, -0.12] },
  { file: 'k07', name: 'Pumpkin Monster', css: '#9b4de0', seat: [0.2, -0.2] },
  { file: 'k14', name: 'Dune Buggy', css: '#ff3b30', seat: [0.1, -0.25] },
  { file: 'k17', name: 'Pink Star 17', css: '#ff7ab8', seat: [0.15, -0.18] },
  { file: 'k20', name: 'Silver Arrow', css: '#c8ccd4', seat: [0.15, -0.12] },
  { file: 'k26', name: 'Red Thunder', css: '#b0182a', seat: [0.25, -0.15] },
];
const KART_LEN = 2.5;   // every kart is scaled to this length (metres)
const kartModelCache = new Map();
function loadKartModel(i) {
  const m = KART_MODELS[i];
  if (!kartModelCache.has(i)) kartModelCache.set(i, new GLTFLoader().loadAsync(`assets/karts/${m.file}.glb`).then((g) => {
    const root = g.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const map = o.material.map || null;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
      o.material = new THREE.MeshLambertMaterial({ map, emissive: map ? 0xffffff : 0, emissiveMap: map, emissiveIntensity: 0.22, side: THREE.DoubleSide });
    });
    const b = new THREE.Box3().setFromObject(root), len = b.max.x - b.min.x, s = KART_LEN / len;
    // front of the model is -x; the game drives along +z
    const wrap = new THREE.Group(); wrap.add(root);
    root.rotation.y = Math.PI / 2; root.scale.setScalar(s); root.position.y = -b.min.y * s;
    return { wrap, seatZ: -m.seat[0] * s, floor: (m.seat[1] - b.min.y) * s };
  }));
  return kartModelCache.get(i);
}

// ------------------------------------------------------------------ renderer, scene
const canvas = document.getElementById('kart');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(IS_NEON ? 0x0c0820 : 0x1c2a52);
scene.fog = IS_NEON ? new THREE.Fog(0x0c0820, 45, 300) : new THREE.Fog(0x1c2a52, 60, 210);
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, IS_NEON ? 700 : 400);
scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x4a5470, 1.55));
const moon = new THREE.DirectionalLight(0xdfe8ff, 1.1); moon.position.set(-40, 80, 30); scene.add(moon);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ the track
// A loop through a snowy Christmas town. Sampled finely so every kart can find where it is.
const CTRL = [[0, 0], [70, -6], [128, 14], [150, 62], [126, 112], [78, 122], [52, 92], [14, 104], [-34, 140], [-86, 118], [-104, 66], [-72, 26], [-38, 4]];
const curve = IS_NEON
  ? new THREE.CatmullRomCurve3(NEON.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z).multiplyScalar(NEON.scale)), true, 'centripetal')
  : new THREE.CatmullRomCurve3(CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
const N = 1200;
const TP = [], TT = [], TN = [], TS = [];   // point, tangent, left normal, distance from the start line
{
  let s = 0, prev = null;
  for (let i = 0; i < N; i++) {
    const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N).setY(0).normalize();
    if (prev) s += p.distanceTo(prev);
    TP.push(p); TT.push(t); TN.push(new THREE.Vector3(-t.z, 0, t.x)); TS.push(s); prev = p;
  }
}
const LEN = TS[N - 1] + TP[N - 1].distanceTo(TP[0]);
const HW = KART.road / 2;
function nearest(p, hint) {
  let best = hint ?? 0, bd = Infinity;
  const span = hint == null ? N : 60;
  for (let k = -span; k <= span; k++) {
    const i = ((hint ?? 0) + k + N) % N;
    const dx = p.x - TP[i].x, dz = p.z - TP[i].z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
const idxAt = (s) => { s = ((s % LEN) + LEN) % LEN; let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (TS[m] <= s) lo = m; else hi = m - 1; } return lo; };

// road, stripes and snow banks as ribbons along the samples
function ribbon(offA, offB, y, mat) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const k = i % N, p = TP[k], n = TN[k];
    pos.push(p.x + n.x * offA, p.y + y, p.z + n.z * offA, p.x + n.x * offB, p.y + y, p.z + n.z * offB);
    const v = (i === N ? LEN : TS[k]) / 6; uv.push(0, v, 1, v);
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  mat.side = THREE.DoubleSide;
  const m = new THREE.Mesh(g, mat); scene.add(m); return m;
}
const snowMat = new THREE.MeshLambertMaterial({ color: 0xe9f0ff });
if (!IS_NEON) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), snowMat); ground.rotation.x = -Math.PI / 2; ground.position.set(20, -0.02, 70); scene.add(ground);
  // asphalt with a faint dashed centre line drawn into a small texture
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#41454f'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2, 2); }
  g.fillStyle = '#d9dde6'; g.fillRect(30, 0, 4, 128);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  ribbon(-HW, HW, 0.01, new THREE.MeshLambertMaterial({ map: tex }));
  const kerbCv = document.createElement('canvas'); kerbCv.width = 8; kerbCv.height = 64; const kg = kerbCv.getContext('2d');
  kg.fillStyle = '#e8322c'; kg.fillRect(0, 0, 8, 32); kg.fillStyle = '#ffffff'; kg.fillRect(0, 32, 8, 32);
  const kerbTex = new THREE.CanvasTexture(kerbCv); kerbTex.wrapT = THREE.RepeatWrapping; kerbTex.colorSpace = THREE.SRGBColorSpace;
  const kerb = new THREE.MeshLambertMaterial({ map: kerbTex });
  ribbon(HW, HW + 0.7, 0.02, kerb); ribbon(-HW - 0.7, -HW, 0.02, kerb);
  // snow banks just outside the kerbs
  const bank = new THREE.MeshLambertMaterial({ color: 0xf6f9ff });
  for (const side of [1, -1]) {
    const pts = []; for (let i = 0; i < N; i += 6) pts.push(TP[i].clone().addScaledVector(TN[i], side * (HW + 1.3)).setY(0.15));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 600, 0.6, 6, true), bank);
    tube.scale.y = 0.55; scene.add(tube);
  }
  // start line: a checkered strip and a gift-wrapped arch
  const chk = document.createElement('canvas'); chk.width = 128; chk.height = 16; const cg = chk.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { cg.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cg.fillRect(x * 8, y * 8, 8, 8); }
  const chkTex = new THREE.CanvasTexture(chk); chkTex.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(KART.road, 1.6), new THREE.MeshBasicMaterial({ map: chkTex }));
  line.rotation.set(-Math.PI / 2, 0, Math.atan2(-TN[0].z, TN[0].x)); line.position.copy(TP[0]).setY(0.03); scene.add(line);
  const arch = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xd8262e, emissive: 0x500000 }), gold = new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x604000 });
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6, 0.9), red); post.position.set(s * (HW + 1.2), 3, 0); arch.add(post); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(KART.road + 3.3, 1.3, 1), red); top.position.y = 6.3; arch.add(top);
  const rib = new THREE.Mesh(new THREE.BoxGeometry(KART.road + 3.4, 0.3, 1.05), gold); rib.position.y = 6.3; arch.add(rib);
  const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.6, 0.18, 40, 6), gold); bow.position.set(0, 7.4, 0); arch.add(bow);
  arch.position.copy(TP[0]); arch.rotation.y = Math.atan2(-TN[0].z, TN[0].x); scene.add(arch);
}
// Neon Orbit: glowing road of our own on top of the Meshy city, neon kerbs, a start gate
if (IS_NEON) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#1d1a2c'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(200,180,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2, 2); }
  g.fillStyle = '#e04dff'; g.fillRect(30, 0, 4, 110);
  g.fillStyle = '#4de8ff'; g.fillRect(2, 0, 3, 256); g.fillRect(59, 0, 3, 256);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  ribbon(-HW, HW, 0.12, new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }));
  const edgeA = new THREE.MeshBasicMaterial({ color: 0xe04dff }), edgeB = new THREE.MeshBasicMaterial({ color: 0x4de8ff });
  ribbon(HW, HW + 0.5, 0.14, edgeA); ribbon(-HW - 0.5, -HW, 0.14, edgeB);
  // the road's underside and sides, so the raised parts look like a bridge deck
  const deck = new THREE.MeshLambertMaterial({ color: 0x15131f });
  ribbon(-HW - 0.5, HW + 0.5, -0.5, deck);
  for (const side of [1, -1]) {
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const k = i % N, p = TP[k], n = TN[k], o = side * (HW + 0.5); pos.push(p.x + n.x * o, p.y + 0.14, p.z + n.z * o, p.x + n.x * o, p.y - 0.5, p.z + n.z * o); if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
    const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: side > 0 ? 0x5a1a78 : 0x16566a, side: THREE.DoubleSide })); scene.add(m);
  }
  // pillars under the raised road
  const pillar = new THREE.MeshLambertMaterial({ color: 0x2a2440 }), groundY = -0.165 * NEON.scale;
  for (let i = 0; i < N; i += 14) {
    const h = TP[i].y - 0.5 - groundY; if (h < 3) continue;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, h, 8), pillar); c.position.set(TP[i].x, groundY + h / 2, TP[i].z); scene.add(c);
  }
  // dark shoulder, then glowing barrier walls on both sides (sharp detail right next to the road,
  // in front of the softer Meshy city)
  const shoulder = new THREE.MeshLambertMaterial({ color: 0x100e18 });
  ribbon(HW + 0.5, HW + 1.3, 0.13, shoulder); ribbon(-HW - 1.3, -HW - 0.5, 0.13, shoulder);
  const wc = document.createElement('canvas'); wc.width = 256; wc.height = 64; const wg = wc.getContext('2d');
  wg.fillStyle = '#17142a'; wg.fillRect(0, 0, 256, 64);
  wg.fillStyle = '#231e3c'; for (let x = 0; x < 256; x += 64) wg.fillRect(x + 2, 14, 60, 36);
  wg.fillStyle = '#ffffff'; wg.fillRect(0, 0, 256, 5);
  wg.fillStyle = '#ffffff'; for (let x = 0; x < 256; x += 32) { wg.beginPath(); wg.moveTo(x + 8, 24); wg.lineTo(x + 20, 32); wg.lineTo(x + 8, 40); wg.lineTo(x + 12, 32); wg.fill(); }
  wg.fillStyle = '#ffffff'; wg.fillRect(0, 59, 256, 5);
  const wallTex = new THREE.CanvasTexture(wc); wallTex.wrapS = THREE.RepeatWrapping; wallTex.colorSpace = THREE.SRGBColorSpace; wallTex.anisotropy = 8;
  for (const side of [1, -1]) {
    const pos = [], uv = [], idx = [], o = side * (HW + 1.3); let u = 0;
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = TP[k], n = TN[k];
      if (i) u += TP[k].distanceTo(TP[(k - 1 + N) % N]) / 8;
      pos.push(p.x + n.x * o, p.y + 0.13, p.z + n.z * o, p.x + n.x * o, p.y + 1.15, p.z + n.z * o);
      uv.push(u, 0, u, 1);
      if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(idx);
    const tint = side > 0 ? 0xe04dff : 0x4de8ff;
    scene.add(new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ map: wallTex, color: tint, side: THREE.DoubleSide })));
  }
  // neon lamp posts every 24 m, alternating sides and colours
  const postMat = new THREE.MeshLambertMaterial({ color: 0x2b2740 });
  const lampA = new THREE.MeshBasicMaterial({ color: 0xff6af0 }), lampB = new THREE.MeshBasicMaterial({ color: 0x6af2ff });
  const postGeo = new THREE.CylinderGeometry(0.12, 0.16, 5.2, 6), armGeo = new THREE.BoxGeometry(0.12, 0.12, 2.0), headGeo = new THREE.BoxGeometry(0.5, 0.18, 1.3);
  const STEP = Math.max(1, Math.round(24 / (LEN / N)));
  for (let i = 0, n = 0; i < N; i += STEP, n++) {
    const side = n % 2 ? 1 : -1, p = TP[i].clone().addScaledVector(TN[i], side * (HW + 1.9)), rot = Math.atan2(-TN[i].z, TN[i].x);
    const lamp = new THREE.Group();
    const post = new THREE.Mesh(postGeo, postMat); post.position.y = 2.6; lamp.add(post);
    const arm = new THREE.Mesh(armGeo, postMat); arm.position.set(0, 5.1, 0); arm.rotation.y = Math.PI / 2; arm.position.x = -side * 0.9; lamp.add(arm);
    const head = new THREE.Mesh(headGeo, side > 0 ? lampA : lampB); head.position.set(-side * 1.8, 5.0, 0); head.rotation.y = Math.PI / 2; lamp.add(head);
    lamp.position.copy(p); lamp.rotation.y = rot; scene.add(lamp);
  }
  // glowing hoops over the road every ~150 m, and floating signs
  const hoopA = new THREE.MeshBasicMaterial({ color: 0xe04dff }), hoopB = new THREE.MeshBasicMaterial({ color: 0x4de8ff });
  const hoopGeo = new THREE.TorusGeometry(HW + 2.2, 0.28, 8, 40, Math.PI);
  const HSTEP = Math.round(150 / (LEN / N));
  for (let i = HSTEP, n = 0; i < N - HSTEP / 2; i += HSTEP, n++) {
    const h = new THREE.Mesh(hoopGeo, n % 2 ? hoopA : hoopB); h.position.copy(TP[i]); h.position.y += 0.1;
    h.rotation.y = Math.atan2(-TN[i].z, TN[i].x); scene.add(h);
  }
  const words = ['TURBO', 'NEON ORBIT', 'GO GO GO', 'BOOST', 'HOLIDAY KART', 'FASTER!', 'ZOOM'];
  for (let i = Math.round(HSTEP / 2), n = 0; i < N; i += HSTEP, n++) {
    const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 128; const g2 = c2.getContext('2d');
    g2.fillStyle = 'rgba(10,8,24,0.85)'; g2.fillRect(0, 0, 512, 128);
    const col = n % 2 ? '#ff6af0' : '#6af2ff';
    g2.strokeStyle = col; g2.lineWidth = 8; g2.strokeRect(6, 6, 500, 116);
    g2.fillStyle = col; g2.font = '900 64px system-ui, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(words[n % words.length], 256, 68);
    const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 8;
    const side = n % 2 ? 1 : -1;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: t2, side: THREE.DoubleSide }));
    sign.position.copy(TP[i]).addScaledVector(TN[i], side * (HW + 6)); sign.position.y += 6.5;
    sign.rotation.y = Math.atan2(TP[(i + 1) % N].x - TP[i].x, TP[(i + 1) % N].z - TP[i].z) + Math.PI + side * 0.35;
    scene.add(sign);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 5.4, 6), postMat); pole.position.copy(sign.position); pole.position.y -= 3.8; scene.add(pole);
  }
  // start line and a glowing gate
  const chk = document.createElement('canvas'); chk.width = 128; chk.height = 16; const cg = chk.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { cg.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cg.fillRect(x * 8, y * 8, 8, 8); }
  const chkTex = new THREE.CanvasTexture(chk); chkTex.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(KART.road, 1.6), new THREE.MeshBasicMaterial({ map: chkTex }));
  line.rotation.set(-Math.PI / 2, 0, Math.atan2(-TN[0].z, TN[0].x)); line.position.copy(TP[0]); line.position.y += 0.16; scene.add(line);
  const gate = new THREE.Group(), glowA = new THREE.MeshBasicMaterial({ color: 0xe04dff }), glowB = new THREE.MeshBasicMaterial({ color: 0x4de8ff });
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.5, 0.7), s > 0 ? glowA : glowB); post.position.set(s * (HW + 1), 3.25, 0); gate.add(post); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(KART.road + 2.7, 0.9, 0.8), glowA); top.position.y = 6.6; gate.add(top);
  gate.position.copy(TP[0]); gate.rotation.y = Math.atan2(-TN[0].z, TN[0].x); scene.add(gate);
  const NS = NEON.scale, GY = NEON.groundY * NS;
  const neonMat = (map, glow = 0.3) => {
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
    return new THREE.MeshLambertMaterial({ map, emissive: map ? 0xffffff : 0, emissiveMap: map, emissiveIntensity: glow });
  };
  // clean dark ground with a faint glowing grid, under everything
  {
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d');
    gx.fillStyle = '#0d0b16'; gx.fillRect(0, 0, 128, 128);
    gx.strokeStyle = '#3a2a66'; gx.lineWidth = 2; gx.strokeRect(1, 1, 126, 126);
    const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(90, 90); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: gt }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = GY; scene.add(ground);
  }
  // real water in the lake: deep blue with moving pink and cyan shimmer
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, fogColor: { value: scene.fog.color }, fogNear: { value: scene.fog.near }, fogFar: { value: scene.fog.far } },
    vertexShader: 'varying vec3 wp; varying float vd; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); wp = w.xyz; vec4 mv = viewMatrix * w; vd = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float t; uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 wp; varying float vd;
      void main(){
        vec2 p = wp.xz * 0.35;
        float w = sin(p.x * 3.1 + t * 0.9) * 0.5 + sin(p.y * 2.3 - t * 0.7) * 0.5 + sin((p.x + p.y) * 5.7 + t * 1.6) * 0.35;
        float band = smoothstep(1.0, 1.25, w);
        vec3 c = vec3(0.02, 0.04, 0.12) + vec3(0.03, 0.06, 0.14) * (w * 0.5 + 0.5);
        c += mix(vec3(0.9, 0.3, 1.0), vec3(0.3, 0.95, 1.0), step(0.0, sin(p.x * 0.15 + p.y * 0.1))) * band * 0.45;
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear, fogFar, vd)), 1.0);
      }`,
  });
  const gl = new GLTFLoader();
  gl.load(NEON.lake, (g) => { g.scene.traverse((o) => { if (o.isMesh) o.material = waterMat; }); g.scene.scale.setScalar(NS); g.scene.position.y = 0.3; scene.add(g.scene); neonWater = waterMat; }, undefined, (e) => console.warn('lake', e));
  // the Meshy ground and roads (its blobby buildings were cut away)
  gl.load(NEON.model, (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.material = neonMat(o.material.map, 0.42); o.material.side = THREE.DoubleSide; } });
    g.scene.scale.setScalar(NS); scene.add(g.scene); neonCity = g.scene;
  }, undefined, (e) => console.warn('neon ground', e));
  // the big ring, rebuilt as a clean glowing structure, with a corkscrew round the spiral tower
  {
    const R = NEON.ring, cx = R.x * NS, cz = R.z * NS, ry = R.y * NS, rr = R.r * NS;
    const glowP = new THREE.MeshBasicMaterial({ color: 0xe04dff }), glowC = new THREE.MeshBasicMaterial({ color: 0x4de8ff }), dark = new THREE.MeshLambertMaterial({ color: 0x241f3a });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 2.2, 10, 96), dark); ring.rotation.x = Math.PI / 2; ring.position.set(cx, ry, cz); scene.add(ring);
    for (const [o, m] of [[2.3, glowP], [-2.3, glowC]]) { const e = new THREE.Mesh(new THREE.TorusGeometry(rr + o, 0.35, 6, 96), m); e.rotation.x = Math.PI / 2; e.position.set(cx, ry + 1.6, cz); scene.add(e); }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      const j = nearest(new THREE.Vector3(x, 0, z)); if (Math.hypot(x - TP[j].x, z - TP[j].z) < HW + 4) continue;   // keep the road clear
      const h = ry - GY, col = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, h, 10), dark); col.position.set(x, GY + h / 2, z); scene.add(col);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), i % 2 ? glowP : glowC); strip.position.set(x + Math.cos(a) * 1.5, GY + h / 2, z + Math.sin(a) * 1.5); scene.add(strip);
    }
    const helix = new THREE.Curve(); helix.getPoint = (u, v = new THREE.Vector3()) => v.set(cx + Math.cos(u * Math.PI * 7) * 26, GY + 2 + u * (ry - GY - 2), cz + Math.sin(u * Math.PI * 7) * 26);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(helix, 400, 1.4, 8, false), dark));
    const helix2 = new THREE.Curve(); helix2.getPoint = (u, v = new THREE.Vector3()) => v.set(cx + Math.cos(u * Math.PI * 7) * 27.6, GY + 3 + u * (ry - GY - 2), cz + Math.sin(u * Math.PI * 7) * 27.6);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(helix2, 400, 0.3, 5, false), glowP));
  }
  // Meshy community buildings, each drawn once per model with instancing
  {
    const by = {}; NEON.buildings.forEach((b) => { (by[b[0]] ||= []).push(b); });
    for (const [name, list] of Object.entries(by)) {
      gl.load(`assets/city/${name}.glb`, (g) => {
        g.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        const base = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          const inst = new THREE.InstancedMesh(o.geometry, neonMat(o.material.map, 0.32), list.length);
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
          list.forEach(([, x, y, z, turn, h], i) => {
            const s = h / size.y; q.setFromAxisAngle(up, turn); sc.setScalar(s);
            m.compose(new THREE.Vector3(x, y, z), q, sc).multiply(base).multiply(o.matrixWorld);
            inst.setMatrixAt(i, m);
          });
          inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); scene.add(inst);
        });
        neonBuildings++;
      }, undefined, (e) => console.warn('building', name, e));
    }
  }
}
// boost pads: glowing arrows on the road
const PADS = [0.18, 0.47, 0.74].map((f) => ({ s: f * LEN, lat: [-2.5, 2.5, 0][Math.round(f * 10) % 3] }));
{
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const g = cv.getContext('2d');
  g.fillStyle = '#0a2a5a'; g.fillRect(0, 0, 64, 96); g.fillStyle = '#5ff2ff';
  for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(8, 30 + k * 26); g.lineTo(32, 8 + k * 26); g.lineTo(56, 30 + k * 26); g.lineTo(56, 40 + k * 26); g.lineTo(32, 18 + k * 26); g.lineTo(8, 40 + k * 26); g.fill(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.95 });
  for (const pad of PADS) {
    const i = idxAt(pad.s), m = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.5), mat);
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(-TT[i].x, -TT[i].z));   // arrows point along the road
    m.position.copy(TP[i]).addScaledVector(TN[i], pad.lat); m.position.y += 0.05; scene.add(m);
    pad.i = i;
  }
}
// the town: houses with warm windows and lights, pines, lamps, a giant tree in the middle
if (!IS_NEON) {
  const wallCols = [0xc9a27e, 0x9fb7c9, 0xd8c7a6, 0xb07a6a, 0xa8b89a, 0xe0d6c8];
  const roof = new THREE.MeshLambertMaterial({ color: 0xf1f5ff }), win = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const bulbCols = [0xff4a4a, 0x4aff7a, 0x4ab4ff, 0xffd24a];
  const roofGeo = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1); roofGeo.rotateY(Math.PI / 4);
  const bulbGeo = new THREE.SphereGeometry(0.12, 6, 4);
  const bulbMats = bulbCols.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4428 }), pine = new THREE.MeshLambertMaterial({ color: 0x2f6b45 });
  const free = (x, z, r) => { const i = nearest(new THREE.Vector3(x, 0, z)); return Math.hypot(x - TP[i].x, z - TP[i].z) > HW + r; };
  let rnd = 9; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i += 22) {
    for (const side of [1, -1]) {
      if (R() < 0.25) continue;
      const d = HW + 9 + R() * 6, p = TP[i].clone().addScaledVector(TN[i], side * d);
      const w = 7 + R() * 4, dep = 6 + R() * 3, h = 4 + R() * 2.5;
      if (!free(p.x, p.z, Math.max(w, dep) / 2 + 3)) continue;
      const house = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), new THREE.MeshLambertMaterial({ color: wallCols[Math.floor(R() * wallCols.length)] }));
      body.position.y = h / 2; house.add(body);
      const rf = new THREE.Mesh(roofGeo, roof); rf.scale.set(w * 0.78, 2.6, dep * 0.78); rf.position.y = h + 1.3; house.add(rf);
      for (let k = -1; k <= 1; k += 2) { const wn = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), win); wn.position.set(k * w * 0.25, h * 0.55, dep / 2 + 0.02); house.add(wn); }
      const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1), new THREE.MeshLambertMaterial({ color: 0x7a2a1c })); door.position.set(0, 1.05, dep / 2 + 0.02); house.add(door);
      for (let b = 0; b < 10; b++) { const bl = new THREE.Mesh(bulbGeo, bulbMats[b % 4]); bl.position.set(-w / 2 + (b + 0.5) * w / 10, h - 0.1 - Math.sin(b * 0.9) * 0.15, dep / 2 + 0.15); house.add(bl); }
      house.position.copy(p); house.lookAt(TP[i].x, 0, TP[i].z); scene.add(house);
    }
    if (i % 44 === 0) for (const side of [1, -1]) {
      const p = TP[i].clone().addScaledVector(TN[i], side * (HW + 3.2));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.5, 6), new THREE.MeshLambertMaterial({ color: 0x2a2f3a })); post.position.copy(p).setY(2.25); scene.add(post);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c0 })); lamp.position.copy(p).setY(4.6); scene.add(lamp);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 6, 14), pine); wreath.position.copy(p).setY(3.4); wreath.lookAt(TP[i].x, 3.4, TP[i].z); scene.add(wreath);
    }
  }
  for (let k = 0; k < 140; k++) {
    const x = -160 + R() * 360, z = -60 + R() * 260;
    if (!free(x, z, 3)) continue;
    const s = 0.9 + R() * 0.9;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.32 * s, 1.4 * s, 5), trunk); t.position.set(x, 0.7 * s, z); scene.add(t);
    for (let j = 0; j < 3; j++) { const c = new THREE.Mesh(new THREE.ConeGeometry((2 - j * 0.5) * s, 2.1 * s, 7), pine); c.position.set(x, (1.9 + j * 1.2) * s, z); scene.add(c); }
  }
  // the town's giant Christmas tree in the middle of the loop
  const big = new THREE.Group();
  for (let j = 0; j < 5; j++) { const c = new THREE.Mesh(new THREE.ConeGeometry(7 - j * 1.25, 5, 10), pine); c.position.y = 3 + j * 3.3; big.add(c); }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), new THREE.MeshBasicMaterial({ color: 0xffe066 })); star.position.y = 20.5; big.add(star);
  for (let b = 0; b < 90; b++) { const a = b * 2.4, y = 1.5 + (b / 90) * 16, r = 6.6 * (1 - (y - 1) / 19); const bl = new THREE.Mesh(bulbGeo, bulbMats[b % 4]); bl.scale.setScalar(2.2); bl.position.set(Math.cos(a) * r, y, Math.sin(a) * r); big.add(bl); }
  big.position.set(22, 0, 60); scene.add(big);
}
// Phones draw a few big meshes much faster than a thousand small ones: merge the town's
// scenery by material (it never moves).
let drawCallsBefore = 0, neonCity = null, neonWater = null, neonBuildings = 0;
{
  scene.updateMatrixWorld(true);
  const groups = new Map(), drop = [];
  scene.traverse((o) => {
    if (!o.isMesh || o === undefined) return;
    drawCallsBefore++;
    const g = o.geometry.index ? o.geometry : null;
    if (!g || !g.attributes.normal || !g.attributes.uv) return;
    const key = o.material.uuid;
    if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [] });
    const c = g.clone(); c.applyMatrix4(o.matrixWorld);
    for (const name of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(name)) c.deleteAttribute(name);
    groups.get(key).geos.push(c); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const { mat, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (merged) { const m = new THREE.Mesh(merged, mat); m.matrixAutoUpdate = false; scene.add(m); }
    geos.forEach((g) => g.dispose());
  }
}
// the family house by the start line
if (!IS_NEON) new GLTFLoader().load('assets/house.glb', (g) => {
  const model = g.scene;
  model.traverse((o) => { if (!o.isMesh) return; const old = o.material; if (old.name === 'Doorway') { o.material = new THREE.MeshBasicMaterial({ color: 0x1a0e07 }); return; } o.material = new THREE.MeshLambertMaterial({ map: old.map, color: old.map ? 0xffffff : old.color, emissive: old.map ? 0xffffff : 0, emissiveMap: old.map || null, emissiveIntensity: 0.3 }); });
  model.scale.setScalar(9.5);
  const holder = new THREE.Group(); holder.add(model); scene.add(holder);
  const box = new THREE.Box3().setFromObject(model); model.position.y -= box.min.y;
  const i = idxAt(LEN - 30), p = TP[i].clone().addScaledVector(TN[i], -(HW + 14));
  holder.position.copy(p); holder.lookAt(TP[i].x, 0, TP[i].z);
}, undefined, () => {});
// falling snow around the camera
const flakes = (() => {
  const M = 900, pos = new Float32Array(M * 3);
  for (let i = 0; i < M; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = Math.random() * 25; pos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false }));
  p.visible = !IS_NEON; scene.add(p); return p;
})();
function updateSnow(dt) {
  const a = flakes.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (1.6 + (i % 5) * 0.3); if (y < 0) y += 25; a.setY(i, y); }
  a.needsUpdate = true;
  flakes.position.set(camera.position.x, 0, camera.position.z);
}

// ------------------------------------------------------------------ karts and drivers
const V = () => new THREE.Vector3();
function buildKart(color) {
  const k = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ color }), dark = new THREE.MeshLambertMaterial({ color: 0x23262e }), chrome = new THREE.MeshLambertMaterial({ color: 0xc8ccd4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.32, 2.1), paint); body.position.y = 0.38; k.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.7), paint); nose.position.set(0, 0.42, 1.15); nose.rotation.x = 0.25; k.add(nose);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.18), dark); bumper.position.set(0, 0.3, 1.5); k.add(bumper);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.18), dark); seat.position.set(0, 0.75, -0.62); seat.rotation.x = -0.25; k.add(seat);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.32), paint); wing.position.set(0, 0.62, -1.12); k.add(wing);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), dark); column.position.set(0, 0.68, 0.45); column.rotation.x = -0.9; k.add(column);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14), dark); wheel.position.set(0, 0.86, 0.3); wheel.rotation.x = -0.7; k.add(wheel);
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.28, 14); tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.3, 8); hubGeo.rotateZ(Math.PI / 2);
  for (const [x, z, front] of [[-0.82, 0.78, 1], [0.82, 0.78, 1], [-0.85, -0.75, 0], [0.85, -0.75, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.3, z); k.add(pivot);
    const t = new THREE.Mesh(tireGeo, dark); t.add(new THREE.Mesh(hubGeo, chrome)); pivot.add(t);
    wheels.push({ pivot, t, front });
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.9 });
  const flames = [];
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 8), flameMat); f.rotation.x = -Math.PI / 2; f.position.set(s * 0.32, 0.45, -1.35); f.visible = false; k.add(f); flames.push(f); }
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x66c8ff, transparent: true, opacity: 0.95 });
  const sparks = [];
  for (const s of [-1, 1]) { const sp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), sparkMat); sp.position.set(s * 0.85, 0.12, -0.9); sp.visible = false; k.add(sp); sparks.push(sp); }
  const parts = [...k.children];   // the code-built body, hidden when a Meshy kart arrives
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.6), new THREE.MeshBasicMaterial({ color: 0x202838, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; k.add(shadow);
  return { group: k, wheel, wheels, flames, flameMat, sparks, sparkMat, parts };
}
// sitting at the wheel: thighs forward, shins down to the pedals, hands on the wheel
const SIT_POSE = {
  hipsDrop: 0.42,
  aims: [
    ['Spine', 'Spine1', [0, 1, -0.18]], ['Spine1', 'Spine2', [0, 1, -0.12]], ['Spine2', 'Neck', [0, 1, 0.02]], ['Neck', 'Head', [0, 1, 0.12]],
    ['LeftUpLeg', 'LeftLeg', [0.16, 0.12, 1]], ['LeftLeg', 'LeftFoot', [0.02, -0.45, 0.9]], ['LeftFoot', 'LeftToeBase', [0, 0.7, 0.7]],
    ['RightUpLeg', 'RightLeg', [-0.16, 0.12, 1]], ['RightLeg', 'RightFoot', [-0.02, -0.45, 0.9]], ['RightFoot', 'RightToeBase', [0, 0.7, 0.7]],
    ['LeftArm', 'LeftForeArm', [0.3, -0.5, 0.82]], ['LeftForeArm', 'LeftHand', [-0.28, 0.05, 1]],
    ['RightArm', 'RightForeArm', [-0.3, -0.5, 0.82]], ['RightForeArm', 'RightHand', [0.28, 0.05, 1]],
  ],
};
const gltfCache = new Map();
const loadGLTF = (url) => { if (!gltfCache.has(url)) gltfCache.set(url, new GLTFLoader().loadAsync(url)); return gltfCache.get(url); };
const karts = [];
function makeKart(id, { name, bot, color, model }) {
  const kb = buildKart(color);
  scene.add(kb.group);
  const k = {
    id, name, bot, ...kb, model, body: null, seat: { z: -0.42, floor: 0.42 }, pos: kb.group.position, heading: 0, speed: 0, steer: 0, lean: 0,
    idx: 0, lap: 0, passedHalf: false, dist: 0, finished: false, time: 0, place: 0,
    drift: 0, driftT: 0, hard: 0, boost: 0, offroad: false, mixer: null, driver: null, ready: null,
    ai: { skill: KART.aiSkill[0] + Math.random() * (KART.aiSkill[1] - KART.aiSkill[0]), lane: (Math.random() - 0.5) * 5, laneT: 0 },
  };
  const h = HEIGHT[id] || 1.72;
  const bodyReady = model == null ? Promise.resolve() : setKartBody(k, model).catch((e) => console.warn('kart model', e));
  k.ready = Promise.all([loadGLTF(FAMILY[id].url), bodyReady]).then(([g]) => {
    const model = cloneSkinned(g.scene);
    model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const holder = new THREE.Group(); holder.add(model);
    const b = skinnedBounds(model), s = (h * 0.92) / Math.max(0.01, b.max.y - b.min.y);
    model.scale.setScalar(s); model.position.y = -b.min.y * s;
    const idle = (g.animations || []).find((cl) => /idle/i.test(cl.name));
    const sit = samplePose(model, SIT_POSE, idle ? { clip: idle, time: 0 } : undefined);
    if (sit) {
      const mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(clipFromPoses('KartSit', [{ t: 0, pose: sit }, { t: 1, pose: sit }])).play();
      mixer.update(0); k.mixer = mixer;
    }
    model.updateWorldMatrix(true, true);
    const sb = skinnedBounds(model);
    k.driverLow = sb.min.y;
    holder.position.set(0, k.seat.floor - sb.min.y, k.seat.z);
    kb.group.add(holder); k.driver = holder;
    return k;
  });
  karts.push(k);
  return k;
}
// put Meshy kart number i under kart k (or back to the code-built one with i = null)
async function setKartBody(k, i) {
  k.model = i;
  if (k.body) { k.group.remove(k.body); k.body = null; }
  if (i == null) { k.parts.forEach((p) => { p.visible = true; }); k.seat = { z: -0.42, floor: 0.42 }; }
  else {
    const m = await loadKartModel(i);
    if (k.model !== i) return;   // changed again while loading
    k.body = m.wrap.clone(true); k.group.add(k.body);
    k.parts.forEach((p) => { p.visible = false; });
    k.seat = { z: m.seatZ, floor: m.floor };
  }
  if (k.driver) k.driver.position.set(0, k.seat.floor - k.driverLow, k.seat.z);
  k.css = KART_MODELS[i]?.css || k.css;
}

// ------------------------------------------------------------------ driving
const WRAP = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function drive(k, steer, dt) {
  // steering and drifting
  k.steer += (steer - k.steer) * Math.min(1, dt * 9);
  const fast = k.speed > 11;
  if (!k.drift) {
    k.hard = Math.abs(k.steer) > 0.6 && fast ? k.hard + dt : 0;
    if (k.hard > KART.driftAfter) { k.drift = Math.sign(k.steer); k.driftT = 0; }
  } else {
    k.driftT += dt;
    if (Math.sign(k.steer) !== k.drift || Math.abs(k.steer) < 0.25 || !fast) {
      // let go of a drift: the longer it was, the bigger the boost
      if (k.driftT > 2.2) { k.boost = Math.max(k.boost, 1.6); if (!k.bot) toastUp('Super boost!'); }
      else if (k.driftT > 1.0) k.boost = Math.max(k.boost, 0.9);
      k.drift = 0; k.driftT = 0; k.hard = 0;
    }
  }
  const rate = k.drift ? KART.driftTurn * (0.55 + 0.45 * Math.abs(k.steer)) * k.drift : KART.turn * k.steer;
  k.heading += rate * Math.min(1, k.speed / 9) * dt;
  // speed
  k.boost = Math.max(0, k.boost - dt);
  for (const pad of PADS) {
    const d = Math.abs(((k.dist % LEN) - pad.s + LEN * 1.5) % LEN - LEN / 2);
    if (d < 2.4) { const lat = (k.pos.clone().sub(TP[pad.i])).dot(TN[pad.i]); if (Math.abs(lat - pad.lat) < 1.7) { if (k.boost < 0.5 && !k.bot) toastUp('Boost!'); k.boost = Math.max(k.boost, 1.1); } }
  }
  let top = KART.top * (k.boost > 0 ? KART.boostSpeed : 1) * (k.offroad ? 0.6 : 1) * (k.bot ? k.ai.skill * k.ai.rubber : 1);
  if (k.finished && !k.bot) top *= 0.5;
  k.speed += (top - k.speed) * Math.min(1, dt * (k.boost > 0 ? 3 : KART.accel));
  // move, sliding a little sideways while drifting
  const dir = V().set(Math.sin(k.heading), 0, Math.cos(k.heading));
  if (k.drift) dir.applyAxisAngle(V().set(0, 1, 0), -k.drift * 0.22);
  k.pos.addScaledVector(dir, k.speed * dt);
  // keep to the road: the snow banks push you back and slow you down
  k.idx = nearest(k.pos, k.idx);
  const gy = TP[k.idx].y;
  k.pos.y = k.pos.y === 0 && gy !== 0 ? gy : k.pos.y + (gy - k.pos.y) * Math.min(1, dt * 14);
  const off = k.pos.clone().sub(TP[k.idx]).setY(0), lat = off.dot(TN[k.idx]), lim = HW + 0.4;
  k.offroad = Math.abs(lat) > HW;
  if (Math.abs(lat) > lim) {
    k.pos.addScaledVector(TN[k.idx], (Math.sign(lat) * lim - lat));
    k.speed *= Math.pow(0.35, dt);
    const tang = Math.atan2(TT[k.idx].x, TT[k.idx].z);
    k.heading += WRAP(tang - k.heading) * Math.min(1, dt * 3);
  }
  // laps: crossing the start line forwards counts, but only after going round past halfway
  const prog = TS[k.idx] + off.dot(TT[k.idx]);
  if (TS[k.idx] > LEN * 0.4 && TS[k.idx] < LEN * 0.6) k.passedHalf = true;
  const prev = k.dist - k.lap * LEN;
  if (prev > LEN * 0.8 && prog < LEN * 0.2) { if (k.passedHalf || k.lap === 0) { k.lap++; k.passedHalf = false; onLap(k); } }
  else if (prev < LEN * 0.2 && prog > LEN * 0.8 && k.lap > 0) k.lap--;
  k.dist = k.lap * LEN + prog;
}
function steerAI(k, dt) {
  k.ai.laneT -= dt;
  if (k.ai.laneT <= 0) { k.ai.laneT = 2 + Math.random() * 3; k.ai.lane = THREE.MathUtils.clamp(k.ai.lane + (Math.random() - 0.5) * 3, -3, 3); }
  const look = 10 + k.speed * 0.45, i = idxAt(TS[k.idx] + look);
  const target = TP[i].clone().addScaledVector(TN[i], k.ai.lane);
  // aim for a boost pad that's coming up
  for (const pad of PADS) { const ahead = ((pad.s - TS[k.idx]) + LEN) % LEN; if (ahead > 6 && ahead < 30) { target.copy(TP[pad.i]).addScaledVector(TN[pad.i], pad.lat); break; } }
  const want = Math.atan2(target.x - k.pos.x, target.z - k.pos.z);
  return THREE.MathUtils.clamp(WRAP(want - k.heading) * 2.4, -1, 1);
}
function bump() {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = 1.7;
    if (d > 0 && d < min) {
      const k = (min - d) / 2 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
      const slow = Math.min(a.speed, b.speed) * 0.04; a.speed -= slow; b.speed -= slow;
    }
  }
}
function pose(k, dt) {
  const g = k.group;
  g.rotation.y = k.heading + (k.drift ? k.drift * 0.38 : 0);
  k.lean += ((k.drift ? -k.drift * 0.08 : -k.steer * 0.05) - k.lean) * Math.min(1, dt * 6);
  g.rotation.z = k.lean;
  // nose up on the way up a ramp
  const a = TP[(k.idx + 4) % N], b = TP[(k.idx - 4 + N) % N], run = Math.hypot(a.x - b.x, a.z - b.z) || 1;
  g.rotation.order = 'YXZ'; g.rotation.x += (-Math.atan2(a.y - b.y, run) - g.rotation.x) * Math.min(1, dt * 8);
  for (const w of k.wheels) { w.t.rotation.x += k.speed * dt / 0.3; if (w.front) w.pivot.rotation.y = k.steer * 0.45; }
  k.wheel.rotation.z = -k.steer * 1.2;
  const fl = k.boost > 0; k.flames.forEach((f) => { f.visible = fl; f.scale.y = 0.7 + Math.random() * 0.6; });
  const sp = !!k.drift && k.driftT > 0.3;
  k.sparkMat.color.setHex(k.driftT > 2.2 ? 0xff9a2a : k.driftT > 1.0 ? 0x66c8ff : 0xffffff);
  k.sparks.forEach((s, i) => { s.visible = sp && (i === 0 ? k.drift > 0 : k.drift < 0) !== false; s.position.x = (i ? 0.85 : -0.85); s.scale.setScalar(0.7 + Math.random() * 0.8); });
  k.mixer?.update(dt);
}

// ------------------------------------------------------------------ input: keys, two thumbs, or tilting the phone
const input = { left: false, right: false, keys: new Set(), tilt: false, tiltV: 0 };
const pads = { l: document.getElementById('steer-l'), r: document.getElementById('steer-r') };
const touches = new Map();
function touchSide(e, down) {
  if (down) touches.set(e.pointerId, e.clientX < innerWidth / 2 ? 'l' : 'r'); else touches.delete(e.pointerId);
  const v = [...touches.values()]; input.left = v.includes('l'); input.right = v.includes('r');
  pads.l.classList.toggle('on', input.left); pads.r.classList.toggle('on', input.right);
}
canvas.addEventListener('pointerdown', (e) => { if (state === 'race' || state === 'count') touchSide(e, true); });
addEventListener('pointerup', (e) => touchSide(e, false)); addEventListener('pointercancel', (e) => touchSide(e, false));
addEventListener('keydown', (e) => input.keys.add(e.code)); addEventListener('keyup', (e) => input.keys.delete(e.code));
document.getElementById('tilt').addEventListener('click', async (e) => {
  e.stopPropagation();
  if (!input.tilt && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
    try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') { toastUp('Tilt needs permission'); return; } } catch { toastUp('Tilt is not available'); return; }
  }
  input.tilt = !input.tilt;
  e.target.textContent = input.tilt ? '\u{1F4F1} Tilt: ON' : '\u{1F4F1} Tilt: OFF';
});
addEventListener('deviceorientation', (e) => {
  if (!input.tilt) return;
  const landscape = Math.abs(window.orientation || screen.orientation?.angle || 0) === 90;
  const v = landscape ? (e.beta || 0) * Math.sign(window.orientation || screen.orientation?.angle || 1) : (e.gamma || 0);
  input.tiltV = THREE.MathUtils.clamp(v / 28, -1, 1);
});
function playerSteer() {
  const k = input.keys;
  let s = 0;
  if (input.left || k.has('ArrowLeft') || k.has('KeyA')) s += 1;
  if (input.right || k.has('ArrowRight') || k.has('KeyD')) s -= 1;
  if (input.tilt) s -= input.tiltV;
  if (globalThis.__kartSteer !== undefined) s = globalThis.__kartSteer;
  return THREE.MathUtils.clamp(s, -1, 1);
}

// ------------------------------------------------------------------ HUD
const $ = (id) => document.getElementById(id);
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function toastUp(text) { const el = document.createElement('div'); el.className = 'pop'; el.textContent = text; document.body.appendChild(el); setTimeout(() => el.remove(), 900); }
const mini = $('mini').getContext('2d');
const box = (() => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of TP) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); } return { x0: a, x1: b, z0: c, z1: d }; })();
function drawMini() {
  const W = mini.canvas.width, H = mini.canvas.height, pad = 10, s = Math.min((W - 2 * pad) / (box.x1 - box.x0), (H - 2 * pad) / (box.z1 - box.z0));
  const X = (x) => pad + (x - box.x0) * s, Z = (z) => pad + (z - box.z0) * s;
  mini.clearRect(0, 0, W, H);
  mini.strokeStyle = 'rgba(255,255,255,0.85)'; mini.lineWidth = 5; mini.beginPath();
  for (let i = 0; i <= N; i += 8) { const p = TP[i % N]; if (i) mini.lineTo(X(p.x), Z(p.z)); else mini.moveTo(X(p.x), Z(p.z)); }
  mini.closePath(); mini.stroke();
  for (const k of [...karts].reverse()) { mini.fillStyle = k.css; mini.beginPath(); mini.arc(X(k.pos.x), Z(k.pos.z), k === player ? 6 : 4.5, 0, Math.PI * 2); mini.fill(); if (k === player) { mini.strokeStyle = '#fff'; mini.lineWidth = 2; mini.stroke(); } }
}
function hud() {
  if (!player) return;
  $('lap').textContent = `Lap ${Math.min(KART.laps, Math.max(1, player.lap))}/${KART.laps}`;
  $('place').textContent = ord(player.place);
  $('time').textContent = fmt(raceTime);
  $('board').innerHTML = [...karts].sort((a, b) => a.place - b.place).map((k) => `<div${k === player ? ' class="me"' : ''}><span style="color:${k.css}">\u25CF</span> ${esc(k.name)}</div>`).join('');
}

// ------------------------------------------------------------------ the race
let state = 'loading', player = null, raceTime = 0, countT = 0, results = [];
function onLap(k) {
  if (k.lap > KART.laps && !k.finished) {
    k.finished = true; k.time = raceTime; results.push(k);
    if (k === player) finish();
  } else if (k === player && k.lap > 1 && state === 'race') toastUp(k.lap === KART.laps ? 'Final lap!' : `Lap ${k.lap}`);
}
function places() {
  const order = [...karts].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.time - b.time : b.dist - a.dist));
  order.forEach((k, i) => { k.place = i + 1; });
}
function grid() {
  karts.forEach((k, i) => {
    const s = LEN - 7 - Math.floor(i / 2) * 6.5, j = idxAt(s), side = i % 2 ? -2.4 : 2.4;
    k.pos.copy(TP[j]).addScaledVector(TN[j], side); k.heading = Math.atan2(TT[j].x, TT[j].z);
    k.idx = j; k.lap = 0; k.dist = TS[j]; k.speed = 0; k.boost = 0; k.drift = 0; k.finished = false; k.time = 0; k.passedHalf = false;
    k.ai.rubber = 1;
  });
  results = []; raceTime = 0; places();
}
const rivals = Object.keys(FAMILY).filter((id) => id !== myId).sort(() => Math.random() - 0.5).slice(0, 3);
let myKart = +ls('holidayKartPick', '0'); if (!(myKart >= 0 && myKart < KART_MODELS.length)) myKart = 0;
const others = () => KART_MODELS.map((_, i) => i).filter((i) => i !== myKart).sort(() => Math.random() - 0.5);
const rivalKarts = others();
player = makeKart(myId, { name: me?.name || FAMILY[myId].name, bot: false, color: KART_COLORS[0], model: myKart });
rivals.forEach((id, i) => makeKart(id, { name: FAMILY[id].name, bot: true, color: KART_COLORS[i + 1], model: rivalKarts[i] }));
karts.forEach((k) => { k.css = KART_MODELS[k.model].css; });
grid();
const whoText = () => `You're ${player.name}${player.name !== FAMILY[myId].name ? ` (${FAMILY[myId].name})` : ''} in the ${KART_MODELS[myKart].name}, racing ${rivals.map((id) => FAMILY[id].name).join(', ')}.`;
// kart picker: tap one to drive it; the computer drivers take other karts
function drawPicker() {
  $('pick').innerHTML = KART_MODELS.map((m, i) => `<button type="button" data-k="${i}" class="${i === myKart ? 'on' : ''}"><span style="background:${m.css}"></span>${esc(m.name)}</button>`).join('');
}
drawPicker();
document.querySelectorAll('#tracks [data-t]').forEach((b) => {
  b.classList.toggle('on', b.dataset.t === TRACK);
  b.addEventListener('click', () => {
    if (b.dataset.t === TRACK) return;
    try { localStorage.setItem('holidayKartTrack', b.dataset.t); } catch (err) { /* private mode */ }
    const u = new URL(location.href); u.searchParams.set('track', b.dataset.t); location.href = u.href;
  });
});
$('how-track').textContent = IS_NEON ? '2 laps round the neon city, up the ramp under the big ring and down the S-bends.' : '3 laps through the Christmas town.';
$('pick').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b || state !== 'ready') return;
  const i = +b.dataset.k; if (i === myKart) return;
  // a computer driver in that kart swaps with you
  const taker = karts.find((k) => k !== player && k.model === i);
  if (taker) { setKartBody(taker, myKart); taker.css = KART_MODELS[myKart].css; }
  myKart = i; try { localStorage.setItem('holidayKartPick', String(i)); } catch (err) { /* private mode */ }
  setKartBody(player, i); player.css = KART_MODELS[i].css;
  drawPicker(); $('who').textContent = whoText();
});
Promise.all(karts.map((k) => k.ready)).then(() => {
  $('who').textContent = whoText();
  $('go').disabled = false; $('go').textContent = 'Start the race';
  state = 'ready';
}).catch((e) => { $('who').textContent = 'Could not load the family. Check the internet and try again.'; console.error(e); });
function start() {
  if (state !== 'ready' && state !== 'over') return;
  grid();
  $('intro').classList.add('hidden'); $('result').classList.add('hidden'); $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden');
  state = 'count'; countT = 3.99; hud();
}
function finish() {
  state = 'over';
  places();
  setTimeout(() => {
    // the others finish where they are now
    const order = [...karts].sort((a, b) => a.place - b.place);
    $('res-title').textContent = player.place === 1 ? 'You win! \u{1F3C6}' : `You came ${ord(player.place)}!`;
    $('res-board').innerHTML = order.map((k) => `<div${k === player ? ' class="me"' : ''}><span><b>${ord(k.place)}</b> &nbsp;<span style="color:${k.css}">\u25CF</span> ${esc(k.name)}</span><span>${k.finished ? fmt(k.time) : '\u2014'}</span></div>`).join('');
    $('result').classList.remove('hidden'); $('controls').classList.add('hidden');
  }, 1500);
}
$('go').addEventListener('click', start);
$('again').addEventListener('click', start);
const home = () => { location.href = new URL('./', location.href).href; };
$('back').addEventListener('click', home); $('home').addEventListener('click', home);

// chase camera
const camPos = V(), camLook = V();
let camInit = false;
function updateCamera(dt) {
  const fix = globalThis.__kartCamFix;   // tests: look at a kart from a set spot
  if (fix) { const k = karts[fix.i], [r, u, f] = fix.off, h = k.heading; camera.position.copy(k.pos).add(V().set(r * Math.cos(h) + f * Math.sin(h), u, -r * Math.sin(h) + f * Math.cos(h))); camera.lookAt(k.pos.x, k.pos.y + 0.6, k.pos.z); return; }
  const k = player, f = V().set(Math.sin(k.heading), 0, Math.cos(k.heading));
  const portrait = camera.aspect < 0.8;
  const back = portrait ? 7.5 : 6.2, up = portrait ? 3.6 : 2.9;
  const want = k.pos.clone().addScaledVector(f, -back).setY(k.pos.y + up), look = k.pos.clone().addScaledVector(f, 6).setY(k.pos.y + 1.1);
  if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true; }
  camPos.lerp(want, Math.min(1, dt * 5)); camLook.lerp(look, Math.min(1, dt * 8));
  camera.position.copy(camPos); camera.lookAt(camLook);
  const fov = (portrait ? 74 : 66) + (k.boost > 0 ? 8 : 0);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
}

let last = performance.now(), hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000) * (globalThis.__kartSpeed || 1); last = now;
  updateSnow(dt);
  if (state === 'count') {
    countT -= dt;
    const n = Math.ceil(countT - 1);
    $('count').classList.toggle('hidden', countT <= 0.6 && countT > 0 ? false : countT <= 0);
    $('count').textContent = countT > 1 ? String(n) : 'GO!';
    $('lights').className = `lights l${Math.max(0, Math.min(3, 4 - Math.ceil(countT)))}`;
    if (countT <= 1) { state = 'race'; }
  }
  if (state === 'race' || state === 'over') {
    raceTime += state === 'race' ? dt : 0;
    if (state === 'race' && countT > -1) { countT -= dt; if (countT <= 0.2) { $('count').classList.add('hidden'); $('lights').className = 'lights l0'; } }
    for (const k of karts) {
      if (k.bot) {
        // computer drivers ease off when far ahead of you and push when far behind
        const gap = k.dist - player.dist;
        k.ai.rubber = THREE.MathUtils.clamp(1 - gap / 900, 0.9, 1.07);
        drive(k, steerAI(k, dt), dt);
      } else drive(k, state === 'race' || k.finished ? (k.finished ? steerAI(k, dt) : playerSteer()) : 0, dt);
    }
    bump(); places();
    hudT -= dt; if (hudT <= 0) { hudT = 0.2; hud(); drawMini(); }
  }
  for (const k of karts) pose(k, dt);
  if (player) updateCamera(dt);
  if (neonWater) neonWater.uniforms.t.value += dt;
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// test hooks
globalThis.__kart = {
  get state() { return state; },
  get karts() { return karts.map((k) => ({ id: k.id, name: k.name, bot: k.bot, lap: k.lap, dist: +k.dist.toFixed(1), speed: +k.speed.toFixed(1), place: k.place, finished: k.finished, drift: k.drift, boost: +k.boost.toFixed(2), x: +k.pos.x.toFixed(1), y: +k.pos.y.toFixed(1), z: +k.pos.z.toFixed(1), driver: !!k.driver, model: k.model, body: !!k.body })); },
  get length() { return LEN; },
  get track() { return TRACK; },
  get cityLoaded() { return !!neonCity && neonBuildings === new Set(NEON.buildings.map((b) => b[0])).size; },
  get laps() { return KART.laps; },
  get drawCalls() { let n = 0; scene.traverse((o) => { if (o.isMesh && o.visible) n++; }); return { before: drawCallsBefore, now: n }; },
  get info() { const i = renderer.info.render; return { calls: i.calls, triangles: i.triangles, textures: renderer.info.memory.textures }; },
  start, camera,
  warp(i, s) { const k = karts[i], j = idxAt(s); k.pos.copy(TP[j]); k.heading = Math.atan2(TT[j].x, TT[j].z); k.idx = j; k.dist = k.lap * LEN + TS[j]; },
  setLap(i, n) { karts[i].lap = n; karts[i].passedHalf = true; },
};
