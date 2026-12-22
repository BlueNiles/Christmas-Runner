// A sitting pose for Perro, built from his own bones (his file only has run, idle, jump
// and slide): body tipped up, rear down on the ground, back legs folded under, front legs
// straight, head up.
import * as THREE from 'three';

const deg = THREE.MathUtils.degToRad;
const rx = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), deg(a));

// Pose: model-space turns applied to each bone's resting orientation (children inherit
// their parent's turn unless they have their own). The dog faces +Z in his file.
export const SIT = {
  Hips: -30, Spine: -28, Neck: -6, Head: 6,
  FrontLeftLeg: 0, FrontRightLeg: 0, FrontLeftLower: 0, FrontRightLower: 0, FrontLeftFoot: 0, FrontRightFoot: 0,
  BackLeftLeg: -80, BackRightLeg: -80, BackLeftLower: 80, BackRightLower: 80, BackLeftFoot: 0, BackRightFoot: 0,
  Tail: 20,
};
export const SIT_DROP = 0.45; // how far the hips sink, as a share of their resting height

export function makeSitClip(model, pose = globalThis.__sitPose || SIT, drop = globalThis.__sitDrop ?? SIT_DROP) {
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:|]/, '')] = o; });
  const hips = bones.Hips;
  if (!hips) return null;
  // resting orientation of every bone in the model's frame
  model.updateMatrixWorld(true);
  const inv = new THREE.Quaternion(); model.getWorldQuaternion(inv).invert();
  const restWorld = new Map(), newWorld = new Map(), turn = new Map();
  hips.traverse((b) => {
    if (!b.isBone) return;
    const q = new THREE.Quaternion(); b.getWorldQuaternion(q); restWorld.set(b, inv.clone().multiply(q));
  });
  const parentQ = (b) => (b.parent && newWorld.has(b.parent) ? newWorld.get(b.parent) : null);
  const tracks = [];
  hips.traverse((b) => {
    if (!b.isBone) return;
    const name = b.name.replace(/^.*[:|]/, '');
    const d = name in pose ? rx(pose[name]) : (turn.get(b.parent) || new THREE.Quaternion());
    turn.set(b, d);
    const w = d.clone().multiply(restWorld.get(b));
    newWorld.set(b, w);
    let local;
    const pq = parentQ(b);
    if (pq) local = pq.clone().invert().multiply(w);
    else { // the hips: keep their parent's frame (the armature) as it is
      const parentRest = b.parent ? (() => { const q = new THREE.Quaternion(); b.parent.getWorldQuaternion(q); return inv.clone().multiply(q); })() : new THREE.Quaternion();
      local = parentRest.clone().invert().multiply(w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, [0, 1], [...local.toArray(), ...local.toArray()]));
  });
  // sink the hips towards the ground, and back a little so the paws stay put
  const hp = new THREE.Vector3(); hips.getWorldPosition(hp);
  const groundY = new THREE.Box3().setFromObject(model).min.y;
  const target = hp.clone(); target.y = groundY + (hp.y - groundY) * (1 - drop);
  target.z -= (hp.y - groundY) * 0.12;
  const localT = hips.parent ? hips.parent.worldToLocal(target.clone()) : target;
  tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, [0, 1], [...localT.toArray(), ...localT.toArray()]));
  return new THREE.AnimationClip('Sit', 1, tracks);
}
