// Step 1 of the train build: a clean low-poly shape (positions only) for baking.
// Usage: node train_lowpoly.mjs in.glb out.glb [targetTris=3000]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
const [inp, out, t] = process.argv.slice(2);
const target = +(t || 3000);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives())
  for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null);
for (const t of doc.getRoot().listTextures()) t.dispose();
await MeshoptSimplifier.ready;
await doc.transform(weld(), prune());
let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += p.getIndices().getCount() / 3;
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / n, error: 0.01 }), prune());
let k = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) k += p.getIndices().getCount() / 3;
if (k > target * 1.2) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / k, error: 0.05 }), prune());
k = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) k += p.getIndices().getCount() / 3;
await io.write(out, doc);
console.log(inp, n, '->', k);
