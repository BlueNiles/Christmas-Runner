// Shrink a Meshy house to roadside scenery: weld, simplify, colour texture only (webp), quantize.
// Usage (from a dir with @gltf-transform, meshoptimizer and sharp installed):
//   node build_bonus_house.mjs in.glb out.glb '{"tris":16000,"tex":1024}'
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [,, src, out, opts = '{}'] = process.argv;
const O = { tris: 16000, tex: 1024, error: 0.01, ...JSON.parse(opts) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
for (const m of root.listMaterials()) {
  m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null)
   .setMetallicFactor(0).setRoughnessFactor(0.9);
}
const count = () => root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const before = count();
await MeshoptSimplifier.ready;
await doc.transform(weld());
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: O.tris / count(), error: O.error }), prune(), dedup());
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [O.tex, O.tex], quality: 88 }), quantize());
await io.write(out, doc);
console.log(out, Math.round(before), '->', Math.round(count()), 'tris');
