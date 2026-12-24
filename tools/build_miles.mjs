// Build assets/miles.glb from Meshy's single-file download (Mixamo skeleton, all animations).
// Same rigid-face fix as Cruz and Hoka (the head follows the Head bone as one piece, so the
// face can't wobble), plus his checkered black-and-white Vans painted onto the shoes.
// Usage (from a dir with @gltf-transform, sharp, gl-matrix installed):
//   node build_miles.mjs Meshy_AI_Miles_animate.glb assets/miles.glb '{"faceRigid":true,"cheek":0}'
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { mat4 } from 'gl-matrix';

const [,, src, out, opts = '{}'] = process.argv;
const O = { faceRigid: true, cheek: 0, shoes: true, shoeTop: 0.075, tex: 1024, keep: ['Running', 'Idle', 'Jump_with_Arms_Open'], ...JSON.parse(opts) };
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


// 3. checkered Vans: repaint the white sneakers in the colour texture. The sole stays white
// with a thin black stripe on top; the upper gets the black-and-white checkerboard.
if (O.shoes) {
  const mat = root.listMaterials()[0], tex = mat.getBaseColorTexture();
  const img = sharp(Buffer.from(tex.getImage()));
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const TW = info.width, TH = info.height;
  let minY = Infinity, maxY = -Infinity;
  const prims = [];
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'); if (!pos) continue;
    prims.push(prim);
    for (let i = 0; i < pos.getCount(); i++) { const y = pos.getElement(i, [])[1]; minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  const H = maxY - minY;
  const shoeTop = minY + H * O.shoeTop, soleTop = minY + H * 0.016, stripe = H * 0.004, cell = H * 0.0085;
  const texel = (u, v) => { const x = Math.min(TW - 1, Math.max(0, Math.floor(u * TW))), y = Math.min(TH - 1, Math.max(0, Math.floor(v * TH))); return (y * TW + x) * 4; };
  let painted = 0;
  for (const prim of prims) {
    const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    const P = [[], [], []], T = [[], [], []];
    for (let t = 0; t < n; t += 3) {
      let low = true;
      for (let k = 0; k < 3; k++) { const vi = idx ? idx.getScalar(t + k) : t + k; pos.getElement(vi, P[k]); uv.getElement(vi, T[k]); if (P[k][1] > shoeTop) low = false; }
      if (!low) continue;
      // only the sneaker itself (light coloured), never the jeans hem
      const c = texel((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3);
      if ((data[c] + data[c + 1] + data[c + 2]) / 3 < 150 || Math.abs(data[c] - data[c + 2]) > 40) continue;
      const xs = T.map((q) => q[0] * TW), ys = T.map((q) => q[1] * TH);
      const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
      const d = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2]);
      if (Math.abs(d) < 1e-9) continue;
      for (let py = Math.max(0, y0 - 1); py <= Math.min(TH - 1, y1 + 1); py++) for (let px = Math.max(0, x0 - 1); px <= Math.min(TW - 1, x1 + 1); px++) {
        const gx = px + 0.5, gy = py + 0.5;
        const a = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / d;
        const b = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / d;
        const g = 1 - a - b;
        if (a < -0.08 || b < -0.08 || g < -0.08) continue;
        const X = a * P[0][0] + b * P[1][0] + g * P[2][0], Y = a * P[0][1] + b * P[1][1] + g * P[2][1], Z = a * P[0][2] + b * P[1][2] + g * P[2][2];
        const o = (py * TW + px) * 4;
        const shade = (data[o] + data[o + 1] + data[o + 2]) / (3 * 255); // keep the original shading
        let col;
        if (Y < soleTop) col = 238;                                 // white rubber sole
        else if (Y < soleTop + stripe) col = 28;                     // black foxing stripe
        else {
          const k = Math.floor(X / cell) + Math.floor((Y - soleTop) / cell) + Math.floor(Z / cell);
          col = (k & 1) ? 22 : 236;                                   // checkerboard
        }
        const v = Math.round(col * Math.min(1, 0.55 + 0.5 * shade));
        data[o] = data[o + 1] = data[o + 2] = v;
        painted++;
      }
    }
  }
  tex.setImage(await sharp(data, { raw: { width: TW, height: TH, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
  console.log('shoes: painted texels', painted, 'height', H.toFixed(3));
}

// 4. optimise like L: colour texture only at 1024, quantized, unused data removed
// keepMaps: keep the normal (skin/cloth detail) and metal/rough maps instead of a flat look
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
