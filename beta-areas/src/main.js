import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSlideClip, createLandClip, skinnedBounds } from './character.js';
import { Landmark, trainBlocksHouse, nearestSlot } from './landmark.js';
import { Tunnel } from './tunnel.js';
import { addSpaceGear } from './spacegear.js';
import { JetpackPickups, makeJetpack } from './jetpack.js';
import { Music } from './music.js';
import { makeSitClip } from './perrosit.js';
import * as SAB from './sabotage.js';
import { TrainFleet } from './trains.js';
import { MeshyBarriers } from './meshyobstacles.js';
import { attachSkateboard, addCapBrim, makeRideBoard } from './skateboard.js';
import { BoardPickups } from './powerup.js';
import * as Scores from './leaderboard.js';
import * as Players from './players.js';
import { isArena, PartyClient, MODES, standings } from './party.js';
import { Ghosts } from './ghosts.js';
import { OUTFITS, wearOutfit, outfitState } from './outfits.js';
import { BonusHouses } from './bonushouses.js';
import { Chaser, playBark, loadBark } from './chaser.js';
import { Missions, renderMissions, renderOverMissions, toast } from './missions.js';
import { World } from './world.js';
import { holidayAt, holidayWeights, holidayPick, snowAt, HOLIDAY, HOLIDAYS, houseDistance, edgeAt, RACE_HOME_SLOT, RACE_HOME_D, RACE_SEASON_CAP, SEASON } from './holidays.js';
import { Finale } from './finale.js';
import { makeArmsUpClip } from './cheerpose.js';
import * as P from './props.js';
import * as AP from './areaprops.js';
import * as FP from './festprops.js';
import { addWatch, addShirtFlutter, updateShirtFlutter, cruzRegions } from './cruz.js';

// =====================================================================
// CONFIG – tweak the feel of the game here
// =====================================================================
const CONFIG = {
  // Drop a rigged/animated GLB (e.g. from Meshy or Tripo) at this path to replace
  // the built-in runner. Clips whose names contain "run"/"walk", "jump" and
  // "roll"/"slide" are picked up automatically. Set to '' to always use the built-in runner.
  playerModel: globalThis.__runnerPrivateModelURL || 'assets/player.glb',
  // Selectable characters (private family assets). The standalone preview injects blob URLs.
  characters: {
    L: { name: 'L', url: globalThis.__runnerPrivateModels?.L || globalThis.__runnerPrivateModelURL || 'assets/player.glb' },
    Cruz: { name: 'Cruz', url: globalThis.__runnerPrivateModels?.Cruz || 'assets/cruz.glb' },
    Miles: { name: 'Miles', url: globalThis.__runnerPrivateModels?.Miles || 'assets/miles.glb' },
    Hoka: { name: 'Hoka', url: globalThis.__runnerPrivateModels?.Hoka || 'assets/hoka.glb' },
    Maria: { name: 'Maria', url: globalThis.__runnerPrivateModels?.Maria || 'assets/maria.glb' },
    Lupe: { name: 'Lupe', url: globalThis.__runnerPrivateModels?.Lupe || 'assets/lupe.glb', height: 1.82 },
    Pillo: { name: 'Pillo', url: globalThis.__runnerPrivateModels?.Pillo || 'assets/pillo.glb', height: 1.8 },
    Hannia: { name: 'Hannia', url: globalThis.__runnerPrivateModels?.Hannia || 'assets/hannia.glb' },
    Rico: { name: 'Rico Pancho', url: globalThis.__runnerPrivateModels?.Rico || 'assets/rico.glb', height: 1.82 },
    Nicole: { name: 'Nicole', url: globalThis.__runnerPrivateModels?.Nicole || 'assets/nicole.glb' },
    Isaiah: { name: 'Isaiah', url: globalThis.__runnerPrivateModels?.Isaiah || 'assets/isaiah.glb', height: 1.82 },
    Abel: { name: 'Abel', url: globalThis.__runnerPrivateModels?.Abel || 'assets/abel.glb', height: 1.8 },
    // Perro the chihuahua: shorter than the people (a cartoon-big chihuahua so he's easy to see)
    Perro: { name: 'Perro', url: globalThis.__runnerPrivateModels?.Perro || 'assets/perro.glb', height: 1.3, touch: /(Leg|Hips|Spine|Head)$/ },
  },
  playerModelHeight: 1.75,        // model is auto-scaled to this height (metres)
  playerModelRotationY: Math.PI, // most generated models face +Z; the runner runs toward -Z

  laneWidth: 2.4,
  startSpeed: 15,      // units per second
  maxSpeed: 36,
  acceleration: 0.22,  // speed gained per second (classic curve)
  gravity: 42,
  jumpVelocity: 13.5,  // peak ≈ 2.2 m: clears barriers, NOT trains (use the ramps)
  rollDuration: 0.85,
  movingTrainSpeed: 9,
  // Difficulty curve. 'steps': every run warms up from wherever it starts, reaches top speed
  // in about 40 s, then each house or tunnel passed makes the obstacles a step trickier.
  // 'classic': the original curve (slow climb to top speed, obstacle mix set by how far into
  // the loop you are). Try the old one with ?curve=classic in the address.
  curve: (() => { try { return new URLSearchParams(location.search).get('curve') === 'classic' ? 'classic' : 'steps'; } catch { return 'steps'; } })(),
  stepsAcceleration: 0.52,
  stepsMaxSpeed: 30,      // top speed for the steps curve (classic: maxSpeed 36)
};
const accelNow = () => (CONFIG.curve === 'steps' ? CONFIG.stepsAcceleration : CONFIG.acceleration);
const topNow = () => (CONFIG.curve === 'steps' ? CONFIG.stepsMaxSpeed : CONFIG.maxSpeed);
// How hard the track is at distance d. warm: 0 at the start of a run .. 1 after the warm-up;
// diff: 0 .. 1 over the first stretch; stage: houses/tunnels passed this run (0-4).
function difficultyAt(d) {
  if (CONFIG.curve === 'classic') return { warm: 1, diff: Math.min(1, d / 1800), stage: 0 };
  const run = Math.max(0, d - (G.startD || 0));
  return { warm: Math.min(1, run / 350), diff: Math.min(1, run / 900), stage: Math.min(4, Math.floor(run / HOLIDAY.length)) };
}

// =====================================================================
// Constants & helpers
// =====================================================================
const LANE_W = CONFIG.laneWidth;
const TRAIN_H = 3.0;
const TRAIN_W = 2.1;
const RAMP_LEN = 7;
const TILE_LEN = 40;
const NUM_TILES = 6;
const SPAWN_AHEAD = 170;
const DESPAWN_BEHIND = 20;
const PLAYER_HALF_W = 0.32;
const PLAYER_HALF_D = 0.3;
const STAND_H = 1.75;
const ROLL_H = 1.1; // L's slide pose is ~1.15 m tall; overhead signs start at 1.35 m
const TOP_SNAP = 0.45; // how far below a train roof you can be and still land on it

const laneX = (l) => (l - 1) * LANE_W;
// The course (rows of obstacles, coins and skateboards) draws from rng(). In a race every
// phone seeds it with the race's number, so everyone gets exactly the same track. Looks-only
// randomness keeps using Math.random so it can never knock the course out of step.
let rng = Math.random;
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function setCourseSeed(seed) { rng = seed == null ? Math.random : mulberry32(seed); }
// set by party races before a run starts (null: a normal run with a random course)
const raceSetup = { seed: null };
const courseLog = []; // what this run's course has spawned so far (tests compare two phones)
const rand = (a, b) => a + rng() * (b - a);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const pickAny = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function weighted(weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let r = rng() * total;
  for (const k in weights) {
    r -= weights[k];
    if (r <= 0 && weights[k] > 0) return k;
  }
  return 'low';
}

// =====================================================================
// Renderer, scene, camera
// =====================================================================
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// Adaptive resolution: start sharp, step down only if frames are consistently slow.
const isPhone = Math.min(window.innerWidth, window.innerHeight) < 700;
const maxPixelRatio = Math.min(window.devicePixelRatio || 1, isPhone ? 1.6 : 1.5);
const minPixelRatio = Math.min(maxPixelRatio, 0.75);
let renderRatio = maxPixelRatio, renderAvg = 16.7, qualityClock = 0, fastStreak = 0;
const quality = { trial: null, holdUntil: 0 };
renderer.setPixelRatio(renderRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
const drawSize = new THREE.Vector2();
let pixelScale = 400;
function updatePixelScale() { renderer.getDrawingBufferSize(drawSize); pixelScale = drawSize.y / 2; }
updatePixelScale();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4a3560);
scene.fog = new THREE.Fog(0x4a3560, 18, 105);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 4.3, 7.8);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updatePixelScale();
});

// =====================================================================
// Textures & materials
// =====================================================================
function canvasTexture(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}
const gravelTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#e0e0e0';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) {
    const v = 179 + Math.random() * 65;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
}, 8, 6);

const lambert = (color) => new THREE.MeshLambertMaterial({ color });
const MAT = {
  // train body palettes (white body geometry is tinted by these)
  trainsHalloween: [0x5b2a86, 0xd8641c, 0x2f4a3a, 0xbfb59a, 0x7a1f2b].map(lambert),
  trainsChristmas: [0xc8323c, 0x1f7a4d, 0xd9a93a, 0xdfe9f2, 0x2b5fa8].map(lambert),
  trainsDead: [0xd6246e, 0x16a0a8, 0x7a2bb0, 0xf2a33a].map(lambert),
  trainsThanksgiving: [0x8a4a22, 0xc98a4a, 0x6a7a4a, 0xa84a2a].map(lambert),
  trainsEaster: [0xff9ec7, 0x9fd8ff, 0xfff08a, 0xb8f59a, 0xd6b0ff].map(lambert),
  trainsNewyear: [0x1b2450, 0x2a1a4a, 0x3a3a5a, 0x16163a].map(lambert),
  trainsPowwow: [0x2ac4b8, 0xd8342a, 0x2a5ad8, 0xe8a020, 0x8a4a2a].map(lambert),
  // built-in fallback runner
  hoodie: lambert(0xff7a1a),
  pants: lambert(0x2b4c8c),
  skin: lambert(0xf1c27d),
  cap: lambert(0xe8253b),
  shoe: lambert(0xffffff),
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
function box(mat, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

// =====================================================================
// World: neighbourhood tiles, Halloween → Christmas, weather
// =====================================================================
const world = new World(scene, { tileLen: TILE_LEN, numTiles: NUM_TILES, laneW: LANE_W, gravelTex });
const tileZ = [];
for (let i = 0; i < NUM_TILES; i++) tileZ.push(0);
// The family's own house (private asset) stands on the street as a landmark.
const tunnel = new Tunnel(scene, { halfWidth: world.edgeX + 0.7 });
let tunnelCardFor = -1; // the tunnel whose welcome card has been shown
const landmark = new Landmark(scene, { url: globalThis.__runnerPrivateModels?.House || 'assets/house.glb', frontX: world.edgeX + 6, pathMat: world.pathMat });
const bonusHouses = new BonusHouses(scene, { frontX: world.edgeX + 6 });
world.skipHouse = (z, side) => landmark.blocks(z, side) || bonusHouses.blocks(z, side);
const trainModels = {};
for (const [k, v] of Object.entries(globalThis.__runnerPrivateModels || {})) if (k.startsWith('train-')) trainModels[k.slice(6)] = v;
const trains = new TrainFleet(scene, { width: TRAIN_W, height: TRAIN_H, models: trainModels });
const barrierModels = {};
for (const [k, v] of Object.entries(globalThis.__runnerPrivateModels || {})) if (k.startsWith('obstacle-')) barrierModels[k.slice(9)] = v;
const meshyBarriers = new MeshyBarriers({ models: barrierModels });
// Send every train texture to the GPU once loaded, so a car type seen for the first time
// (often deep in a run, in a new area) doesn't stall a frame while it uploads.
trains.loaded.then(() => { for (const m of Object.values(trains.meshes)) if (m.material.map) renderer.initTexture(m.material.map); });
// Perro guards the family house: he chases whoever comes back out (unless you are Perro).
const finale = new Finale({ landmark, characters: CONFIG.characters, makeSitClip, inPlaceJump: (c, h) => inPlaceJump(c, h), perroURL: globalThis.__runnerPrivateModels?.Perro || 'assets/perro.glb' });
const chaser = new Chaser(scene, { url: globalThis.__runnerPrivateModels?.Perro || 'assets/perro.glb', height: 0.8, fenceX: world.edgeX });
let chaseClock = 0;
// Skateboard power-up: pickups on the track and the board the runner rides.
const pickups = new BoardPickups(scene);
const RIDE = { time: 10, milesTime: 15, boost: 1.15, every: 380 };
let rideBoard = null, rideBoardArt = null, lastPickupD = 0;
function rideMesh() {
  const art = characterId === 'Miles';
  if (art) return (rideBoardArt ||= makeRideBoard({ art: true }));
  return (rideBoard ||= makeRideBoard());
}
function startRide() {
  G.ride = characterId === 'Miles' ? RIDE.milesTime : RIDE.time;
  G.rideMax = G.ride;
  for (const b of [rideBoard, rideBoardArt]) if (b) b.removeFromParent();
  const b = rideMesh();
  runner.root.add(b);
  b.position.set(0, 0, 0);
  if (glb?.board) glb.board.visible = false; // Miles: his hand-held deck is under his feet now
  ui.rideHud.classList.remove('hidden');
  beep(660, 0.1, 'square', 0.04, 1.6); setTimeout(() => beep(990, 0.14, 'square', 0.04, 1.3), 90);
}
// ---- jetpack (Space only): fly over everything for a few seconds
const FLY = { time: 6, y: 5.4, every: 260 };
const jetpacks = new JetpackPickups(scene);
const backpack = makeJetpack();
backpack.visible = false;
let lastJetD = 0;
function startFly() {
  G.fly = FLY.time; G.flyMax = FLY.time;
  const perro = characterId === 'Perro';
  if (backpack.parent !== runner.root) runner.root.add(backpack);
  backpack.position.set(0, perro ? 0.75 : 1.2, perro ? -0.05 : 0.24);
  backpack.scale.setScalar(perro ? 0.7 : 1);
  backpack.visible = true;
  for (const f of backpack.userData.flames) f.visible = true;
  G.rollTimer = 0;
  ui.rideHud.querySelector('.ride-icon').textContent = '\u{1F680}';
  ui.rideHud.classList.remove('hidden');
  // a trail of star crystals to steer through up in the sky
  const n = Math.floor(G.speed * FLY.time / 2.6);
  for (let i = 0; i < n; i++) {
    const lane = Math.round(1 + Math.sin(i * 0.22) * 1.2);
    addCoin(laneX(Math.max(0, Math.min(2, lane))), FLY.y + 0.75, G.pz - 14 - i * 2.6);
  }
  beep(300, 0.5, 'sawtooth', 0.04, 3); setTimeout(() => beep(900, 0.2, 'square', 0.03, 1.4), 200);
}
function endFly() {
  if (!(G.fly > 0) && !backpack.visible) return;
  G.fly = 0;
  backpack.visible = false;
  for (const f of backpack.userData.flames) f.visible = false;
  if (!(G.ride > 0)) ui.rideHud.classList.add('hidden');
  ui.rideHud.querySelector('.ride-icon').textContent = '\u{1F6F9}';
  G.safe = Math.max(G.safe || 0, 1.4); // land safely, even on a train roof
  beep(520, 0.15, 'triangle', 0.04, 0.5);
}
function endRide(broken = false) {
  G.ride = 0;
  for (const b of [rideBoard, rideBoardArt]) if (b) b.removeFromParent();
  if (glb?.board) glb.board.visible = true;
  ui.rideHud.classList.add('hidden');
  if (broken) { flash(0.5); G.shake = 0.4; G.safe = 1.2; beep(240, 0.25, 'sawtooth', 0.05, 0.4); }
  else beep(520, 0.12, 'triangle', 0.04, 0.6);
}
let testTimeScale = 1; // test hook: slow motion
const themeLabel = document.getElementById('season-hud');
const seasonMeter = document.getElementById('season-progress');
let seasonMix = -1, currentSeason = '', holiday = holidayAt(0), weights = holidayWeights(0);
function setSeason(distance, force = false) {
  holiday = holidayAt(distance);
  weights = holidayWeights(distance);
  world.setSeason(holiday, force);
  seasonMix = snowAt(distance);
  const name = holiday.name;
  if (name !== currentSeason || force) {
    currentSeason = name;
    themeLabel.textContent = name;
    themeLabel.dataset.season = name;
    themeLabel.style.color = holiday.color;
  }
  const pct = Math.round(holiday.progress * 100);
  if (pct !== setSeason.pct) { setSeason.pct = pct; seasonMeter.style.width = pct + '%'; }
}

// =====================================================================
// Obstacles: trains, ramps, barriers (pooled, one or two draw calls each)
// =====================================================================
const rampShape = new THREE.Shape();
rampShape.moveTo(0, 0);
rampShape.lineTo(0, TRAIN_H);
rampShape.lineTo(RAMP_LEN, 0);
rampShape.closePath();
const rampGeo = new THREE.ExtrudeGeometry(rampShape, { depth: TRAIN_W - 0.1, bevelEnabled: false });
rampGeo.rotateY(-Math.PI / 2); // shape x -> +z (toward the player), extrude depth -> -x
rampGeo.translate((TRAIN_W - 0.1) / 2, 0, 0);

const themeAt = (z) => holidayPick(-z);
const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
}
const pools = new Map();
function acquire(kind, make) {
  let list = pools.get(kind);
  if (!list) pools.set(kind, (list = []));
  const obj = list.pop() || make();
  obj.visible = true;
  if (!obj.parent) scene.add(obj);
  return obj;
}
function release(kind, obj) {
  obj.visible = false;
  pools.get(kind).push(obj);
}

function makeTrain(L, withRamp, moving, theme) {
  const g = acquire('train', () => {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(undefined, MAT.trainsHalloween[0]), new THREE.Mesh(undefined, P.glowVC), new THREE.Mesh(rampGeo, world.rampMat));
    return grp;
  });
  const [body, detail, ramp] = g.children;
  body.geometry = cached('tb' + L, () => P.trainBodyGeo(L));
  body.material = pickAny({ christmas: MAT.trainsChristmas, dead: MAT.trainsDead, thanksgiving: MAT.trainsThanksgiving, easter: MAT.trainsEaster, newyear: MAT.trainsNewyear, powwow: MAT.trainsPowwow }[theme] || MAT.trainsHalloween);
  detail.geometry = cached(`td${L}${theme}${moving}`, () => P.trainDetailGeo(L, theme, moving));
  // The Meshy trains when they have loaded; the simple box trains until then.
  const fancy = trains.build(g, L, moving, theme);
  body.visible = detail.visible = !fancy;
  ramp.visible = withRamp;
  return g;
}
// Space has low gravity: jumps go higher and hang longer.
const MOON_GRAVITY = 0.6;
const gravityNow = () => CONFIG.gravity * (1 - (1 - MOON_GRAVITY) * (weights.space || 0));
const BARRIERS = {
  halloween: { low: P.lowHalloweenGeo, lowGlow: P.lowHalloweenGlowGeo, high: P.highHalloweenGeo, highGlow: P.highHalloweenGlowGeo },
  dead: { low: P.lowDeadGeo, lowGlow: P.lowDeadGlowGeo, high: P.highDeadGeo, highGlow: P.highDeadGlowGeo },
  thanksgiving: { low: P.lowThanksGeo, high: P.highThanksGeo },
  christmas: { low: P.lowChristmasGeo, high: P.highChristmasGeo, highGlow: P.highChristmasGlowGeo },
  easter: { low: P.lowEasterGeo, high: P.highEasterGeo },
  newyear: { low: FP.lowNewYearGeo, high: FP.highNewYearGeo },
  powwow: { low: FP.lowPowwowGeo, high: FP.highPowwowGeo },
  jungle: { low: AP.lowJungleGeo, high: AP.highJungleGeo },
  desert: { low: AP.lowDesertGeo, high: AP.highDesertGeo },
  space: { low: AP.lowSpaceGeo, lowGlow: AP.lowSpaceGlowGeo, high: AP.highSpaceGeo, highGlow: AP.highSpaceGlowGeo },
};
function makeBarrier(type, theme) {
  const kind = type + theme;
  const B = BARRIERS[theme] || BARRIERS.halloween;
  const g = acquire(kind, () => {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(cached(kind, B[type]), P.litVC));
    const glowMake = B[type + 'Glow'];
    if (glowMake) grp.add(new THREE.Mesh(cached(kind + 'g', glowMake), P.glowVC));
    return grp;
  });
  // The Meshy barrier for this holiday, once it has loaded; the built-in one until then.
  const fancy = meshyBarriers.get(kind);
  if (fancy && !g.userData.fancy) { g.userData.fancy = new THREE.Mesh(fancy.geo, fancy.mat); g.add(g.userData.fancy); }
  for (const c of g.children) c.visible = fancy ? c === g.userData.fancy : true;
  g.userData.kind = kind;
  return g;
}

// Collectibles: two instanced batches (Halloween sweets / candy canes).
const COIN_CAP = 220;
const coinBatches = {
  candy: new THREE.InstancedMesh(P.candyGeo(), P.litVC, COIN_CAP),
  skull: new THREE.InstancedMesh(P.sugarSkullCoinGeo(), P.litVC, COIN_CAP),
  corn: new THREE.InstancedMesh(P.candyCornGeo(), P.litVC, COIN_CAP),
  cane: new THREE.InstancedMesh(P.caneGeo(1.15), P.litVC, COIN_CAP),
  egg: new THREE.InstancedMesh(P.eggCoinGeo(), P.litVC, COIN_CAP),
  star: new THREE.InstancedMesh(FP.starCoinGeo(), P.litVC, COIN_CAP),
  medallion: new THREE.InstancedMesh(FP.medallionCoinGeo(), P.litVC, COIN_CAP),
  banana: new THREE.InstancedMesh(AP.bananaCoinGeo(), P.litVC, COIN_CAP),
  nugget: new THREE.InstancedMesh(AP.nuggetCoinGeo(), P.litVC, COIN_CAP),
  crystal: new THREE.InstancedMesh(AP.crystalCoinGeo(), P.litVC, COIN_CAP),
};
const COIN_KIND = { halloween: 'candy', dead: 'skull', thanksgiving: 'corn', powwow: 'medallion', christmas: 'cane', newyear: 'star', easter: 'egg', jungle: 'banana', desert: 'nugget', space: 'crystal' };
const COIN_HOLIDAY = Object.fromEntries(Object.entries(COIN_KIND).map(([h, k]) => [k, h]));
// Visible candy is kept packed at the front of each batch (mesh.count), so the
// GPU only draws real sweets.
const coinSlots = Object.fromEntries(Object.keys(coinBatches).map((k) => [k, []]));
for (const mesh of Object.values(coinBatches)) {
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  scene.add(mesh);
}
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cp = new THREE.Vector3(), _cs = new THREE.Vector3(1, 1, 1);

// =====================================================================
// Player (built-in blocky runner, optionally replaced by a GLB)
// =====================================================================
function makeRunner() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(box(MAT.hoodie, 0.7, 0.72, 0.42, 0, 1.17, 0));
  body.add(box(MAT.skin, 0.44, 0.44, 0.42, 0, 1.78, 0));
  body.add(box(MAT.cap, 0.48, 0.14, 0.46, 0, 2.0, 0));
  body.add(box(MAT.cap, 0.4, 0.05, 0.25, 0, 1.95, 0.3)); // cap brim (faces camera = backwards cap)
  const limb = (mat, w, h, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(box(mat, w, h, w, 0, -h / 2, 0));
    body.add(pivot);
    return pivot;
  };
  const armL = limb(MAT.hoodie, 0.18, 0.66, -0.45, 1.5);
  const armR = limb(MAT.hoodie, 0.18, 0.66, 0.45, 1.5);
  const legL = limb(MAT.pants, 0.24, 0.8, -0.18, 0.82);
  const legR = limb(MAT.pants, 0.24, 0.8, 0.18, 0.82);
  legL.add(box(MAT.shoe, 0.28, 0.14, 0.38, 0, -0.78, -0.05));
  legR.add(box(MAT.shoe, 0.28, 0.14, 0.38, 0, -0.78, -0.05));
  scene.add(root);
  return { root, body, armL, armR, legL, legR };
}
const runner = makeRunner();
const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1,20),new THREE.MeshBasicMaterial({color:0x171827,transparent:true,opacity:.24,depthWrite:false}));
contactShadow.rotation.x=-Math.PI/2;contactShadow.scale.set(.54,.38,1);
scene.add(contactShadow);

// Optional GLB character
let glb = null;
let modelStatus = CONFIG.playerModel ? 'loading' : 'fallback';
const playButton = document.getElementById('play-btn');
const loadLabel = document.getElementById('loading');
if (CONFIG.playerModel) playButton.disabled = true;
function finishModelLoad(status) {
  modelStatus = status === 'fallback' && glb ? 'ready' : status;
  playButton.disabled = false;
  document.querySelectorAll('.pick.loading').forEach((b) => b.classList.remove('loading'));
  loadLabel.textContent = status === 'ready' ? '' : 'Character unavailable — using the default runner.';
}
function inPlaceJump(clip, restHips) {
  // The source clip contains two leaps and forward travel. Use the main leap only, in place.
  // The hip height is capped at the character's own standing height (L: 0.59, Cruz: ~0.95 in
  // their skeleton units) so the game's physics alone decides how high he goes.
  const jump = THREE.AnimationUtils.subclip(clip, 'RunnerJump', 33, 82, 30);
  const [rx, ry, rz] = restHips || [0, 0.59, 0];
  for (const track of jump.tracks) {
    if (!/Hips.position$/.test(track.name)) continue;
    for (let i = 0; i < track.values.length; i += 3) {
      track.values[i] = rx;
      track.values[i + 1] = Math.min(ry * 0.982, track.values[i + 1]);
      track.values[i + 2] = rz;
    }
  }
  return jump;
}
const characterCache = new Map(); // id -> prepared glb record
let onRunnerPicked = null; // set by Play Together: tell the room when you switch runner
let characterId = (() => { try { return localStorage.getItem('holidayRushCharacter') || 'L'; } catch { return 'L'; } })();
if (!CONFIG.characters[characterId]) characterId = 'L';
function useCharacter(rec) {
  if (glb && glb !== rec) glb.pivot.visible = false;
  glb = rec;
  if (rec) { rec.pivot.visible = true; runner.body.visible = false; }
}
function loadCharacter(id) {
  characterId = id;
  onRunnerPicked?.(id);
  try { localStorage.setItem('holidayRushCharacter', id); } catch { /* private mode */ }
  document.querySelectorAll('[data-character]').forEach((b) => {
    const on = b.dataset.character === id;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-checked', on);
    b.classList.toggle('loading', on && !characterCache.has(id));
  });
  if (typeof showSelectedCard === 'function') showSelectedCard();
  if (characterCache.has(id)) { useCharacter(characterCache.get(id)); playGlbAction(G.state === 'menu' ? 'idle' : 'run'); finishModelLoad('ready'); if (G.state === 'menu') cheer(); return; }
  modelStatus = 'loading';
  playButton.disabled = true;
  const label = CONFIG.characters[id].name;
  new GLTFLoader().load(
    CONFIG.characters[id].url,
    (gltf) => {
      if (characterId !== id) return; // another character was picked meanwhile
      try {
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
        }
      });
      const inner = new THREE.Group();
      inner.add(model);
      let bb = new THREE.Box3().setFromObject(model);
      const size = bb.getSize(new THREE.Vector3());
      model.scale.setScalar((CONFIG.characters[id].height || CONFIG.playerModelHeight) / (size.y || 1));
      bb = new THREE.Box3().setFromObject(model);
      const c = bb.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -bb.min.y, -c.z);
      const pivot = new THREE.Group();
      pivot.add(inner);
      inner.rotation.y = CONFIG.playerModelRotationY;
      runner.root.add(pivot);

      const mixer = new THREE.AnimationMixer(model);
      const clips = gltf.animations || [];
      const find = (...names) => clips.find((cl) => names.some((n) => cl.name.toLowerCase().includes(n)));
      const actions = {};
      if (id === 'Perro') { // a sitting pose, built from his bones while he's still in his resting pose
        const sit = makeSitClip(model);
        if (sit) { actions.sit = mixer.clipAction(sit); actions.sit.setLoop(THREE.LoopOnce, 1); actions.sit.clampWhenFinished = true; }
      }
      const runClip = find('run', 'sprint', 'jog', 'walk') || clips[0];
      const isCheer = (cl) => /cheer|celebrat|victory|happy/i.test(cl.name);
      const jumpClip = clips.find((cl) => /jump/i.test(cl.name) && !isCheer(cl));
      const idleClip = find('idle');
      const rollClip = find('roll', 'slide', 'crouch');
      let cheerClip = clips.find(isCheer);
      if (cheerClip) {
        if (cheerClip.duration > 6.5) { cheerClip = cheerClip.clone(); cheerClip.duration = 6.5; cheerClip.trim(); } // long routines: just the lively part
        actions.cheer = mixer.clipAction(cheerClip);
        actions.cheer.setLoop(THREE.LoopRepeat, cheerClip.duration > 3 ? 1 : 2); // short cheers twice, then hold
        actions.cheer.clampWhenFinished = true;
      }
      if (runClip) actions.run = mixer.clipAction(runClip);
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (jumpClip) {
        let hipsBone = null;
        model.traverse((o) => { if (!hipsBone && o.isBone && /Hips$/.test(o.name)) hipsBone = o; });
        actions.jump = mixer.clipAction(inPlaceJump(jumpClip, hipsBone?.position.toArray()));
        actions.jump.setLoop(THREE.LoopOnce, 1);
        actions.jump.clampWhenFinished = true;
        actions.jump.setEffectiveTimeScale(actions.jump.getClip().duration / (2 * CONFIG.jumpVelocity / gravityNow()));
      }
      const base = runClip ? { clip: runClip, time: Math.min(0.15, runClip.duration / 2) } : null;
      const slide = rollClip ? { clip: rollClip, height: ROLL_H } : createSlideClip(model, CONFIG.rollDuration, base);
      if (slide) {
        actions.roll = mixer.clipAction(slide.clip);
        actions.roll.setLoop(THREE.LoopOnce, 1);
        actions.roll.clampWhenFinished = true;
      }
      const land = createLandClip(model, base);
      if (land) {
        actions.land = mixer.clipAction(land.clip);
        actions.land.setLoop(THREE.LoopOnce, 1);
        actions.land.clampWhenFinished = true;
      }
      const initial = actions.idle || actions.run;
      initial?.play();
      // Foot lock: remember the four foot/toe bones and how far the soles sit below them,
      // so blends between animations can never push a foot through the ground.
      // Sample ~600 surface points on the parts that can touch the ground (feet, hands, hips)
      // and track their skinned height each frame.
      const feet = [];
      model.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        const bones = o.skeleton.bones, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
        const touchRe = CONFIG.characters[id].touch || /(Foot|ToeBase|Toe_End|Hand|Hips)/;
        const touchy = new Set(bones.map((b, i) => (touchRe.test(b.name) ? i : -1)).filter((i) => i >= 0));
        const cand = [];
        for (let i = 0; i < si.count; i++) {
          let best = 0, bi = -1;
          for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
          if (touchy.has(bi)) cand.push(i);
        }
        const step = Math.max(1, Math.floor(cand.length / 600));
        for (let k = 0; k < cand.length; k += step) feet.push([o, cand[k]]);
      });
      const footMinY = () => {
        let m = Infinity;
        for (const [mesh, i] of feet) { mesh.getVertexPosition(i, _footV); _footV.applyMatrix4(mesh.matrixWorld); if (_footV.y < m) m = _footV.y; }
        return m;
      };
      const sole = 0;
      const runRate = runClip ? Math.min(1, 0.633 / runClip.duration) : 1; // a quicker sprint cycle is slowed to the usual stride
      const rec = { id, pivot, model, mixer, actions, current: initial || null, feet, sole, footMinY, runRate };
      if (id === 'Perro') { pivot.updateMatrixWorld(true); rec.gear = addSpaceGear(model); }
      characterCache.set(id, rec);
      characterExtras(id, rec);
      useCharacter(rec);
      finishModelLoad('ready');
      if (G.state === 'menu') cheer();
      console.info('[runner] Loaded model with clips:', clips.map((cl) => cl.name));
      } catch (error) {
        console.error('Runner model setup failed:', error);
        if (!glb) runner.body.visible = true;
        finishModelLoad('fallback');
      }
    },
    undefined, // no percentage: the server sends the file compressed, so the browser's count can pass 100%
    (error) => { console.error('Runner model load failed:', error); if (!glb) runner.body.visible = true; finishModelLoad('fallback'); }
  );
}
// Per-character touches (Cruz's watch and shirt); filled in by characterExtras below.
function characterExtras(id, rec) {
  const extra = CHARACTER_EXTRAS[id];
  if (extra) extra(rec);
  wearOutfit(rec, outfitState.wearing(id));
}
const CHARACTER_EXTRAS = {
  Miles(rec) {
    rec.brim = addCapBrim(rec);
    rec.board = attachSkateboard(rec, rec.actions.run?.getClip());
  },
  Cruz(rec) {
    rec.watch = addWatch(rec.model);
    rec.flutter = addShirtFlutter(rec.model, cruzRegions(rec.model));
    console.info('[runner] Cruz extras: watch triangles', rec.watch?.painted, 'flutter vertices', rec.flutter.flutterVerts);
  },
};
// Character carousel: three cards at a time; arrows or a swipe show the next ones.
const picker = document.getElementById('picker');
const pickPrev = document.getElementById('pick-prev'), pickNext = document.getElementById('pick-next');
function updatePickArrows() {
  if (!picker) return;
  pickPrev.disabled = picker.scrollLeft < 4;
  pickNext.disabled = picker.scrollLeft + picker.clientWidth > picker.scrollWidth - 4;
}
function scrollPicker(dir) {
  const card = picker.querySelector('.pick');
  const step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(picker).columnGap || 0) : picker.clientWidth / 3;
  picker.scrollBy({ left: dir * step, behavior: 'smooth' });
}
function showSelectedCard() {
  const sel = picker?.querySelector('.pick.selected');
  if (!sel) return;
  const l = sel.offsetLeft - picker.offsetLeft, r = l + sel.offsetWidth;
  if (l < picker.scrollLeft) picker.scrollTo({ left: l, behavior: 'smooth' });
  else if (r > picker.scrollLeft + picker.clientWidth) picker.scrollTo({ left: r - picker.clientWidth, behavior: 'smooth' });
}
if (picker) {
  for (const [b, d] of [[pickPrev, -1], [pickNext, 1]]) {
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); scrollPicker(d); });
  }
  picker.addEventListener('scroll', updatePickArrows, { passive: true });
  window.addEventListener('resize', updatePickArrows);
  requestAnimationFrame(() => { showSelectedCard(); updatePickArrows(); });
}
document.querySelectorAll('[data-character]').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation();
  if (b.dataset.character !== characterId || modelStatus !== 'loading') loadCharacter(b.dataset.character);
  askWhoFor(b.dataset.character);
}));
// A phone gets passed around: when a family member's phone switches to another family
// member's runner, ask whether that person is playing now, so the score goes under the
// right name. Guests can run as anyone, so they're never asked.
const raEl = document.getElementById('runner-ask');
let raFor = null, raTimer = 0;
function askWhoFor(id) {
  const p = Players.current();
  if (!raEl || !p?.family || p.family === id || !Players.FAMILY.includes(id) || !CONFIG.characters[id]) { hideAsk(); return; }
  raFor = id;
  const name = CONFIG.characters[id].name;
  document.getElementById('ra-q').textContent = `Playing as ${name} now?`;
  document.getElementById('ra-yes').textContent = `Yes, I'm ${name}`;
  document.getElementById('ra-no').textContent = `No, still ${p.name}`;
  raEl.classList.remove('hidden');
  clearTimeout(raTimer); raTimer = setTimeout(hideAsk, 12000);
}
function hideAsk() { raEl?.classList.add('hidden'); raFor = null; clearTimeout(raTimer); }
raEl?.addEventListener('pointerdown', (e) => e.stopPropagation());
raEl?.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('ra-yes')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (raFor) {
    const name = CONFIG.characters[raFor].name;
    Players.choose(name, raFor);
    renderWhoChip();
    if (party.code) party.rename(name, Players.current().pid);
  }
  hideAsk();
});
document.getElementById('ra-no')?.addEventListener('click', (e) => { e.stopPropagation(); hideAsk(); });
if (CONFIG.playerModel) loadCharacter(characterId);


// Cross-fade times (seconds) tuned per transition so every change reads as one motion.
const FADES = { roll: 0.09, jump: 0.08, land: 0.06, run: 0.14, idle: 0.3, sit: 0.55, cheer: 0.25 };
// Celebration: characters with a cheer clip throw their hands up when picked,
// on a new best score, and when a race ends with them still running.
let cheerUntil = 0;
function cheer() {
  const a = glb?.actions.cheer;
  if (!a) return;
  cheerUntil = performance.now() + a.getClip().duration * a.repetitions * 1000;
  if (glb.current === a) a.reset().play(); else playGlbAction('cheer');
}
let glbWant = '';
function playGlbAction(name) {
  if (!glb) return;
  const next = glb.actions[name] || glb.actions.run;
  if (!next || next === glb.current) return;
  let fade = FADES[name] ?? 0.12;
  if (glbWant === 'roll' && name === 'run') fade = 0.16; // rise out of the slide
  glbWant = name;
  next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  // A slide that starts late (fast-drop from a jump) plays faster so it ends with the slide.
  if (name === 'roll') next.setEffectiveTimeScale(CONFIG.rollDuration / Math.max(0.35, G.rollTimer));
  if (glb.current) glb.current.fadeOut(fade);
  glb.current = next;
}

// =====================================================================
// Audio (tiny synth blips, no files needed)
// =====================================================================
let actx = null;
const music = new Music();
{
  const mb = document.getElementById('music-btn');
  const show = () => { mb?.classList.toggle('off', !music.on); mb?.setAttribute('aria-pressed', String(music.on)); };
  mb?.addEventListener('pointerdown', (e) => e.stopPropagation());
  mb?.addEventListener('click', (e) => { e.stopPropagation(); ensureAudio(); music.setOn(!music.on); show(); });
  show();
}
function ensureAudio() {
  try {
    if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); loadBark(actx, globalThis.__runnerBarkURL || 'assets/sounds/perro-bark.mp3'); music.attach(actx); }
    if (actx.state === 'suspended') actx.resume();
  } catch {
    actx = null;
  }
}
function beep(freq, dur = 0.08, type = 'square', vol = 0.04, slide = 1) {
  if (!actx) return;
  const t = actx.currentTime;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// =====================================================================
// Game state
// =====================================================================
const ui = {
  score: document.getElementById('score-hud'),
  coins: document.getElementById('coins-hud'),
  best: document.getElementById('best-hud'),
  menu: document.getElementById('menu'),
  over: document.getElementById('over'),
  finalScore: document.getElementById('final-score'),
  finalCoins: document.getElementById('final-coins'),
  finalBest: document.getElementById('final-best'),
  newBest: document.getElementById('new-best'),
  flash: document.getElementById('flash'),
  loading: document.getElementById('loading'),
  pauseBtn: document.getElementById('pause-btn'),
  paused: document.getElementById('paused'),
  card: document.getElementById('holiday-card'),
  rideHud: document.getElementById('ride-hud'),
  rideBar: document.getElementById('ride-bar'),
  overTitle: document.querySelector('#over .title'),
};

function loadBest() {
  try {
    // fresh start (see Scores.FRESH_AT): forget this phone's old best and any unsent old run, once
    if (!localStorage.getItem('holidayRushFresh1')) {
      localStorage.removeItem('subwayRushBest'); localStorage.removeItem('holidayRushPending');
      localStorage.setItem('holidayRushFresh1', '1');
    }
    return Number(localStorage.getItem('subwayRushBest')) || 0;
  } catch {
    return 0;
  }
}
function saveBest(v) {
  try {
    localStorage.setItem('subwayRushBest', String(v));
  } catch {
    /* storage unavailable – keep best in memory only */
  }
}

const G = {
  state: 'menu', // menu | playing | crashed | over
  px: 0, py: 0, pz: 0, vy: 0,
  lane: 1, prevLane: 1,
  speed: CONFIG.startSpeed,
  grounded: true,
  rollTimer: 0,
  landTimer: 0,
  lean: 0,
  stumbleTimer: 0,
  crashTimer: 0,
  shake: 0,
  phase: 0,
  coins: 0,
  score: 0,
  best: loadBest(),
  nextRowZ: -45,
  laneEnd: [Infinity, Infinity, Infinity],
  overAt: 0,
};
let testInvincible = false; // automated tests only
let testCamera = null;
let testSit = false; // test hook: hold Perro's sitting pose
const obstacles = [];
const coins = [];
ui.best.textContent = `BEST ${G.best}`;

// ---------------------------------------------------------------- start at a holiday you've reached
// Saved by holiday id (older saves used positions in the list before New Year's and the
// Powwow were added, so those are translated once with the old order).
const REACH_KEY = 'holidayRushReachedIds', START_KEY = 'holidayRushStartId';
const OLD_ORDER = ['halloween', 'dead', 'thanksgiving', 'christmas', 'easter', 'jungle', 'desert', 'space'];
const idxOf = (id) => HOLIDAYS.findIndex((h) => h.id === id);
const startPick = {
  reached: (() => {
    try {
      const ids = JSON.parse(localStorage.getItem(REACH_KEY) || 'null')
        || (JSON.parse(localStorage.getItem('holidayRushReached') || '[0]')).map((i) => OLD_ORDER[i]).filter(Boolean);
      return new Set(ids.map(idxOf).filter((i) => i >= 0).concat(0));
    } catch { return new Set([0]); }
  })(),
  index: (() => {
    try {
      const id = localStorage.getItem(START_KEY) ?? OLD_ORDER[+localStorage.getItem('holidayRushStart')];
      const i = idxOf(id); return i >= 0 ? i : 0;
    } catch { return 0; }
  })(),
};
const saveReached = () => { try { localStorage.setItem(REACH_KEY, JSON.stringify([...startPick.reached].map((i) => HOLIDAYS[i].id))); } catch { /* private mode */ } };
if (!startPick.reached.has(startPick.index)) startPick.index = 0;
function markReached(i) {
  if (startPick.reached.has(i)) return;
  startPick.reached.add(i);
  saveReached();
  renderStartPicker();
  toast(toastEl, { text: `${HOLIDAYS[i].name} unlocked! Start there from the menu next time.` });
}
function renderStartPicker() {
  const el = document.getElementById('start-holiday');
  if (!el) return;
  const ICON = { halloween: '\u{1F383}', dead: '\u{1F480}', thanksgiving: '\u{1F983}', powwow: '\u{1F941}', christmas: '\u{1F384}', newyear: '\u{1F386}', easter: '\u{1F430}', jungle: '\u{1F334}', desert: '\u{1F3DC}\u{FE0F}', space: '\u{1F680}' };
  const icons = HOLIDAYS.map((h) => ICON[h.id] || '\u{2B50}');
  el.innerHTML = HOLIDAYS.map((h, i) => {
    const open = startPick.reached.has(i), on = i === startPick.index;
    return `<button class="sh${on ? ' on' : ''}" data-i="${i}" ${open ? '' : 'disabled'} aria-pressed="${on}" title="${open ? 'Start in ' + h.name : 'Reach ' + h.name + ' to start there'}">` +
      `<span class="sh-i">${open ? icons[i] : '\u{1F512}'}</span><span class="sh-n">${(h.short || h.name).replace('Day of the Dead', 'Day of the Dead').replace('Thanksgiving', 'Thanks-giving')}</span></button>`;
  }).join('');
  document.getElementById('start-wrap')?.classList.toggle('hidden', startPick.reached.size < 2);
  requestAnimationFrame(() => { updateShArrows?.(); showSelectedPlace?.(); });
}
document.getElementById('start-holiday')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button[data-i]');
  if (!b || b.disabled) return;
  startPick.index = +b.dataset.i;
  try { localStorage.setItem(START_KEY, HOLIDAYS[startPick.index].id); } catch { /* private mode */ }
  renderStartPicker();
});
document.getElementById('start-holiday')?.addEventListener('pointerdown', (e) => e.stopPropagation());
// The places row scrolls sideways like the runners when it doesn't fit; arrows show when there's more.
const shRow = document.getElementById('start-holiday'), shWrap = document.getElementById('sh-wrap');
const shPrev = document.getElementById('sh-prev'), shNext = document.getElementById('sh-next');
function updateShArrows() {
  if (!shRow) return;
  const fits = shRow.scrollWidth <= shRow.clientWidth + 2;
  shWrap.classList.toggle('fits', fits);
  shPrev.disabled = shRow.scrollLeft < 4;
  shNext.disabled = shRow.scrollLeft + shRow.clientWidth > shRow.scrollWidth - 4;
}
function showSelectedPlace() {
  const sel = shRow?.querySelector('.sh.on');
  if (!sel || shWrap.classList.contains('fits')) return;
  const l = sel.offsetLeft - shRow.offsetLeft, r = l + sel.offsetWidth;
  if (l < shRow.scrollLeft) shRow.scrollLeft = l;
  else if (r > shRow.scrollLeft + shRow.clientWidth) shRow.scrollLeft = r - shRow.clientWidth;
}
if (shRow) {
  for (const [b, d] of [[shPrev, -1], [shNext, 1]]) {
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); shRow.scrollBy({ left: d * shRow.clientWidth * 0.6, behavior: 'smooth' }); });
  }
  shRow.addEventListener('scroll', updateShArrows, { passive: true });
  shRow.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  shRow.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
  addEventListener('resize', updateShArrows);
}
renderStartPicker();

function resetGame() {
  stopFinale();
  SEASON.cap = race.on && race.mode === 'timed' ? RACE_SEASON_CAP : Infinity;
  for (const o of obstacles) release(o.poolKind, o.mesh);
  obstacles.length = 0;
  for (const c of coins) freeCoin(c);
  coins.length = 0;
  Object.assign(G, {
    px: 0, py: 0, pz: 0, vy: 0, lane: 1, prevLane: 1,
    speed: CONFIG.startSpeed, grounded: true, rollTimer: 0, landTimer: 0, lean: 0, stumbleTimer: 0,
    crashTimer: 0, shake: 0, phase: 0, coins: 0, score: 0, nextRowZ: -45,
    laneEnd: [Infinity, Infinity, Infinity], raceSeed: raceSetup.seed,
  });
  setCourseSeed(raceSetup.seed);
  courseLog.length = 0;
  // start at the beginning of the chosen holiday; the score counts from here
  G.startD = (raceSetup.seed != null ? 0 : startPick.index) * HOLIDAY.length; // races start in Halloween
  G.pz = -G.startD; G.nextRowZ = G.pz - 45;
  for (let i = 0; i < NUM_TILES; i++) {
    tileZ[i] = Math.round(G.pz / TILE_LEN) * TILE_LEN + TILE_LEN - i * TILE_LEN;
    world.layoutTile(i, tileZ[i]);
  }
  setSeason(G.startD, true);
  landmark.reset(G.pz);
  landmark.manual = false;
  HR.phase = ''; HR.slot = -1; HR.ease = 0; chaser.stop(); G.caught = false;
  if (G.ride > 0) endRide(); G.ride = 0; endFly(); G.safe = 0; pickups.clear(); jetpacks.clear(); lastPickupD = G.startD; lastJetD = G.startD; G.runSecs = 0; G.testRun = false;
  runner.root.visible = true; contactShadow.visible = true;
  runner.root.rotation.set(0, 0, 0);
  runner.root.position.set(0, 0, G.pz);
  runner.body.scale.set(1, 1, 1);
  if (glb) glb.pivot.scale.set(1, 1, 1);
  playGlbAction('run');
  spawnAhead();
}

function startGame() {
  if (modelStatus === 'loading' || missionsOpen) return;
  if (party.code && !race.on) { openParty(); return; }
  ensureAudio();
  resetGame();
  G.state = 'playing';
  ui.menu.classList.add('hidden');
  ui.over.classList.add('hidden');
  ui.paused.classList.add('hidden');
  ui.pauseBtn.classList.remove('hidden');
  missions.refresh();
  missions.event('runStart');
  beep(520, 0.1, 'square', 0.04, 1.5);
}

function pauseGame() {
  if (G.state !== 'playing' || race.on) return;
  G.state = 'paused';
  ui.paused.classList.remove('hidden');
  ui.pauseBtn.textContent = '\u25B6';
}
function resumeGame() {
  if (G.state !== 'paused') return;
  G.state = 'playing';
  ui.paused.classList.add('hidden');
  ui.pauseBtn.textContent = 'II';
}
function quitToMenu() {
  if (G.state !== 'paused' && G.state !== 'over') return;
  ui.paused.classList.add('hidden');
  ui.over.classList.add('hidden');
  ui.pauseBtn.classList.add('hidden');
  ui.pauseBtn.textContent = 'II';
  resetGame();
  G.state = 'menu';
  ui.menu.classList.remove('hidden');
}

function gameOver() {
  if (race.on) { raceOut(); return; }
  G.state = 'over';
  ui.pauseBtn.classList.add('hidden');
  G.overAt = performance.now();
  const isBest = G.score > G.best;
  if (isBest) {
    G.best = G.score;
    saveBest(G.best);
  }
  ui.finalScore.textContent = G.score;
  ui.finalCoins.textContent = G.coins;
  ui.finalBest.textContent = G.best;
  ui.best.textContent = `BEST ${G.best}`;
  ui.newBest.classList.toggle('hidden', !isBest);
  if (isBest && !G.caught) cheer();
  ui.overTitle.textContent = G.caught ? 'PERRO GOT YOU!' : 'RUN OVER!';
  postRun();
  missions.runEnd();
  renderOverMissions(document.getElementById('over-missions'), missions);
  ui.over.classList.remove('hidden');
}

function flash(opacity = 0.45) {
  ui.flash.style.transition = 'none';
  ui.flash.style.opacity = opacity;
  requestAnimationFrame(() => {
    ui.flash.style.transition = 'opacity .35s';
    ui.flash.style.opacity = 0;
  });
}

function crash() {
  if (G.state !== 'playing' || testInvincible) return;
  if (G.ride > 0) endRide();
  endFly();
  G.state = 'crashed';
  G.crashTimer = race.on && race.mode === 'timed' ? 2.4 : 0.9; // timed race: lose a few seconds, then run on
  G.shake = 0.6;
  flash(0.55);
  beep(160, 0.45, 'sawtooth', 0.07, 0.35);
}

function stumble() {
  if (testInvincible) return;
  const perroChasing = characterId !== 'Perro' && !race.on && chaser.chasing(chaseClock);
  if (G.stumbleTimer > 0) {
    // second bump: if Perro is on your heels he catches you
    if (perroChasing) caught(); else crash();
    return;
  }
  G.stumbleTimer = 3.5;
  G.shake = 0.35;
  flash(0.3);
  beep(220, 0.2, 'triangle', 0.06, 0.6);
  // Perro closes in if he's already chasing, or comes running up from behind
  if (characterId !== 'Perro' && !race.on) {
    if (perroChasing) chaser.closeIn(chaseClock);
    else if (!chaser.active) chaser.start(chaseClock, { behind: { x: G.px, z: G.pz }, chase: 3.6, side: G.px >= 0 ? 1 : -1 });
  }
}
function caught() {
  if (G.state !== 'playing') return;
  G.state = 'crashed';
  G.caught = true;
  G.crashTimer = 1.5;
  G.shake = 0.5;
  flash(0.4);
  chaser.catchRunner(chaseClock, G.px, G.pz);
  beep(180, 0.35, 'sawtooth', 0.06, 0.5);
}

// =====================================================================
// Spawning
// =====================================================================
// Candy type is chosen per ~12 m stretch so a row never mixes sweets and canes.
const hash01 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function addCoin(x, y, z) {
  const kind = COIN_KIND[holidayPick(-z, hash01(Math.floor(-z / 12)))];
  const slots = coinSlots[kind];
  if (slots.length >= COIN_CAP) return;
  const c = { x, y, z, kind, idx: -1, taken: false, lane: Math.round(x / LANE_W) + 1, spin: Math.random() * 6 };
  coins.push(c);
  showCoin(c);
}
function showCoin(c) {
  const slots = coinSlots[c.kind];
  c.idx = slots.length;
  slots.push(c);
  coinBatches[c.kind].count = slots.length;
  setCoinMatrix(c, 0);
  coinBatches[c.kind].instanceMatrix.needsUpdate = true;
}
function setCoinMatrix(c, t) {
  _cq.setFromEuler(_ce.set(0, c.spin + t * 3, c.kind === 'cane' ? 0.2 : 0));
  _cm.compose(_cp.set(c.x, c.y, c.z), _cq, _cs);
  coinBatches[c.kind].setMatrixAt(c.idx, _cm);
}
function hideCoin(c) {
  if (c.idx < 0) return;
  const slots = coinSlots[c.kind], last = slots.pop();
  if (last !== c) { last.idx = c.idx; slots[c.idx] = last; setCoinMatrix(last, 0); }
  c.idx = -1;
  coinBatches[c.kind].count = slots.length;
  coinBatches[c.kind].instanceMatrix.needsUpdate = true;
}
function freeCoin(c) {
  hideCoin(c);
}

const HAZARD = { jungle: 'boulder', desert: 'tumbleweed', space: 'meteor' };
const HAZARD_GEO = { boulder: AP.boulderGeo, tumbleweed: AP.tumbleweedGeo, meteor: AP.meteorGeo };
// Per frame: roll, bounce, or drop out of the sky.
function animateHazard(o, dt, t) {
  const body = o.mesh.children[0];
  if (o.hazard === 'boulder') body.rotation.x += o.vz * dt / 0.6;
  else if (o.hazard === 'tumbleweed') {
    if (!o.cracked && G.pz - o.zMax < 32) { o.cracked = true; music.whip(); } body.rotation.x += o.vz * dt / 0.5; body.position.y = 0.55 + Math.abs(Math.sin(t * 5 + o.x)) * 0.55; }
  else {
    const ring = o.mesh.children[1];
    const ahead = G.pz - o.zMax; // metres until the runner reaches it
    if (o.fall < 0 && ahead < 52) { o.fall = 0; music.whoosh(); } // lands with room to spare
    if (o.fall >= 0 && o.fall < 1) {
      o.fall = Math.min(1, o.fall + dt / 0.85);
      body.position.y = 40 * (1 - o.fall) * (1 - o.fall);
      body.position.x = 6 * (1 - o.fall);
      body.rotation.z += dt * 4;
      if (o.fall >= 1) { o.y0 = 0; o.y1 = 0.95; ring.visible = false; body.position.set(0, 0, 0); music.thud(); }
    }
    if (ring.visible) ring.scale.setScalar(0.85 + 0.25 * Math.abs(Math.sin(t * 8)));
  }
}
function movingTrainAllowed(lane, z) {
  // A train driving toward the player must not sweep through anything already placed
  // in its lane, and nothing hard may be ahead in any lane (keeps every row escapable).
  return !obstacles.some((o) => (o.lane === lane && o.zMax > z - 1) || (o.hard && o.zMin > z));
}

function spawnObstacle(type, lane, z, opts = null) {
  const x = laneX(lane);
  const theme = themeAt(z);
  let o;
  if (type === 'slip') {
    // a thrown banana peel or egg splat lying in the lane (jump it or change lanes)
    const kind = opts?.item === 'egg' ? 'egg' : 'banana';
    const mesh = acquire('slip' + kind, () => {
      const g = new THREE.Group();
      if (kind === 'egg') {
        const white = new THREE.Mesh(new THREE.CircleGeometry(0.75, 18), new THREE.MeshLambertMaterial({ color: 0xfffaf0 }));
        white.rotation.x = -Math.PI / 2; white.scale.set(1, 0.7, 1); g.add(white);
        const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshLambertMaterial({ color: 0xffb21a, emissive: 0x442200 }));
        yolk.scale.y = 0.45; yolk.position.set(0.1, 0.05, 0); g.add(yolk);
        for (let i = 0; i < 4; i++) { const sh = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 5), new THREE.MeshLambertMaterial({ color: [0xff8ac8, 0x8ad8ff, 0xb8ff8a, 0xffe08a][i] })); sh.position.set(Math.cos(i * 1.6) * 0.6, 0.06, Math.sin(i * 1.6) * 0.45); sh.rotation.z = 1.2; g.add(sh); }
      } else {
        const peel = new THREE.MeshLambertMaterial({ color: 0xffd83a, emissive: 0x332200 });
        for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), peel); f.scale.set(1, 0.3, 2.6); f.position.set(Math.cos(i * 1.57) * 0.28, 0.05, Math.sin(i * 1.57) * 0.28); f.rotation.y = -i * 1.57 + Math.PI / 2; g.add(f); }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 6), new THREE.MeshLambertMaterial({ color: 0x6a4a2a })); stem.position.y = 0.12; g.add(stem);
      }
      return g;
    });
    mesh.userData.kind = 'slip' + kind;
    o = { type, lane, x, w: 1.6, y0: 0, y1: 0.35, zMin: z - 0.6, zMax: z + 0.6, hard: false, mesh };
    mesh.position.set(x, 0.02, z);
  } else if (type === 'low') {
    o = { type, lane, x, w: 2.0, y0: 0, y1: 1.0, zMin: z - 0.15, zMax: z + 0.15, hard: false, mesh: makeBarrier('low', theme) };
    o.mesh.position.set(x, 0, z);
  } else if (type === 'high') {
    o = { type, lane, x, w: 2.0, y0: 1.35, y1: 2.75, zMin: z - 0.1, zMax: z + 0.1, hard: false, mesh: makeBarrier('high', theme) };
    o.mesh.position.set(x, 0, z);
  } else if (type === 'hazard') {
    // the areas' own hazards: a boulder rolling at you, a bouncing tumbleweed, a falling meteor.
    // All are jumped over; the meteor only becomes solid once it has landed.
    const kind = opts?.hazard || HAZARD[theme] || 'boulder';
    const mesh = acquire('hz' + kind, () => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(cached('hz' + kind, HAZARD_GEO[kind]), P.litVC);
      grp.add(body);
      if (kind === 'meteor') {
        const glow = new THREE.Mesh(cached('hzmg', AP.meteorGlowGeo), P.glowVC); body.add(glow);
        grp.add(new THREE.Mesh(cached('hzring', AP.warnRingGeo), P.glowVC));
      }
      return grp;
    });
    mesh.userData.kind = 'hz' + kind;
    const body = mesh.children[0];
    body.rotation.set(0, 0, 0); body.position.set(0, kind === 'meteor' ? 0 : 0.6, 0);
    const moving = kind !== 'meteor';
    o = { type, lane, x, w: 1.7, y0: kind === 'meteor' ? 99 : 0, y1: kind === 'tumbleweed' ? 1.15 : 1.15, zMin: z - 0.55, zMax: z + 0.55,
      hard: false, mesh, hazard: kind, vz: moving ? (kind === 'boulder' ? 6 : 4.5) : 0, fall: -1 };
    if (kind === 'meteor') { body.position.y = 40; mesh.children[1].visible = true; mesh.children[1].scale.setScalar(1); }
    mesh.position.set(x, 0, z);
  } else {
    const L = Math.round(rand(14, 26) / 2) * 2; // even lengths share cached geometry
    const ramp = type === 'ramp';
    const moving = type === 'moving';
    const front = ramp ? z - RAMP_LEN : z;
    o = {
      type, lane, x, w: TRAIN_W, y0: 0, y1: TRAIN_H - TOP_SNAP,
      zMin: front - L, zMax: front, walkTop: TRAIN_H, ramp, train: true,
      vz: moving ? CONFIG.movingTrainSpeed : 0, hard: !ramp,
      mesh: makeTrain(L, ramp, moving, theme),
    };
    o.mesh.position.set(x, 0, front);
    if (moving) {
      // clear coins this train would drive through
      for (const c of coins) {
        if (c.lane === lane && c.z > z - 1 && !c.taken) {
          c.taken = true;
          hideCoin(c);
        }
      }
    }
  }
  o.theme = theme;
  o.passed = false;
  o.prevZMax = o.zMax;
  o.poolKind = o.train ? 'train' : o.mesh.userData.kind;
  obstacles.push(o);
  if (courseLog.length < 400 && !opts?.soft) courseLog.push([type, lane, Math.round(z)]);
  G.laneEnd[lane] = Math.min(G.laneEnd[lane], o.zMin);
  return o;
}

function spawnRow(z) {
  const dist = -z;
  const { warm, diff, stage } = difficultyAt(dist);
  const free = [0, 1, 2].map((l) => z <= G.laneEnd[l] - 5);
  const lanes = shuffle([0, 1, 2].filter((l) => free[l]));
  if (!lanes.length) return;

  let hardCount = free.filter((f) => !f).length; // lanes still occupied by long trains
  const middleBusy = !free[1];
  const r = rng();
  // warm-up rows are mostly single barriers; later stops bring more two- and three-lane rows
  const one = warm < 1 ? 0.88 - 0.5 * warm : Math.max(0.12, 0.38 - 0.12 * diff - 0.05 * stage);
  const wanted = r < one ? 1 : warm < 1 || r < 0.85 - 0.04 * stage ? 2 : 3;

  const placed = [];
  const hAt = holidayAt(dist), area = !!HAZARD[hAt.f < 0.5 ? hAt.cur : hAt.next] && !inHouseZone(dist);
  for (const lane of lanes.slice(0, wanted)) {
    const canHard = !middleBusy && hardCount < 2;
    const nearHouse = trainBlocksHouse(lane, dist); // keep the family house in view
    const type = weighted({
      hazard: area && dist > 250 && warm >= 1 && movingTrainAllowed(lane, z) ? 0.12 + 0.03 * stage : 0,
      low: 0.26,
      high: 0.24,
      ramp: nearHouse ? 0 : 0.2,
      train: canHard && !nearHouse ? (0.2 + 0.1 * diff + 0.03 * stage) * (0.35 + 0.65 * warm) : 0,
      moving: canHard && !nearHouse && !trainBlocksHouse(lane, dist - 120) && dist > 250 && warm >= 1 && movingTrainAllowed(lane, z) ? 0.05 + 0.12 * diff + 0.04 * stage : 0,
    });
    if (type === 'train' || type === 'moving') hardCount++;
    placed.push(spawnObstacle(type, lane, z));
  }
  placeCoins(z, placed, free);
  maybeJetpack(z, placed, free, hAt.f < 0.5 ? hAt.cur : hAt.next);
  sabMaybeBox(z, placed, free);
  // now and then a skateboard floats over a free lane (not right in front of a train)
  if (dist - lastPickupD > RIDE.every && dist > 150 && rng() < 0.3) {
    const used = new Set(placed.map((o) => o.lane));
    const lane = [0, 1, 2].find((l) => free[l] && !used.has(l) && !obstacles.some((o) => o.lane === l && o.zMax > z - 30 && o.zMin < z + 4));
    if (lane !== undefined) { pickups.spawn(laneX(lane), z); lastPickupD = dist; }
  }
}

function maybeJetpack(z, placed, free, areaId) {
  const dist = -z;
  if (areaId !== 'space' || dist - lastJetD < FLY.every || rng() > 0.35) return;
  const used = new Set(placed.map((o) => o.lane));
  const lane = [1, 0, 2].find((l) => free[l] && !used.has(l) && !obstacles.some((o) => o.lane === l && o.zMax > z - 30 && o.zMin < z + 4));
  if (lane !== undefined) { jetpacks.spawn(laneX(lane), z); lastJetD = dist; }
}
function placeCoins(z, placed, free) {
  if (rng() < 0.2) return;
  const options = [];
  for (let l = 0; l < 3; l++) {
    const o = placed.find((p) => p.lane === l);
    if (!o) {
      if (free[l]) options.push({ l, kind: 'line' });
    } else if (o.type === 'low') options.push({ l, kind: 'arc', o });
    else if (o.type === 'high') options.push({ l, kind: 'under', o });
    else if (o.type === 'ramp') options.push({ l, kind: 'ramp', o }, { l, kind: 'ramp', o });
  }
  if (!options.length) return;
  const { l, kind, o } = pick(options);
  const x = laneX(l);
  if (kind === 'line') {
    for (let i = 0; i < 7; i++) addCoin(x, 1.0, z + 3 - i * 2.2);
  } else if (kind === 'arc') {
    for (let i = 0; i < 7; i++) {
      const dz = (i - 3) * 1.6;
      addCoin(x, 1.0 + 1.3 * (1 - (dz / 4.8) ** 2), z + dz);
    }
  } else if (kind === 'under') {
    for (let i = 0; i < 5; i++) addCoin(x, 0.55, z + 4 - i * 2);
  } else if (kind === 'ramp') {
    for (const u of [5.6, 4, 2.4, 0.8]) addCoin(x, TRAIN_H * (1 - u / RAMP_LEN) + 1, o.zMax + u);
    for (let zz = o.zMax - 1.5; zz > o.zMin + 1; zz -= 2.4) addCoin(x, TRAIN_H + 1, zz);
  }
}

// The stretch around the family house at the end of each holiday stays clear.
function inHouseZone(d) {
  const off = ((d % HOLIDAY.length) + HOLIDAY.length) % HOLIDAY.length;
  const near = off > HOLIDAY.houseAt - 105 || off < HOLIDAY.houseAt + 52 - HOLIDAY.length; // ramps reach ~7 m toward you // long trains reach back ~35 m
  if (!near) return false;
  // Race home: everyone runs straight past the house, so keep the obstacles coming there
  // (but never in a tunnel, and keep the way clear to the house at the finish)
  if (race.on && race.mode === 'timed') { const n = nearestSlot(d); if (n !== RACE_HOME_SLOT && edgeAt(n) === 'house') return false; }
  return true;
}
function spawnAhead() {
  while (G.nextRowZ > G.pz - SPAWN_AHEAD) {
    if (!inHouseZone(-G.nextRowZ)) spawnRow(G.nextRowZ);
    // in a race the gap comes from distance (not the runner's current speed), so a runner who
    // stumbled still meets exactly the same course
    const sp = G.raceSeed != null ? Math.min(topNow(), Math.sqrt(CONFIG.startSpeed ** 2 + 2 * accelNow() * Math.max(0, -G.nextRowZ - (G.startD || 0)))) : G.speed;
    const { warm, stage } = difficultyAt(-G.nextRowZ);
    // roomier rows while warming up; a little tighter at each later stop
    G.nextRowZ -= Math.max(14, rand(17, 25) + sp * 0.35 + (1 - warm) * 9 - stage * 1.2);
  }
}

// =====================================================================
// Physics helpers
// =====================================================================
function groundAt(px, pz, py) {
  let g = 0;
  for (const o of obstacles) {
    if (!o.train || Math.abs(px - o.x) > o.w / 2) continue;
    if (pz <= o.zMax + 0.2 && pz >= o.zMin - 0.2 && py >= o.walkTop - TOP_SNAP) g = Math.max(g, o.walkTop);
    if (o.ramp) {
      const u = pz - o.zMax;
      if (u >= 0 && u <= RAMP_LEN) {
        const h = o.walkTop * (1 - u / RAMP_LEN);
        if (py >= h - 0.7) g = Math.max(g, h);
      }
    }
  }
  return g;
}

function overlaps(o, px, py, pz, h) {
  return (
    px + PLAYER_HALF_W > o.x - o.w / 2 &&
    px - PLAYER_HALF_W < o.x + o.w / 2 &&
    py + h > o.y0 &&
    py < o.y1 &&
    pz + PLAYER_HALF_D > o.zMin &&
    pz - PLAYER_HALF_D < o.zMax
  );
}

// =====================================================================
// Input
// =====================================================================
function move(dir) {
  if (G.state !== 'playing') return;
  const nl = clamp(G.lane + dir, 0, 2);
  if (nl === G.lane) return;
  G.prevLane = G.lane;
  G.lane = nl;
  missions.event('lane');
  beep(380, 0.05, 'triangle', 0.03);
}
function jump() {
  if (G.state !== 'playing' || !G.grounded) return;
  G.vy = CONFIG.jumpVelocity;
  G.grounded = false;
  G.rollTimer = 0;
  if (glb?.actions.jump) glb.actions.jump.setEffectiveTimeScale(glb.actions.jump.getClip().duration / (2 * CONFIG.jumpVelocity / gravityNow()));
  missions.event('jump');
  beep(440, 0.12, 'square', 0.035, 1.8);
}
function roll() {
  if (G.state !== 'playing') return;
  if (G.fly > 0) return; // no sliding in mid-air on the jetpack
  if (!G.grounded) G.vy = -28; // fast drop, roll on landing
  // Already sliding: extend the hold instead of restarting the drop-in.
  if (G.rollTimer > 0 && glb?.current === glb.actions.roll) glb.current.time = Math.min(glb.current.time, 0.12);
  if (G.rollTimer <= 0) missions.event('roll');
  G.rollTimer = CONFIG.rollDuration;
  G.landTimer = 0;
  beep(300, 0.12, 'triangle', 0.04, 0.5);
}

window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) e.preventDefault();
  if (missionsOpen) { if (k === 'Escape' || k === 'Enter') closeMissions(); return; }
  if (k === 'KeyP' || k === 'Escape') { G.state === 'paused' ? resumeGame() : pauseGame(); return; }
  if (G.state === 'paused') { if (k === 'Enter' || k === 'Space') resumeGame(); return; }
  if (G.state === 'menu' && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'KeyA' || k === 'KeyD')) {
    // pick a runner with the arrow keys on the start screen
    const ids = Object.keys(CONFIG.characters), i = ids.indexOf(characterId);
    const next = ids[(i + (k === 'ArrowRight' || k === 'KeyD' ? 1 : ids.length - 1)) % ids.length];
    if (modelStatus !== 'loading') loadCharacter(next);
    return;
  }
  if (G.state === 'menu' || (G.state === 'over' && performance.now() - G.overAt > 400)) {
    if (k === 'Enter' || k === 'Space') startGame();
    return;
  }
  if (k === 'ArrowLeft' || k === 'KeyA') move(-1);
  else if (k === 'ArrowRight' || k === 'KeyD') move(1);
  else if (k === 'ArrowUp' || k === 'KeyW' || k === 'Space') jump();
  else if (k === 'ArrowDown' || k === 'KeyS') roll();
});

let gesture = null;
window.addEventListener('pointerdown', (e) => {
  ensureAudio();
  gesture = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  if (!gesture || G.state !== 'playing') return;
  const dx = e.clientX - gesture.x;
  const dy = e.clientY - gesture.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
  gesture = null; // fire once per swipe, as soon as it is long enough
  if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx));
  else if (dy < 0) jump();
  else roll();
});
window.addEventListener('pointerup', () => (gesture = null));
window.addEventListener('pointercancel', () => (gesture = null));

// pause: button (tap/click), P or Esc, and automatically when the app goes to the background
for (const ev of ['pointerdown', 'touchstart']) ui.pauseBtn.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
ui.pauseBtn.addEventListener('click', (e) => { e.stopPropagation(); G.state === 'paused' ? resumeGame() : pauseGame(); });
document.getElementById('resume-btn').addEventListener('click', (e) => { e.stopPropagation(); resumeGame(); });
document.getElementById('quit-btn').addEventListener('click', (e) => { e.stopPropagation(); quitToMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

ui.menu.addEventListener('click', (e) => { if (e.target.closest?.('.picker-wrap')) return; startGame(); });
ui.over.addEventListener('click', () => {
  if (performance.now() - G.overAt > 400) startGame();
});

// ---------------------------------------------------------------- missions UI
const missions = new Missions();
const missionsEl = document.getElementById('missions');
const toastEl = document.getElementById('toast');
let missionsOpen = false;
const updateStars = () => { document.getElementById('menu-stars').textContent = missions.stars; };
updateStars();
missions.onComplete((m) => {
  toast(toastEl, m);
  updateStars();
  beep(880, 0.1, 'triangle', 0.05, 1.5); setTimeout(() => beep(1175, 0.16, 'triangle', 0.05, 1.2), 110);
});
function openMissions(e) {
  e?.stopPropagation();
  missionsOpen = true;
  renderMissions(missionsEl, missions, holiday.f < 0.5 ? holiday.cur : holiday.next);
  missionsEl.classList.remove('hidden');
}
function closeMissions(e) {
  e?.stopPropagation();
  missionsEl.classList.add('hidden');
  updateStars();
  setTimeout(() => { missionsOpen = false; }, 50);
}
for (const id of ['missions-btn', 'over-missions-btn']) {
  const b = document.getElementById(id);
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', openMissions);
}
document.getElementById('missions-close').addEventListener('click', closeMissions);

// ---------------------------------------------------------------- shared high scores
const scoresEl = document.getElementById('scores'), scList = document.getElementById('sc-list'), scStatus = document.getElementById('sc-status');
const overBoard = document.getElementById('over-board'), nameDlg = document.getElementById('name-dialog');
const HOLIDAY_NAME = Object.fromEntries(HOLIDAYS.map((h) => [h.id, h.name]));
let scoresTab = 'all';
const portraitURL = (id) => document.querySelector(`.pick[data-character="${id}"] img`)?.src || '';
const escHTML = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function scoreRows(rows, { compact = false } = {}) {
  const me = Scores.myUid(), mine = Players.current()?.pid;
  return rows.map((r, i) => `<div class="sc-row${i === 0 ? ' first' : ''}${r.uid === me && (!r.pid || r.pid === mine) ? ' me' : ''}">
    <div class="sc-rank">${i === 0 ? '&#128081;' : i + 1}</div><img src="${portraitURL(r.character)}" alt="">
    <div class="sc-name">${escHTML(r.name)}${compact ? '' : `<small>${escHTML(r.character)} · reached ${escHTML(r.holiday)}</small>`}</div>
    <div class="sc-score">${r.score}</div></div>`).join('');
}
async function loadScores(tab) {
  scoresTab = tab;
  scoresEl.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (!Scores.enabled()) { scList.innerHTML = ''; scStatus.textContent = 'The high-score board is coming soon!'; return; }
  scStatus.textContent = 'Loading…';
  try {
    const rows = await Scores.top(tab, 10);
    if (scoresTab !== tab) return;
    scList.innerHTML = scoreRows(rows);
    scStatus.textContent = rows.length ? '' : (tab === 'week' ? 'No scores yet this week. Be the first!' : 'No scores yet. Be the first!');
  } catch { scList.innerHTML = ''; scStatus.textContent = 'Can’t reach the high-score board right now.'; }
}
function openScores(e) {
  e?.stopPropagation();
  missionsOpen = true; // keeps Enter / taps from starting a run underneath
  scoresEl.classList.remove('hidden');
  loadScores(scoresTab);
}
function closeScores(e) { e?.stopPropagation(); scoresEl.classList.add('hidden'); setTimeout(() => { missionsOpen = false; }, 50); }
for (const id of ['scores-btn', 'over-scores-btn']) {
  const b = document.getElementById(id);
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', openScores);
}
document.getElementById('scores-close').addEventListener('click', closeScores);
scoresEl.addEventListener('click', (e) => { e.stopPropagation(); const t = e.target.closest('.tab'); if (t) loadScores(t.dataset.tab); });

// nickname: pick a suggested name or type one (filtered); asked once, after the first score
function askName() {
  return new Promise((resolve) => {
    const chips = document.getElementById('name-chips'), input = document.getElementById('name-input'), why = document.getElementById('name-why');
    chips.innerHTML = Scores.suggestNames(4).map((n) => `<button>${escHTML(n)}</button>`).join('');
    input.value = ''; why.textContent = '';
    chips.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); input.value = b.textContent; why.textContent = ''; };
    const done = (name) => { nameDlg.classList.add('hidden'); setTimeout(() => { missionsOpen = false; }, 50); resolve(name); };
    document.getElementById('name-save').onclick = (e) => {
      e.stopPropagation();
      const c = Scores.cleanName(input.value);
      if (!c.ok) { why.textContent = c.why; return; }
      Players.choose(c.name); renderWhoChip(); done(c.name);
    };
    document.getElementById('name-skip').onclick = (e) => { e.stopPropagation(); done(''); };
    nameDlg.onclick = (e) => e.stopPropagation();
    missionsOpen = true;
    nameDlg.classList.remove('hidden');
  });
}
async function postRun() {
  overBoard.innerHTML = '';
  if (!Scores.enabled() || G.testRun || G.score <= 0) return;
  const rec = { score: G.score, coins: G.coins, character: characterId, holiday: runHoliday(), secs: G.runSecs || 0 };
  let name = Players.current()?.name;
  if (!name) name = await askName();
  if (!name) return;
  overBoard.textContent = 'Posting your score…';
  const ok = await Scores.submit({ ...rec, name });
  try {
    const rows = await Scores.top('week', 10);
    const me = Scores.myUid(), pid = Scores.pidOf(name), i = rows.findIndex((r) => r.uid === me && r.pid === pid);
    overBoard.innerHTML = (i >= 0 ? `<div style="margin-bottom:6px">You're <b>#${i + 1}</b> this week!</div>` : `<div style="margin-bottom:6px">This week's top 3</div>`) + scoreRows(rows.slice(0, 3), { compact: true });
  } catch { overBoard.textContent = ok ? '' : 'Score saved. It will post when you’re back online.'; }
}
Scores.retryPending();

// ---------------------------------------------------------------- share a run
const GAME_URL = 'https://blueniles.github.io/Christmas-Runner/';
const runHoliday = () => HOLIDAY_NAME[holiday.f < 0.5 ? holiday.cur : holiday.next] || 'Halloween';
function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
async function scoreCard({ name, score, runner, reached }) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#4b2a8a'); bg.addColorStop(0.55, '#231552'); bg.addColorStop(1, '#0f0b26');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + (i % 5) * 0.08})`; g.beginPath(); g.arc((i * 397) % W, (i * 211) % (H * 0.6), 2 + (i % 3), 0, 7); g.fill(); }
  g.textAlign = 'center';
  const title = (txt, y, size) => { g.font = `italic 900 ${size}px system-ui, sans-serif`; g.fillStyle = '#e2541b'; g.fillText(txt, W / 2, y + size * 0.08); g.fillStyle = '#ffd23f'; g.fillText(txt, W / 2, y); };
  title('HOLIDAY', 170, 120); title('RUSH', 290, 120);
  const img = await loadImg(portraitURL(runner));
  const cx = W / 2, cy = 560, r = 190;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#ffffff22'; g.fill(); g.clip();
  if (img) { const s = Math.max((2 * r) / img.width, (2 * r) / img.height); g.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s); }
  g.restore(); g.lineWidth = 10; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  g.fillStyle = '#fff'; g.font = '800 64px system-ui, sans-serif'; g.fillText(name || CONFIG.characters[runner]?.name || 'Me', W / 2, 840);
  g.font = '900 170px system-ui, sans-serif'; g.fillStyle = '#ffd23f'; g.fillText(score.toLocaleString(), W / 2, 1010);
  g.font = '700 48px system-ui, sans-serif'; g.fillStyle = '#ffffffcc'; g.fillText(`metres as ${CONFIG.characters[runner]?.name || runner} \u00b7 reached ${reached}`, W / 2, 1080);
  g.fillStyle = '#ffffff18'; g.fillRect(0, H - 170, W, 170);
  g.font = '800 52px system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText('Can you beat me?', W / 2, H - 98);
  g.font = '600 34px system-ui, sans-serif'; g.fillStyle = '#ffffffaa'; g.fillText(GAME_URL.replace('https://', ''), W / 2, H - 44);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
async function shareRun(e) {
  e?.stopPropagation();
  const p = Players.current(), reached = runHoliday();
  const who = p?.name ? `${p.name} ran` : 'I ran';
  const text = `${who} ${G.score.toLocaleString()} m as ${CONFIG.characters[characterId].name} and reached ${reached} in Holiday Rush! Can you beat it?`;
  try {
    const blob = await scoreCard({ name: p?.name, score: G.score, runner: characterId, reached });
    const file = blob && new File([blob], 'holiday-rush-score.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text} ${GAME_URL}` }); return; }
    if (navigator.share) { await navigator.share({ text, url: GAME_URL }); return; }
    await navigator.clipboard.writeText(`${text} ${GAME_URL}`);
    toast(toastEl, { text: 'Copied! Paste it anywhere to share.' });
  } catch (err) {
    if (err?.name !== 'AbortError') toast(toastEl, { text: 'Sharing didn\u2019t work here. Try the link: ' + GAME_URL.replace('https://', '') });
  }
}
{ const b = document.getElementById('share-btn'); b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', shareRun); }

// ---------------------------------------------------------------- play together (party rooms and races)
const partyEl = document.getElementById('party'), ptJoin = document.getElementById('pt-join'), ptLobby = document.getElementById('pt-lobby');
const raceHud = document.getElementById('race-hud'), raceCount = document.getElementById('race-count'), raceRes = document.getElementById('race-res');
const race = { on: false, started: false, ended: false, out: false, mode: 'timed', secs: 180, startAt: 0, raceNo: 0, won: false };
const party = new PartyClient({ onRoom: onRoomChange, onStatus: (st) => { document.getElementById('pt-status').textContent = st === 'live' ? '' : st === 'offline' ? 'Not connected. Check the internet.' : 'Reconnecting…'; } });
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const ROOM_KEY = 'holidayRushRoom';

function showPartyView(inRoom) {
  ptJoin.classList.toggle('hidden', inRoom); ptLobby.classList.toggle('hidden', !inRoom);
  document.getElementById('pt-leave').textContent = inRoom ? 'Leave the room' : 'Back to the main menu';
}
function openParty(e, code) {
  e?.stopPropagation?.();
  if (!Players.current()) { whoAfter = () => openParty(null, code); openWho(); return; }
  if (!Scores.enabled()) { toast(toastEl, { text: 'Play Together needs the internet.' }); return; }
  missionsOpen = true;
  partyEl.classList.remove('hidden');
  showPartyView(!!party.code);
  if (party.code) renderLobby(); else { document.getElementById('pt-why').textContent = ''; if (code) { document.getElementById('pt-code').value = code; joinRoom(code); } }
}
function closeParty(e) { e?.stopPropagation(); partyEl.classList.add('hidden'); setTimeout(() => { missionsOpen = false; }, 50); }
async function joinRoom(code) {
  const why = document.getElementById('pt-why'), p = Players.current();
  why.textContent = 'Joining…';
  try {
    const c = await party.join(code, { name: p.name, pid: p.pid, runner: characterId });
    try { localStorage.setItem(ROOM_KEY, JSON.stringify({ code: c, at: Date.now() })); } catch { /* private mode */ }
    why.textContent = ''; showPartyView(true); renderLobby();
  } catch (err) { why.textContent = err.message || 'Could not join. Check the code and the internet.'; }
}
async function leaveRoom() {
  await party.leave();
  try { localStorage.removeItem(ROOM_KEY); } catch { /* private mode */ }
  race.on = false; raceSetup.seed = null;
  showPartyView(false);
}
function renderLobby() {
  const room = party.room || {}, meta = room.meta || {};
  const ib = document.getElementById('pt-items');
  if (ib) { const on = meta.items !== false; ib.textContent = on ? '\u{1F381} Throwing items: ON' : '\u{1F381} Throwing items: OFF'; ib.classList.toggle('secondary', !on); }
  document.getElementById('pt-room').textContent = party.code || '----';
  const players = Object.entries(room.players || {});
  document.getElementById('pt-players').innerHTML = players.map(([uid, p]) =>
    `<div class="pt-player${uid === party.uid ? ' me' : ''}"><img src="${portraitURL(p.runner)}" alt="">${escHTML(p.name)}</div>`).join('') || '<p class="subtitle pt-small">Waiting for players…</p>';
  // A race counts as running only until its time is up, and not once my own run in it is over.
  const endsAt = (meta.startAt || 0) + (meta.secs || 180) * 1000;
  // ...or once every runner in it has finished (or their phone stopped sending for 15 s)
  const now = party.serverNow(), list = meta.raceNo ? standings(room, meta.raceNo, meta.mode || 'timed') : [];
  // (nobody left in it at all, e.g. everyone quit, also counts as over)
  const allDone = list.length > 0 ? list.every((x) => x.done || now - ((room.live?.[x.uid]?.t) || 0) > 15000) : now > (meta.startAt || 0) + 20000;
  const running = meta.state === 'countdown' && now < endsAt && !allDone;
  if (meta.state === 'countdown' && meta.raceNo && !running) party.markDone();
  ptLobby.querySelector('.pt-start').style.display = running ? 'none' : '';
  document.getElementById('pt-stop').classList.toggle('hidden', !running);
  const st = document.getElementById('pt-status');
  if (running) st.textContent = 'A race is running. You can join the next one!';
  else if (st.textContent.startsWith('A race is running')) st.textContent = '';
  // look again when the race's time runs out, so the start buttons come back by themselves
  clearTimeout(renderLobby.t);
  if (running) renderLobby.t = setTimeout(() => { if (!partyEl.classList.contains('hidden')) renderLobby(); }, Math.max(500, endsAt - party.serverNow() + 300));
  const board = Object.values(room.board || {}).sort((a, b) => b.best - a.best).slice(0, 8);
  document.getElementById('pt-board-h').style.display = board.length ? '' : 'none';
  document.getElementById('pt-board').innerHTML = board.map((r, i) => `<div class="sc-row${i === 0 ? ' first' : ''}"><div class="sc-rank">${i === 0 ? '&#128081;' : i + 1}</div><img src="${portraitURL(r.runner)}" alt=""><div class="sc-name">${escHTML(r.name)}<small>${r.wins ? r.wins + ' win' + (r.wins > 1 ? 's' : '') + ' · ' : ''}${r.races} race${r.races > 1 ? 's' : ''}</small></div><div class="sc-score">${r.best}</div></div>`).join('');
}
// Snowball Arena started in the room: everyone not in the middle of something goes to the yard
function goArena(meta) {
  let seen = 0; try { seen = +sessionStorage.getItem('holidayRushArenaSeen') || 0; } catch { /* private mode */ }
  if (meta.raceNo === seen || goArena.going) return false;
  const endsAt = (meta.startAt || 0) + (meta.secs || 180) * 1000;
  if (party.serverNow() > endsAt - 5000) return false;
  goArena.going = true;
  location.href = new URL(`arena.html?room=${party.code}`, location.href).href;
  return true;
}
function onRoomChange(room) {
  const meta = room?.meta;
  if (!meta) return;
  if (isArena(meta) && meta.state === 'countdown' && (G.state === 'menu' || (race.on && race.ended)) && goArena(meta)) return;
  if (race.on && race.started && !race.ended) sabIncoming(room);
  if (!partyEl.classList.contains('hidden')) renderLobby();
  // a new race while this phone still shows the last race's results: leave them and join in
  if (meta.state === 'countdown' && meta.raceNo !== race.raceNo && party.serverNow() < meta.startAt - 500 && race.on && race.ended) {
    raceRes.classList.add('hidden');
    race.on = false; raceSetup.seed = null;
    G.state = 'over'; quitToMenu();
  }
  // a new race: everyone in the room counts down together (unless it has already started)
  if (meta.state === 'countdown' && meta.raceNo !== race.raceNo && party.serverNow() < meta.startAt - 500 && !race.on && G.state === 'menu') beginCountdown(meta);
  // someone stopped this race: back to the room for everyone in it
  if (race.on && meta.raceNo === race.raceNo && meta.state === 'lobby') { raceStopped(); return; }
  if (race.on && race.ended) renderResults();
}
function raceStopped() {
  raceCount.classList.add('hidden'); raceRes.classList.add('hidden'); raceHud.classList.add('hidden');
  ghostsClear(); sabReset();
  race.on = false; raceSetup.seed = null;
  G.state = 'over'; quitToMenu();
  openParty();
  toast(toastEl, { text: 'The race was stopped. Start a new one when everyone is in!' });
}
async function askStop(e) {
  e?.stopPropagation?.(); e?.preventDefault?.();
  if (!party.code) return;
  if (!confirm('Stop this race for everyone and go back to the room?')) return;
  try { await party.stopRace(); } catch { toast(toastEl, { text: 'Could not stop the race. Check the internet.' }); }
}
for (const id of ['pt-stop', 'rc-stop', 'rr-stop']) {
  const b = document.getElementById(id);
  b.addEventListener('click', askStop);
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
}
function beginCountdown(meta) {
  Object.assign(race, { on: true, started: false, ended: false, out: false, won: false, home: false, mode: meta.mode || 'timed', secs: meta.secs || 180, startAt: meta.startAt, raceNo: meta.raceNo, items: meta.items !== false });
  sabReset();
  raceSetup.seed = meta.seed;
  closeParty(); closeWho();
  ui.menu.classList.add('hidden');
  document.getElementById('race-count-mode').textContent = MODES[race.mode]?.label || '';
  raceCount.classList.remove('hidden');
  resetGame(); // build the race course behind the countdown
  ensureAudio();
  ghosts.preload(Object.entries(party.players).filter(([uid]) => uid !== party.uid).map(([, p]) => p.runner));
}
function raceTick() {
  const now = party.serverNow();
  if (!race.started) {
    const left = race.startAt - now, n = Math.ceil(left / 1000);
    const el = document.getElementById('race-count-n'), txt = n > 0 ? String(Math.min(n, 5)) : 'GO!';
    if (el.textContent !== txt) { el.textContent = txt; beep(n > 0 ? 520 : 880, 0.12, 'square', 0.05, n > 0 ? 1 : 1.5); }
    if (left <= 0 && modelStatus !== 'loading') {
      race.started = true;
      setTimeout(() => raceCount.classList.add('hidden'), 600);
      startGame();
      ui.pauseBtn.classList.add('hidden');
      raceHud.classList.remove('hidden');
    }
    return;
  }
  if (race.ended) return;
  if (race.mode === 'timed' && now - race.startAt > 8000) finale.preload(characterId); // the family's models, for the yard at the end
  const alive = G.state === 'playing' || G.state === 'house' || (G.state === 'crashed' && race.mode === 'timed');
  const d = Math.max(0, -G.pz - (G.startD || 0));
  party.live(now / 1000, { d: Math.round(d * 10) / 10, lane: G.lane, y: Math.round(G.py * 100) / 100, s: G.rollTimer > 0 ? 1 : 0, a: alive });
  ghostsUpdate(now);
  const list = standings(party.room, race.raceNo, race.mode), me = list.findIndex((x) => x.uid === party.uid);
  if (race.mode === 'timed') {
    const left = Math.max(0, race.startAt + race.secs * 1000 - now) / 1000;
    document.getElementById('race-clock').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    if (left <= 0) raceTimeUp();
  } else {
    const running = list.filter((x) => !x.out).length;
    document.getElementById('race-clock').textContent = `${running} running`;
  }
  document.getElementById('race-pos').textContent = me >= 0 && list.length > 1 ? `${ordinal(me + 1)} of ${list.length}` : '';
}
function raceRespawn() {
  G.state = 'playing';
  runner.root.rotation.x = 0;
  G.safe = 2.0; G.stumbleTimer = 0; G.shake = 0;
  playGlbAction('run');
  toast(toastEl, { text: 'Ouch! Keep running!' });
}
async function raceTimeUp() {
  race.ended = true;
  G.state = 'over';
  raceHud.classList.add('hidden');
  cheer();
  showResults();
  race.finishP = party.finish({ d: Math.max(0, -G.pz - (G.startD || 0)), alive: true }).catch(() => {});
  await race.finishP;
  setTimeout(() => party.markDone(), 1500);
}
async function raceOut() {
  race.ended = true; race.out = true;
  G.state = 'over';
  raceHud.classList.add('hidden');
  showResults();
  race.finishP = party.finish({ d: Math.max(0, -G.pz - (G.startD || 0)), alive: false, outAt: party.serverNow() }).catch(() => {});
  await race.finishP;
}
function showResults() { ghostsClear(); sabReset(); raceRes.classList.toggle('yard', !!race.home); raceRes.classList.remove('hidden'); renderResults(); }
function renderResults() {
  const room = party.room, list = standings(room, race.raceNo, race.mode);
  const now = party.serverNow();
  // a runner whose phone stopped sending for 15 s counts as finished
  const stale = (x) => !x.done && (now - ((room?.live?.[x.uid]?.t) || 0) > 15000);
  const finished = list.every((x) => x.done || stale(x));
  const over = finished || room?.meta?.state === 'done' && race.mode === 'timed';
  if (race.mode === 'last' && finished && room?.meta?.state !== 'done') party.markDone();
  const me = list.findIndex((x) => x.uid === party.uid);
  const title = document.getElementById('rr-title'), sub = document.getElementById('rr-sub');
  document.getElementById('rr-stop').classList.toggle('hidden', over);
  if (!over) { title.textContent = race.mode === 'last' ? "YOU'RE OUT!" : race.home ? 'YOU MADE IT HOME!' : "TIME'S UP!"; sub.textContent = 'Waiting for the others to finish…'; }
  else if (me === 0) { title.textContent = 'YOU WON!'; sub.textContent = list.length > 1 ? `You beat ${list.length - 1} other runner${list.length > 2 ? 's' : ''}!` : ''; if (!race.won) { race.won = true; (race.finishP || Promise.resolve()).then(() => party.addWin()); flash(0.3); beep(880, 0.15, 'triangle', 0.05, 1.5); setTimeout(() => beep(1320, 0.25, 'triangle', 0.05, 1.2), 150); } }
  else { title.textContent = me > 0 ? `${ordinal(me + 1).toUpperCase()} PLACE` : 'RACE OVER'; sub.textContent = list[0] ? `${list[0].name} won!` : ''; }
  document.getElementById('rr-list').innerHTML = list.map((r, i) => `<div class="sc-row${i === 0 && over ? ' first' : ''}${r.uid === party.uid ? ' me' : ''}"><div class="sc-rank">${i === 0 && over ? '&#128081;' : i + 1}</div><img src="${portraitURL(r.runner)}" alt=""><div class="sc-name${r.out && race.mode === 'last' ? ' sc-out' : ''}">${escHTML(r.name)}<small>${r.done ? (race.mode === 'last' && r.out ? 'out' : 'finished') : 'still running'}</small></div><div class="sc-score">${r.d}</div></div>`).join('');
}
document.getElementById('rr-back').addEventListener('click', (e) => {
  e.stopPropagation();
  raceRes.classList.add('hidden');
  race.on = false; raceSetup.seed = null;
  G.state = 'over'; quitToMenu();
  openParty();
});
raceRes.addEventListener('click', (e) => e.stopPropagation());
raceRes.addEventListener('pointerdown', (e) => e.stopPropagation());
partyEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('[data-mode]');
  if (b && party.code) party.startRace(b.dataset.mode).catch(() => toast(toastEl, { text: 'Could not start the race. Check the internet.' }));
  const a = e.target.closest('[data-arena]');
  if (a && party.code) party.startArena(a.dataset.arena === 'teams').catch(() => toast(toastEl, { text: 'Could not start. Check the internet.' }));
});
partyEl.addEventListener('pointerdown', (e) => e.stopPropagation());
document.getElementById('pt-join-btn').addEventListener('click', (e) => { e.stopPropagation(); joinRoom(document.getElementById('pt-code').value); });
document.getElementById('pt-code').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinRoom(e.target.value); });
document.getElementById('pt-make').addEventListener('click', async (e) => {
  e.stopPropagation();
  const why = document.getElementById('pt-why'); why.textContent = 'Making a room…';
  try { const code = await PartyClient.create({ host: 'phone' }); await joinRoom(code); } catch (err) { why.textContent = err.message; }
});
// Leaving goes straight back to the main page (one tap), from the room, the join screen or the race results.
async function partyToMenu(e) {
  e?.stopPropagation?.();
  if (party.code) { try { await leaveRoom(); } catch { /* offline: still go back */ } }
  closeParty();
}
document.getElementById('pt-leave').addEventListener('click', partyToMenu);
document.getElementById('pt-home').addEventListener('click', partyToMenu);
document.getElementById('rr-home').addEventListener('click', async (e) => {
  e.stopPropagation();
  raceRes.classList.add('hidden');
  race.on = false; raceSetup.seed = null;
  G.state = 'over'; quitToMenu();
  await partyToMenu();
});
document.getElementById('pt-items')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (party.code) party.setItems(party.meta?.items === false).catch(() => toast(toastEl, { text: 'Could not change it. Check the internet.' }));
});
document.getElementById('pt-runner').addEventListener('click', (e) => { e.stopPropagation(); closeParty(); toast(toastEl, { text: 'Pick your runner, then tap Play to go back to the room.' }); });
onRunnerPicked = (id) => { if (party.code) party.setRunner(id); };
{ const b = document.getElementById('party-btn'); b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', openParty); }
// Opening the game from the TV's QR code (…?room=ABCD) goes straight to that room.
{
  const q = new URLSearchParams(location.search).get('room');
  let saved = null; try { saved = JSON.parse(localStorage.getItem(ROOM_KEY)); } catch { /* none */ }
  const code = q || (saved && Date.now() - saved.at < 6 * 3600e3 ? saved.code : null);
  if (code) setTimeout(() => openParty(null, code.toUpperCase()), 300);
}
// ghost runners: the other racers, see-through, on your track
const ghosts = new Ghosts(scene, { characters: CONFIG.characters, defaultHeight: CONFIG.playerModelHeight, rotY: CONFIG.playerModelRotationY, laneX });
function ghostsUpdate() {
  const live = party.room?.live || {}, players = party.room?.players || {}, others = [];
  for (const [uid, l] of Object.entries(live)) {
    if (uid === party.uid || !l || l.r !== race.raceNo) continue;
    others.push({ uid, name: players[uid]?.name || '?', runner: players[uid]?.runner || 'L', d: l.d || 0, lane: l.lane, y: l.y, a: l.a });
  }
  ghosts.update(others, Math.max(0, -G.pz - (G.startD || 0)), G.startD || 0);
}
function ghostsClear() { ghosts.clear(); }

// ---------------------------------------------------------------- sabotage (races with items on)
const sab = { held: null, shield: 0, immune: 0, seen: new Set(), pending: [], boxes: [], pool: [], lastBoxD: 0 };
const itemBtn = SAB.itemButton(() => sabUse());
function sabReset() {
  sab.held = null; sab.shield = 0; sab.immune = 0; sab.seen.clear(); sab.pending.length = 0; sab.lastBoxD = 0;
  for (const b of sab.boxes) { b.mesh.visible = false; sab.pool.push(b.mesh); }
  sab.boxes.length = 0;
  itemBtn.hide(); SAB.setShieldGlow(false);
}
// a mystery box now and then (same places on every phone: it comes from the race's course)
function sabMaybeBox(z, placed, free) {
  if (!race.on || !race.items) return;
  const dist = -z;
  if (dist - sab.lastBoxD < SAB.RULES.boxEvery || dist < 120 || rng() > 0.55) return;
  const used = new Set(placed.map((o) => o.lane));
  const lane = [1, 0, 2].find((l) => free[l] && !used.has(l) && !obstacles.some((o) => o.lane === l && o.zMax > z - 25 && o.zMin < z + 4));
  if (lane === undefined) return;
  const mesh = sab.pool.pop() || SAB.makeBox();
  if (!mesh.parent) scene.add(mesh);
  mesh.visible = true; mesh.position.set(laneX(lane), 1.1, z);
  sab.boxes.push({ x: laneX(lane), z, mesh });
  sab.lastBoxD = dist;
}
function raceList() { return standings(party.room, race.raceNo, race.mode); }
function sabUpdate(dt) {
  if (!race.on) return;
  const t = performance.now() / 1000;
  for (let i = sab.boxes.length - 1; i >= 0; i--) {
    const b = sab.boxes[i];
    b.mesh.rotation.y = t * 2; b.mesh.position.y = 1.1 + Math.sin(t * 3 + b.z) * 0.12;
    if (b.z > G.pz + DESPAWN_BEHIND) { b.mesh.visible = false; sab.pool.push(b.mesh); sab.boxes.splice(i, 1); continue; }
    if (Math.abs(b.x - G.px) < 1.1 && Math.abs(b.z - G.pz) < 1.3 && G.py < 2.6) {
      b.mesh.visible = false; sab.pool.push(b.mesh); sab.boxes.splice(i, 1);
      if (sab.held) continue;
      const list = raceList().filter((x) => !x.out), me = list.findIndex((x) => x.uid === party.uid);
      const place = list.length > 1 && me >= 0 ? me / (list.length - 1) : 0.5;
      sab.held = SAB.pickItem(place, holiday.f < 0.5 ? holiday.cur : holiday.next);
      sab.heldS = SAB.strengthFor(place);
      itemBtn.show(sab.held);
      beep(660, 0.08, 'square', 0.05, 1.5); setTimeout(() => beep(990, 0.12, 'square', 0.05, 1.2), 90);
    }
  }
  if (sab.shield > 0) { sab.shield -= dt; if (sab.shield <= 0) SAB.setShieldGlow(false); }
  // throws on their way to me
  const now = party.serverNow();
  for (let i = sab.pending.length - 1; i >= 0; i--) {
    const p = sab.pending[i];
    if (now < p.at) continue;
    sab.pending.splice(i, 1);
    if (sab.shield > 0) { sabBlocked(p.key); continue; }
    if (G.lane !== p.lane || G.py > 0.6) { party.resolveHit(p.key, 'dodged'); toast(toastEl, { text: `Dodged ${p.from}'s ${SAB.ITEMS[p.item].name}!` }); continue; }
    sabHitMe(p.key, p.item, p.s, p.from);
  }
  // a slippery thing that went past without touching me counts as dodged
  for (const o of obstacles) if (o.soft && !o.resolved && o.zMin > G.pz + 2) { o.resolved = true; party.resolveHit(o.hitKey, 'dodged'); }
}
function sabUse() {
  if (!sab.held || !race.on || race.ended) return;
  const item = sab.held;
  if (item === 'shield') {
    sab.held = null; itemBtn.hide(); sab.shield = 12; SAB.setShieldGlow(true);
    toast(toastEl, { text: 'Shield up! It blocks the next throw.' });
    return;
  }
  const to = SAB.targetsFor(raceList(), party.uid, item);
  if (!to.length) { toast(toastEl, { text: 'Nobody to throw at yet!' }); return; }
  sab.held = null; itemBtn.hide();
  SAB.flyIcon(item); music.whoosh(0.5);
  for (const uid of to) party.throwAt(uid, item, sab.heldS || 1);
  const names = to.map((u) => party.players[u]?.name || '?');
  toast(toastEl, { text: `${SAB.ITEMS[item].icon} ${SAB.ITEMS[item].name[0].toUpperCase() + SAB.ITEMS[item].name.slice(1)} at ${names.length > 2 ? 'everyone ahead' : names.join(' and ')}!` });
}
// throws in the room aimed at me
function sabIncoming(room) {
  const hits = room?.hits?.[race.raceNo];
  if (!hits) return;
  const now = party.serverNow();
  for (const [key, h] of Object.entries(hits)) {
    if (sab.seen.has(key) || h.to !== party.uid) continue;
    sab.seen.add(key);
    if (!SAB.ITEMS[h.item] || now - (h.at || 0) > SAB.RULES.maxAge) continue;
    const from = party.players[key.split('_')[0]]?.name || 'Someone';
    if (now < sab.immune) { party.resolveHit(key, 'missed'); continue; }
    const it = SAB.ITEMS[h.item];
    SAB.showWarning(h.item, from); music.whoosh(0.8);
    if (it.kind === 'slip' || it.kind === 'roll' || it.kind === 'meteor') {
      // something lands in my lane up ahead: change lanes or jump to miss it
      const ahead = it.kind === 'roll' ? 55 : it.kind === 'meteor' ? 46 : Math.max(22, G.speed * 1.2);
      const type = it.kind === 'slip' ? 'slip' : 'hazard';
      const o = spawnObstacle(type, G.lane, G.pz - ahead, { soft: true, hazard: it.kind === 'roll' ? 'tumbleweed' : it.kind === 'meteor' ? 'meteor' : null, item: h.item });
      if (o) { o.soft = true; o.hitKey = key; o.item = h.item; o.from = from; o.s = h.s || 1; }
    } else sab.pending.push({ key, item: h.item, s: h.s || 1, from, lane: G.lane, at: now + SAB.RULES.warn * 1000 });
  }
}
function sabBlocked(key) {
  sab.shield = 0; SAB.setShieldGlow(false);
  party.resolveHit(key, 'blocked'); toast(toastEl, { text: 'Your shield blocked it!' });
  beep(1200, 0.1, 'triangle', 0.05, 2);
}
function sabHitMe(key, item, s, from) {
  const it = SAB.ITEMS[item];
  sab.immune = party.serverNow() + SAB.RULES.immune * 1000;
  party.resolveHit(key, 'hit');
  if (it.kind === 'splat') { SAB.splat(item, 3 * s); beep(160, 0.2, 'sawtooth', 0.05, 0.5); }
  else { G.speed = Math.max(CONFIG.startSpeed * 0.8, G.speed * (1 - 0.3 * s)); G.spin = 0.7; flash(0.2); beep(240, 0.25, 'triangle', 0.06, 0.4); }
  toast(toastEl, { text: `${from} ${it.verb} you!` });
}
// running into a thrown slippery thing: spin and lose speed (never knocked out)
function sabSoftHit(o) {
  o.resolved = true;
  if (sab.shield > 0) { sabBlocked(o.hitKey); return; }
  sabHitMe(o.hitKey, o.item, o.s, o.from);
}

// ---------------------------------------------------------------- who's playing
const whoEl = document.getElementById('who');
function renderWhoChip() {
  const p = Players.current();
  document.getElementById('who-name').textContent = p ? p.name : "Who's playing?";
  const face = document.getElementById('who-face');
  face.style.backgroundImage = p?.family ? `url("${portraitURL(p.family)}")` : '';
  face.textContent = p?.family ? '' : p ? p.name[0].toUpperCase() : '?';
}
function renderWho() {
  const p = Players.current();
  document.getElementById('who-family').innerHTML = Players.FAMILY.filter((id) => CONFIG.characters[id]).map((id) =>
    `<button class="who-card${p?.family === id ? ' on' : ''}" data-family="${id}"><img src="${portraitURL(id)}" alt="">${escHTML(CONFIG.characters[id].name)}</button>`).join('');
  const guests = Players.recent().filter((n) => !Players.FAMILY.some((f) => f.toLowerCase() === n.toLowerCase()));
  document.getElementById('who-recent-h').style.display = guests.length ? '' : 'none';
  document.getElementById('who-recent').innerHTML = guests.map((n) => `<button class="${p && !p.family && p.name === n ? 'on' : ''}" data-guest="${escHTML(n)}">${escHTML(n)}</button>`).join('');
  document.getElementById('who-input').value = '';
  document.getElementById('who-why').textContent = '';
}
function openWho(e) { e?.stopPropagation(); missionsOpen = true; renderWho(); whoEl.classList.remove('hidden'); }
let whoAfter = null;
function closeWho(e) {
  e?.stopPropagation(); whoEl.classList.add('hidden'); renderWhoChip();
  const next = whoAfter; whoAfter = null;
  setTimeout(() => { missionsOpen = false; if (next && Players.current() && !e) next(); }, 60);
}
function pickFamily(id) {
  Players.choose(CONFIG.characters[id].name, id);
  if (characterId !== id) loadCharacter(id);
  closeWho();
}
function pickGuest(name) { Players.choose(name, null); closeWho(); }
whoEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const fam = e.target.closest('[data-family]'), g = e.target.closest('[data-guest]');
  if (fam) pickFamily(fam.dataset.family);
  else if (g) pickGuest(g.dataset.guest);
});
whoEl.addEventListener('pointerdown', (e) => e.stopPropagation());
document.getElementById('who-go').addEventListener('click', (e) => {
  e.stopPropagation();
  const c = Players.guestName(document.getElementById('who-input').value);
  if (!c.ok) { document.getElementById('who-why').textContent = c.why; return; }
  pickGuest(c.name);
});
document.getElementById('who-input').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') document.getElementById('who-go').click(); });
document.getElementById('who-close').addEventListener('click', closeWho);
{ const b = document.getElementById('who-btn'); b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', openWho); }
renderWhoChip();

// ---------------------------------------------------------------- outfits shop
const outfitsEl = document.getElementById('outfits'), ofGrid = document.getElementById('of-grid');
function renderOutfits() {
  const runner = characterId, wearing = outfitState.wearing(runner);
  outfitsEl.querySelector('.m-stars').textContent = missions.stars;
  document.getElementById('outfit-for').textContent = 'For ' + CONFIG.characters[runner].name;
  ofGrid.innerHTML = OUTFITS.map((o) => {
    const owned = outfitState.owned(o.id), on = wearing === o.id;
    const btn = on ? `<button class="off" data-act="off" data-id="${o.id}">Take off</button>`
      : owned ? `<button data-act="wear" data-id="${o.id}">Wear</button>`
      : `<button class="buy" data-act="buy" data-id="${o.id}" ${missions.stars < o.price ? 'disabled' : ''}>★ ${o.price}</button>`;
    return `<div class="of-card${on ? ' on' : ''}"><div class="of-icon">${o.icon}</div><div class="of-name">${o.name}</div>${btn}</div>`;
  }).join('');
}
function setOutfit(id) {
  outfitState.wear(characterId, id);
  const rec = characterCache.get(characterId);
  if (rec) wearOutfit(rec, id);
}
ofGrid.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const o = OUTFITS.find((x) => x.id === b.dataset.id);
  if (b.dataset.act === 'buy') {
    if (!missions.spend(o.price)) return;
    outfitState.buy(o.id); setOutfit(o.id); updateStars();
    beep(880, 0.1, 'triangle', 0.05, 1.5); setTimeout(() => beep(1320, 0.14, 'triangle', 0.05, 1.2), 100);
  } else if (b.dataset.act === 'wear') setOutfit(o.id);
  else setOutfit(null);
  renderOutfits();
});
function openOutfits(e) { e?.stopPropagation(); missionsOpen = true; renderOutfits(); outfitsEl.classList.remove('hidden'); }
function closeOutfits(e) { e?.stopPropagation(); outfitsEl.classList.add('hidden'); updateStars(); setTimeout(() => { missionsOpen = false; }, 50); }
{
  const b = document.getElementById('outfits-btn');
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', openOutfits);
  document.getElementById('outfits-close').addEventListener('click', closeOutfits);
  outfitsEl.addEventListener('click', (e) => e.stopPropagation());
}
missionsEl.addEventListener('click', (e) => e.stopPropagation());

// =====================================================================
// Update
// =====================================================================
const tmpLook = new THREE.Vector3();
const _footV = new THREE.Vector3();

function updatePlaying(dt) {
  G.speed = Math.min(topNow(), G.speed + accelNow() * dt);
  G.runSecs = (G.runSecs || 0) + dt;
  const prevPz = G.pz;
  G.pz -= G.speed * dt * (G.ride > 0 ? RIDE.boost : 1);
  if (G.ride > 0) { G.ride -= dt; ui.rideBar.style.width = Math.max(0, G.ride / G.rideMax * 100) + '%'; if (G.ride <= 0) endRide(); }
  if (G.fly > 0) {
    G.fly -= dt; ui.rideBar.style.width = Math.max(0, G.fly / G.flyMax * 100) + '%';
    for (const f of backpack.userData.flames) f.scale.set(0.28 + Math.random() * 0.08, 0.5 + Math.random() * 0.2, 1);
    if (G.fly <= 0) endFly();
  }
  G.safe = Math.max(0, (G.safe || 0) - dt);
  G.px += (laneX(G.lane) - G.px) * damp(16, dt);
  G.rollTimer = Math.max(0, G.rollTimer - dt);
  G.landTimer = Math.max(0, G.landTimer - dt);
  G.stumbleTimer = Math.max(0, G.stumbleTimer - dt);

  // moving trains
  for (const o of obstacles) {
    o.prevZMax = o.zMax;
    if (o.vz) {
      const d = o.vz * dt;
      o.zMax += d;
      o.zMin += d;
      o.mesh.position.z += d;
    }
    if (o.hazard) animateHazard(o, dt, performance.now() / 1000);
  }

  // vertical physics
  const g = groundAt(G.px, G.pz, G.py);
  if (G.fly > 0) {
    // jetpack: climb to cruising height (and ease down in the last second)
    const want = G.fly < 1 ? Math.max(g, FLY.y * G.fly) : FLY.y;
    G.py += (want - G.py) * damp(3, dt);
    G.vy = 0; G.grounded = false;
  } else if (G.vy > 0 || G.py > g + 0.02) {
    G.vy -= gravityNow() * dt;
    G.py += G.vy * dt;
    if (G.py <= g) {
      if (!G.grounded && G.vy < -6 && G.rollTimer <= 0) G.landTimer = 0.2;
      if (!G.grounded && g > 2) {
        const tr = obstacles.find((o) => o.train && Math.abs(G.px - o.x) < o.w / 2 && G.pz > o.zMin - 0.5 && G.pz < o.zMax + 0.5);
        missions.event('roof', { holiday: tr?.theme });
      }
      G.py = g;
      G.vy = 0;
      G.grounded = true;
    } else G.grounded = false;
  } else {
    G.py = g;
    G.vy = 0;
    G.grounded = true;
  }

  // collisions
  const h = G.rollTimer > 0 ? ROLL_H : STAND_H;
  for (let oi = obstacles.length - 1; oi >= 0; oi--) {
    const o = obstacles[oi];
    if (!overlaps(o, G.px, G.py, G.pz, h)) continue;
    if (o.soft) { if (!o.resolved) sabSoftHit(o); release(o.poolKind, o.mesh); obstacles.splice(oi, 1); continue; }
    if (G.safe > 0) continue;
    const wasInFront = prevPz - PLAYER_HALF_D >= o.prevZMax - 0.25;
    if (G.ride > 0 && !testInvincible) {
      // the board takes the hit and breaks instead of you
      endRide(true);
      if (!o.train) { release(o.poolKind, o.mesh); obstacles.splice(oi, 1); }
      else if (!wasInFront) { const side = Math.sign(G.px - o.x) || 1; G.px = o.x + side * (o.w / 2 + PLAYER_HALF_W + 0.02); G.lane = G.prevLane; }
      else G.safe = Math.max(G.safe, (G.pz - o.zMin) / Math.max(5, G.speed) + 0.3); // ghost through the rest of the train
      continue;
    }
    if (o.train && !wasInFront) {
      // side bump while changing lanes: bounce back
      const side = Math.sign(G.px - o.x) || 1;
      G.px = o.x + side * (o.w / 2 + PLAYER_HALF_W + 0.02);
      G.lane = G.prevLane;
      stumble();
    } else {
      crash();
    }
    if (G.state !== 'playing') return;
  }

  // coins
  for (const c of coins) {
    if (c.taken) continue;
    if (Math.abs(c.x - G.px) < 0.85 && Math.abs(c.z - G.pz) < 0.9 && Math.abs(c.y - (G.py + h / 2)) < 1.15) {
      c.taken = true;
      hideCoin(c);
      G.coins++;
      missions.event('coin', { holiday: COIN_HOLIDAY[c.kind] });
      beep(1320, 0.07, 'square', 0.025, 1.3);
    }
  }

  // skateboard power-up
  if (pickups.collect(G.px, G.py, G.pz)) startRide();
  if (jetpacks.collect(G.px, G.py, G.pz)) startFly();

  // barriers passed without crashing
  for (const o of obstacles) {
    if (o.passed || o.zMin < G.pz + PLAYER_HALF_D + 0.3) continue;
    o.passed = true;
    if (o.type === 'low' || o.type === 'hazard') missions.event('clearLow', { holiday: o.theme });
    else if (o.type === 'high') missions.event('clearHigh', { holiday: o.theme });
  }
  G.score = Math.max(0, Math.floor(-G.pz - (G.startD || 0)));
  missions.event('distance', { value: G.score });
  maybeStartHouseRun();
  spawnAhead();
  recycle();
}

// =====================================================================
// House run: at the end of each holiday the runner slows down, runs into the
// family house, and comes back out into the next holiday.
// =====================================================================
const HR = { ease: 0, look: new THREE.Vector3(), camOff: new THREE.Vector3(), phase: '', t: 0, slot: -1, side: 1, lane: 2, door: null, exit: null, inside: null, from: null, path: null, u: 0, keepSpeed: 0, nextName: '' };
const bez = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;
function maybeStartHouseRun() {
  if (!landmark.ready || HR.slot === landmark.slot || !landmark.hasHouse) return;
  const D = landmark.slotDistance();
  const d = -G.pz;
  // timed races: no stopping at the house, everyone runs straight past (the season still
  // changes and the welcome card still shows)
  if (race.on && race.mode === 'timed') {
    if (landmark.slot === RACE_HOME_SLOT) { if (d >= D - 42 && !race.ended) startFinale(); return; }
    if (d >= D - 6) {
      HR.slot = landmark.slot;
      const h = holidayAt(D + 30);
      showHolidayCard(h.name, h.color);
      missions.event('house', { from: holidayAt(D - 30).cur });
    }
    return;
  }
  if (d < D - 36 || d > D - 6) return;
  const ex = landmark.doorExit();
  if (!ex) return;
  HR.slot = landmark.slot;
  HR.side = landmark.side;
  HR.lane = HR.side > 0 ? 2 : 0;
  HR.exit = ex.position.clone();
  HR.forward = ex.forward.clone();                       // from the door towards the track
  HR.inside = HR.exit.clone().addScaledVector(HR.forward, -1.6);
  HR.keepSpeed = G.speed;
  HR.from = holidayAt(D - 50).cur;
  HR.nextName = holidayAt(D + 30).name;
  HR.nextColor = holidayAt(D + 30).color;
  HR.phase = 'approach'; HR.t = 0;
  // playing as Perro: at the house in the Day of the Dead yard he first goes and sits by Chloe
  HR.chloe = characterId === 'Perro' && !race.on ? landmark.chloeSpots() : null;
  HR.visited = false; HR.cz = null; HR.fz = null;
  G.state = 'house';
  if (G.ride > 0) endRide();
  G.yaw = 0;
  G.lane = HR.lane; G.rollTimer = 0;
  landmark.manual = true;
  landmark.openDoor();
  ui.pauseBtn.classList.add('hidden');
  // clear the way: anything in the house lane nearby and every moving train
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (o.vz || (o.lane === HR.lane && o.zMax > G.pz - 70 && o.zMin < G.pz + 2)) { release(o.poolKind, o.mesh); obstacles.splice(i, 1); }
  }
  beep(660, 0.12, 'triangle', 0.05, 1.2);
}
function updateHouseRun(dt) {
  HR.t += dt;
  G.runSecs = (G.runSecs || 0) + dt;
  const doorZ = HR.exit.z;
  // fall back to the ground if we were in the air or on a train
  if (G.py > 0) { G.vy -= CONFIG.gravity * dt; G.py = Math.max(0, G.py + G.vy * dt); if (G.py === 0) G.vy = 0; }
  G.grounded = G.py <= 0.001;
  if (HR.phase === 'approach') {
    // slow down and drift into the lane next to the house
    G.speed += (7 - G.speed) * damp(1.8, dt);
    G.pz -= G.speed * dt;
    G.px += (laneX(HR.lane) - G.px) * damp(5, dt);
    G.yaw = 0;
    if (HR.chloe && !HR.visited && G.pz <= HR.chloe.sit.z + 8) {
      const S = HR.chloe.sit;
      HR.phase = 'toGrave'; HR.u = 0;
      HR.path = { x: [G.px, G.px + (S.x - G.px) * 0.35, S.x], z: [G.pz, S.z + 2.5, S.z] };
      HR.len = Math.abs(G.pz - S.z) + Math.abs(S.x - G.px);
    } else if (G.pz <= doorZ + 7) {
      HR.phase = 'toDoor'; HR.u = 0;
      HR.path = { x: [G.px, G.px, HR.exit.x], z: [G.pz, doorZ, doorZ] };
      HR.len = Math.abs(G.pz - doorZ) + Math.abs(HR.exit.x - G.px);
    }
  } else if (HR.phase === 'toGrave') {
    // trot over to her grave
    G.speed += (4.2 - G.speed) * damp(3, dt);
    HR.u = Math.min(1, HR.u + (G.speed * dt) / HR.len);
    const P = HR.path, x = bez(P.x[0], P.x[1], P.x[2], HR.u), z = bez(P.z[0], P.z[1], P.z[2], HR.u);
    const dx = x - G.px, dz = z - G.pz;
    if (dx * dx + dz * dz > 1e-6) G.yaw = Math.atan2(-dx, -dz);
    G.px = x; G.pz = z;
    if (HR.u >= 1) { HR.phase = 'sit'; HR.t = 0; G.speed = 0; }
  } else if (HR.phase === 'sit') {
    // sit down beside Chloe, facing her stone, for a little while
    const st = HR.chloe.stone, want = Math.atan2(-(st.x - G.px), -(st.z - G.pz));
    let dy = want - G.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    G.yaw += dy * damp(4, dt);
    if (HR.t > 4.5) {
      HR.visited = true;
      HR.phase = 'toDoor'; HR.u = 0;
      HR.path = { x: [G.px, G.px, HR.exit.x], z: [G.pz, doorZ, doorZ] };
      HR.len = Math.abs(G.pz - doorZ) + Math.abs(HR.exit.x - G.px);
    }
  } else if (HR.phase === 'toDoor' || HR.phase === 'out') {
    G.speed = HR.visited && HR.phase === 'toDoor' ? 5 : 8.5;
    HR.u = Math.min(1, HR.u + (G.speed * dt) / HR.len);
    const P = HR.path, x = bez(P.x[0], P.x[1], P.x[2], HR.u), z = bez(P.z[0], P.z[1], P.z[2], HR.u);
    const dx = x - G.px, dz = z - G.pz;
    if (dx * dx + dz * dz > 1e-6) G.yaw = Math.atan2(-dx, -dz);
    G.px = x; G.pz = z;
    if (HR.phase === 'toDoor' && HR.u >= 1) {
      // step through the doorway
      HR.phase = 'enter'; HR.t = 0;
    } else if (HR.phase === 'out' && HR.u >= 1) endHouseRun();
  } else if (HR.phase === 'enter') {
    const k = Math.min(1, HR.t / 0.35);
    G.px = HR.exit.x + (HR.inside.x - HR.exit.x) * k;
    G.pz = HR.exit.z + (HR.inside.z - HR.exit.z) * k;
    if (k >= 1) {
      HR.phase = 'inside'; HR.t = 0;
      runner.root.visible = false; contactShadow.visible = false;
      landmark.closeDoor();
      showHolidayCard(HR.nextName, HR.nextColor);
      beep(523, 0.12, 'triangle', 0.05, 1); setTimeout(() => beep(659, 0.12, 'triangle', 0.05, 1), 130); setTimeout(() => beep(784, 0.2, 'triangle', 0.05, 1), 260);
    }
  } else if (HR.phase === 'inside') {
    if (HR.t > 1.7) {
      HR.phase = 'exitDoor'; HR.t = 0;
      landmark.openDoor();
    }
  } else if (HR.phase === 'exitDoor') {
    if (HR.t > 0.35) {
      runner.root.visible = true; contactShadow.visible = true;
      G.px = HR.exit.x; G.pz = HR.exit.z;
      if (characterId !== 'Perro' && !race.on && chaser.start(chaseClock, { door: { inside: HR.inside.clone(), exit: HR.exit.clone() }, side: HR.side })) HR.chased = true;
      const lx = laneX(HR.lane);
      HR.phase = 'out'; HR.u = 0;
      HR.path = { x: [G.px, lx, lx], z: [G.pz, doorZ, doorZ - 9] };
      HR.len = Math.abs(G.px - lx) + 9;
      flash(0.25);
    }
  }
  G.score = Math.max(G.score, Math.floor(-G.pz - (G.startD || 0)));
  recycle();
}
// =====================================================================
// Race home finish: the runner jogs into the family yard, where the whole family is waiting
// in their groups; Perro comes out to sit by Chloe. (The yard itself lives in finale.js.)
// =====================================================================
const FN = { phase: '', t: 0, spot: null, path: null, u: 0, len: 1, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), joyUntil: 0 };
function startFinale() {
  if (!finale.start(characterId)) return;
  race.ended = true; race.home = true;
  raceHud.classList.add('hidden');
  ghostsClear(); sabReset();
  race.finishP = party.finish({ d: RACE_HOME_D, alive: true, outAt: party.serverNow() }).catch(() => {});
  race.finishP.then(() => setTimeout(() => party.room && renderResults(), 300));
  if (G.ride > 0) endRide();
  endFly();
  G.state = 'finale'; G.rollTimer = 0; G.yaw = 0;
  FN.phase = 'walk'; FN.t = 0; FN.u = 0;
  FN.spot = finale.runnerSpot(characterId);
  const S = FN.spot.pos, side = Math.sign(S.x - G.px) || 1;
  FN.path = { x: [G.px, G.px + (S.x - G.px) * 0.25, S.x], z: [G.pz, S.z + 5, S.z] };
  FN.len = Math.abs(G.pz - S.z) + Math.abs(S.x - G.px) * 1.2;
  FN.speed = Math.max(6, G.speed);
  // the runner takes their place at yard size (the kids are smaller than the grown-ups)
  const h = FN.spot.h, runH = CONFIG.characters[characterId]?.height || CONFIG.playerModelHeight;
  FN.scale = h ? h / runH : 1;
  FN.camPos.copy(camera.position); FN.camLook.set(G.px, 1.2, G.pz - 8);
  // runners with no cheer of their own throw their hands up
  if (glb && !glb.actions.cheer && !glb.actions.armsup && glb.actions.idle && characterId !== 'Perro') {
    const cur = glb.mixer; glb.model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); });
    const clip = makeArmsUpClip(glb.model, glb.actions.idle.getClip());
    if (clip) { glb.actions.armsup = cur.clipAction(clip); glb.actions.armsup.setLoop(THREE.LoopOnce, 1); glb.actions.armsup.clampWhenFinished = true; }
  }
  for (let i = obstacles.length - 1; i >= 0; i--) { const o = obstacles[i]; release(o.poolKind, o.mesh); obstacles.splice(i, 1); }
  ui.pauseBtn.classList.add('hidden');
  showHolidayCard('Home for the holidays!', '#ffd27a');
  beep(523, 0.12, 'triangle', 0.05, 1); setTimeout(() => beep(659, 0.12, 'triangle', 0.05, 1), 130); setTimeout(() => beep(784, 0.25, 'triangle', 0.05, 1), 260);
  void side;
}
function updateFinale(dt) {
  FN.t += dt;
  finale.update(dt);
  runner.root.scale.setScalar(1 + (FN.scale - 1) * Math.min(1, FN.t / 2.5));
  if (FN.phase === 'walk') {
    FN.speed += (4.5 - FN.speed) * damp(0.9, dt);
    FN.u = Math.min(1, FN.u + FN.speed * dt / FN.len);
    const P = FN.path, x = bez(P.x[0], P.x[1], P.x[2], FN.u), z = bez(P.z[0], P.z[1], P.z[2], FN.u);
    const dx = x - G.px, dz = z - G.pz;
    if (dx * dx + dz * dz > 1e-7) G.yaw = Math.atan2(-dx, -dz);
    G.px = x; G.pz = z; G.speed = FN.speed;
    if (FN.u >= 1) { FN.phase = 'turn'; FN.t2 = 0; G.speed = 0; }
  } else if (FN.phase === 'turn' || FN.phase === 'stand') {
    // face the street (or, for Perro, Chloe's stone), then celebrate with the family
    let want = FN.spot.yaw - CONFIG.playerModelRotationY; // the runner's model is turned round inside its root
    if (FN.spot.perro && FN.spot.stone) want = Math.atan2(-(FN.spot.stone.x - G.px), -(FN.spot.stone.z - G.pz));
    let d = want - G.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    G.yaw += d * damp(5, dt);
    FN.t2 += dt;
    if (FN.phase === 'turn' && FN.t2 > 0.6) { FN.phase = 'stand'; FN.next = 0.2; }
    if (FN.phase === 'stand' && !FN.spot.perro) {
      FN.next -= dt;
      if (FN.next <= 0) {
        if (glb?.actions.cheer) { cheer(); FN.next = glb.actions.cheer.getClip().duration * glb.actions.cheer.repetitions; }
        else { const a = glb?.actions.armsup; FN.joyUntil = performance.now() + (a ? a.getClip().duration * 1000 : 900); FN.next = a ? a.getClip().duration : 1; if (a && glb.current === a) a.reset().play(); }
      }
    }
    if (!FN.shown && FN.t > 16) { FN.shown = true; showResults(); }
  }
}
function stopFinale() {
  if (!finale.on && G.state !== 'finale') return;
  finale.stop();
  FN.phase = ''; FN.shown = false;
  runner.root.scale.setScalar(1);
}
function endHouseRun() {
  HR.phase = '';
  HR.ease = 1;
  G.state = 'playing';
  G.yaw = 0;
  G.lane = G.prevLane = HR.lane;
  G.speed = Math.max(CONFIG.startSpeed, HR.keepSpeed * 0.85);
  landmark.closeDoor();
  landmark.manual = false;
  ui.pauseBtn.classList.remove('hidden');
  // nothing right in front of the runner as play resumes
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (o.zMax > G.pz - 45 && o.zMin < G.pz + 2) { release(o.poolKind, o.mesh); obstacles.splice(i, 1); }
  }
  G.nextRowZ = Math.min(G.nextRowZ, G.pz - 45);
  missions.event('house', { from: HR.from });
  onHolidayReached?.(holidayAt(-G.pz + 30));
  markReached(holidayAt(-G.pz + 30).n % HOLIDAYS.length);
}
let onHolidayReached = null;
const woofEl = document.getElementById('woof');
const _woofV = new THREE.Vector3();
chaser.onBark = (pos) => {
  loadBark(actx, globalThis.__runnerBarkURL || 'assets/sounds/perro-bark.mp3');
  playBark(actx);
  if (!woofEl) return;
  _woofV.set(pos.x, pos.y + 0.95, pos.z).project(camera);
  if (_woofV.z > 1 || Math.abs(_woofV.x) > 1.1 || Math.abs(_woofV.y) > 1.1) return;
  woofEl.style.left = ((_woofV.x + 1) / 2 * innerWidth) + 'px';
  woofEl.style.top = ((1 - _woofV.y) / 2 * innerHeight) + 'px';
  woofEl.textContent = ['Woof!', 'Yip!', 'Arf!', 'Yip yip!'][Math.floor(Math.random() * 4)];
  woofEl.classList.remove('show'); void woofEl.offsetWidth; woofEl.classList.add('show');
};
function showHolidayCard(name, color) {
  if (!ui.card) return;
  ui.card.querySelector('.hc-name').textContent = name;
  ui.card.style.setProperty('--hc', color);
  ui.card.classList.remove('show');
  void ui.card.offsetWidth;
  ui.card.classList.add('show');
}

function recycle() {
  const camZ = G.pz + 8;
  for (let i = 0; i < NUM_TILES; i++) {
    if (tileZ[i] - TILE_LEN / 2 > camZ) {
      tileZ[i] -= NUM_TILES * TILE_LEN;
      world.layoutTile(i, tileZ[i]);
    }
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    if (obstacles[i].zMin > G.pz + DESPAWN_BEHIND) {
      release(obstacles[i].poolKind, obstacles[i].mesh);
      obstacles.splice(i, 1);
    }
  }
  pickups.update(0, G.pz + DESPAWN_BEHIND);
  for (let i = coins.length - 1; i >= 0; i--) {
    if (coins[i].z > G.pz + DESPAWN_BEHIND) {
      freeCoin(coins[i]);
      coins.splice(i, 1);
    }
  }
}

function animateRunner(dt, t) {
  const r = runner;
  r.root.position.set(G.px, G.py, G.pz);
  if (G.state === 'menu') r.root.rotation.y = 0;
  contactShadow.position.set(G.px,groundAt(G.px,G.pz,G.py)+.025,G.pz);
  contactShadow.material.opacity=G.grounded?.24:.12;
  const rolling = G.rollTimer > 0;
  const k = damp(18, dt);

  if (G.state === 'finale') {
    r.root.rotation.set(0, G.yaw, 0);
    G.py = 0; G.grounded = true;
    contactShadow.position.y = 0.025;
    if (glb) {
      const now = performance.now();
      const want = FN.phase === 'walk' ? 'run'
        : FN.spot?.perro && glb.actions.sit ? 'sit'
        : glb.actions.cheer && now < cheerUntil ? 'cheer'
        : now < FN.joyUntil && glb.actions.armsup ? 'armsup' : 'idle';
      playGlbAction(want);
      if (glb.actions.run) glb.actions.run.timeScale = (glb.runRate ?? 1) * Math.max(0.55, G.speed / CONFIG.startSpeed);
      glb.pivot.position.y = 0;
      glb.mixer.update(dt);
    }
    return;
  }
  if (G.state === 'over' && glb?.actions.cheer && glb.current === glb.actions.cheer) {
    r.root.rotation.x += (0 - r.root.rotation.x) * damp(10, dt); // back on her feet to celebrate
    r.root.rotation.z += (0 - r.root.rotation.z) * damp(10, dt);
    r.root.rotation.y += (Math.PI - r.root.rotation.y) * damp(5, dt); // and turned round to face you
    glb.pivot.position.y = 0;
    glb.mixer.update(dt);
    return;
  }
  if (G.state === 'crashed' || G.state === 'over') {
    r.root.rotation.x += (1.25 - r.root.rotation.x) * damp(6, dt);
    if (glb) glb.mixer.update(0);
    return;
  }

  // Lean into lane changes and turn slightly toward the new lane.
  const lag = laneX(G.lane) - G.px;
  G.lean += (clamp(lag * 0.16, -0.3, 0.3) - G.lean) * damp(14, dt);
  r.root.rotation.z = -G.lean * (rolling ? 0.4 : 1);
  r.root.rotation.y = -G.lean * 0.7;
  if (G.spin > 0) { G.spin -= dt; r.root.rotation.y += (1 - Math.max(0, G.spin) / 0.7) * Math.PI * 2; } // spun round by a banana peel
  if (G.state === 'house') { G.lean = 0; r.root.rotation.z = 0; r.root.rotation.y = G.yaw; }
  if (G.state === 'menu') {
    // idle bounce on the menu screen
    G.phase += dt * 3;
  } else {
    G.phase += dt * (6 + G.speed * 0.6);
  }
  const s = Math.sin(G.phase);

  // built-in runner pose
  if (rolling) {
    r.body.scale.y += (0.5 - r.body.scale.y) * k;
    r.legL.rotation.x = r.legR.rotation.x = -1.4;
    r.armL.rotation.x = r.armR.rotation.x = -2.2;
  } else if (!G.grounded) {
    r.body.scale.y += (1 - r.body.scale.y) * k;
    r.legL.rotation.x = -1.0;
    r.legR.rotation.x = 0.5;
    r.armL.rotation.x = r.armR.rotation.x = -2.6;
  } else {
    r.body.scale.y += (1 - r.body.scale.y) * k;
    const amp = G.state === 'menu' ? 0.15 : 0.95;
    r.legL.rotation.x = s * amp;
    r.legR.rotation.x = -s * amp;
    r.armL.rotation.x = -s * amp * 0.9;
    r.armR.rotation.x = s * amp * 0.9;
  }
  r.body.position.y = G.grounded && !rolling ? Math.abs(s) * 0.07 : 0;

  // GLB character
  if (glb) {
    const want = G.state === 'menu' && glb.actions.cheer && performance.now() < cheerUntil ? 'cheer' : HR.phase === 'sit' && glb.actions.sit ? 'sit' : testSit && glb.actions.sit ? 'sit' : G.state === 'menu' ? 'idle' : !G.grounded ? 'jump' : rolling ? 'roll' : G.ride > 0 ? 'idle' : G.landTimer > 0 ? 'land' : 'run';
    playGlbAction(want);
    if (glb.actions.run) glb.actions.run.timeScale = (glb.runRate ?? 1) * (G.state === 'menu' ? 0.4 : Math.min(2.45, G.speed / CONFIG.startSpeed)); // legs keep up all the way to top speed
    glb.pivot.scale.set(1,1,1);
    glb.mixer.update(dt);
    // foot lock (grounded only): lift him if a blend would sink a foot below the ground
    let lift = 0;
    if (glb.feet.length && G.grounded && G.state !== 'crashed' && G.state !== 'over') {
      glb.pivot.position.y = 0;
      glb.model.updateWorldMatrix(true, true);
      glb.model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
      const lowest = glb.footMinY() + glb.sole - G.py;
      if (lowest < -0.01) lift = Math.min(0.12, -lowest - 0.01); // real blend dips are under ~10 cm
    }
    glb.lift = (glb.lift ?? 0) + (lift - (glb.lift ?? 0)) * (lift > (glb.lift ?? 0) ? 1 : damp(30, dt));
    glb.pivot.position.y = glb.lift + (G.ride > 0 ? 0.14 : 0);
    if (glb.flutter) {
      // shirt catches more wind the faster he runs, flares in the air, settles when idle
      const running = G.state === 'playing' ? 0.45 + 0.55 * (G.speed - CONFIG.startSpeed) / (topNow() - CONFIG.startSpeed) : 0.12;
      const target = running + (G.grounded ? 0 : 0.35) + (rolling ? 0.25 : 0);
      glb.windNow = (glb.windNow ?? 0) + (target - (glb.windNow ?? 0)) * damp(4, dt);
      updateShirtFlutter(glb.flutter, glb.model, { time: t, wind: glb.windNow });
    }
  }
}

function updateCamera(dt, t) {
  const tx = G.px * 0.8;
  const ty = 4.3 + G.py * 0.6;
  camera.position.x += (tx - camera.position.x) * damp(8, dt);
  camera.position.y += (ty - camera.position.y) * damp(6, dt);
  camera.position.z = G.pz + 7.8;
  if (G.shake > 0) {
    G.shake = Math.max(0, G.shake - dt);
    camera.position.x += (Math.random() - 0.5) * G.shake;
    camera.position.y += (Math.random() - 0.5) * G.shake;
  }
  tmpLook.set(G.px * 0.85, 1.4 + G.py * 0.5, G.pz - 8);
  if (HR.ease > 0 && G.state !== 'house') {
    // glide back to the normal chase camera after the house
    HR.ease = Math.max(0, HR.ease - dt / 1.3);
    const e = HR.ease * HR.ease * (3 - 2 * HR.ease);
    camera.position.z = G.pz + 7.8 + HR.camOff.z * e;
    camera.position.x += HR.camOff.x * e * damp(3, dt);
    tmpLook.lerp(HR.look, e);
  }
  if (G.state === 'house' && HR.exit) {
    // swing round to watch the runner go up the walk and through the door
    const near = HR.phase === 'approach' || HR.phase === 'toGrave' ? clamp((G.pz - (HR.exit.z + 7)) / 25, 0, 1) : 0;
    const w = 1 - near;
    // at Chloe's grave the camera settles on her and Perro, then follows him to the door
    const atGrave = HR.chloe && !HR.visited && (HR.phase === 'toGrave' || HR.phase === 'sit');
    const focusZ = atGrave ? HR.chloe.grave.z : HR.exit.z;
    HR.fz = HR.fz == null ? focusZ : HR.fz + (focusZ - HR.fz) * damp(1.6, dt);
    // (kept clear of the neighbour's house: no nearer the street end than the usual spot)
    const cx = (atGrave ? HR.chloe.grave.x * 0.32 : HR.exit.x * 0.35), cz = Math.min(HR.fz + (atGrave ? 6.5 : 9.5), HR.exit.z + 9.8);
    camera.position.x += (cx - camera.position.x) * damp(atGrave ? 6 : 2.2 * w + 0.01, dt);
    camera.position.y += ((atGrave ? 2.6 : 3.4) - camera.position.y) * damp(2 * w + 0.01, dt);
    camera.position.z = G.pz + 7.8 + (cz - (G.pz + 7.8)) * w;
    const fx = atGrave ? (G.px + HR.chloe.grave.x) / 2 : HR.phase === 'approach' ? HR.exit.x * 0.55 : (G.px + HR.exit.x) / 2;
    tmpLook.lerp(new THREE.Vector3(fx, atGrave ? 0.7 : 1.4, HR.fz - (atGrave ? 0.6 : 0.5)), w);
    HR.look.copy(tmpLook);
    HR.camOff.set(camera.position.x - G.px * 0.8, 0, camera.position.z - (G.pz + 7.8));
  }
  if (G.state === 'finale' && finale.on) {
    // pull back across the street to take in the whole yard
    const v = finale.camera(FN.phase === 'walk' ? runner.root.position : null, FN.t2 || 0), k = damp(FN.phase === 'walk' ? 1.2 : 1.6, dt);
    FN.camPos.lerp(v.pos, k); FN.camLook.lerp(v.look, k);
    camera.position.copy(FN.camPos); tmpLook.copy(FN.camLook);
  }
  if (testCamera) { // close-up camera for automated visual checks only
    camera.position.set(G.px + testCamera[0], G.py + testCamera[1], G.pz + testCamera[2]);
    tmpLook.set(G.px + testCamera[3], G.py + testCamera[4], G.pz + testCamera[5]);
  }
  camera.lookAt(tmpLook);
  const portraitBoost = camera.aspect < 1 ? (1 - camera.aspect) * 30 : 0; // wider view on phones
  const fov = G.state === 'finale' ? 56 + portraitBoost * 1.1 : 62 + portraitBoost + (G.speed - CONFIG.startSpeed) * 0.35;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

let lastScore = -1;
let lastCoins = -1;
function updateHud() {
  if (G.score !== lastScore) ui.score.textContent = (lastScore = G.score);
  if (G.coins !== lastCoins) ui.coins.textContent = (lastCoins = G.coins);
}

const timer = new THREE.Timer();
function frame(timestamp) {
  timer.update(timestamp);
  const raw = timer.getDelta();
  const dt = Math.min(raw, 0.1) * testTimeScale;
  if (raw > 0 && raw < 0.25) renderAvg = renderAvg * 0.95 + raw * 1000 * 0.05;
  qualityClock += dt;
  if (qualityClock >= 1.5) {
    qualityClock = 0;
    const now = timer.getElapsed();
    let next = renderRatio;
    if (quality.trial) {
      // A resolution drop that did not speed frames up means the device is frame-capped
      // (e.g. iPhone Low Power Mode at 30 fps): undo it and stop trying for a while.
      if (renderAvg > quality.trial.avg * 0.9) { next = quality.trial.ratio; quality.holdUntil = now + 25; }
      quality.trial = null;
    } else if (renderAvg > 19.5 && renderRatio > minPixelRatio && now > quality.holdUntil) {
      quality.trial = { ratio: renderRatio, avg: renderAvg };
      next = Math.max(minPixelRatio, renderRatio - 0.2); fastStreak = 0;
    } else if (renderAvg < 17.4) {
      if (++fastStreak >= 4 && renderRatio < maxPixelRatio) { next = Math.min(maxPixelRatio, renderRatio + 0.1); fastStreak = 0; }
    } else fastStreak = 0;
    if (next !== renderRatio) { renderRatio = next; renderer.setPixelRatio(renderRatio); updatePixelScale(); }
  }
  const t = timer.getElapsed();
  if (G.state === 'paused') { renderer.render(scene, camera); requestAnimationFrame(frame); return; }

  pickups.update(dt, G.pz + DESPAWN_BEHIND);
  jetpacks.update(dt, G.pz + DESPAWN_BEHIND);
  sabUpdate(dt);
  if (G.state === 'house' || G.state === 'playing' || (G.state === 'crashed' && G.caught)) {
    chaseClock += dt;
    if (G.state !== 'crashed') chaser.record(chaseClock, G.px, G.py, G.pz);
    chaser.update(dt, chaseClock, G.speed, G.pz);
  }
  if (G.state === 'house') updateHouseRun(Math.min(dt, 0.05));
  else if (G.state === 'finale') updateFinale(Math.min(dt, 0.05 * Math.max(1, testTimeScale)));
  else if (G.state === 'playing') { const steps=Math.max(1,Math.ceil(dt/(1/60))); for(let i=0;i<steps && G.state==='playing';i++)updatePlaying(dt/steps); }
  else if (G.state === 'crashed') {
    G.crashTimer -= dt;
    // everyone's speed keeps the same clock in a timed race, even while you're down
    if (race.on && race.mode === 'timed') G.speed = Math.min(topNow(), G.speed + accelNow() * dt);
    if (G.crashTimer <= 0) { if (race.on && race.mode === 'timed' && !race.ended) raceRespawn(); else gameOver(); }
  }
  if (race.on) raceTick();

  for (const c of coins) if (c.idx >= 0) setCoinMatrix(c, t);
  if (coins.length) for (const k in coinBatches) if (coinBatches[k].count) coinBatches[k].instanceMatrix.needsUpdate = true;
  animateRunner(dt, t);
  updateCamera(dt, t);
  setSeason(-G.pz);
  world.update(t, dt, camera, G.pz, weights, pixelScale);
  // tunnels into and between the adventure areas: dark inside, welcome card on the way out
  const dimNow = tunnel.update(-G.pz);
  world.setDim(dimNow);
  // music: each holiday and area has its own tune; muffled in tunnels
  music.setTunnel(G.state === 'menu' ? 0 : dimNow);
  music.setAmbience(G.state === 'menu' || G.state === 'over' ? null : weights);
  music.play(G.state === 'menu' || G.state === 'over' ? null : (holiday.f < 0.5 ? holiday.cur : holiday.next));
  // Perro suits up for the moon
  const inSpace = (weights.space || 0) > 0.5;
  if (chaser.gear && chaser.gear.visible !== inSpace) chaser.gear.visible = inSpace;
  if (glb?.gear && glb.gear.visible !== inSpace) glb.gear.visible = inSpace;
  if (inSpace) { const blink = (performance.now() / 600 | 0) % 2 === 0; if (chaser.gear) chaser.gear.bulb.visible = blink; if (glb?.gear) glb.gear.bulb.visible = blink; }
  if (tunnel.current && -G.pz > tunnel.current.end - 12 && tunnelCardFor !== tunnel.current.n && G.state !== 'menu') {
    tunnelCardFor = tunnel.current.n;
    const nx = tunnel.nextOf(tunnel.current);
    showHolidayCard(nx.name, nx.color);
    markReached((tunnel.current.n + 1) % HOLIDAYS.length);
    // like at the family house, Perro comes bounding out of the tunnel after you
    if (G.state === 'playing' && characterId !== 'Perro' && !race.on && !chaser.active) chaser.start(chaseClock, { behind: { x: G.px, z: G.pz }, chase: 5.5, side: G.px >= 0 ? 1 : -1 });
    missions.event('house', { from: HOLIDAYS[tunnel.current.n % HOLIDAYS.length].id });
  }
  landmark.update(Math.min(dt, 0.05), G.pz, seasonMix);
  bonusHouses.update(G.pz);
  trains.sync();
  updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resetGame();
if (!CONFIG.playerModel) finishModelLoad('fallback');
requestAnimationFrame(frame);

// Small debug handle (handy for testing in the console)
window.__game = { G, obstacles, coins, start: startGame, move, jump, roll, CONFIG,
  get trains() { return { ready: trains.ready, cars: trains.stats() }; },
  get missions() { return { stars: missions.stars, daily: missions.dailyView(), holiday: missions.holidayView().map((h) => [h.id, h.done]) }; },
  openMissions() { openMissions(); }, missionsEvent(ev, data) { return missions.event(ev, data); }, closeMissions() { closeMissions(); },
  testSkateboard() { if (glb && !glb.board) glb.board = attachSkateboard(glb, glb.actions.run?.getClip()); return !!glb?.board; },
  set timeScale(v) { testTimeScale = v; },
  testStumble() { stumble(); },
  testJetpack(lane = 1, dz = 10) { jetpacks.spawn(laneX(lane), G.pz - dz); }, get fly() { return { fly: G.fly || 0, py: G.py, backpack: backpack.visible }; },
  get music() { return music.state; },
  get sab() { return { held: sab.held, shield: sab.shield > 0, boxes: sab.boxes.map((b) => [Math.round(b.x * 10) / 10, Math.round(b.z)]), pending: sab.pending.length, immune: sab.immune > party.serverNow(), items: race.items }; },
  get roomHits() { const r = party.room || {}; return { hits: r.hits?.[race.raceNo] || {}, res: r.hitres?.[race.raceNo] || {}, items: r.meta?.items }; },
    testGiveItem(id) { sab.held = id; sab.heldS = 1; itemBtn.show(id); },
  testUseItem() { sabUse(); },
  get curve() { return { curve: CONFIG.curve, ...difficultyAt(-G.pz), speed: G.speed, top: topNow() }; },
  set testSit(v) { testSit = !!v; },
  get cam() { return camera.position.toArray().map((v) => +v.toFixed(2)); },
  get perroVisit() { return { phase: HR.phase, visited: HR.visited, chloe: !!HR.chloe, px: G.px, pz: G.pz, clip: glb?.current?.getClip().name }; },
  get chloe() { const c = landmark.chloeSpots(); return c && { sit: c.sit.toArray(), stone: c.stone.toArray(), grave: c.grave.toArray(), visible: landmark.chloe.visible }; },
  // test hook: what's under a point on the screen (nx, ny in -1..1), in the family house's own frame
  pickHouse(nx, ny) { camera.updateMatrixWorld(); const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera); const h = rc.intersectObject(landmark.root, true)[0]; if (!h) return null; const loc = landmark.pivot.worldToLocal(h.point.clone()); return { world: h.point.toArray(), model: loc.toArray(), obj: h.object.name }; },
  get perroGear() { return { chaser: chaser.gear?.visible ?? null, runner: glb?.gear?.visible ?? null, chasing: chaser.active }; },
  get tunnel() { return { visible: tunnel.root.visible, cur: tunnel.current, dim: world._dim }; },
  testRaceSeed(seed) { raceSetup.seed = seed; },
  get party() { return { code: party.code, uid: party.uid, state: party.meta?.state, raceNo: party.meta?.raceNo || 0, players: Object.keys(party.players).length }; },
  get race() { return { ...race, d: Math.round(-G.pz - (G.startD || 0)), state: G.state }; },
  testRaceSecs(n) { MODES.timed.secs = n; },
  testStandings() { return standings(party.room, race.raceNo, race.mode); },
  get ghosts() { return ghosts.info; },
  get course() { return courseLog.slice(); },
  async testScoreCard(score = 2580, reached = 'Christmas') { const b = await scoreCard({ name: Players.current()?.name, score, runner: characterId, reached }); return b ? new Uint8Array(await b.arrayBuffer()) : null; },
  get bonusHouses() { return bonusHouses.info; },
  testOutfit(id) { setOutfit(id); return !!characterCache.get(characterId)?.outfit; },
  testPickup(lane, ahead) { pickups.spawn(laneX(lane), G.pz - ahead); },
  get ride() { return { time: G.ride || 0, safe: G.safe || 0, pickups: pickups.items.length }; },
  quitToMenu() { quitToMenu(); },
  get chaser() { return { ready: chaser.ready, active: chaser.active, visible: chaser.root.visible, pos: chaser.root.position.toArray(), trail: chaser.trail.length, phase: chaser.ret?.phase || (chaser.active ? 'chase' : ''), yaw: chaser.root.rotation.y }; },
  get houseRun() { return { phase: HR.phase, slot: HR.slot, next: HR.nextName, visible: runner.root.visible, x: G.px, z: G.pz, state: G.state }; },
  get model() { return {character: characterId, outfit: characterCache.get(characterId)?.outfit?.name ?? null, watch: !!glb?.watch, flutterVerts: glb?.flutter?.flutterVerts ?? 0, wind: glb?.windNow ?? 0, status: modelStatus, clip: glb?.current?.getClip().name, actions: Object.keys(glb?.actions || {}), scale: glb?.pivot.scale.y, time: glb?.current?.time}; },
  get season(){return {name:currentSeason,mix:seasonMix,holiday:holiday.f<0.5?holiday.cur:holiday.next,from:holiday.cur,next:holiday.next,blend:holiday.f,n:holiday.n}}, get performance(){return {ratio:renderRatio,frameMs:renderAvg,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length,freeCandy:COIN_CAP-coinSlots.candy.length,freeCanes:COIN_CAP-coinSlots.cane.length,coinsOut:Object.fromEntries(Object.entries(coinSlots).map(([k,v])=>[k,v.length])),pooled:[...pools.values()].reduce((a,l)=>a+l.length,0)}},
  testCandy(lane, dz) { for (let i = 0; i < 5; i++) addCoin(laneX(lane), 1.0, G.pz - dz - i * 2.2); return coins.length; },
  testSpawn(type, lane, dz){ const n = courseLog.length; const t = spawnObstacle(type, lane, G.pz - dz).type; courseLog.length = n; return t; }, get testTime(){ return performance.now(); },
  // Deterministic integration test hooks; no external service or network access.
  measureHeight(){ if(!glb) return null; const b=skinnedBounds(glb.model); return {height:b.max.y-b.min.y, bottom:b.min.y-G.py}; },
  set invincible(v) { testInvincible = !!v; },
  pick(id) { loadCharacter(id); },
  cheer: () => cheer(),
  finaleDbg() { return finale.figures.map((f) => { let h = null; f.model.traverse((o) => { if (!h && o.isBone && /Hips$/.test(o.name)) h = o; }); const v = h ? h.getWorldPosition(new THREE.Vector3()) : null; let hd = null; f.model.traverse((o) => { if (!hd && o.isBone && /Head$/.test(o.name)) hd = o; }); let turn = null; if (hd) { const q = new THREE.Quaternion(); hd.getWorldQuaternion(q); const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(q); const hb = new THREE.Quaternion(); f.holder.getWorldQuaternion(hb); const bw = new THREE.Vector3(0, 0, 1).applyQuaternion(hb); turn = Math.round(THREE.MathUtils.radToDeg(Math.atan2(fw.x, fw.z) - Math.atan2(bw.x, bw.z))); turn = ((turn + 540) % 360) - 180; } return [f.id, f.state, f.cur?.getClip().name, v && +v.y.toFixed(2), turn]; }); },
  get finale() { return { on: finale.on, figures: finale.figures.length, perro: finale.perro?.phase || null, chloe: !!landmark.chloe?.visible, glow: !!landmark.chloe?.userData.halo?.visible, phase: FN.phase, slots: [...finale.slots.values()].map((r) => [r.id, +r.x.toFixed(2), +r.z.toFixed(2)]), grave: landmark.chloe ? [+landmark.chloe.position.x.toFixed(2), +landmark.chloe.position.z.toFixed(2)] : null, halfLen: landmark.halfLen, home: RACE_HOME_D, slot: RACE_HOME_SLOT }; },
  set testCamera(v) { testCamera = v; },
  get debugModel() { return glb?.model; },
  get lift() { return glb?.lift; },
  rayUV(nx, ny) { camera.updateMatrixWorld(); glb.model.updateMatrixWorld(true); glb.model.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingSphere(); o.computeBoundingBox(); } }); const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera); const hits = rc.intersectObject(glb.model, true).filter((h) => h.object.isSkinnedMesh);
    if (!hits.length) return null; const h = hits[0]; const c = h.object.material.map.image; const g = c.getContext('2d'); const U = h.uv.x * c.width, V = (h.object.material.map.flipY ? 1 - h.uv.y : h.uv.y) * c.height;
    g.fillStyle = '#ff00ff'; g.beginPath(); g.arc(U, V, 10, 0, 7); g.fill(); h.object.material.map.needsUpdate = true; return { uv: h.uv.toArray(), face: h.face?.a, point: h.point.toArray() }; },
  texInfo() { const out = []; glb?.model.traverse((o) => { if (o.isMesh) out.push({ name: o.name, canvas: !!o.material.map?.isCanvasTexture, off: o.material.map?.offset.toArray(), rep: o.material.map?.repeat.toArray(), uvNorm: o.geometry.attributes.uv?.normalized, uvType: o.geometry.attributes.uv?.array.constructor.name }); }); return out; },
  watchInfo() { if (!glb?.watch) return null; const b = glb.model.getObjectByName(glb.watch.side + 'Hand'); const p = b.getWorldPosition(new THREE.Vector3()); return { pos: [p.x - G.px, p.y - G.py, p.z - G.pz], painted: glb.watch.painted, side: glb.watch.side }; },
  // Jump straight to a distance (tests/preview only): clears the track ahead and rebuilds tiles.
  testStartAt(i) { startPick.reached.add(i); startPick.index = i; renderStartPicker(); },
  get startInfo() { return { reached: [...startPick.reached], index: startPick.index, startD: G.startD }; },
  teleport(d, clear = false) {
    for (const o of obstacles) release(o.poolKind, o.mesh);
    obstacles.length = 0;
    for (const c of coins) freeCoin(c);
    coins.length = 0;
    G.pz = -d; G.nextRowZ = G.pz - 40; G.laneEnd = [Infinity, Infinity, Infinity];
    for (let i = 0; i < NUM_TILES; i++) { tileZ[i] = Math.round(G.pz / TILE_LEN) * TILE_LEN + TILE_LEN - i * TILE_LEN; world.layoutTile(i, tileZ[i]); }
    landmark.reset(G.pz);
    HR.slot = -1; HR.phase = ''; HR.ease = 0; landmark.manual = false; chaser.stop(); pickups.clear(); jetpacks.clear(); lastPickupD = -G.pz; lastJetD = -G.pz;
    G.testRun = true; // teleporting is for tests: such runs are never posted
    if (clear) G.nextRowZ = G.pz - 400; else spawnAhead();
  },
  get house() { const ex = landmark.doorExit(); return { ready: landmark.ready, slot: landmark.slot, side: landmark.side, distance: landmark.slotDistance(), door: landmark.door.angle, open: landmark.doorOpen, exit: ex && { position: ex.position.toArray(), forward: ex.forward.toArray() } }; },
  houseDoor(open) { open ? landmark.openDoor() : landmark.closeDoor(); },
  pause: pauseGame, resume: resumeGame,
  testSeason(distance){setSeason(distance,true);}, testHighGate(){spawnObstacle('high',G.lane,G.pz-5);}

};
