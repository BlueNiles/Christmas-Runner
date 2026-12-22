// Perro's space suit: a glass bubble helmet with a little antenna, and four tiny moon boots.
// Attached to the dog's own bones, so they move with him; shown only in Space.
import * as THREE from 'three';

const glass = new THREE.MeshPhysicalMaterial({
  color: 0xcfefff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0,
  depthWrite: false, side: THREE.DoubleSide,
});
glass.emissive = new THREE.Color(0x3a6a8a); glass.emissiveIntensity = 0.25;
const rim = new THREE.MeshLambertMaterial({ color: 0xe8ecf2 });
const boot = new THREE.MeshLambertMaterial({ color: 0xf2f4f8 });
const sole = new THREE.MeshLambertMaterial({ color: 0x5a6a8a });
const light = new THREE.MeshBasicMaterial({ color: 0xff4a4a });

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3();

// model: Perro's loaded scene (already scaled). Returns a handle with .visible.
export function addSpaceGear(model) {
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:|]/, '')] = o; });
  const head = bones.Head, top = bones.HeadTop_End;
  if (!head) return null;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), H = box.getSize(_s).y || 1;
  const parts = [];
  const attach = (bone, obj, worldPos, worldSize) => {
    bone.getWorldScale(_s);
    obj.scale.multiplyScalar(worldSize / _s.x);
    obj.position.copy(bone.worldToLocal(worldPos.clone()));
    // keep the part upright in the model's frame rather than tilted with the bone
    const q = new THREE.Quaternion();
    bone.getWorldQuaternion(q);
    const m = new THREE.Quaternion(); model.getWorldQuaternion(m);
    obj.quaternion.copy(q.invert().multiply(m));
    bone.add(obj);
    parts.push(obj);
  };

  // helmet: centred between the head bone and the top of the head
  head.getWorldPosition(_a);
  if (top) { top.getWorldPosition(_b); _a.lerp(_b, 0.0); } _a.y -= H * 0.07;
  // the head bone sits at the back of the skull: move forward to wrap the snout too
  _a.addScaledVector(model.getWorldDirection(new THREE.Vector3()), H * 0.09);
  const helmet = new THREE.Group();
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glass);
  bubble.renderOrder = 2;
  helmet.add(bubble);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.12, 8, 24), rim);
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.62;
  helmet.add(ring);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), rim);
  stalk.position.y = 1.2; helmet.add(stalk);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), light);
  bulb.position.y = 1.48; helmet.add(bulb);
  attach(head, helmet, _a, H * 0.2);

  // boots on each paw
  for (const k of ['FrontLeftFoot', 'FrontRightFoot', 'BackLeftFoot', 'BackRightFoot']) {
    const f = bones[k]; if (!f) continue;
    f.getWorldPosition(_a);
    const b = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 1.5, 10), boot);
    shaft.position.y = 0.35; b.add(shaft);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.35, 10), sole);
    s.position.y = -0.45; b.add(s);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.18, 6, 14), sole);
    cuff.rotation.x = Math.PI / 2; cuff.position.y = 1.1; b.add(cuff);
    attach(f, b, _a, H * 0.06);
  }
  for (const p of parts) p.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const handle = {
    parts, bulb,
    get visible() { return parts[0].visible; },
    set visible(v) { for (const p of parts) p.visible = v; },
  };
  handle.visible = false;
  return handle;
}
