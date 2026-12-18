import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// =====================================================================
// CONFIG – tweak the feel of the game here
// =====================================================================
const CONFIG = {
  // Drop a rigged/animated GLB (e.g. from Meshy or Tripo) at this path to replace
  // the built-in runner. Clips whose names contain "run"/"walk", "jump" and
  // "roll"/"slide" are picked up automatically. Set to '' to always use the built-in runner.
  playerModel: globalThis.__runnerPrivateModelURL || 'assets/player.glb',
  playerModelHeight: 1.75,        // model is auto-scaled to this height (metres)
  playerModelRotationY: Math.PI, // most generated models face +Z; the runner runs toward -Z

  laneWidth: 2.4,
  startSpeed: 15,      // units per second
  maxSpeed: 36,
  acceleration: 0.22,  // speed gained per second
  gravity: 42,
  jumpVelocity: 13.5,  // peak ≈ 2.2 m: clears barriers, NOT trains (use the ramps)
  rollDuration: 0.85,
  movingTrainSpeed: 9,
};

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
const ROLL_H = 0.9;
const TOP_SNAP = 0.45; // how far below a train roof you can be and still land on it

const laneX = (l) => (l - 1) * LANE_W;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function weighted(weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let r = Math.random() * total;
  for (const k in weights) {
    r -= weights[k];
    if (r <= 0 && weights[k] > 0) return k;
  }
  return 'low';
}

// =====================================================================
// Renderer, scene, camera, lights
// =====================================================================
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
const maxPixelRatio = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.1 : 1.25);
let renderRatio = maxPixelRatio, renderAvg = 16.7, slowFrames = 0, qualityClock = 0;
renderer.setPixelRatio(renderRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false; // soft contact shadow replaces costly whole-scene shadow passes
renderer.shadowMap.type = THREE.PCFShadowMap;

const SKY = 0x655078;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 35, 120);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 4.3, 7.8);

const hemisphere = new THREE.HemisphereLight(0xffdbbf, 0x71628b, 1.8);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
sun.castShadow = false;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 30, bottom: -30, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =====================================================================
// Procedural textures & materials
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
function stripes(colA, colB) {
  return canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = colA;
    g.fillRect(0, 0, w, h);
    g.fillStyle = colB;
    for (let x = -h; x < w + h; x += 64) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + h, 0);
      g.lineTo(x + h + 32, 0);
      g.lineTo(x + 32, h);
      g.fill();
    }
  });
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
const windowsTex = canvasTexture(128, 256, (g, w, h) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  for (let y = 12; y < h - 10; y += 28) {
    for (let x = 10; x < w - 10; x += 30) {
      g.fillStyle = Math.random() < 0.3 ? '#fff1b8' : '#5d7088';
      g.fillRect(x, y, 18, 16);
    }
  }
});

const std = (o) => new THREE.MeshStandardMaterial(o);
const MAT = {
  gravel: std({ map: gravelTex, roughness: 1 }),
  bed: std({ color: 0x6b5847, roughness: 1 }),
  rail: std({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 }),
  sleeper: std({ color: 0x5a4030, roughness: 0.9 }),
  wall: std({ color: 0xb9b3a8, roughness: 0.95 }),
  wallTop: std({ color: 0x8f8a80, roughness: 0.95 }),
  buildings: [0xf2c6a0, 0xd98e73, 0xa7c4d9, 0xe8dcc0, 0xc7a6d9, 0x9fd1b5, 0xf0a1a1].map(
    (c) => std({ color: c, map: windowsTex, roughness: 0.9 })
  ),
  trains: [0x2f7de1, 0xe24b3b, 0x2bb673, 0xf2a72e, 0x8e5bd6].map((c) =>
    std({ color: c, roughness: 0.45, metalness: 0.25 })
  ),
  trainDark: std({ color: 0x1d2533, roughness: 0.7 }),
  trainWindow: std({ color: 0x9fd0ff, emissive: 0x1a3550, roughness: 0.15, metalness: 0.3 }),
  headlight: new THREE.MeshBasicMaterial({ color: 0xfff3a0 }),
  headlightHot: new THREE.MeshBasicMaterial({ color: 0xff5533 }),
  ramp: std({ color: 0x8c929c, roughness: 0.8, metalness: 0.2 }),
  post: std({ color: 0x555c66, roughness: 0.6, metalness: 0.4 }),
  stripeRW: std({ map: stripes('#ffffff', '#e8262b'), roughness: 0.6 }),
  stripeYB: std({ map: stripes('#ffd21a', '#1b1b1b'), roughness: 0.6 }),
  coin: std({ color: 0xffc61a, emissive: 0xb07000, emissiveIntensity: 0.6, metalness: 0.35, roughness: 0.3 }),
  // built-in runner
  hoodie: std({ color: 0xff7a1a, roughness: 0.8 }),
  pants: std({ color: 0x2b4c8c, roughness: 0.85 }),
  skin: std({ color: 0xf1c27d, roughness: 0.7 }),
  cap: std({ color: 0xe8253b, roughness: 0.6 }),
  shoe: std({ color: 0xffffff, roughness: 0.6 }),
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
function box(mat, sx, sy, sz, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

// Seasonal artwork is original, procedural, and uses shared low-poly geometry.
const SEASON = { start: 220, end: 480 };
const tint = (c) => new THREE.Color(c);
const darkSky = tint(0x674c86), winterSky = tint(0xa9d5ef);
const autumnGround = tint(0xb27849), winterGround = tint(0xf4faff);
const autumnBed = tint(0x704a39), winterBed = tint(0x75899d);
const autumnWall = tint(0x8f7182), winterWall = tint(0xb6ccdd);
const autumnLight = tint(0xffb978), winterLight = tint(0xe9f7ff);
const autumnHemi = tint(0xffd6b1), winterHemi = tint(0xe2f7ff);
const autumnBuildings = [0x633b63,0x825045,0x63577f,0x8e6b50,0x745b93,0x79504c,0x5c6580].map(tint);
const winterBuildings = [0xc95055,0x85a8b7,0xb8d1de,0xa9c9ad,0xd7bb98,0x7195a4,0xbd777a].map(tint);
const autumnTrains = [0x9653bb,0xd56522,0x527659,0x9b5268,0x67518b].map(tint);
const winterTrains = [0xc7484d,0x228c68,0x417fba,0xe5b342,0x965c9c].map(tint);
const themeLabel = document.getElementById('season-hud');
const seasonMeter = document.getElementById('season-progress');
let seasonMix = -1, seasonName = 'Halloween';
function setSeason(distance, force = false) {
  const f = clamp((distance - SEASON.start) / (SEASON.end - SEASON.start), 0, 1);
  const mix = f*f*(3-2*f);
  if (!force && Math.abs(mix-seasonMix) < .003) return;
  seasonMix = mix;
  scene.background.copy(darkSky).lerp(winterSky,mix);
  scene.fog.color.copy(scene.background);
  MAT.gravel.color.copy(autumnGround).lerp(winterGround,mix);
  MAT.bed.color.copy(autumnBed).lerp(winterBed,mix);
  MAT.wall.color.copy(autumnWall).lerp(winterWall,mix);
  sun.color.copy(autumnLight).lerp(winterLight,mix);
  hemisphere.color.copy(autumnHemi).lerp(winterHemi,mix);
  MAT.buildings.forEach((m,i)=>m.color.copy(autumnBuildings[i]).lerp(winterBuildings[i],mix));
  MAT.trains.forEach((m,i)=>m.color.copy(autumnTrains[i]).lerp(winterTrains[i],mix));
  seasonName = f <= 0 ? 'Halloween' : f >= 1 ? 'Christmas' : 'Winter magic';
  themeLabel.textContent = seasonName;
  themeLabel.dataset.season = seasonName;
  seasonMeter.style.width = (f*100).toFixed(0)+'%';
  snow.visible = mix > .08;
  snow.material.opacity = mix*.7;
}
const simple = (color) => new THREE.MeshLambertMaterial({color});
const pumpkinMat = simple(0xf48223), stemMat = simple(0x50703b), faceMat = new THREE.MeshBasicMaterial({color:0x39233b});
const treeMat = simple(0x286f4e), treeLight = simple(0x4c9865), snowMat = simple(0xe8f5ff);
const trunkMat = simple(0x74503e), redMat = simple(0xd74247), goldMat = simple(0xffcf59), greenMat = simple(0x238966);
const pumpkinGeo = new THREE.SphereGeometry(1,10,7), coneGeo = new THREE.ConeGeometry(1,1,8), stemGeo = new THREE.CylinderGeometry(.09,.12,.25,5);
const eyeGeo = new THREE.CircleGeometry(.11,3);
const starGeo = new THREE.OctahedronGeometry(.23);
function propMesh(geo,mat,x,y,z,sx=1,sy=1,sz=1){
  const mesh = new THREE.Mesh(geo,mat);
  mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
  return mesh;
}
// Compact prop groups: tree tiers, presents, carved pumpkin faces. No real-world imagery.
function pumpkin(x,z,size=1){
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(size);
  g.add(propMesh(pumpkinGeo,pumpkinMat,0,.48,0,.65,.48,.58),propMesh(stemGeo,stemMat,0,.99,0));
  for(const side of [-1,1]){const eye=propMesh(eyeGeo,faceMat,side*.2,.58,.52);eye.rotation.z=Math.PI;g.add(eye);}
  g.add(propMesh(UNIT_BOX,faceMat,0,.30,.54,.40,.10,.04));
  return g;
}
function pine(x,z,size=1){
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(size);
  g.add(propMesh(UNIT_BOX,trunkMat,0,.28,0,.23,.56,.23));
  for(let k=0;k<3;k++){
    const radius=1.14-k*.23, y=1.15+k*.64;
    g.add(propMesh(coneGeo,k%2?treeLight:treeMat,0,y,0,radius,1.55,radius));
    g.add(propMesh(coneGeo,snowMat,0,y+.40,0,radius*.52,.78,radius*.52));
  }
  g.add(propMesh(starGeo,goldMat,0,3.05,0));
  for(let i=0;i<3;i++){
    let angle=i*2.4;
    g.add(propMesh(pumpkinGeo,i===1?redMat:goldMat,Math.cos(angle)*.72,1.6+i*.28,Math.sin(angle)*.72,.12,.12,.12));
  }
  return g;
}
function gift(x,z,color=redMat){
  const g=new THREE.Group();g.position.set(x,0,z);
  g.add(propMesh(UNIT_BOX,color,0,.29,0,.60,.58,.60),
        propMesh(UNIT_BOX,goldMat,0,.30,0,.12,.61,.62),
        propMesh(UNIT_BOX,goldMat,0,.60,0,.62,.055,.12));
  return g;
}
function bareTree(x,z){
  const g=new THREE.Group();g.position.set(x,0,z);
  g.add(propMesh(UNIT_BOX,trunkMat,0,1.45,0,.20,2.9,.20));
  for(const side of [-1,1]){
    const b=propMesh(UNIT_BOX,trunkMat,side*.40,1.90,0,.13,1.2,.13); b.rotation.z=-side*.75;g.add(b);
    const c=propMesh(UNIT_BOX,trunkMat,side*.28,2.56,0,.10,.85,.10); c.rotation.z=side*.4;g.add(c);
  }
  return g;
}
function addSeasonalProps(tile){
  const fall=new THREE.Group(), winter=new THREE.Group();
  for(const side of [-1,1]){
    fall.add(pumpkin(side*5.2,-12,1.1),pumpkin(side*5.2,3,.8),bareTree(side*5.7,13));
    winter.add(pine(side*5.6,-8,1.15),pine(side*5.6,12,.95),gift(side*4.9,-4,side===1?redMat:greenMat));
  }
  function batch(group){
    group.updateMatrixWorld(true);
    const batches=new Map();
    group.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.geometry.uuid+o.material.uuid;
      if(!batches.has(key))batches.set(key,{geometry:o.geometry,material:o.material,matrices:[]});
      batches.get(key).matrices.push(o.matrixWorld.clone());
    });
    const out=new THREE.Group();
    for(const batch of batches.values()){
      const inst=new THREE.InstancedMesh(batch.geometry,batch.material,batch.matrices.length);
      batch.matrices.forEach((m,i)=>inst.setMatrixAt(i,m));
      inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();out.add(inst);
    }
    return out;
  }
  const packedFall=batch(fall), packedWinter=batch(winter);
  tile.add(packedFall,packedWinter);
  tile.userData.fall=packedFall;tile.userData.winter=packedWinter;

}
function seasonTile(tile){
  // Keep the transition attached to world distance, including recycled tiles.
  const distance=-tile.position.z;
  let christmas=distance>=SEASON.end || (distance>SEASON.start && (Math.floor(distance/TILE_LEN)%3+3)%3 < (distance-SEASON.start)/(SEASON.end-SEASON.start)*3);
  tile.userData.fall.visible=!christmas;
  tile.userData.winter.visible=christmas;
}
// One inexpensive snow draw call, in player-local space.
const snowCount=140, snowPositions=new Float32Array(snowCount*3);
for(let i=0;i<snowCount;i++){snowPositions[i*3]=rand(-12,12);snowPositions[i*3+1]=rand(.5,9);snowPositions[i*3+2]=rand(-34,7);}
const snowGeo=new THREE.BufferGeometry();snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPositions,3));
const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xffffff,size:.08,transparent:true,opacity:0,depthWrite:false}));
snow.frustumCulled=false;snow.visible=false;scene.add(snow);
function updateSnow(dt){
  if(!snow.visible)return;
  snow.position.z=G.pz;
  for(let i=0;i<snowCount;i++){let p=i*3+1;snowPositions[p]-=dt*(.65+i%4*.18);if(snowPositions[p]<.1)snowPositions[p]=9;}
  snowGeo.attributes.position.needsUpdate=true;
}
// =====================================================================
// World tiles (ground, rails, walls, buildings) – recycled endlessly
// =====================================================================
const SLEEPERS_PER_LANE = 20;
const sleeperGeo = new THREE.BoxGeometry(1.9, 0.1, 0.35);
const groundGeo = new THREE.PlaneGeometry(70, TILE_LEN).rotateX(-Math.PI / 2);
const tiles = [];

function makeTile() {
  const g = new THREE.Group();
  const ground = new THREE.Mesh(groundGeo, MAT.gravel);
  ground.receiveShadow = true;
  g.add(ground);
  g.add(box(MAT.bed, LANE_W * 3 + 0.6, 0.04, TILE_LEN, 0, 0.02, 0, false));

  const sleepers = new THREE.InstancedMesh(sleeperGeo, MAT.sleeper, 3 * SLEEPERS_PER_LANE);
  const m = new THREE.Matrix4();
  let i = 0;
  for (let l = 0; l < 3; l++) {
    g.add(box(MAT.rail, 0.1, 0.14, TILE_LEN, laneX(l) - 0.72, 0.1, 0, false));
    g.add(box(MAT.rail, 0.1, 0.14, TILE_LEN, laneX(l) + 0.72, 0.1, 0, false));
    for (let k = 0; k < SLEEPERS_PER_LANE; k++) {
      m.makeTranslation(laneX(l), 0.05, -TILE_LEN / 2 + (k + 0.5) * (TILE_LEN / SLEEPERS_PER_LANE));
      sleepers.setMatrixAt(i++, m);
    }
  }
  sleepers.receiveShadow = true;
  g.add(sleepers);

  const wallX = LANE_W * 1.5 + 0.9;
  for (const s of [-1, 1]) {
    g.add(box(MAT.wall, 0.5, 1.4, TILE_LEN, s * wallX, 0.7, 0));
    g.add(box(MAT.wallTop, 0.7, 0.15, TILE_LEN, s * wallX, 1.45, 0));
  }

  g.userData.buildings = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const b = box(MAT.buildings[0], 1, 1, 1, 0, 0, 0, false);
      b.userData = { side: s, slot: k };
      g.add(b);
      g.userData.buildings.push(b);
    }
  }
  randomizeBuildings(g);
  addSeasonalProps(g);
  scene.add(g);
  return g;
}

function randomizeBuildings(tile) {
  for (const b of tile.userData.buildings) {
    const w = rand(6, 11);
    const h = rand(7, 24);
    const d = rand(7, 9.5);
    b.material = pick(MAT.buildings);
    b.scale.set(w, h, d);
    b.position.set(b.userData.side * (6.2 + w / 2 + rand(0, 2.5)), h / 2, -TILE_LEN / 2 + b.userData.slot * 10 + 5);
  }
}

for (let i = 0; i < NUM_TILES; i++) tiles.push(makeTile());

// =====================================================================
// Obstacles: trains, ramps, barriers
// =====================================================================
const rampShape = new THREE.Shape();
rampShape.moveTo(0, 0);
rampShape.lineTo(0, TRAIN_H);
rampShape.lineTo(RAMP_LEN, 0);
rampShape.closePath();
const rampGeo = new THREE.ExtrudeGeometry(rampShape, { depth: TRAIN_W - 0.1, bevelEnabled: false });
rampGeo.rotateY(-Math.PI / 2); // shape x -> +z (toward the player), extrude depth -> -x
rampGeo.translate((TRAIN_W - 0.1) / 2, 0, 0);

// Train group origin = centre of the FRONT face at ground level; the body extends toward -z.
function makeTrain(L, withRamp, moving) {
  const g = new THREE.Group();
  const body = pick(MAT.trains);
  const bodyH = TRAIN_H - 0.35;
  g.add(box(body, TRAIN_W, bodyH, L, 0, 0.35 + bodyH / 2, -L / 2));
  g.add(box(MAT.trainDark, TRAIN_W - 0.3, 0.35, L - 0.6, 0, 0.175, -L / 2));
  for (const s of [-1, 1]) {
    g.add(box(MAT.trainWindow, 0.04, 0.7, L - 1.6, s * (TRAIN_W / 2 + 0.01), 2.05, -L / 2, false));
    g.add(box(MAT.trainDark, 0.04, 0.12, L - 0.4, s * (TRAIN_W / 2 + 0.01), 1.1, -L / 2, false));
  }
  g.add(box(MAT.trainWindow, TRAIN_W - 0.5, 0.8, 0.04, 0, 2.1, 0.01, false));
  g.add(box(MAT.trainDark, TRAIN_W - 0.4, 0.05, L - 0.4, 0, TRAIN_H + 0.02, -L / 2, false));
  const lightMat = moving ? MAT.headlightHot : MAT.headlight;
  for (const s of [-1, 1]) g.add(box(lightMat, 0.32, 0.22, 0.05, s * 0.65, 0.9, 0.02, false));
  if (withRamp) {
    const ramp = new THREE.Mesh(rampGeo, MAT.ramp);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    g.add(ramp);
  }
  return g;
}

function makeLowBarrier() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(box(MAT.post, 0.12, 1.0, 0.12, s * 0.95, 0.5, 0));
  g.add(box(MAT.stripeRW, 2.0, 0.42, 0.12, 0, 0.78, 0));
  g.add(box(MAT.post, 2.0, 0.1, 0.1, 0, 0.25, 0));
  return g;
}

function makeHighBarrier() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(box(MAT.post, 0.14, 2.9, 0.14, s * 1.05, 1.45, 0));
  g.add(box(MAT.stripeYB, 2.0, 1.35, 0.1, 0, 2.05, 0));
  return g;
}

const coinGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.09, 16).rotateX(Math.PI / 2);
const caneCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-.14,-.42,0),new THREE.Vector3(-.14,.15,0),
  new THREE.Vector3(-.08,.35,0),new THREE.Vector3(.17,.37,0),new THREE.Vector3(.28,.17,0)
]);
const caneGeo=new THREE.TubeGeometry(caneCurve,24,.085,6,false);
const caneColors=[];const candyRed=tint(0xe83145),candyWhite=tint(0xfff5e3);
for(let i=0;i<caneGeo.attributes.position.count;i++){const c=Math.floor(i/7/3)%2?candyRed:candyWhite;caneColors.push(c.r,c.g,c.b);}
caneGeo.setAttribute('color',new THREE.Float32BufferAttribute(caneColors,3));
const caneMat=new THREE.MeshLambertMaterial({vertexColors:true});
const halloweenCoin=new THREE.MeshLambertMaterial({color:0xffb03a,emissive:0x351904});
const coinPool=[];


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
  modelStatus = status;
  playButton.disabled = false;
  loadLabel.textContent = status === 'ready' ? '' : 'Character unavailable — using the default runner.';
}
function inPlaceJump(clip) {
  // L's source clip contains two leaps and forward travel. Use the main leap only.
  const jump = THREE.AnimationUtils.subclip(clip, 'RunnerJump', 33, 82, 30);
  for (const track of jump.tracks) {
    if (!/Hips.position$/.test(track.name)) continue;
    for (let i = 0; i < track.values.length; i += 3) {
      track.values[i] = 0;
      track.values[i + 1] = Math.min(0.58, track.values[i + 1]);
      track.values[i + 2] = 0;
    }
  }
  return jump;
}
// A real rigged slide: lower pelvis, extend one leg forward, bend the other,
// lean back and brace the arms. All bone lengths and character scale are retained.
function createSlideClip(model) {
  const bones=[];model.traverse(o=>{if(o.isBone)bones.push(o);});
  const joint=(suffix)=>bones.find(b=>b.name.replace(/[^a-zA-Z0-9]/g,'').endsWith(suffix));
  const hips=joint('Hips');
  if(!hips || !joint('LeftUpLeg') || !joint('RightUpLeg'))return null;
  const original=bones.map(b=>({b,p:b.position.clone(),q:b.quaternion.clone()}));
  model.updateWorldMatrix(true,true);
  const qModel=model.getWorldQuaternion(new THREE.Quaternion());
  function aim(name,childName,x,y,z){
    const b=joint(name), child=joint(childName); if(!b||!child)return;
    b.updateWorldMatrix(true,true);
    const from=child.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    const to=new THREE.Vector3(x,y,z).normalize().applyQuaternion(qModel);
    const delta=new THREE.Quaternion().setFromUnitVectors(from,to);
    const world=delta.multiply(b.getWorldQuaternion(new THREE.Quaternion()));
    const parent=b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    b.quaternion.copy(parent.multiply(world)); b.updateWorldMatrix(true,true);
  }
  // Hips have a normal bind rotation; only translation is lowered. Upper-body
  // leans backward, with gaze kept upright and arms free of the ground.
  hips.position.y-=.36;
  aim('Spine','Spine1',0,.38,-.93);
  aim('Spine1','Spine2',0,.48,-.88);
  aim('Spine2','Neck',0,.62,-.78);
  aim('Neck','Head',0,.82,-.57);
  aim('Head','HeadTopEnd',0,.87,-.49);
  aim('LeftUpLeg','LeftLeg',.10,-.12,1);
  aim('LeftLeg','LeftFoot',.04,-.18,1);
  aim('LeftFoot','LeftToeBase',0,.02,1);
  aim('RightUpLeg','RightLeg',-.10,.65,.76);
  aim('RightLeg','RightFoot',-.05,-.78,.62);
  aim('RightFoot','RightToeBase',0,.03,1);
  aim('LeftArm','LeftForeArm',.22,-.55,.83);
  aim('LeftForeArm','LeftHand',.03,.35,.94);
  aim('RightArm','RightForeArm',-.32,-.45,.84);
  aim('RightForeArm','RightHand',-.05,.30,.95);
  model.updateWorldMatrix(true,true);
  let bounds=new THREE.Box3().setFromObject(model,true);
  const scaleY=hips.parent.getWorldScale(new THREE.Vector3()).y || 1;
  hips.position.y+=(.035-bounds.min.y)/scaleY;
  model.updateWorldMatrix(true,true);
  bounds=new THREE.Box3().setFromObject(model,true);
  const tracks=[];
  for(const b of bones){
    const p=b.position.toArray(),q=b.quaternion.toArray();
    tracks.push(new THREE.VectorKeyframeTrack(b.name+'.position',[0,CONFIG.rollDuration],[...p,...p]));
    tracks.push(new THREE.QuaternionKeyframeTrack(b.name+'.quaternion',[0,CONFIG.rollDuration],[...q,...q]));
  }
  const height=bounds.max.y-bounds.min.y;
  for(const {b,p,q} of original){b.position.copy(p);b.quaternion.copy(q);}
  model.updateWorldMatrix(true,true);
  return {clip:new THREE.AnimationClip('RunnerSlide',CONFIG.rollDuration,tracks),height};
}
if (CONFIG.playerModel) {
  new GLTFLoader().load(
    CONFIG.playerModel,
    (gltf) => {
      try {
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const inner = new THREE.Group();
      inner.add(model);
      let bb = new THREE.Box3().setFromObject(model);
      const size = bb.getSize(new THREE.Vector3());
      model.scale.setScalar(CONFIG.playerModelHeight / (size.y || 1));
      bb = new THREE.Box3().setFromObject(model);
      const c = bb.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -bb.min.y, -c.z);
      const pivot = new THREE.Group();
      pivot.add(inner);
      inner.rotation.y = CONFIG.playerModelRotationY;
      runner.root.add(pivot);
      runner.body.visible = false;

      const mixer = new THREE.AnimationMixer(model);
      const clips = gltf.animations || [];
      const find = (...names) => clips.find((cl) => names.some((n) => cl.name.toLowerCase().includes(n)));
      const actions = {};
      const runClip = find('run', 'sprint', 'jog', 'walk') || clips[0];
      const jumpClip = find('jump');
      const idleClip = find('idle');
      const rollClip = find('roll', 'slide', 'crouch');
      if (runClip) actions.run = mixer.clipAction(runClip);
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (jumpClip) {
        actions.jump = mixer.clipAction(inPlaceJump(jumpClip));
        actions.jump.setLoop(THREE.LoopOnce, 1);
        actions.jump.clampWhenFinished = true;
        actions.jump.setEffectiveTimeScale(actions.jump.getClip().duration / (2 * CONFIG.jumpVelocity / CONFIG.gravity));
      }
      const slide = rollClip ? {clip:rollClip,height:ROLL_H} : createSlideClip(model);
      if (slide) {
        actions.roll = mixer.clipAction(slide.clip);
        actions.roll.setLoop(THREE.LoopOnce,1);
        actions.roll.clampWhenFinished=true;
      }
      const initial = actions.idle || actions.run;
      initial?.play();
      glb = { pivot, mixer, actions, current: initial || null, slideHeight: slide?.height };
      finishModelLoad('ready');
      console.info('[runner] Loaded model with clips:', clips.map((cl) => cl.name));
      } catch (error) {
        console.error('Runner model setup failed:', error);
        runner.body.visible = true;
        finishModelLoad('fallback');
      }
    },
    (event) => { if (modelStatus === 'loading' && event.lengthComputable && event.total) loadLabel.textContent = 'Loading L… ' + Math.round(event.loaded / event.total * 100) + '%'; },
    (error) => { console.error('Runner model load failed:', error); finishModelLoad('fallback'); }
  );
}

function playGlbAction(name) {
  if (!glb) return;
  const next = glb.actions[name] || glb.actions.run;
  if (!next || next === glb.current) return;
  const fade=name==='roll'?.055:.10;
  next.reset().fadeIn(fade).play();
  if (glb.current) glb.current.fadeOut(fade);
  glb.current = next;
}

// =====================================================================
// Audio (tiny synth blips, no files needed)
// =====================================================================
let actx = null;
function ensureAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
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
};

function loadBest() {
  try {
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
const obstacles = [];
const coins = [];
ui.best.textContent = `BEST ${G.best}`;

function resetGame() {
  for (const o of obstacles) scene.remove(o.mesh);
  obstacles.length = 0;
  for (const c of coins) { scene.remove(c.mesh); coinPool.push(c.mesh); }
  coins.length = 0;
  Object.assign(G, {
    px: 0, py: 0, pz: 0, vy: 0, lane: 1, prevLane: 1,
    speed: CONFIG.startSpeed, grounded: true, rollTimer: 0, stumbleTimer: 0,
    crashTimer: 0, shake: 0, phase: 0, coins: 0, score: 0, nextRowZ: -45,
    laneEnd: [Infinity, Infinity, Infinity],
  });
  tiles.forEach((t, i) => {
    t.position.z = TILE_LEN - i * TILE_LEN;
    randomizeBuildings(t);
    seasonTile(t);
  });
  setSeason(0,true);
  runner.root.rotation.set(0, 0, 0);
  runner.root.position.set(0, 0, 0);
  runner.body.scale.set(1, 1, 1);
  if (glb) glb.pivot.scale.set(1, 1, 1);
  playGlbAction('run');
  spawnAhead();
}

function startGame() {
  if (modelStatus === 'loading') return;
  ensureAudio();
  resetGame();
  G.state = 'playing';
  ui.menu.classList.add('hidden');
  ui.over.classList.add('hidden');
  beep(520, 0.1, 'square', 0.04, 1.5);
}

function gameOver() {
  G.state = 'over';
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
  if (G.state !== 'playing') return;
  G.state = 'crashed';
  G.crashTimer = 0.9;
  G.shake = 0.6;
  flash(0.55);
  beep(160, 0.45, 'sawtooth', 0.07, 0.35);
}

function stumble() {
  if (G.stumbleTimer > 0) {
    crash();
    return;
  }
  G.stumbleTimer = 3.5;
  G.shake = 0.35;
  flash(0.3);
  beep(220, 0.2, 'triangle', 0.06, 0.6);
}

// =====================================================================
// Spawning
// =====================================================================
function addCoin(x, y, z) {
  const christmas=-z>=SEASON.end || (-z>=SEASON.start && Math.floor(-z/16)%2===0);
  const mesh=coinPool.pop() || new THREE.Mesh(coinGeo,halloweenCoin);
  mesh.geometry=christmas?caneGeo:coinGeo;
  mesh.material=christmas?caneMat:halloweenCoin;
  mesh.visible=true;mesh.rotation.set(0,0,0);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  coins.push({ mesh, taken: false, lane: Math.round(x / LANE_W) + 1 });
}

function movingTrainAllowed(lane, z) {
  // A train driving toward the player must not sweep through anything already placed
  // in its lane, and nothing hard may be ahead in any lane (keeps every row escapable).
  return !obstacles.some((o) => (o.lane === lane && o.zMax > z - 1) || (o.hard && o.zMin > z));
}

function spawnObstacle(type, lane, z) {
  const x = laneX(lane);
  let o;
  if (type === 'low') {
    o = { type, lane, x, w: 2.0, y0: 0, y1: 1.0, zMin: z - 0.15, zMax: z + 0.15, hard: false, mesh: makeLowBarrier() };
    o.mesh.position.set(x, 0, z);
  } else if (type === 'high') {
    o = { type, lane, x, w: 2.0, y0: 1.35, y1: 2.75, zMin: z - 0.1, zMax: z + 0.1, hard: false, mesh: makeHighBarrier() };
    o.mesh.position.set(x, 0, z);
  } else {
    const L = Math.round(rand(14, 26));
    const ramp = type === 'ramp';
    const moving = type === 'moving';
    const front = ramp ? z - RAMP_LEN : z;
    o = {
      type, lane, x, w: TRAIN_W, y0: 0, y1: TRAIN_H - TOP_SNAP,
      zMin: front - L, zMax: front, walkTop: TRAIN_H, ramp, train: true,
      vz: moving ? CONFIG.movingTrainSpeed : 0, hard: !ramp,
      mesh: makeTrain(L, ramp, moving),
    };
    o.mesh.position.set(x, 0, front);
    if (moving) {
      // clear coins this train would drive through
      for (const c of coins) {
        if (c.lane === lane && c.mesh.position.z > z - 1) {
          c.taken = true;
          c.mesh.visible = false;
        }
      }
    }
  }
  o.prevZMax = o.zMax;
  scene.add(o.mesh);
  obstacles.push(o);
  G.laneEnd[lane] = Math.min(G.laneEnd[lane], o.zMin);
  return o;
}

function spawnRow(z) {
  const dist = -z;
  const diff = Math.min(1, dist / 1800);
  const free = [0, 1, 2].map((l) => z <= G.laneEnd[l] - 5);
  const lanes = shuffle([0, 1, 2].filter((l) => free[l]));
  if (!lanes.length) return;

  let hardCount = free.filter((f) => !f).length; // lanes still occupied by long trains
  const middleBusy = !free[1];
  const r = Math.random();
  const wanted = r < 0.38 - 0.12 * diff ? 1 : r < 0.85 ? 2 : 3;

  const placed = [];
  for (const lane of lanes.slice(0, wanted)) {
    const canHard = !middleBusy && hardCount < 2;
    const type = weighted({
      low: 0.26,
      high: 0.24,
      ramp: 0.2,
      train: canHard ? 0.2 + 0.1 * diff : 0,
      moving: canHard && dist > 250 && movingTrainAllowed(lane, z) ? 0.05 + 0.12 * diff : 0,
    });
    if (type === 'train' || type === 'moving') hardCount++;
    placed.push(spawnObstacle(type, lane, z));
  }
  placeCoins(z, placed, free);
}

function placeCoins(z, placed, free) {
  if (Math.random() < 0.2) return;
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

function spawnAhead() {
  while (G.nextRowZ > G.pz - SPAWN_AHEAD) {
    spawnRow(G.nextRowZ);
    G.nextRowZ -= rand(17, 25) + G.speed * 0.35;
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
  beep(380, 0.05, 'triangle', 0.03);
}
function jump() {
  if (G.state !== 'playing' || !G.grounded) return;
  G.vy = CONFIG.jumpVelocity;
  G.grounded = false;
  G.rollTimer = 0;
  beep(440, 0.12, 'square', 0.035, 1.8);
}
function roll() {
  if (G.state !== 'playing') return;
  if (!G.grounded) G.vy = -28; // fast drop, roll on landing
  G.rollTimer = CONFIG.rollDuration;
  beep(300, 0.12, 'triangle', 0.04, 0.5);
}

window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) e.preventDefault();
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

ui.menu.addEventListener('click', startGame);
ui.over.addEventListener('click', () => {
  if (performance.now() - G.overAt > 400) startGame();
});

// =====================================================================
// Update
// =====================================================================
const tmpLook = new THREE.Vector3();

function updatePlaying(dt) {
  G.speed = Math.min(CONFIG.maxSpeed, G.speed + CONFIG.acceleration * dt);
  const prevPz = G.pz;
  G.pz -= G.speed * dt;
  G.px += (laneX(G.lane) - G.px) * damp(16, dt);
  G.rollTimer = Math.max(0, G.rollTimer - dt);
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
  }

  // vertical physics
  const g = groundAt(G.px, G.pz, G.py);
  if (G.vy > 0 || G.py > g + 0.02) {
    G.vy -= CONFIG.gravity * dt;
    G.py += G.vy * dt;
    if (G.py <= g) {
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
  for (const o of obstacles) {
    if (!overlaps(o, G.px, G.py, G.pz, h)) continue;
    const wasInFront = prevPz - PLAYER_HALF_D >= o.prevZMax - 0.25;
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
    const p = c.mesh.position;
    if (Math.abs(p.x - G.px) < 0.85 && Math.abs(p.z - G.pz) < 0.9 && Math.abs(p.y - (G.py + h / 2)) < 1.15) {
      c.taken = true;
      c.mesh.visible = false;
      G.coins++;
      beep(1320, 0.07, 'square', 0.025, 1.3);
    }
  }

  G.score = Math.floor(-G.pz);
  spawnAhead();
  recycle();
}

function recycle() {
  const camZ = G.pz + 8;
  for (const t of tiles) {
    if (t.position.z - TILE_LEN / 2 > camZ) {
      t.position.z -= NUM_TILES * TILE_LEN;
      randomizeBuildings(t);
      seasonTile(t);
    }
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    if (obstacles[i].zMin > G.pz + DESPAWN_BEHIND) {
      scene.remove(obstacles[i].mesh);
      obstacles.splice(i, 1);
    }
  }
  for (let i = coins.length - 1; i >= 0; i--) {
    if (coins[i].mesh.position.z > G.pz + DESPAWN_BEHIND) {
      scene.remove(coins[i].mesh);
      coinPool.push(coins[i].mesh);
      coins.splice(i, 1);
    }
  }
}

function animateRunner(dt, t) {
  const r = runner;
  r.root.position.set(G.px, G.py, G.pz);
  contactShadow.position.set(G.px,groundAt(G.px,G.pz,G.py)+.025,G.pz);
  contactShadow.material.opacity=G.grounded?.24:.12;
  const rolling = G.rollTimer > 0;
  const k = damp(18, dt);

  if (G.state === 'crashed' || G.state === 'over') {
    r.root.rotation.x += (1.25 - r.root.rotation.x) * damp(6, dt);
    if (glb) glb.mixer.update(0);
    return;
  }

  r.root.rotation.z = clamp((G.px - laneX(G.lane)) * 0.12, -0.35, 0.35);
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
    const want = G.state === 'menu' ? 'idle' : rolling ? 'roll' : !G.grounded ? 'jump' : 'run';
    playGlbAction(want);
    if (glb.actions.run) glb.actions.run.timeScale = G.state === 'menu' ? 0.4 : G.speed / CONFIG.startSpeed;
    glb.pivot.scale.set(1,1,1);
    glb.mixer.update(dt);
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
  camera.lookAt(tmpLook);
  const portraitBoost = camera.aspect < 1 ? (1 - camera.aspect) * 30 : 0; // wider view on phones
  const fov = 62 + portraitBoost + (G.speed - CONFIG.startSpeed) * 0.35;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  sun.position.set(G.px + 8, 22, G.pz + 6);
  sun.target.position.set(G.px, 0, G.pz - 12);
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
  const dt = Math.min(raw, 0.1);
  if(raw>0 && raw<.25)renderAvg=renderAvg*.94+raw*1000*.06;
  qualityClock+=dt;
  if (qualityClock>=1.1) {
    qualityClock=0;
    if(renderAvg>24 && renderRatio>.65){
      renderRatio=Math.max(.65,renderRatio-.15);renderer.setPixelRatio(renderRatio);
    } else if(renderAvg<17.5 && renderRatio<maxPixelRatio && ++slowFrames>=6){
      slowFrames=0;renderRatio=Math.min(maxPixelRatio,renderRatio+.05);renderer.setPixelRatio(renderRatio);
    } else if(renderAvg>=17.5)slowFrames=0;
  }
  const t = timer.getElapsed();

  if (G.state === 'playing') { const steps=Math.max(1,Math.ceil(dt/(1/60))); for(let i=0;i<steps && G.state==='playing';i++)updatePlaying(dt/steps); }
  else if (G.state === 'crashed') {
    G.crashTimer -= dt;
    if (G.crashTimer <= 0) gameOver();
  }

  for (const c of coins) if (!c.taken) c.mesh.rotation.y += dt * 3;
  animateRunner(dt, t);
  updateCamera(dt, t);
  setSeason(-G.pz);
  updateSnow(dt);
  updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resetGame();
if (!CONFIG.playerModel) finishModelLoad('fallback');
requestAnimationFrame(frame);

// Small debug handle (handy for testing in the console)
window.__game = { G, obstacles, coins, start: startGame, move, jump, roll, CONFIG,
  get model() { return {status: modelStatus, clip: glb?.current?.getClip().name, actions: Object.keys(glb?.actions || {}), scale: glb?.pivot.scale.y, time: glb?.current?.time, slideHeight:glb?.slideHeight}; },
  get season(){return {name:seasonName,mix:seasonMix}}, get performance(){return {ratio:renderRatio,frameMs:renderAvg,drawCalls:renderer.info.render.calls}},
  // Deterministic integration test hooks; no external service or network access.
  testSeason(distance){setSeason(distance,true);}, testHighGate(){spawnObstacle('high',G.lane,G.pz-5);}

};
