// Build assets/perro.glb: Perro the chihuahua. Meshy can't auto-rig four-legged animals,
// so this script gives the static Meshy model its own skeleton and animations:
//   bones  Root > Hips > { Spine > { Neck > Head, FrontLeftLeg > FrontLeftFoot, FrontRightLeg > ... },
//                          BackLeftLeg > BackLeftFoot, BackRightLeg > ..., Tail }
//   clips  Running (trot in diagonal pairs, lower legs folding), Idle (tail wag), Jump (leap, laid out like the Mixamo jump the
//          game expects: the leap sits in frames 33-82 at 30 fps) and Slide (belly slide).
// Skin weights come from where each vertex sits on the body (legs, head, tail, trunk).
// Usage (from a dir with @gltf-transform, meshoptimizer, sharp):
//   node build_perro.mjs perro_meshy.glb assets/perro.glb '{"axis":"x","head":1}'
//     axis/head: which model axis the dog's length runs along, and which end the head is at.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, textureCompress, weld, simplify, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [,, src, out, opts = '{}'] = process.argv;
const O = { axis: 'z', head: 1, tris: 14000, tex: 1024, slideDrop: 0.5, knee: 0.5, ...JSON.parse(opts) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
const scene = root.listScenes()[0];

// ---------------------------------------------------------------- 1. one clean mesh
await MeshoptSimplifier.ready;
await doc.transform(flatten(), join(), weld(), prune());
// keepMaps: keep the normal (fur detail) and metal/rough maps instead of a flat look
if (!O.keepMaps) for (const m of root.listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);
else for (const m of root.listMaterials()) m.setOcclusionTexture(null);
let meshNode = root.listNodes().find((n) => n.getMesh());
const prim = meshNode.getMesh().listPrimitives()[0];
for (const s of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(s)) prim.setAttribute(s, null);
let tris = prim.getIndices().getCount() / 3;
if (tris > O.tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: O.tris / tris, error: 0.004 }), prune());

// bake the node transform, then turn the dog to face +Z, feet on y = 0, centred
const M = meshNode.getWorldMatrix();
const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
const n = pos.getCount();
const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
const tmp = [0, 0, 0];
const xf = (v, w) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + w * M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + w * M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + w * M[14]];
// facing: rotate so (axis, head) -> +Z
const face = (v) => {
  const [x, y, z] = v;
  if (O.axis === 'x') return O.head > 0 ? [-z, y, x] : [z, y, -x];
  return O.head > 0 ? [x, y, z] : [-x, y, -z];
};
for (let i = 0; i < n; i++) {
  const p = face(xf(pos.getElement(i, tmp), 1));
  P.set(p, i * 3);
  if (nor) { const q = face(xf(nor.getElement(i, tmp), 0)); const l = Math.hypot(...q) || 1; N.set(q.map((c) => c / l), i * 3); }
}
let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i * 3 + k]); max[k] = Math.max(max[k], P[i * 3 + k]); }
const off = [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] += off[k];
for (let k = 0; k < 3; k++) { max[k] += off[k]; min[k] += off[k]; }
const H = max[1], Lz = max[2] - min[2], Wx = max[0] - min[0];
console.log('dog size (model units): height', H.toFixed(3), 'length', Lz.toFixed(3), 'width', Wx.toFixed(3));
meshNode.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
pos.setArray(P); if (nor) nor.setArray(N);

// ---------------------------------------------------------------- 2. measure the body
const pct = (arr, q) => { const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; };
const V = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
// belly: the lowest points of the trunk between the legs
const midZ = [], midY = [];
for (let i = 0; i < n; i++) { const [x, y, z] = V(i); if (Math.abs(z) < Lz * 0.08 && Math.abs(x) < Wx * 0.3) midY.push(y); }
const belly = midY.length ? pct(midY, 0.03) : H * 0.4;
// legs: everything below the belly, split into four by front/back and left/right
const legs = { FrontLeft: [], FrontRight: [], BackLeft: [], BackRight: [] };
for (let i = 0; i < n; i++) {
  const [x, y, z] = V(i);
  if (y > belly * 0.85) continue;
  legs[(z > 0 ? 'Front' : 'Back') + (x > 0 ? 'Left' : 'Right')].push(i);
}
const legInfo = {};
for (const [k, ids] of Object.entries(legs)) {
  const xs = ids.map((i) => P[i * 3]), zs = ids.map((i) => P[i * 3 + 2]);
  const cx = xs.reduce((a, b) => a + b, 0) / (xs.length || 1), cz = zs.reduce((a, b) => a + b, 0) / (zs.length || 1);
  legInfo[k] = { cx, cz, count: ids.length };
}
console.log('belly', belly.toFixed(3), 'legs', Object.fromEntries(Object.entries(legInfo).map(([k, v]) => [k, [v.cx.toFixed(3), v.cz.toFixed(3), v.count]])));
const frontZ = (legInfo.FrontLeft.cz + legInfo.FrontRight.cz) / 2, backZ = (legInfo.BackLeft.cz + legInfo.BackRight.cz) / 2;
// trunk height at the shoulders and hips (top of the back)
const topAt = (zc) => { const ys = []; for (let i = 0; i < n; i++) { const [x, y, z] = V(i); if (Math.abs(z - zc) < Lz * 0.06 && Math.abs(x) < Wx * 0.2) ys.push(y); } return ys.length ? pct(ys, 0.97) : H * 0.6; };
const shoulderTop = topAt(frontZ), hipTop = topAt(backZ);
const hipY = (belly + hipTop) / 2, shoulderY = (belly + shoulderTop) / 2;
// neck / head: the front end above the shoulders; tail: behind the hips
const neckZ = frontZ + (max[2] - frontZ) * 0.25, neckY = shoulderTop * 0.95;
const headZ = frontZ + (max[2] - frontZ) * 0.5, headY = neckY + (H - neckY) * 0.35;
const tailZ = backZ - (backZ - min[2]) * 0.35, tailY = hipTop * 0.92;
console.log('shoulderTop', shoulderTop.toFixed(3), 'hipTop', hipTop.toFixed(3), 'neck', neckZ.toFixed(3), 'tail', tailZ.toFixed(3));

// ---------------------------------------------------------------- 3. bones
const J = {};
const mk = (name, world, parent) => {
  const node = doc.createNode(name);
  const pw = parent ? J[parent].world : [0, 0, 0];
  node.setTranslation([world[0] - pw[0], world[1] - pw[1], world[2] - pw[2]]);
  J[name] = { node, world };
  if (parent) J[parent].node.addChild(node); else scene.addChild(node);
  return node;
};
mk('Root', [0, 0, 0]);
mk('Hips', [0, hipY, backZ], 'Root');
mk('Spine', [0, shoulderY, frontZ], 'Hips');
mk('Neck', [0, neckY, neckZ], 'Spine');
mk('Head', [0, headY, headZ], 'Neck');
mk('HeadTop_End', [0, H, headZ], 'Head');
for (const side of ['Left', 'Right']) {
  const s = side === 'Left' ? 1 : -1;
  const f = legInfo['Front' + side], b = legInfo['Back' + side];
  mk('Front' + side + 'Leg', [f.cx, belly + (shoulderY - belly) * 0.4, f.cz], 'Spine');
  mk('Front' + side + 'Lower', [f.cx, belly * O.knee, f.cz], 'Front' + side + 'Leg');
  mk('Front' + side + 'Foot', [f.cx, 0.01 * H, f.cz], 'Front' + side + 'Lower');
  mk('Back' + side + 'Leg', [b.cx, belly + (hipY - belly) * 0.4, b.cz], 'Hips');
  mk('Back' + side + 'Lower', [b.cx, belly * O.knee, b.cz], 'Back' + side + 'Leg');
  mk('Back' + side + 'Foot', [b.cx, 0.01 * H, b.cz], 'Back' + side + 'Lower');
  void s;
}
mk('Tail', [0, tailY, tailZ], 'Hips');
const jointNames = ['Root', 'Hips', 'Spine', 'Neck', 'Head', 'HeadTop_End', 'Tail', ...['FrontLeft', 'FrontRight', 'BackLeft', 'BackRight'].flatMap((l) => [l + 'Leg', l + 'Lower', l + 'Foot'])];
const JI = Object.fromEntries(jointNames.map((nm, i) => [nm, i]));

// ---------------------------------------------------------------- 4. skin weights
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const JOINTS = new Uint8Array(n * 4), WEIGHTS = new Float32Array(n * 4);
let counts = {};
for (let i = 0; i < n; i++) {
  const [x, y, z] = V(i);
  const w = {};
  const add = (k, v) => { if (v > 1e-4) w[k] = (w[k] || 0) + v; };
  // trunk: blend hips -> spine along the body
  const tf = smooth(backZ, frontZ, z);
  let trunk = 1;
  // legs: fully on the leg below the belly, blending into the trunk just above it
  const legK = (z > (frontZ + backZ) / 2 ? 'Front' : 'Back') + (x > 0 ? 'Left' : 'Right');
  const legW = 1 - smooth(belly - H * 0.06, belly + H * 0.08, y);
  // head + neck at the front end, above the shoulders
  const headW = smooth(frontZ + (neckZ - frontZ) * 0.6, neckZ + (headZ - neckZ) * 0.5, z) * smooth(belly, neckY * 0.9, y);
  const neckW = Math.min(headW, 1 - smooth(neckZ, headZ, z)) * 0.6;
  // tail behind the rump
  const tailW = (1 - smooth(tailZ, backZ - (backZ - tailZ) * 0.2, z)) * smooth(belly, hipY, y);
  if (legW > 0 && Math.abs(z - legInfo[legK].cz) < Lz * 0.22) {
    const low = 1 - smooth(belly * O.knee - H * 0.025, belly * O.knee + H * 0.025, y); // below the wrist / hock
    add(legK + 'Lower', legW * low); add(legK + 'Leg', legW * (1 - low)); trunk -= legW;
  }
  if (headW > 0) { add('Head', headW - neckW); add('Neck', neckW); trunk -= headW; }
  if (tailW > 0) { add('Tail', tailW); trunk -= tailW; }
  trunk = Math.max(0, trunk);
  add('Hips', trunk * (1 - tf)); add('Spine', trunk * tf);
  const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((a, [, v]) => a + v, 0) || 1;
  top.forEach(([k, v], j) => { JOINTS[i * 4 + j] = JI[k]; WEIGHTS[i * 4 + j] = v / sum; });
  counts[top[0][0]] = (counts[top[0][0]] || 0) + 1;
}
console.log('vertices per main bone', counts);
const buf = root.listBuffers()[0] || doc.createBuffer();
prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(JOINTS).setBuffer(buf));
prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(WEIGHTS).setBuffer(buf));
const ibm = new Float32Array(jointNames.length * 16);
jointNames.forEach((nm, j) => { const [x, y, z] = J[nm].world; ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], j * 16); });
const skin = doc.createSkin('PerroSkin').setSkeleton(J.Root.node).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
for (const nm of jointNames) skin.addJoint(J[nm].node);
meshNode.setSkin(skin);

// ---------------------------------------------------------------- 5. animations
const FPS = 30, deg = Math.PI / 180;
const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// pose(t) -> { bone: quaternion | {t: [x,y,z]} }
function makeClip(name, duration, pose) {
  const anim = doc.createAnimation(name);
  const frames = Math.round(duration * FPS) + 1;
  const times = Float32Array.from({ length: frames }, (_, f) => f / FPS);
  const input = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
  const tracks = {};
  for (let f = 0; f < frames; f++) {
    const p = pose(times[f]);
    for (const [bone, v] of Object.entries(p)) {
      const key = bone + (v.t ? '.t' : '.r');
      (tracks[key] ||= []).push(...(v.t || v));
    }
  }
  for (const [key, vals] of Object.entries(tracks)) {
    const [bone, kind] = key.split('.');
    const out = doc.createAccessor().setType(kind === 't' ? 'VEC3' : 'VEC4').setArray(Float32Array.from(vals)).setBuffer(buf);
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(J[bone].node).setTargetPath(kind === 't' ? 'translation' : 'rotation').setSampler(sampler));
  }
  return anim;
}
// Leg rotation about X: negative swings the paw forward (+Z), positive back.
// Trot: diagonal pairs move together (front-left + back-right, then front-right + back-left).
// Each leg: on the ground it sweeps back; in the air it swings forward with the lower leg
// folded so the paw lifts clear, like a real dog.
const TROT = 0.34;
const legPhase = { FrontLeft: 0, BackRight: 0.04, FrontRight: 0.5, BackLeft: 0.54 };
function legPose(p, front) {
  p = ((p % 1) + 1) % 1;
  const A = (front ? 34 : 30) * deg, stance = 0.55;
  let up, low;
  if (p < stance) { const k = p / stance; up = -A + 2 * A * k; low = (front ? 4 : -6) * deg; }
  else { const k = (p - stance) / (1 - stance); const e = k * k * (3 - 2 * k); up = A - 2 * A * e; low = (front ? 1 : -1) * (front ? 75 : 55) * deg * Math.sin(Math.PI * k); }
  return [up, low];
}
const trot = (t) => {
  const p = t / TROT, out = {};
  for (const [leg, off] of Object.entries(legPhase)) {
    const [up, low] = legPose(p + off, leg.startsWith('Front'));
    out[leg + 'Leg'] = qx(up); out[leg + 'Lower'] = qx(low);
  }
  const w = 2 * Math.PI * p;
  out.Hips = qmul(qz(3 * deg * Math.sin(w)), qx(2 * deg * Math.sin(2 * w)));
  out.Spine = qmul(qz(-3 * deg * Math.sin(w)), qx(-2 * deg * Math.sin(2 * w)));
  out.Neck = qx(3 * deg * Math.sin(2 * w + 0.6));
  out.Head = qx(-2 * deg * Math.sin(2 * w + 0.6));
  out.Tail = qmul(qx(-25 * deg), qy(20 * deg * Math.sin(w * 2)));
  return out;
};
makeClip('Running', TROT, (t) => {
  const p = trot(t);
  // two little hops per stride (each diagonal pair pushes off once)
  const bob = H * 0.022 * (0.5 - 0.5 * Math.cos(4 * Math.PI * t / TROT));
  return { ...p, Root: { t: [0, bob, 0] } };
});
makeClip('Idle', 2.4, (t) => ({
  Tail: qmul(qx(-35 * deg), qy(28 * deg * Math.sin(t * 2 * Math.PI * 2.5))),
  Head: qmul(qz(6 * deg * Math.sin(t * 2 * Math.PI / 2.4)), qx(-3 * deg * Math.sin(t * 2 * Math.PI / 1.2))),
  Spine: qx(1.5 * deg * Math.sin(t * 2 * Math.PI / 1.2)),
  Root: { t: [0, H * 0.004 * Math.sin(t * 2 * Math.PI / 1.2), 0] },
  FrontLeftLeg: qx(0), FrontRightLeg: qx(0), BackLeftLeg: qx(0), BackRightLeg: qx(0), Hips: qx(0), Neck: qx(0),
  FrontLeftLower: qx(0), FrontRightLower: qx(0), BackLeftLower: qx(0), BackRightLower: qx(0),
}));
// Jump: stand (0-1.1 s), crouch, leap stretched out, land (game uses 1.1 s-2.73 s)
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
makeClip('Jump', 3.0, (t) => {
  let crouch = 0, stretch = 0, pitch = 0;
  if (t > 1.1 && t <= 1.35) crouch = ease((t - 1.1) / 0.25);
  else if (t > 1.35 && t <= 1.5) { crouch = 1 - ease((t - 1.35) / 0.15); stretch = ease((t - 1.35) / 0.15); }
  else if (t > 1.5 && t <= 2.35) { stretch = 1; pitch = Math.sin(((t - 1.5) / 0.85) * Math.PI) ; }
  else if (t > 2.35 && t <= 2.6) { stretch = 1 - ease((t - 2.35) / 0.25); crouch = Math.sin(((t - 2.35) / 0.25) * Math.PI) * 0.6; }
  const tilt = (t > 1.5 && t < 2.35) ? lerp(-14, 12, (t - 1.5) / 0.85) * deg : 0;
  return {
    FrontLeftLeg: qx(lerp(18 * crouch, -70, stretch) * deg), FrontRightLeg: qx(lerp(18 * crouch, -64, stretch) * deg),
    BackLeftLeg: qx(lerp(-22 * crouch, 62, stretch) * deg), BackRightLeg: qx(lerp(-22 * crouch, 56, stretch) * deg),
    Hips: qx(tilt), Spine: qx(-tilt * 0.4), Neck: qx(-8 * deg * stretch), Head: qx(4 * deg * pitch),
    Tail: qx((-30 + 40 * stretch) * deg),
    FrontLeftLower: qx(30 * crouch * deg), FrontRightLower: qx(30 * crouch * deg), BackLeftLower: qx(-25 * crouch * deg), BackRightLower: qx(-25 * crouch * deg),
    Root: { t: [0, -H * 0.12 * crouch, 0] },
  };
});
// Slide: drop onto the belly with front legs reaching forward and back legs kicked out
makeClip('Slide', 1.0, (t) => {
  const k = ease(Math.min(1, t / 0.12));
  return {
    FrontLeftLeg: qx(-80 * k * deg), FrontRightLeg: qx(-76 * k * deg),
    BackLeftLeg: qx(82 * k * deg), BackRightLeg: qx(78 * k * deg),
    Hips: qx(0), Spine: qx(0), Neck: qx(-10 * k * deg), Head: qx(6 * k * deg), Tail: qx(10 * k * deg),
    FrontLeftLower: qx(0), FrontRightLower: qx(0), BackLeftLower: qx(0), BackRightLower: qx(0),
    Root: { t: [0, -(belly * O.slideDrop) * k, 0] },
  };
});

// ---------------------------------------------------------------- 6. optimise
await doc.transform(
  prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.tex, O.tex], quality: 88, slots: /^baseColor/ }),
  ...(O.keepMaps ? [textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.mapTex || 1024, O.mapTex || 1024], quality: 92, slots: /^(normal|metallicRoughness)/ })] : []),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }),
);
await io.write(out, doc);
console.log('animations', root.listAnimations().map((a) => a.getName()), 'triangles', prim.getIndices().getCount() / 3);
