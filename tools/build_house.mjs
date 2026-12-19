// Build assets/house.glb from the Meshy download: weld, simplify, small textures,
// plus a separate door that can swing open (so a character can run out later).
// Usage (from a dir with @gltf-transform, meshoptimizer and sharp installed):
//   node build_house.mjs in.glb door_leaf.jpg out.glb '{"ratio":0.025,"tex":1024}'
// door_leaf.jpg is an orthographic bake of the model's own front door (tools/bake step).
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [,, src, doorJpg, out, opts = '{}'] = process.argv;
const O = {
  ratio: 0.025, error: 0.004, tex: 1024,
  // Door rectangle in model units (measured from the Meshy model's front door).
  door: { x0: 0.1595, x1: 0.2775, y0: -0.2075, y1: 0.00875, z: -0.1, thick: 0.004 },
  ...JSON.parse(opts),
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
const scene = root.listScenes()[0];
const buffer = root.listBuffers()[0];
root.listNodes()[0].setName('House');

// The game lights houses itself: keep only the colour texture.
for (const m of root.listMaterials()) {
  m.setName('HouseMat').setNormalTexture(null).setMetallicRoughnessTexture(null)
   .setMetallicFactor(0).setRoughnessFactor(0.9);
}
await MeshoptSimplifier.ready;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: O.ratio, error: O.error }), prune());

// --- door -------------------------------------------------------------
const D = O.door, w = D.x1 - D.x0, h = D.y1 - D.y0, t = D.thick;
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
function prim(pos, uv, idx, mat) {
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) { // flat normals per quad
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map((k) => k * 3);
    const u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    for (const k of [a, b, c]) { nrm[k] = n[0] / l; nrm[k + 1] = n[1] / l; nrm[k + 2] = n[2] / l; }
  }
  const p = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', nrm));
  if (uv) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv)));
  return p;
}
// quad helper: 4 corners (counter-clockwise seen from the front), uv corners
const quads = (list) => {
  const pos = [], uv = [], idx = [];
  for (const [corners, uvs] of list) {
    const b = pos.length / 3;
    corners.forEach((c) => pos.push(...c));
    uvs.forEach((c) => uv.push(...c));
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return [pos, uv, idx];
};
const doorTex = doc.createTexture('DoorTex').setMimeType('image/jpeg').setImage(readFileSync(doorJpg));
const leafMat = doc.createMaterial('DoorMat').setBaseColorTexture(doorTex).setMetallicFactor(0).setRoughnessFactor(0.8);
const edgeMat = doc.createMaterial('DoorEdge').setBaseColorFactor([0.33, 0.17, 0.07, 1]).setMetallicFactor(0).setRoughnessFactor(0.8);
const darkMat = doc.createMaterial('Doorway').setBaseColorFactor([0.035, 0.025, 0.02, 1]).setMetallicFactor(0).setRoughnessFactor(1);

// Leaf hangs from a hinge on its right edge (the knob is on the left), x in [-w, 0].
// The hall behind it is a dark quad sitting just proud of the wall's painted door.
const front = t, back = 0;
const [fp, fu, fi] = quads([
  [[[-w, 0, front], [0, 0, front], [0, h, front], [-w, h, front]], [[0, 1], [1, 1], [1, 0], [0, 0]]], // front
  [[[0, 0, back], [-w, 0, back], [-w, h, back], [0, h, back]], [[0, 1], [1, 1], [1, 0], [0, 0]]],     // back (mirrored door)
]);
const [ep, , ei] = quads([
  [[[-w, 0, back], [-w, 0, front], [-w, h, front], [-w, h, back]], [[0, 0], [0, 0], [0, 0], [0, 0]]],
  [[[0, 0, front], [0, 0, back], [0, h, back], [0, h, front]], [[0, 0], [0, 0], [0, 0], [0, 0]]],
  [[[-w, h, front], [0, h, front], [0, h, back], [-w, h, back]], [[0, 0], [0, 0], [0, 0], [0, 0]]],
  [[[-w, 0, back], [0, 0, back], [0, 0, front], [-w, 0, front]], [[0, 0], [0, 0], [0, 0], [0, 0]]],
]);
const leaf = doc.createMesh('DoorLeaf').addPrimitive(prim(fp, fu, fi, leafMat)).addPrimitive(prim(ep, null, ei, edgeMat));
const z0 = D.z + 0.0025; // doorway quad, just in front of the wall
const [dp, , di] = quads([[[[D.x0, D.y0, z0], [D.x1, D.y0, z0], [D.x1, D.y1, z0], [D.x0, D.y1, z0]], [[0, 0], [0, 0], [0, 0], [0, 0]]]]);
const doorway = doc.createMesh('Doorway').addPrimitive(prim(dp, null, di, darkMat));
const hinge = doc.createNode('DoorHinge').setTranslation([D.x1, D.y0, z0 + 0.0005])
  .addChild(doc.createNode('DoorLeaf').setMesh(leaf));
scene.addChild(doc.createNode('Doorway').setMesh(doorway)).addChild(hinge);

await doc.transform(
  dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.tex, O.tex], quality: 82, slots: /baseColor/ }),
  quantize(),
);
for (const m of root.listMeshes()) for (const p of m.listPrimitives())
  console.log(m.getName() || 'house', 'tris', p.getIndices().getCount() / 3);
await io.write(out, doc);
