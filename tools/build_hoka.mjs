// Build assets/hoka.glb from Meshy's single-file download (Mixamo skeleton, all animations).
// Same face fix as Cruz: the head and chin follow the Head bone rigidly, so the face doesn't
// wobble ("soggy face") when she runs or jumps. Then optimise like L.
// Usage (from a dir with @gltf-transform, sharp, gl-matrix installed):
//   node build_hoka.mjs Meshy_AI_Hoka_animate.glb assets/hoka.glb '{"faceRigid":true,"cheek":0}'
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { mat4 } from 'gl-matrix';

const [,, src, out, opts = '{}'] = process.argv;
const O = { faceRigid: true, cheek: 0, tex: 1024, keep: ['Running', 'Idle', 'Jump_with_Arms_Open'], ...JSON.parse(opts) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();

// 1. only the clips the game uses
for (const a of root.listAnimations()) if (!O.keep.includes(a.getName())) a.dispose();

// 2. face skinning: every vertex of the head moves rigidly with the Head bone
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const ibm = skin.getInverseBindMatrices().getArray();
const jointPos = (j) => { const m = mat4.invert(mat4.create(), ibm.subarray(j * 16, j * 16 + 16)); return [m[12], m[13], m[14]]; };
const J = (name) => joints.findIndex((n) => n.getName().replace(/^mixamorig:?/, '') === name);
const head = J('Head'), top = J('HeadTop_End');
const pH = jointPos(head), pT = jointPos(top);
const headLen = pT[1] - pH[1];
console.log('head', pH.map((v) => v.toFixed(3)), 'top', pT.map((v) => v.toFixed(3)), 'headLen', headLen.toFixed(3));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let rigid = 0, slim = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'), jn = prim.getAttribute('JOINTS_0'), wt = prim.getAttribute('WEIGHTS_0');
  if (!jn || !wt) continue;
  const P = [], Jv = [], Wv = [];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, P); jn.getElement(i, Jv); wt.getElement(i, Wv);
    const dx = P[0] - pH[0], dz = P[2] - pH[2];
    const lateral = Math.hypot(dx, dz);
    // whole head above the skull joint, plus the chin/jaw in front of it (collar and hair at the back stay free)
    const upper = smooth(pH[1] - headLen * 0.07, pH[1] + headLen * 0.04, P[1]);
    const chin = smooth(pH[1] - headLen * 0.24, pH[1] - headLen * 0.08, P[1]) * smooth(-0.01, 0.05, dz);
    const w = O.faceRigid ? Math.max(upper, chin) * (lateral < headLen * 0.9 ? 1 : 0) : 0;
    if (w > 0) {
      const nw = Wv.map((x) => x * (1 - w));
      let k = Jv.indexOf(head);
      if (k < 0) { k = nw.indexOf(Math.min(...nw)); Jv[k] = head; nw[k] = 0; }
      nw[k] += w;
      const s = nw.reduce((a, b) => a + b, 0);
      jn.setElement(i, Jv); wt.setElement(i, nw.map((x) => x / s));
      rigid++;
    }
    if (O.cheek > 0) { // optional cheek slimming, as for Cruz
      const t = (P[1] - pH[1]) / headLen;
      const band = smooth(0.0, 0.18, t) * (1 - smooth(0.42, 0.6, t));
      const front = smooth(-0.15 * headLen, 0.25 * headLen, dz);
      const k = O.cheek * band * front * (lateral < headLen * 0.9 ? 1 : 0);
      if (k > 0) { P[0] = pH[0] + dx * (1 - k); pos.setElement(i, P); slim++; }
    }
  }
}
console.log('rigid head vertices', rigid, 'slimmed vertices', slim);

// 3. optimise like L: colour texture only at 1024, quantized, unused data removed
// keepMaps: keep the normal (skin/lip/teeth detail) and metal/rough maps, for a less flat look (Maria)
if (!O.keepMaps) {
  for (const m of root.listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('TANGENT', null);
}
await doc.transform(
  resample(), prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.tex, O.tex], quality: 90, slots: /^baseColor/ }),
  ...(O.keepMaps ? [textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.mapTex || 1024, O.mapTex || 1024], quality: 92, slots: /^(normal|metallicRoughness)/ })] : []),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }),
);
await io.write(out, doc);
console.log('animations', root.listAnimations().map((a) => a.getName()));
