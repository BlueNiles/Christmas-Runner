// Miles's skateboard: built in code and held in his right hand while he runs.
// Board space: grip point at the origin (where the hand holds the deck edge),
// deck length along X, deck hanging down along -Y, wheels facing +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, BOX, CYL, litVC } from './props.js';

const L = 0.8, W = 0.21, T = 0.016;
const deckY = -W / 2 - 0.02; // deck centre sits just below the hand
const TAIL = [0.42, 0.14, 0.35]; // tail centre (x L), length (x L), kick angle

// A kicked tail with a rounded end, matching the art's outline.
function tailGeo(s) {
  const x0 = L * 0.34, x1 = L * 0.5, r = W / 2;
  const sh = new THREE.Shape();
  sh.moveTo(0, -r); sh.lineTo(x1 - r - x0, -r);
  sh.absarc(x1 - r - x0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(0, r); sh.lineTo(0, -r);
  const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -T / 2 + 0.003);
  if (s < 0) { g.scale(-1, 1, 1); g.index && g.setIndex(g.index.array.slice().reverse()); }
  const c = s * L * TAIL[0];
  g.translate(s * x0 - c, 0, 0).rotateY(s * TAIL[2]).translate(c, deckY, -0.008);
  g.computeVertexNormals();
  return g;
}

export function skateboardGeo() {
  const g = new Geo();
  // deck: middle plus two kicked-up tails (kicked towards the grip side, -Z); bottom side +Z
  g.add(BOX, 0x2b2b30, [0, deckY, 0], [L * 0.72, W, T]);
  g.add(BOX, 0x34343c, [0, deckY, 0.011], [L * 0.72, W * 0.98, 0.006]);
  for (const s of [-1, 1]) {
    g.add(tailGeo(s), 0x2b2b30);
  }
  // trucks and wheels
  for (const s of [-1, 1]) {
    const x = s * L * 0.3;
    g.add(BOX, 0xb8bcc4, [x, deckY, 0.035], [0.05, 0.05, 0.04]);               // baseplate + hanger
    g.add(CYL, 0xc8ccd4, [x, deckY, 0.055], [0.012, W * 0.95, 0.012]);          // axle
    for (const w of [-1, 1]) g.add(CYL, 0xf4efe0, [x, deckY + w * W * 0.47, 0.055], [0.028, 0.03, 0.028]); // wheels
  }
  return g.build();
}
// Plain graphic used if the deck art image isn't available.
function fallbackGraphicGeo() {
  const g = new Geo();
  g.add(BOX, 0xff6a1a, [0, deckY, 0.0145], [L * 0.72, W * 0.98, 0.002]);
  g.add(BOX, 0x1fb6e0, [0, deckY, 0.0162], [L * 0.6, 0.045, 0.002]);
  g.add(BOX, 0xffd23f, [0, deckY + 0.05, 0.0162], [L * 0.5, 0.02, 0.002]);
  return g.build();
}
// The deck art: a plane under the flat middle and one under each kicked tail, with the
// picture's length running nose to tail (picture v 0..1 = board x from -L/2 to +L/2).
function artGeo() {
  const parts = [];
  const plane = (x0, x1) => {
    const p = new THREE.PlaneGeometry(x1 - x0, W, 8, 1);
    const pos = p.attributes.position, uv = p.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (x0 + x1) / 2, y = pos.getY(i);
      uv.setXY(i, 0.5 - y / W, 1 - (x / L + 0.5));
    }
    p.translate((x0 + x1) / 2, 0, 0);
    return p;
  };
  const mid = plane(-L * 0.36, L * 0.36); mid.translate(0, deckY, 0.0145); parts.push(mid);
  for (const s of [-1, 1]) {
    const a = s * L * (TAIL[0] - TAIL[1] / 2 - 0.02), b = s * L * 0.5;
    const t = plane(Math.min(a, b), Math.max(a, b));
    // move the tail piece to the origin, kick it like the tail box, put it back
    const c = s * L * TAIL[0];
    t.translate(-c, 0, 0.0125).rotateY(s * TAIL[2]).translate(c, deckY, -0.008);
    parts.push(t);
  }
  return mergeGeometries(parts);
}
function deckArt(board) {
  const url = globalThis.__runnerSkateArt || 'assets/private/skateboard-art.webp';
  const fallback = new THREE.Mesh(fallbackGraphicGeo(), litVC);
  board.add(fallback);
  new THREE.TextureLoader().load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const art = new THREE.Mesh(artGeo(), new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 }));
    art.name = 'DeckArt';
    art.frustumCulled = false;
    board.add(art);
    board.remove(fallback);
  }, undefined, () => { /* keep the plain graphic */ });
}

// Attach the board to the character's right hand. The orientation is worked out
// from the running pose so that, mid-stride, the board hangs at his side: deck
// upright, long side pointing the way he runs, wheels facing outwards.
export function attachSkateboard(rec, runClip) {
  const { model, mixer, pivot } = rec;
  let hand = null;
  model.traverse((o) => { if (!hand && o.isBone && /RightHand$/.test(o.name)) hand = o; });
  if (!hand) return null;
  const board = new THREE.Mesh(skateboardGeo(), litVC);
  board.name = 'Skateboard';
  board.frustumCulled = false;
  deckArt(board);

  // Sample the run cycle and use the frame where the hand hangs lowest.
  const action = runClip ? mixer.clipAction(runClip) : null;
  const root = pivot;
  const qRoot = new THREE.Quaternion(), qHand = new THREE.Quaternion(), p = new THREE.Vector3(), rootInv = new THREE.Matrix4();
  let bestT = 0;
  if (action) {
    const prevW = action.getEffectiveWeight(), wasRunning = action.isRunning();
    action.play(); action.setEffectiveWeight(1);
    let lowest = Infinity;
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * runClip.duration;
      action.time = t; mixer.update(0);
      root.updateMatrixWorld(true);
      rootInv.copy(root.matrixWorld).invert();
      p.setFromMatrixPosition(hand.matrixWorld).applyMatrix4(rootInv);
      if (p.y < lowest) { lowest = p.y; bestT = t; }
    }
    action.time = bestT; mixer.update(0);
    root.updateMatrixWorld(true);
    if (!wasRunning) action.stop(); else action.setEffectiveWeight(prevW);
  }
  root.getWorldQuaternion(qRoot);
  hand.getWorldQuaternion(qHand);
  const handInRoot = qRoot.clone().invert().multiply(qHand);
  // wanted board axes in the runner's frame (runner faces -Z, his right is +X)
  const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)));
  board.quaternion.copy(handInRoot.invert().multiply(want));
  const ws = hand.getWorldScale(new THREE.Vector3());
  const rs = root.getWorldScale(new THREE.Vector3());
  board.scale.setScalar(rs.x / ws.x);
  // sit the grip in the palm (a little past the wrist, along the fingers)
  board.position.set(0, 0.08 * rs.x / ws.x, 0.02 * rs.x / ws.x);
  hand.add(board);
  return board;
}

// The brim of Miles's backwards cap (the generated model has the cap but lost its brim).
// Built in the mesh's own space at the back edge of the cap, then parented to the Head bone
// in the rest pose, so it turns and bobs with his head. Call before any animation runs.
export function addCapBrim(rec, { at = [0, 1.733, -0.108], width = 0.2, length = 0.16 } = {}) {
  const { model } = rec;
  let head = null, mesh = null;
  model.traverse((o) => {
    if (!head && o.isBone && /Head$/.test(o.name)) head = o;
    if (!mesh && o.isSkinnedMesh) mesh = o;
  });
  if (!head || !mesh) return null;
  const g = new Geo();
  // an elliptical peak; the front half tucks inside the cap, the back half sticks out
  g.add(CYL, 0xf2f2f0, [at[0], at[1] + 0.004, at[2]], [width / 2, 0.012, length / 2], [-0.12, 0, 0]);
  g.add(CYL, 0x9aa0a8, [at[0], at[1] - 0.004, at[2] - 0.004], [width / 2 * 0.96, 0.006, length / 2 * 0.95], [-0.12, 0, 0]);
  const brim = new THREE.Mesh(g.build(), litVC);
  brim.name = 'CapBrim';
  brim.frustumCulled = false;
  model.updateMatrixWorld(true);
  brim.matrixAutoUpdate = false;
  brim.matrix.copy(head.matrixWorld).invert().multiply(mesh.matrixWorld);
  head.add(brim);
  return brim;
}

// A board to ride (the power-up): deck flat, wheels down, nose pointing the way the runner
// runs (-Z), centred under the runner's feet with the wheels on the ground (y = 0).
// art: true for Miles's own skull-art deck, otherwise a glowing flame board.
export function makeRideBoard({ art = false } = {}) {
  const inner = new THREE.Group();
  const deck = new THREE.Mesh(skateboardGeo(), litVC);
  inner.add(deck);
  if (art) deckArt(deck);
  else {
    const g = new Geo();
    g.add(BOX, 0x1fd1ff, [0, deckY, 0.0145], [L * 0.72, W * 0.98, 0.002]);
    g.add(BOX, 0xffd23f, [0, deckY, 0.0162], [L * 0.62, 0.05, 0.002]);
    g.add(BOX, 0xff4fa0, [0, deckY + 0.055, 0.0162], [L * 0.5, 0.02, 0.002]);
    g.add(BOX, 0xff4fa0, [0, deckY - 0.055, 0.0162], [L * 0.5, 0.02, 0.002]);
    deck.add(new THREE.Mesh(g.build(), litVC));
  }
  // board space: length X, width Y, wheels +Z  ->  length -Z (nose forward), width X, wheels down
  inner.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)));
  const outer = new THREE.Group();
  outer.add(inner);
  outer.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(outer);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  outer.scale.setScalar(1.25);
  outer.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return outer;
}
