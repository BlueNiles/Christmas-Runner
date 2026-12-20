// Outfits bought with mission stars: hats that any runner can wear (Perro too).
// Each hat is built in code in "head units" (the distance from the Head bone to the top of
// the head), then fitted to the wearer's own head in the rest pose and parented to the
// Head bone, so it follows every turn and bounce.
import * as THREE from 'three';
import { Geo, BOX, CYL, CONE, SPH_MID, SPH_LO, TORUS, litVC } from './props.js';

export const OUTFITS = [
  { id: 'santa', name: 'Santa hat', icon: '\u{1F385}', price: 5 },
  { id: 'pumpkin', name: 'Pumpkin cap', icon: '\u{1F383}', price: 5 },
  { id: 'bunny', name: 'Bunny ears', icon: '\u{1F430}', price: 6 },
  { id: 'marigold', name: 'Marigold crown', icon: '\u{1F33C}', price: 6 },
  { id: 'sombrero', name: 'Sombrero', icon: '\u{1F452}', price: 8 },
  { id: 'crown', name: 'Gold crown', icon: '\u{1F451}', price: 12 },
];

// y = 0 is the top of the head, 1 unit = head size. +Z faces forward.
function hatGeo(id) {
  const g = new Geo();
  if (id === 'santa') {
    g.add(CYL, 0xffffff, [0, -0.28, 0], [0.66, 0.2, 0.66]);
    g.add(CONE, 0xd8232a, [0, 0.32, -0.12], [0.6, 1.15, 0.6], [-0.42, 0, 0]);
    g.add(SPH_MID, 0xffffff, [0, 0.62, -0.62], [0.17, 0.17, 0.17]);
  } else if (id === 'pumpkin') {
    // a little pumpkin worn like a cap: shallow, sitting on top of the head
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(SPH_MID, i % 2 ? 0xf08a24 : 0xe2761a, [Math.sin(a) * 0.26, -0.02, Math.cos(a) * 0.26], [0.27, 0.24, 0.27]);
    }
    g.add(SPH_MID, 0xe8801f, [0, 0, 0], [0.5, 0.25, 0.5]);
    g.add(CYL, 0x3f7a2a, [0, 0.26, 0], [0.06, 0.2, 0.06], [0.2, 0, 0.15]);
    g.add(SPH_LO, 0x5aa83a, [0.12, 0.24, 0.05], [0.14, 0.035, 0.09], [0, 0.6, 0.3]);
  } else if (id === 'bunny') {
    g.add(TORUS, 0xff9ec7, [0, -0.12, 0], [0.6, 0.6, 0.18], [0, 0, 0]);
    for (const s of [-1, 1]) {
      g.add(SPH_MID, 0xffffff, [s * 0.24, 0.55, -0.02], [0.14, 0.62, 0.08], [0, 0, -s * 0.18]);
      g.add(SPH_MID, 0xffb7d5, [s * 0.24, 0.55, 0.035], [0.08, 0.48, 0.04], [0, 0, -s * 0.18]);
    }
  } else if (id === 'marigold') {
    const cols = [0xff9a0a, 0xffb81c, 0xff7a00, 0xff3fa4, 0xffc21a];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(SPH_LO, cols[i % cols.length], [Math.sin(a) * 0.6, -0.18 + (i % 2) * 0.04, Math.cos(a) * 0.6], [0.17, 0.15, 0.17]);
      if (i % 3 === 0) g.add(SPH_LO, 0x3a9a3a, [Math.sin(a + 0.26) * 0.62, -0.24, Math.cos(a + 0.26) * 0.62], [0.12, 0.05, 0.08], [0, a, 0]);
    }
  } else if (id === 'sombrero') {
    g.add(CYL, 0xe7c06a, [0, -0.2, 0], [1.25, 0.05, 1.25]);
    g.add(TORUS, 0xc9952e, [0, -0.17, 0], [1.22, 1.22, 0.12], [Math.PI / 2, 0, 0]);
    g.add(CONE, 0xe7c06a, [0, 0.22, 0], [0.55, 0.85, 0.55]);
    g.add(CYL, 0xd6246e, [0, -0.06, 0], [0.5, 0.12, 0.5]);
    g.add(CYL, 0x16a0a8, [0, 0.04, 0], [0.45, 0.06, 0.45]);
  } else if (id === 'crown') {
    g.add(CYL, 0xf2c230, [0, -0.08, 0], [0.55, 0.26, 0.55]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(CONE, 0xf2c230, [Math.sin(a) * 0.5, 0.18, Math.cos(a) * 0.5], [0.13, 0.32, 0.13]);
      g.add(SPH_LO, [0xd8232a, 0x2a7ad8, 0x2ab85a][i % 3], [Math.sin(a) * 0.56, -0.08, Math.cos(a) * 0.56], [0.07, 0.07, 0.07]);
    }
  }
  return g.build();
}

// Put outfit `id` (or none) on a loaded runner record. Uses the skin's bind pose, so it can
// be called any time.
export function wearOutfit(rec, id) {
  if (rec.outfit) { rec.outfit.removeFromParent(); rec.outfit.geometry.dispose(); rec.outfit = null; }
  if (!id) return null;
  let mesh = null;
  rec.model.traverse((o) => { if (!mesh && o.isSkinnedMesh) mesh = o; });
  if (!mesh) return null;
  const bones = mesh.skeleton.bones;
  const find = (re) => bones.findIndex((b) => re.test(b.name));
  const hi = find(/Head$/), ti = find(/HeadTop_End$/);
  if (hi < 0) return null;
  const bind = (i) => new THREE.Matrix4().copy(mesh.skeleton.boneInverses[i]).invert();
  const H = bind(hi), headPos = new THREE.Vector3().setFromMatrixPosition(H);
  const topPos = ti >= 0 ? new THREE.Vector3().setFromMatrixPosition(bind(ti)) : headPos.clone().add(new THREE.Vector3(0, 0.25, 0));
  const up = topPos.clone().sub(headPos), size = up.length();
  up.normalize();
  const fwd = new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
  // the hat sits on the top of the head. Perro's head-top marker is at his ear tips, so his
  // hats sit on his skull instead (about half way up), and smaller.
  const dog = rec.id === 'Perro';
  const k = dog ? 0.62 : 1;
  const at = dog ? headPos.clone().addScaledVector(up, size * 0.42) : topPos.clone().addScaledVector(up, -0.05 * size);
  const place = new THREE.Matrix4().makeBasis(right, up, fwd).scale(new THREE.Vector3(size * k, size * k, size * k)).setPosition(at);
  const hat = new THREE.Mesh(hatGeo(id), litVC);
  hat.name = 'Outfit-' + id;
  hat.frustumCulled = false;
  hat.matrixAutoUpdate = false;
  // bone-local = inverse(the bone's bind transform) * where the hat goes, both in the mesh's own space
  hat.matrix.copy(H).invert().multiply(place);
  bones[hi].add(hat);
  rec.outfit = hat;
  return hat;
}

// Owned outfits are shared by all runners; each runner remembers what they're wearing.
const KEY = 'holidayRushOutfits';
export const outfitState = (() => {
  let s;
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { s = {}; }
  s.owned ||= []; s.wear ||= {};
  return {
    owned: (id) => s.owned.includes(id),
    wearing: (runner) => s.wear[runner] || null,
    buy(id) { if (!s.owned.includes(id)) s.owned.push(id); this.save(); },
    wear(runner, id) { s.wear[runner] = id; this.save(); },
    save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } },
  };
})();
