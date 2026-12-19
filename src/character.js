import * as THREE from 'three';

// Procedural poses for L, built from his own skeleton. Bone lengths, mesh,
// textures and proportions are never changed; only joint rotations (and the
// hips' height) are set. Directions are in L's model space: +Z forward,
// +Y up, +X his left side.

const norm = (s) => s.replace(/[^a-zA-Z0-9]/g, '');

// World-space bounds of the posed (skinned) character. three.js caches
// SkinnedMesh bounds, so recompute them from the current bone transforms.
const _b = new THREE.Box3();
export function skinnedBounds(model, target = new THREE.Box3()) {
  target.makeEmpty();
  model.updateWorldMatrix(true, true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); _b.copy(o.boundingBox); }
    else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _b.copy(o.geometry.boundingBox); }
    target.union(_b.applyMatrix4(o.matrixWorld));
  });
  return target;
}

export function findBones(model) {
  const bones = [];
  model.traverse((o) => { if (o.isBone) bones.push(o); });
  const byName = (suffix) => bones.find((b) => norm(b.name).endsWith(suffix));
  return { bones, byName };
}

// Each entry: [bone, child, direction from bone to child]
export const SLIDE_POSE = {
  hipsDrop: 0.66, // fraction of standing hip height removed
  aims: [
    ['Spine', 'Spine1', [0, 0.66, -0.75]],
    ['Spine1', 'Spine2', [0, 0.74, -0.67]],
    ['Spine2', 'Neck', [0, 0.84, -0.54]],
    ['Neck', 'Head', [0, 0.97, -0.22]],
    ['Head', 'HeadTopEnd', [0, 0.94, 0.33]],
    // lead leg (right) stretched out ahead, toes up
    ['RightUpLeg', 'RightLeg', [-0.05, -0.14, 1]],
    ['RightLeg', 'RightFoot', [-0.02, -0.06, 1]],
    ['RightFoot', 'RightToeBase', [0, 0.75, 0.66]],
    // trailing leg (left) folded under, knee out to the side
    ['LeftUpLeg', 'LeftLeg', [0.62, -0.30, 0.72]],
    ['LeftLeg', 'LeftFoot', [-0.32, -0.14, -0.94]],
    ['LeftFoot', 'LeftToeBase', [-0.35, -0.10, -0.93]],
    // right arm forward for balance, left hand trailing to the ground
    ['RightArm', 'RightForeArm', [-0.45, -0.10, 0.89]],
    ['RightForeArm', 'RightHand', [-0.15, 0.25, 0.96]],
    ['LeftArm', 'LeftForeArm', [0.50, -0.55, -0.67]],
    ['LeftForeArm', 'LeftHand', [0.22, -0.72, -0.66]],
  ],
};

// A short crouch used when landing from a jump.
export const LAND_POSE = {
  hipsDrop: 0.17,
  aims: [
    ['Spine', 'Spine1', [0, 0.95, 0.30]],
    ['Spine1', 'Spine2', [0, 0.96, 0.27]],
    ['Spine2', 'Neck', [0, 0.97, 0.22]],
    ['Neck', 'Head', [0, 0.99, 0.10]],
    ['RightUpLeg', 'RightLeg', [-0.03, -0.70, 0.71]],
    ['RightLeg', 'RightFoot', [0, -0.85, -0.52]],
    ['LeftUpLeg', 'LeftLeg', [0.03, -0.78, 0.62]],
    ['LeftLeg', 'LeftFoot', [0, -0.88, -0.47]],
    ['RightFoot', 'RightToeBase', [0, -0.25, 0.97]],
    ['LeftFoot', 'LeftToeBase', [0, -0.25, 0.97]],
    ['RightArm', 'RightForeArm', [-0.55, -0.75, 0.35]],
    ['LeftArm', 'LeftForeArm', [0.55, -0.75, 0.35]],
    ['RightForeArm', 'RightHand', [-0.20, -0.30, 0.93]],
    ['LeftForeArm', 'LeftHand', [0.20, -0.30, 0.93]],
  ],
};

// Move a bone by dy metres along world up, whatever its parent's orientation.
function shiftWorldY(bone, dy) {
  bone.updateWorldMatrix(true, false);
  const w = bone.getWorldPosition(new THREE.Vector3());
  const a = bone.parent.worldToLocal(w.clone());
  const b = bone.parent.worldToLocal(w.add(new THREE.Vector3(0, dy, 0)));
  bone.position.add(b.sub(a));
  bone.updateWorldMatrix(false, true);
}

// Offset (in the hips' parent space) equivalent to dy metres of world up.
export function worldYOffset(model, dy) {
  const hips = findBones(model).byName('Hips');
  model.updateWorldMatrix(true, true);
  const w = hips.getWorldPosition(new THREE.Vector3());
  const a = hips.parent.worldToLocal(w.clone());
  return hips.parent.worldToLocal(w.add(new THREE.Vector3(0, dy, 0))).sub(a).toArray();
}

// Pose the skeleton in place, read off local transforms, then restore it.
// `base` (optional): AnimationClip + time to start from (so un-aimed bones
// such as fingers and shoulders keep a natural running posture).
export function samplePose(model, spec, base) {
  const { bones, byName } = findBones(model);
  const hips = byName('Hips');
  if (!hips || !byName('LeftUpLeg') || !byName('RightUpLeg')) return null;
  const saved = bones.map((b) => [b, b.position.clone(), b.quaternion.clone()]);
  if (base) {
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(base.clip).play();
    mixer.setTime(base.time);
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  }
  model.updateWorldMatrix(true, true);
  const qModel = model.getWorldQuaternion(new THREE.Quaternion());
  const groundY = skinnedBounds(model).min.y;
  const hipsWorldY = hips.getWorldPosition(new THREE.Vector3()).y - groundY;
  shiftWorldY(hips, -spec.hipsDrop * hipsWorldY);

  const a = new THREE.Vector3(), b = new THREE.Vector3(), to = new THREE.Vector3();
  const q = new THREE.Quaternion(), qp = new THREE.Quaternion(), qw = new THREE.Quaternion();
  for (const [name, childName, dir] of spec.aims) {
    const bone = byName(name), child = byName(childName);
    if (!bone || !child) continue;
    bone.updateWorldMatrix(true, true);
    const from = child.getWorldPosition(a).sub(bone.getWorldPosition(b)).normalize();
    to.fromArray(dir).normalize().applyQuaternion(qModel);
    q.setFromUnitVectors(from, to);
    qw.copy(q).multiply(bone.getWorldQuaternion(qp));
    bone.parent.getWorldQuaternion(qp).invert();
    bone.quaternion.copy(qp.multiply(qw));
    bone.updateWorldMatrix(true, true);
  }
  // Keep the lowest point resting on the ground.
  model.updateWorldMatrix(true, true);
  const box = skinnedBounds(model);
  shiftWorldY(hips, groundY + 0.02 - box.min.y);
  skinnedBounds(model, box);

  const pose = new Map(bones.map((bn) => [bn.name, { p: bn.position.toArray(), q: bn.quaternion.toArray() }]));
  const height = box.max.y - box.min.y;
  for (const [bn, p, qq] of saved) { bn.position.copy(p); bn.quaternion.copy(qq); }
  model.updateWorldMatrix(true, true);
  return { pose, height };
}

// Build a clip from timed poses. Quaternions are kept on the same hemisphere so
// interpolation never takes the long way round.
export function clipFromPoses(name, keys) {
  const names = [...keys[0].pose.pose.keys()];
  const times = keys.map((k) => k.t);
  const tracks = [];
  for (const bn of names) {
    const pv = [], qv = [];
    let prev = null;
    for (const k of keys) {
      const { p, q } = k.pose.pose.get(bn);
      const qq = q.slice();
      if (prev && prev[0] * qq[0] + prev[1] * qq[1] + prev[2] * qq[2] + prev[3] * qq[3] < 0) for (let i = 0; i < 4; i++) qq[i] = -qq[i];
      prev = qq;
      const off = bn.endsWith('Hips') && k.offset ? k.offset : [0, 0, 0];
      pv.push(p[0] + off[0], p[1] + off[1], p[2] + off[2]);
      qv.push(...qq);
    }
    tracks.push(new THREE.VectorKeyframeTrack(bn + '.position', times, pv));
    tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', times, qv));
  }
  return new THREE.AnimationClip(name, times[times.length - 1], tracks);
}

// Interpolate two pose specs (aim directions and hip drop).
function blendSpecs(a, b, k) {
  const dirs = new Map(a.aims.map(([n, c, d]) => [n + '>' + c, d]));
  const aims = b.aims.map(([n, c, d]) => {
    const da = dirs.get(n + '>' + c);
    if (!da) return [n, c, d];
    const v = new THREE.Vector3().fromArray(da).normalize().lerp(new THREE.Vector3().fromArray(d).normalize(), k);
    return [n, c, v.toArray()];
  });
  return { hipsDrop: a.hipsDrop + (b.hipsDrop - a.hipsDrop) * k, aims };
}

// Slide: crouches (feet under the body, which blends cleanly with running),
// drops into the slide, skids with a light wobble, then rises back to a crouch.
export function createSlideClip(model, duration, base) {
  const slide = samplePose(model, SLIDE_POSE, base);
  if (!slide) return null;
  const crouchSpec = { ...LAND_POSE, hipsDrop: 0.26 };
  const crouch = samplePose(model, crouchSpec, base);
  // grounded halfway pose so the feet never dip through the floor mid-transition
  const q1 = samplePose(model, blendSpecs(crouchSpec, SLIDE_POSE, 0.3), base);
  const mid = samplePose(model, blendSpecs(crouchSpec, SLIDE_POSE, 0.55), base);
  const q3 = samplePose(model, blendSpecs(crouchSpec, SLIDE_POSE, 0.8), base);
  const up = worldYOffset(model, 0.012), down = up.map((v) => -v);
  const d = duration, a = 0.13, r = 0.17;
  const clip = clipFromPoses('RunnerSlide', [
    { t: 0, pose: crouch },
    { t: a * 0.3, pose: q1 },
    { t: a * 0.55, pose: mid },
    { t: a * 0.8, pose: q3 },
    { t: a, pose: slide, offset: down },
    { t: d * 0.45, pose: slide, offset: up },
    { t: d - r, pose: slide },
    { t: d - r * 0.8, pose: q3 },
    { t: d - r * 0.55, pose: mid },
    { t: d - r * 0.3, pose: q1 },
    { t: d, pose: crouch },
  ]);
  return { clip, height: slide.height };
}

export function createLandClip(model, base) {
  const land = samplePose(model, LAND_POSE, base);
  if (!land) return null;
  return { clip: clipFromPoses('RunnerLand', [{ t: 0, pose: land }, { t: 0.18, pose: land }]), height: land.height };
}
