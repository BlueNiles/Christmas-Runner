// A "hands up!" cheer for any of the family's humanoid models (Mixamo-style bones), built from
// their own idle: the body keeps its idle sway while both arms go up, pump, go up again and
// come back down. Used for everyone who has no cheer of their own from Meshy.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();

export function makeArmsUpClip(model, idleClip, duration = 2.2) {
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:|]/, '').replace(/^mixamorig/, '')] = o; }); // (the loader drops the ':' of 'mixamorig:')
  if (!bones.LeftArm || !bones.RightArm || !bones.LeftForeArm || !bones.RightForeArm || !idleClip) return null;
  model.updateMatrixWorld(true);
  const inv = Q(); model.getWorldQuaternion(inv).invert();
  const invM = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const wq = (b) => { const q = Q(); b.getWorldQuaternion(q); return inv.clone().multiply(q); };
  const wp = (b) => b.getWorldPosition(V()).applyMatrix4(invM);

  const base = idleClip.clone();
  base.duration = Math.min(duration, idleClip.duration); base.trim();
  const T = [0, 0.32, 0.62, 0.95, 1.3, base.duration];
  const tracks = base.tracks.filter((tr) => !/(Left|Right)(Fore)?Arm\.quaternion$/.test(tr.name));

  for (const sideName of ['Left', 'Right']) {
    const arm = bones[sideName + 'Arm'], fore = bones[sideName + 'ForeArm'], hand = bones[sideName + 'Hand'] || fore.children.find((c) => c.isBone);
    if (!hand) continue;
    const armRestW = wq(arm), foreRestW = wq(fore), parentRestW = arm.parent?.isBone ? wq(arm.parent) : Q();
    const dArm = wp(fore).sub(wp(arm)).normalize(), dFore = wp(hand).sub(wp(fore)).normalize();
    const side = Math.sign(dArm.x) || (sideName === 'Left' ? 1 : -1);
    const pose = (armDir, foreDir) => {
      const qa = Q().setFromUnitVectors(dArm, armDir.normalize());
      const armW = qa.clone().multiply(armRestW);
      const foreNowDir = dFore.clone().applyQuaternion(qa);
      const qf = Q().setFromUnitVectors(foreNowDir, foreDir.normalize());
      const foreW = qf.multiply(qa).multiply(foreRestW);
      return { arm: parentRestW.clone().invert().multiply(armW), fore: armW.clone().invert().multiply(foreW) };
    };
    const up = pose(V().set(side * 0.38, 1, 0.08), V().set(side * 0.12, 1, 0.2));
    const pump = pose(V().set(side * 0.62, 0.72, 0.18), V().set(side * 0.2, 1, 0.35));
    // start and end on the idle's own arms, so it blends in and out without a jump
    const sample = (name) => {
      const tr = idleClip.tracks.find((t) => t.name === `${name}.quaternion`);
      if (!tr) return () => Q();
      const it = tr.createInterpolant();
      return (t) => Q().fromArray(it.evaluate(t));
    };
    const armIdle = sample(arm.name), foreIdle = sample(fore.name);
    const keysA = [armIdle(T[0]), up.arm, pump.arm, up.arm, pump.arm, armIdle(T[5])];
    const keysF = [foreIdle(T[0]), up.fore, pump.fore, up.fore, pump.fore, foreIdle(T[5])];
    tracks.push(new THREE.QuaternionKeyframeTrack(`${arm.name}.quaternion`, T, keysA.flatMap((q) => q.toArray())));
    tracks.push(new THREE.QuaternionKeyframeTrack(`${fore.name}.quaternion`, T, keysF.flatMap((q) => q.toArray())));
  }
  return new THREE.AnimationClip('ArmsUpCheer', base.duration, tracks);
}
