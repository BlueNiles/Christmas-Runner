// Snowball Arena: a snowball fight in the family's front yard, against computer players.
// A page of its own (arena.html) so the runner's code is untouched; it shares the family's
// models, the house and the player's saved runner and name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skinnedBounds } from './character.js';
import { YARD_GROUPS } from './finale.js';
import { makeArmsUpClip } from './cheerpose.js';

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

// ------------------------------------------------------------------ rules and sizes
export const ARENA = {
  halfX: 10.5, halfZ: 7.5,     // the fenced yard, metres
  speed: 5.2,                  // running speed
  ballSpeed: 17, gravity: 13,  // snowballs
  cooldown: 0.55,              // seconds between throws
  aimCone: Math.cos(THREE.MathUtils.degToRad(70)), aimRange: 18,
  stun: 0.55,                  // a hit slows you down this long
  bots: 3,
  hitsToFreeze: 3,             // hits before you're frozen in a block of ice
  thawTime: 1.4,               // seconds a teammate has to stand next to you to thaw you
  autoThaw: 6,                 // everyone-for-themselves: the ice melts by itself after this long
  round: 180,                  // seconds in a round
  perroEvery: [22, 38],        // Perro runs through the yard every so often
  giantEvery: 26,              // a giant snowball appears
};
// snow walls to hide behind: x, z, half-width along x (they run along x)
export const WALLS = [[-5.2, 1.2, 1.25], [5.2, 1.2, 1.25], [0, -2.2, 1.5], [-6.5, -5.2, 1.0], [6.5, -5.2, 1.0]];
const TEST = !!globalThis.__arenaTest;

// ------------------------------------------------------------------ renderer, scene
const canvas = document.getElementById('arena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc6ec);
scene.fog = new THREE.Fog(0x9cc6ec, 30, 70);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a96b0, 1.9));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(-8, 14, 10); scene.add(sun);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ the yard
const snowMat = new THREE.MeshLambertMaterial({ color: 0xf3f7ff });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), snowMat);
ground.rotation.x = -Math.PI / 2; scene.add(ground);
// the street in front of the yard and the path to the door
const street = new THREE.Mesh(new THREE.PlaneGeometry(120, 7), new THREE.MeshLambertMaterial({ color: 0x8d93a3 }));
street.rotation.x = -Math.PI / 2; street.position.set(0, 0.01, ARENA.halfZ + 6); scene.add(street);
// fence: posts and two rails all round, a gap at the front
{
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a36 });
  const posts = [], rails = [];
  const X = ARENA.halfX + 0.7, Z = ARENA.halfZ + 0.7;
  for (let x = -X; x <= X + 0.01; x += 1.5) { posts.push([x, -Z], [x, Z]); }
  for (let z = -Z + 1.5; z < Z; z += 1.5) { posts.push([-X, z], [X, z]); }
  const postGeo = new THREE.BoxGeometry(0.16, 1.1, 0.16);
  const pm = new THREE.InstancedMesh(postGeo, wood, posts.length);
  const m = new THREE.Matrix4();
  posts.forEach(([x, z], i) => { m.makeTranslation(x, 0.55, z); pm.setMatrixAt(i, m); });
  scene.add(pm);
  for (const y of [0.45, 0.9]) {
    rails.push([0, y, -Z, 2 * X, 0], [0, y, Z, 2 * X, 0], [-X, y, 0, 2 * Z, 1], [X, y, 0, 2 * Z, 1]);
  }
  const railGeo = new THREE.BoxGeometry(1, 0.1, 0.06);
  const rm = new THREE.InstancedMesh(railGeo, wood, rails.length);
  const q = new THREE.Quaternion(), s = new THREE.Vector3();
  rails.forEach(([x, y, z, len, turn], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn ? Math.PI / 2 : 0); s.set(len, 1, 1);
    m.compose(new THREE.Vector3(x, y, z), q, s); rm.setMatrixAt(i, m);
  });
  scene.add(rm);
}
// snowy pines and a snowman outside the fence
{
  const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4428 }), green = new THREE.MeshLambertMaterial({ color: 0x2f6b45 });
  const spots = [[-16, -4], [-18, 3], [-15, 9], [16, -5], [18, 2], [15.5, 9], [-21, -10], [21, -11], [-24, 6], [24, 7]];
  for (const [x, z] of spots) {
    const s = 0.8 + ((x * 7 + z * 3) % 5 + 5) % 5 * 0.12;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.26 * s, 1.2 * s, 6), trunk); t.position.set(x, 0.6 * s, z); scene.add(t);
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry((1.7 - k * 0.42) * s, 1.8 * s, 8), green);
      c.position.set(x, (1.6 + k * 1.05) * s, z); scene.add(c);
      const cap = new THREE.Mesh(new THREE.ConeGeometry((1.1 - k * 0.3) * s, 0.6 * s, 8), snowMat);
      cap.position.set(x, (2.2 + k * 1.05) * s, z); scene.add(cap);
    }
  }
  const man = new THREE.Group();
  [[0.62, 0.55], [0.45, 1.45], [0.32, 2.1]].forEach(([r, y]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), snowMat); b.position.y = y; man.add(b); });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 8), new THREE.MeshLambertMaterial({ color: 0xff7a1a }));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.1, 0.42); man.add(nose);
  man.position.set(ARENA.halfX + 3, 0, ARENA.halfZ - 1); man.rotation.y = -0.6; scene.add(man);
}
// the family house behind the yard, front door facing the yard
const house = new THREE.Group(); scene.add(house);
new GLTFLoader().load('assets/house.glb', (g) => {
  const model = g.scene;
  model.traverse((o) => {
    if (!o.isMesh) return;
    const old = o.material;
    if (old.name === 'Doorway') { o.material = new THREE.MeshBasicMaterial({ color: 0x1a0e07 }); return; }
    if (old.map) old.map.anisotropy = 8;
    o.material = new THREE.MeshLambertMaterial({ map: old.map, color: old.map ? 0xffffff : old.color, emissive: old.map ? 0xffffff : 0, emissiveMap: old.map || null, emissiveIntensity: 0.22 });
  });
  model.scale.setScalar(9.5);
  // the model's front already faces +z: the yard
  house.add(model);
  const box = new THREE.Box3().setFromObject(model);
  model.position.x -= (box.min.x + box.max.x) / 2;
  model.position.y -= box.min.y;
  model.position.z += (-ARENA.halfZ - 1.6) - box.max.z;
}, undefined, (e) => console.warn('house failed to load', e));

// falling snow
const flakes = (() => {
  const N = 700, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 50; pos[i * 3 + 1] = Math.random() * 16; pos[i * 3 + 2] = (Math.random() - 0.5) * 40; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(p); return p;
})();
function updateSnow(dt) {
  const a = flakes.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let y = a.getY(i) - dt * (0.9 + (i % 7) * 0.12);
    if (y < 0) y += 16;
    a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(y + i) * dt * 0.2);
  }
  a.needsUpdate = true;
}

// snow walls
const WALL_H = 1.05, WALL_D = 0.42;
for (const [x, z, hw] of WALLS) {
  const w = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
  w.scale.set(hw + 0.15, WALL_H, WALL_D + 0.12); w.position.set(x, 0, z); scene.add(w);
}
function inWall(p, pad = 0) { // a point inside a snow wall's dome?
  for (const [x, z, hw] of WALLS) {
    const dx = (p.x - x) / (hw + 0.15 + pad), dy = p.y / (WALL_H + pad), dz = (p.z - z) / (WALL_D + 0.12 + pad);
    if (dx * dx + dy * dy + dz * dz < 1) return true;
  }
  return false;
}
function pushOutOfWalls(c) {
  for (const [x, z, hw] of WALLS) {
    const ex = hw + c.r, ez = WALL_D + c.r, dx = c.pos.x - x, dz = c.pos.z - z;
    if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
      const ox = ex - Math.abs(dx), oz = ez - Math.abs(dz);
      if (ox < oz) c.pos.x = x + Math.sign(dx || 1) * ex; else c.pos.z = z + Math.sign(dz || 1) * ez;
    }
  }
}

// ------------------------------------------------------------------ sounds (made here, no files)
let actx = null;
const audio = () => { try { actx ??= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch { actx = null; } return actx; };
function noise(dur, freq, vol) {
  const a = audio(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination); src.start();
}
function chime(up = true) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = 'triangle'; o.frequency.setValueAtTime(up ? 660 : 990, t); o.frequency.exponentialRampToValueAtTime(up ? 1320 : 440, t + 0.25);
  g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.4);
}
const bark = new Audio('assets/sounds/perro-bark.mp3'); bark.volume = 0.6;

// ------------------------------------------------------------------ characters
const loader = new GLTFLoader();
const shadowGeo = new THREE.CircleGeometry(0.42, 16), shadowMat = new THREE.MeshBasicMaterial({ color: 0x5b6680, transparent: true, opacity: 0.35, depthWrite: false });
const ringGeo = new THREE.RingGeometry(0.42, 0.55, 28);
const TEAM_COLOR = [0x3a8fff, 0xff4d5e], TEAM_NAME = ['Blue', 'Red'], TEAM_CSS = ['#5aa8ff', '#ff6b78'];
const iceMat = new THREE.MeshLambertMaterial({ color: 0xbfe6ff, emissive: 0x6fb6e8, emissiveIntensity: 0.35, transparent: true, opacity: 0.55, depthWrite: false });
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();

// Throwing is drawn over whatever the legs are doing: the right arm is turned towards a
// wind-up pose, then a release pose, then let go back to the animation.
function throwPoses(model) {
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:|]/, '').replace(/^mixamorig/, '')] = o; });
  const arm = bones.RightArm, fore = bones.RightForeArm, hand = bones.RightHand || fore?.children.find((c) => c.isBone);
  if (!arm || !fore || !hand) return null;
  model.updateMatrixWorld(true);
  const inv = Q(); model.getWorldQuaternion(inv).invert();
  const invM = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const wq = (b) => { const q = Q(); b.getWorldQuaternion(q); return inv.clone().multiply(q); };
  const wp = (b) => b.getWorldPosition(V()).applyMatrix4(invM);
  const armRestW = wq(arm), foreRestW = wq(fore), parentRestW = arm.parent?.isBone ? wq(arm.parent) : Q();
  const dArm = wp(fore).sub(wp(arm)).normalize(), dFore = wp(hand).sub(wp(fore)).normalize();
  const side = Math.sign(dArm.x) || -1;
  const pose = (armDir, foreDir) => {
    const qa = Q().setFromUnitVectors(dArm, armDir.normalize());
    const armW = qa.clone().multiply(armRestW);
    const qf = Q().setFromUnitVectors(dFore.clone().applyQuaternion(qa), foreDir.normalize());
    const foreW = qf.multiply(qa).multiply(foreRestW);
    return { arm: parentRestW.clone().invert().multiply(armW), fore: armW.clone().invert().multiply(foreW) };
  };
  return {
    arm, fore,
    wind: pose(V().set(side * 0.45, 0.55, -0.7), V().set(side * 0.1, 1, -0.15)),
    release: pose(V().set(side * 0.15, 0.25, 1), V().set(0, 0.05, 1)),
  };
}
function nameTag(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.font = '800 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(text).width + 30);
  g.fillStyle = 'rgba(10,20,40,0.55)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 24); g.fill();
  g.fillStyle = color; g.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.3, 0.33, 1); sp.renderOrder = 5;
  return sp;
}

const chars = [];
const gltfCache = new Map();
const loadGLTF = (url) => { if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url)); return gltfCache.get(url); };
async function loadChar(id, { bot }) {
  const g = await loadGLTF(FAMILY[id].url);
  const model = g.scene;
  model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (o.material?.map) o.material.map.anisotropy = 4; } });
  const holder = new THREE.Group(); holder.add(model); scene.add(holder);
  const b = skinnedBounds(model), h = HEIGHT[id] || 1.72;
  const s = h / Math.max(0.01, b.max.y - b.min.y);
  model.scale.setScalar(s); model.position.y = -b.min.y * s;
  const shadow = new THREE.Mesh(shadowGeo, shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; holder.add(shadow);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; holder.add(ring);
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, h + 0.2, 10), iceMat); ice.position.y = (h + 0.2) / 2; ice.visible = false; holder.add(ice);
  const throwP = throwPoses(model);
  const mixer = new THREE.AnimationMixer(model);
  const clips = g.animations || [];
  const find = (...n) => clips.find((cl) => n.some((k) => cl.name.toLowerCase().includes(k)));
  const isCheer = (cl) => /cheer|celebrat|victory|happy/i.test(cl.name);
  const runClip = find('run', 'sprint', 'jog') || clips[0];
  const rawIdle = find('idle');
  // the Meshy idle looks around; keep heads facing forward
  const idleClip = rawIdle && new THREE.AnimationClip(rawIdle.name, rawIdle.duration, rawIdle.tracks.filter((t) => !/(Neck|Head)\.quaternion$/.test(t.name)));
  const acts = {};
  if (runClip) { acts.run = mixer.clipAction(runClip); acts.run.timeScale = Math.min(1.25, 0.633 / runClip.duration * 1.15); acts.run.userData = { base: acts.run.timeScale }; }
  if (idleClip) acts.idle = mixer.clipAction(idleClip);
  let cheer = clips.find(isCheer);
  if (cheer && cheer.duration > 6.5) { cheer = cheer.clone(); cheer.duration = 6.5; cheer.trim(); }
  cheer ||= idleClip && makeArmsUpClip(model, idleClip);
  if (cheer) acts.cheer = mixer.clipAction(cheer);
  const c = {
    id, name: bot ? FAMILY[id].name : (me?.name || FAMILY[id].name), bot, holder, model, mixer, acts, cur: null, throwP,
    h, r: 0.42, pos: holder.position, vel: V(), yaw: 0, cool: bot ? Math.random() * 0.8 : 0, throwT: -1, pending: null,
    stun: 0, hp: 0, frozen: false, frozenT: 0, thaw: 0, giant: false, team: 0, freezes: 0, hits: 0, gotHit: 0,
    ring, ice, tag: null,
    ai: { think: 0.5 + Math.random(), target: null, strafe: Math.random() < 0.5 ? 1 : -1 },
  };
  play(c, 'idle');
  chars.push(c);
  return c;
}
function play(c, name, fade = 0.2) {
  const next = c.acts[name] || c.acts.idle || c.acts.run;
  if (!next || c.cur === next) return;
  next.reset().setEffectiveWeight(1).play();
  if (c.cur) c.cur.crossFadeTo(next, fade, false);
  c.cur = next;
}
const enemies = (c) => chars.filter((o) => o !== c && (mode === 'ffa' || o.team !== c.team));

// ------------------------------------------------------------------ Perro
const perro = { holder: null, mixer: null, on: false, next: 14, from: V(), to: V(), t: 0, len: 1 };
loadGLTF('assets/perro.glb').then((g) => {
  const model = g.scene; const holder = new THREE.Group(); holder.add(model); holder.visible = false; scene.add(holder);
  model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const b = skinnedBounds(model), s = 0.85 / Math.max(0.01, b.max.y - b.min.y);
  model.scale.setScalar(s); model.position.y = -b.min.y * s;
  perro.holder = holder; perro.mixer = new THREE.AnimationMixer(model);
  const run = (g.animations || []).find((cl) => /run|gallop|trot|walk/i.test(cl.name)) || g.animations?.[0];
  if (run) perro.mixer.clipAction(run).play();
}).catch(() => {});
function updatePerro(dt) {
  if (!perro.holder) return;
  if (!perro.on) {
    perro.next -= dt;
    if (perro.next > 0) return;
    // dash across the yard from one side to the other, past someone
    const side = Math.random() < 0.5 ? -1 : 1, z1 = (Math.random() - 0.5) * 2 * (ARENA.halfZ - 1);
    const aim = chars[Math.floor(Math.random() * chars.length)];
    perro.from.set(side * (ARENA.halfX + 2), 0, z1);
    perro.to.set(-side * (ARENA.halfX + 2), 0, aim ? aim.pos.z * 2 - z1 : -z1);
    perro.to.z = THREE.MathUtils.clamp(perro.to.z, -ARENA.halfZ, ARENA.halfZ);
    perro.t = 0; perro.len = perro.from.distanceTo(perro.to); perro.on = true; perro.holder.visible = true;
    perro.holder.rotation.y = Math.atan2(perro.to.x - perro.from.x, perro.to.z - perro.from.z);
    try { bark.currentTime = 0; bark.play().catch(() => {}); } catch { /* no sound */ }
    popup('Perro!', '#ffd23f');
    return;
  }
  perro.t += dt * 8.5;
  const k = Math.min(1, perro.t / perro.len);
  perro.holder.position.lerpVectors(perro.from, perro.to, k);
  perro.mixer.update(dt * 1.6);
  for (const c of chars) {
    if (c.frozen || c.stun > 0.9) continue;
    if (Math.hypot(c.pos.x - perro.holder.position.x, c.pos.z - perro.holder.position.z) < 0.75) {
      c.stun = 1.3; c.vel.set(0, 0, 0); splat(chest(c).setY(0.4), 10); noise(0.25, 900, 0.3);
      if (!c.bot) popup('Perro got you!', '#ffd23f');
    }
  }
  if (k >= 1) { perro.on = false; perro.holder.visible = false; perro.next = ARENA.perroEvery[0] + Math.random() * (ARENA.perroEvery[1] - ARENA.perroEvery[0]); }
}

// ------------------------------------------------------------------ giant snowball pickup
const giantPick = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9fd8ff, emissiveIntensity: 0.9 }));
giantPick.visible = false; scene.add(giantPick);
let giantT = ARENA.giantEvery * 0.6;
function updateGiant(dt) {
  if (!giantPick.visible) {
    giantT -= dt;
    if (giantT <= 0) {
      for (let i = 0; i < 20; i++) {
        giantPick.position.set((Math.random() - 0.5) * 2 * (ARENA.halfX - 1.5), 0.5, (Math.random() - 0.5) * 2 * (ARENA.halfZ - 1.5));
        if (!inWall(giantPick.position, 0.6)) break;
      }
      giantPick.visible = true;
    }
    return;
  }
  giantPick.position.y = 0.5 + Math.sin(clock * 4) * 0.12; giantPick.rotation.y += dt * 2;
  for (const c of chars) {
    if (c.frozen) continue;
    if (Math.hypot(c.pos.x - giantPick.position.x, c.pos.z - giantPick.position.z) < 0.8) {
      c.giant = true; giantPick.visible = false; giantT = ARENA.giantEvery;
      if (!c.bot) { popup('Giant snowball!', '#9fd8ff'); chime(); }
      break;
    }
  }
}

// ------------------------------------------------------------------ snowballs and splats
const ballGeo = new THREE.SphereGeometry(0.13, 10, 8), ballMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8fa6c8, emissiveIntensity: 0.25 });
const balls = [];
const puffGeo = new THREE.IcosahedronGeometry(0.07, 0), puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
const puffs = [];
function splat(p, n = 9) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(puffGeo, puffMat.clone()); m.position.copy(p);
    const v = V().set(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).multiplyScalar(4.5);
    scene.add(m); puffs.push({ m, v, t: 0 });
  }
}
function chest(c) { return V().set(c.pos.x, c.h * 0.62, c.pos.z); }
function handPos(c) {
  const f = V().set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
  const right = V().set(-f.z, 0, f.x);
  return c.pos.clone().addScaledVector(f, 0.35).addScaledVector(right, 0.25).setY(c.h * 0.85);
}
// pick who to throw at: the nearest enemy roughly in front, else the nearest at all (never someone already frozen)
function pickTarget(c, dir) {
  let best = null, bestD = Infinity, any = null, anyD = Infinity;
  for (const o of enemies(c)) {
    if (o.frozen) continue;
    const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d < anyD) { anyD = d; any = o; }
    if (d > ARENA.aimRange) continue;
    const dot = (dx * dir.x + dz * dir.z) / (d || 1);
    if (dot >= ARENA.aimCone && d < bestD) { bestD = d; best = o; }
  }
  return best || any;
}
function startThrow(c, target, miss = 0) {
  if (c.cool > 0 || c.throwT >= 0 || c.frozen) return false;
  if (target) c.yaw = Math.atan2(target.pos.x - c.pos.x, target.pos.z - c.pos.z);
  c.throwT = 0; c.cool = ARENA.cooldown; c.pending = { target, miss };
  return true;
}
function release(c) {
  const { target, miss } = c.pending || {}; c.pending = null;
  const from = handPos(c), giant = c.giant; c.giant = false;
  let v;
  if (target) {
    const dist = from.distanceTo(chest(target));
    const t = THREE.MathUtils.clamp(dist / ARENA.ballSpeed, 0.3, 1.15);
    const aim = chest(target).addScaledVector(target.vel, t * 0.8);
    if (miss) aim.add(V().set((Math.random() - 0.5) * 2, (Math.random() - 0.3), (Math.random() - 0.5) * 2).multiplyScalar(miss));
    const d = aim.clone().sub(from);
    v = V().set(d.x / t, (d.y + 0.5 * ARENA.gravity * t * t) / t, d.z / t);
  } else {
    v = V().set(Math.sin(c.yaw), 0, Math.cos(c.yaw)).multiplyScalar(ARENA.ballSpeed).setY(4);
  }
  const m = new THREE.Mesh(ballGeo, ballMat); m.position.copy(from); if (giant) m.scale.setScalar(3); scene.add(m);
  balls.push({ m, v, owner: c, t: 0, giant });
  noise(0.08, 2500, 0.06);
}
function updateBalls(dt) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.t += dt; b.v.y -= ARENA.gravity * dt; b.m.position.addScaledVector(b.v, dt);
    const p = b.m.position, rad = b.giant ? 0.39 : 0.13;
    let hit = null;
    for (const c of chars) {
      if (c === b.owner || c.frozen) continue;
      if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < c.r + rad && p.y > 0.1 && p.y < c.h + 0.15) { hit = c; break; }
    }
    const wall = !hit && inWall(p);
    const out = p.y <= 0.05 || Math.abs(p.x) > ARENA.halfX + 0.8 || Math.abs(p.z) > ARENA.halfZ + 0.8 || b.t > 3;
    if (hit || out || wall) {
      splat(p.clone().setY(Math.max(0.08, p.y)), hit ? (b.giant ? 24 : 12) : 6);
      if (hit) onHit(hit, b.owner, b.giant); else noise(0.1, 700, 0.05);
      scene.remove(b.m); balls.splice(i, 1);
    }
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const f = puffs[i]; f.t += dt; f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt);
    f.m.material.opacity = Math.max(0, 1 - f.t / 0.6);
    if (f.t > 0.6 || f.m.position.y < 0) { scene.remove(f.m); f.m.material.dispose(); puffs.splice(i, 1); }
  }
}
function onHit(c, by, giant) {
  if (c.frozen || state !== 'play') return;               // already in ice, or after the buzzer
  const friendly = by && mode === 'teams' && by.team === c.team;
  if (friendly) { c.stun = 0.3; return; }               // teammates' snowballs just bounce off
  c.gotHit++; c.stun = ARENA.stun; if (by) by.hits++;
  c.hp += giant ? ARENA.hitsToFreeze : 1;
  noise(0.18, 1400, 0.18);
  if (c.hp >= ARENA.hitsToFreeze) freeze(c, by);
  else {
    if (by && !by.bot) popup('+1', '#ffd23f');
    if (!c.bot) { flash(); popup('Ouch!', '#ff7b7b'); }
  }
  hud();
}
function freeze(c, by) {
  c.frozen = true; c.frozenT = 0; c.thaw = 0; c.ice.visible = true; c.vel.set(0, 0, 0); c.throwT = -1; c.pending = null;
  if (by) by.freezes++;
  if (by && !by.bot) { popup('Frozen! \u2744\uFE0F', '#9fd8ff'); chime(); }
  if (!c.bot) { flash(); popup(mode === 'teams' ? 'Frozen! Wait for your teammate' : 'Frozen!', '#9fd8ff'); }
}
function unfreeze(c) {
  c.frozen = false; c.hp = 0; c.thaw = 0; c.ice.visible = false; c.stun = 0.4;
  splat(chest(c), 16); noise(0.3, 3000, 0.08);
  if (!c.bot) popup('Thawed!', '#8ff07a');
}

// ------------------------------------------------------------------ computer players
function updateBot(c, dt) {
  const ai = c.ai;
  if (c.frozen) return;
  ai.think -= dt;
  // a teammate stuck in ice nearby comes first
  const buddy = mode === 'teams' && chars.find((o) => o !== c && o.team === c.team && o.frozen);
  if (buddy) {
    const dx = buddy.pos.x - c.pos.x, dz = buddy.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
    move(c, d > 0.95 ? dx / d : 0, d > 0.95 ? dz / d : 0, dt);
    if (Math.random() < dt * 0.8) { const t = pickTarget(c, V().set(dx / d, 0, dz / d)); if (t) startThrow(c, t, 0.6 + Math.random()); }
    return;
  }
  const foes = enemies(c).filter((o) => !o.frozen);
  if (!foes.length) { move(c, 0, 0, dt); return; }
  if (!ai.target || ai.target.frozen || !foes.includes(ai.target) || ai.think <= 0) {
    const human = foes.find((o) => !o.bot);
    ai.target = human && Math.random() < 0.5 ? human : foes[Math.floor(Math.random() * foes.length)];
    ai.strafe = Math.random() < 0.5 ? 1 : -1;
    ai.think = 1.2 + Math.random() * 1.8;
  }
  const t = ai.target, dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
  const want = 8, ux = dx / d, uz = dz / d;
  let mx = (d - want) / 3 * ux - ai.strafe * uz * 0.8, mz = (d - want) / 3 * uz + ai.strafe * ux * 0.8;
  // grab a giant snowball when it's close
  if (giantPick.visible && !c.giant) {
    const gx = giantPick.position.x - c.pos.x, gz = giantPick.position.z - c.pos.z, gd = Math.hypot(gx, gz);
    if (gd < 6) { mx = gx / gd; mz = gz / gd; }
  }
  // sidestep a snowball that's coming close
  for (const b of balls) {
    if (b.owner === c) continue;
    const bx = b.m.position.x - c.pos.x, bz = b.m.position.z - c.pos.z, bd = Math.hypot(bx, bz);
    if (bd < 4 && bd > 0.5 && (b.v.x * bx + b.v.z * bz) < 0 && Math.random() < dt * 3) ai.strafe *= -1;
  }
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  move(c, mx, mz, dt);
  if (d < 15 && c.cool <= 0 && Math.random() < dt * 1.1) startThrow(c, t, 0.35 + Math.random() * 0.9);
  else if (c.throwT < 0 && ml > 0.15) c.yaw = turnTo(c.yaw, Math.atan2(ux, uz), dt * 6);
}
const turnTo = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k); };

// ------------------------------------------------------------------ moving
function move(c, mx, mz, dt) {
  if (c.frozen) { mx = mz = 0; }
  const sp = ARENA.speed * (c.stun > 0 ? 0.45 : 1) * (c.throwT >= 0 ? 0.6 : 1);
  c.vel.x += (mx * sp - c.vel.x) * Math.min(1, dt * 10);
  c.vel.z += (mz * sp - c.vel.z) * Math.min(1, dt * 10);
  if (c.frozen) c.vel.set(0, 0, 0);
  c.pos.x = THREE.MathUtils.clamp(c.pos.x + c.vel.x * dt, -ARENA.halfX, ARENA.halfX);
  c.pos.z = THREE.MathUtils.clamp(c.pos.z + c.vel.z * dt, -ARENA.halfZ, ARENA.halfZ);
  pushOutOfWalls(c);
  const s = Math.hypot(c.vel.x, c.vel.z);
  if (s > 0.6 && c.throwT < 0) c.yaw = turnTo(c.yaw, Math.atan2(c.vel.x, c.vel.z), dt * 12);
  if (!c.frozen) play(c, s > 0.8 ? 'run' : 'idle', 0.15);
  if (c.acts.run?.userData) c.acts.run.timeScale = Math.max(0.6, s / ARENA.speed) * c.acts.run.userData.base;
}
function separate() {
  for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) {
    const a = chars[i], b = chars[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.r + b.r;
    if (d > 0 && d < min) {
      const k = (min - d) / 2 / d, ka = a.frozen ? 0 : b.frozen ? 2 : 1, kb = b.frozen ? 0 : a.frozen ? 2 : 1;
      a.pos.x -= dx * k * ka; a.pos.z -= dz * k * ka; b.pos.x += dx * k * kb; b.pos.z += dz * k * kb;
    }
  }
}
function updateFrozen(c, dt) {
  if (!c.frozen) return;
  c.frozenT += dt;
  if (mode === 'ffa') { if (c.frozenT >= ARENA.autoThaw) unfreeze(c); return; }
  const helper = chars.find((o) => o !== c && o.team === c.team && !o.frozen && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 1.25);
  c.thaw = helper ? c.thaw + dt : Math.max(0, c.thaw - dt * 0.5);
  c.ice.material = iceMat; c.ice.scale.y = 1 - 0.5 * Math.min(1, c.thaw / ARENA.thawTime);
  if (c.thaw >= ARENA.thawTime) { c.ice.scale.y = 1; unfreeze(c); }
}
function updateChar(c, dt) {
  c.cool -= dt; c.stun -= dt;
  if (c.throwT >= 0) {
    c.throwT += dt;
    if (c.pending && c.throwT >= 0.2) release(c);
    if (c.throwT > 0.45) c.throwT = -1;
  }
  c.holder.rotation.y = c.yaw;
  c.mixer.update(c.frozen ? 0 : dt);
  // the throwing arm, over the animation
  const P = c.throwP;
  if (P && c.throwT >= 0) {
    const t = c.throwT;
    const [pose, w] = t < 0.16 ? [P.wind, t / 0.16] : t < 0.26 ? [P.release, 1] : [P.release, Math.max(0, 1 - (t - 0.26) / 0.19)];
    P.arm.quaternion.slerp(pose.arm, w); P.fore.quaternion.slerp(pose.fore, w);
  }
  if (c.tag) c.tag.position.set(0, c.h + 0.38, 0);
}

// ------------------------------------------------------------------ input
const input = { x: 0, z: 0, throw: false, keys: new Set() };
const stick = document.getElementById('stick'), knob = document.getElementById('knob'), throwBtn = document.getElementById('throw');
let stickId = null, stickO = { x: 0, y: 0 };
const R = 55;
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (state !== 'play') return;
  if (e.clientX < window.innerWidth * 0.55 && stickId === null) {
    stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY };
    stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  } else input.throw = true;
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickId) return;
  let dx = e.clientX - stickO.x, dy = e.clientY - stickO.y; const l = Math.hypot(dx, dy);
  if (l > R) { dx *= R / l; dy *= R / l; }
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  input.x = dx / R; input.z = dy / R;
});
const endStick = (e) => { if (e.pointerId !== stickId) return; stickId = null; input.x = input.z = 0; stick.classList.remove('on'); };
window.addEventListener('pointerup', endStick); window.addEventListener('pointercancel', endStick);
throwBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio(); input.throw = true; });
window.addEventListener('keydown', (e) => { input.keys.add(e.code); if (e.code === 'Space') { input.throw = true; e.preventDefault(); } });
window.addEventListener('keyup', (e) => input.keys.delete(e.code));
function readKeys() {
  const k = input.keys; let x = 0, z = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) x -= 1; if (k.has('ArrowRight') || k.has('KeyD')) x += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) z -= 1; if (k.has('ArrowDown') || k.has('KeyS')) z += 1;
  return { x, z };
}

// ------------------------------------------------------------------ HUD
const $ = (id) => document.getElementById(id);
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const teamScore = (t) => chars.filter((c) => c.team === t).reduce((a, c) => a + c.freezes, 0);
function hud() {
  const p = player; if (!p) return;
  $('score').innerHTML = mode === 'teams'
    ? `<span style="color:${TEAM_CSS[0]}">\u25CF ${teamScore(0)}</span> &ndash; <span style="color:${TEAM_CSS[1]}">${teamScore(1)} \u25CF</span>`
    : `\u2744\uFE0F ${p.freezes}`;
  $('ouch').textContent = p.frozen ? '\u{1F9CA} frozen' : `\u2764\uFE0F ${ARENA.hitsToFreeze - p.hp}`;
  $('timer').textContent = fmt(Math.max(0, timeLeft));
  $('timer').classList.toggle('low', timeLeft <= 15);
  $('board').innerHTML = [...chars].sort((a, b) => b.freezes - a.freezes)
    .map((c) => `<div${c === p ? ' class="me"' : ''}><span style="color:${mode === 'teams' ? TEAM_CSS[c.team] : 'inherit'}">${c.frozen ? '\u{1F9CA} ' : ''}${c.name}</span><b>${c.freezes}</b></div>`).join('');
  $('giant').classList.toggle('hidden', !p.giant);
}
function popup(text, color) {
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = text; el.style.color = color;
  document.body.appendChild(el); setTimeout(() => el.remove(), 900);
}
function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

// ------------------------------------------------------------------ game flow
let state = 'loading', player = null, mode = 'teams', timeLeft = ARENA.round, clock = 0;
const others = Object.keys(FAMILY).filter((id) => id !== myId).sort(() => Math.random() - 0.5).slice(0, ARENA.bots);
// teams: you and the next one in blue at the front, the other two in red by the house
const SPOTS = [[-1.5, 5.5], [1.5, 5.5], [-1.5, -5.6], [1.5, -5.6]];
function setup() {
  chars.forEach((c, i) => {
    c.team = mode === 'teams' ? (i < 2 ? 0 : 1) : i;
    const s = mode === 'teams' ? SPOTS[i] : [[0, 5.5], [-8, 0], [8, 0], [0, -5.6]][i];
    c.pos.set(s[0], 0, s[1]); c.vel.set(0, 0, 0);
    c.yaw = Math.atan2(-c.pos.x * 0.2, -c.pos.z);
    c.hp = 0; c.frozen = false; c.ice.visible = false; c.freezes = c.hits = c.gotHit = 0; c.giant = false; c.stun = 0; c.throwT = -1;
    const col = mode === 'teams' ? TEAM_COLOR[c.team] : (c === player ? 0xffd23f : 0xffffff);
    c.ring.material.color.setHex(col);
    if (c.tag) c.holder.remove(c.tag);
    c.tag = nameTag(c === player ? `${c.name} (you)` : c.name, mode === 'teams' ? TEAM_CSS[c.team] : (c === player ? '#ffd23f' : '#ffffff'));
    c.holder.add(c.tag);
    play(c, 'idle', 0);
  });
  for (const b of balls) scene.remove(b.m); balls.length = 0;
  giantPick.visible = false; giantT = ARENA.giantEvery * 0.6;
  perro.next = 12 + Math.random() * 6; perro.on = false; if (perro.holder) perro.holder.visible = false;
  timeLeft = globalThis.__arenaRound || ARENA.round;
  hud();
}
Promise.all([loadChar(myId, { bot: false }), ...others.map((id) => loadChar(id, { bot: true }))]).then((list) => {
  chars.length = 0; chars.push(...list);           // keep the order: you first
  player = list[0];
  $('who').textContent = `You're ${player.name}${player.name !== FAMILY[myId].name ? ` (${FAMILY[myId].name})` : ''}. Playing with ${list.slice(1).map((c) => c.name).join(', ')}.`;
  document.querySelectorAll('[data-mode]').forEach((b) => { b.disabled = false; });
  $('start').textContent = 'Start';
  state = 'ready'; setup();
}).catch((e) => { $('who').textContent = 'Could not load the family. Check the internet and try again.'; console.error(e); });
function begin(m) {
  if (state !== 'ready' && state !== 'over') return;
  mode = m; setup();
  $('intro').classList.add('hidden'); $('result').classList.add('hidden'); $('hud').classList.remove('hidden');
  throwBtn.classList.remove('hidden');
  if (!begin.hinted) { begin.hinted = true; $('hint').classList.remove('hidden'); setTimeout(() => $('hint').classList.add('hidden'), 6000); }
  popup(mode === 'teams' ? `You're on the ${TEAM_NAME[player.team]} team!` : 'Everyone for themselves!', mode === 'teams' ? TEAM_CSS[player.team] : '#ffd23f');
  state = 'play';
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { audio(); begin(b.dataset.mode); }));
$('start').addEventListener('click', () => { audio(); begin(mode); });
$('again').addEventListener('click', () => begin(mode));
$('switch').addEventListener('click', () => begin(mode === 'teams' ? 'ffa' : 'teams'));
const home = () => { location.href = new URL('./', location.href).href; };
$('back').addEventListener('click', home); $('home').addEventListener('click', home);

let winners = [];
function endRound() {
  state = 'over'; throwBtn.classList.add('hidden'); $('hint').classList.add('hidden');
  for (const b of balls) { splat(b.m.position.clone(), 6); scene.remove(b.m); } balls.length = 0; // the buzzer: no more hits
  for (const c of chars) if (c.frozen) unfreeze(c);
  hud();
  let title, line;
  if (mode === 'teams') {
    const a = teamScore(0), b = teamScore(1);
    const win = a === b ? -1 : a > b ? 0 : 1;
    winners = win < 0 ? chars : chars.filter((c) => c.team === win);
    title = win < 0 ? "It's a tie!" : `${TEAM_NAME[win]} team wins!`;
    line = `<span style="color:${TEAM_CSS[0]}">Blue ${a}</span> &ndash; <span style="color:${TEAM_CSS[1]}">${b} Red</span>`;
    if (win >= 0) title += player.team === win ? ' \u{1F389}' : '';
  } else {
    const top = Math.max(...chars.map((c) => c.freezes));
    winners = chars.filter((c) => c.freezes === top);
    title = winners.length > 1 ? "It's a tie!" : winners[0] === player ? 'You win! \u{1F389}' : `${winners[0].name} wins!`;
    line = `${top} freeze${top === 1 ? '' : 's'}`;
  }
  for (const c of chars) { c.vel.set(0, 0, 0); play(c, winners.includes(c) ? 'cheer' : 'idle', 0.3); }
  for (const c of winners) if (c.acts.cheer) { c.acts.cheer.setLoop(THREE.LoopRepeat, Infinity); c.yaw = 0; }
  $('res-title').textContent = title; $('res-line').innerHTML = line;
  $('res-board').innerHTML = [...chars].sort((a, b) => b.freezes - a.freezes).map((c) =>
    `<div${c === player ? ' class="me"' : ''}><span style="color:${mode === 'teams' ? TEAM_CSS[c.team] : 'inherit'}">${c.name}</span><span>\u2744\uFE0F ${c.freezes} &nbsp; \u{1F3AF} ${c.hits}</span></div>`).join('');
  $('switch').textContent = mode === 'teams' ? 'Try everyone for themselves' : 'Try teams';
  setTimeout(() => { if (state === 'over') $('result').classList.remove('hidden'); }, 1800);
  chime(); setTimeout(() => chime(false), 180);
}

// camera: high behind the player, always looking towards the house; at the end, onto the winners
const camPos = V().set(0, 9, 16), camLook = V();
function updateCamera(dt) {
  const portrait = camera.aspect < 0.8;
  const fov = portrait ? 62 : 46;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  let want, look;
  if (state === 'over' && winners.length) {
    const c = winners.reduce((a, w) => a.add(w.pos), V()).multiplyScalar(1 / winners.length);
    want = V().set(c.x, 2.6, c.z + (portrait ? 7.5 : 5.5)); look = V().set(c.x, 1.1, c.z);
  } else {
    const p = player ? player.pos : V();
    want = V().set(p.x * (portrait ? 0.6 : 0.7), portrait ? 10.5 : 7.2, p.z + (portrait ? 9.5 : 8.5));
    look = V().set(p.x * (portrait ? 0.65 : 0.8), 0.9, p.z - (portrait ? 3.5 : 2.5));
  }
  camPos.lerp(want, Math.min(1, dt * (state === 'over' ? 1.5 : 4))); camLook.lerp(look, Math.min(1, dt * 5));
  camera.position.copy(camPos); camera.lookAt(camLook);
}

let last = performance.now(), hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000) * (globalThis.__arenaSpeed || 1); last = now;
  clock += dt;
  updateSnow(dt);
  if (state === 'play' && player) {
    const k = readKeys();
    let mx = input.x + k.x, mz = input.z + k.z; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    move(player, mx, mz, dt);
    if (input.throw) {
      const dir = l > 0.2 ? V().set(mx, 0, mz) : V().set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      startThrow(player, pickTarget(player, dir.normalize()), 0);
      input.throw = false;
    }
    for (const c of chars) { if (c.bot) updateBot(c, dt); updateFrozen(c, dt); }
    separate();
    updateBalls(dt); updatePerro(dt); updateGiant(dt);
    timeLeft -= dt; hudT -= dt;
    if (hudT <= 0) { hudT = 0.25; hud(); }
    if (timeLeft <= 0) endRound();
  } else {
    updateBalls(dt);   // only splat puffs are left once a round is over
    if (perro.on) updatePerro(dt);
  }
  for (const c of chars) updateChar(c, dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// test hooks
globalThis.__arena = {
  get state() { return state; }, get mode() { return mode; }, get timeLeft() { return timeLeft; },
  get chars() { return chars.map((c) => ({ id: c.id, bot: c.bot, team: c.team, x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), hits: c.hits, gotHit: c.gotHit, freezes: c.freezes, frozen: c.frozen, hp: c.hp, h: c.h })); },
  get balls() { return balls.length; },
  get perro() { return { on: perro.on, loaded: !!perro.holder }; },
  get winners() { return winners.map((c) => c.id); },
  throwNow() { input.throw = true; },
  hold(x, z) { input.x = x; input.z = z; },
  hit(i, by) { onHit(chars[i], by == null ? null : chars[by]); },
  teleport(i, x, z) { chars[i].pos.set(x, 0, z); },
  perroNow() { perro.next = 0; },
  endNow() { timeLeft = 0; },
  camera, scene, TEST,
};
