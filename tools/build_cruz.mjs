// Build assets/cruz.glb from Meshy downloads: merge clips, rename bones to the
// Mixamo-style names L uses, fix face skinning, optional cheek slimming, optimise.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { mat4, vec3 } from 'gl-matrix';

const [,, srcDir, out, opts = '{}'] = process.argv;
const O = { faceRigid: true, cheek: 0, tex: 1024, ...JSON.parse(opts) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(`${srcDir}/Character_output.glb`);
const root = doc.getRoot();
const byName = new Map(root.listNodes().map((n) => [n.getName(), n]));

// 1. merge animation clips (retarget by node name)
const clips = { Running: 'Animation_Running_withSkin.glb', Idle: 'Animation_Idle_withSkin.glb', Jump_with_Arms_Open: 'Animation_Jump_with_Arms_Open_withSkin.glb' };
const buffer = root.listBuffers()[0];
for (const [name, file] of Object.entries(clips)) {
  const src = await io.read(`${srcDir}/${file}`);
  for (const a of src.getRoot().listAnimations()) {
    const anim = doc.createAnimation(name);
    for (const ch of a.listChannels()) {
      const target = byName.get(ch.getTargetNode().getName());
      if (!target) continue;
      const s = ch.getSampler();
      const cp = (acc) => doc.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation());
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(ch.getTargetPath()).setSampler(sampler));
    }
  }
}

// 2. rename bones to match L (game code finds bones by these names)
const rename = { Spine02: 'Spine', Spine01: 'Spine1', Spine: 'Spine2', neck: 'Neck', head_end: 'HeadTop_End', LeftToe_end: 'LeftToe_End', RightToe_end: 'RightToe_End' };
const parentOf = (n) => n.getParentNode?.() ?? root.listNodes().find((p) => p.listChildren().includes(n));
console.log('chain', ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head'].map((k) => `${k}<-${parentOf(byName.get(k))?.getName()}`).join(' '));
for (const [from, to] of Object.entries(rename)) byName.get(from)?.setName('__' + to);
for (const n of root.listNodes()) if (n.getName().startsWith('__')) n.setName(n.getName().slice(2));

// 3. face skinning: every vertex of the head moves rigidly with the Head bone
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const ibm = skin.getInverseBindMatrices().getArray();
const jointPos = (j) => { const m = mat4.invert(mat4.create(), ibm.subarray(j * 16, j * 16 + 16)); return [m[12], m[13], m[14]]; };
const J = (name) => joints.findIndex((n) => n.getName() === name);
const head = J('Head'), neck = J('Neck'), top = J('HeadTop_End');
const pH = jointPos(head), pN = jointPos(neck), pT = jointPos(top);
console.log('neck', pN.map((v) => v.toFixed(3)), 'head', pH.map((v) => v.toFixed(3)), 'top', pT.map((v) => v.toFixed(3)));
const headLen = pT[1] - pH[1];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let rigid = 0, slim = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'), jn = prim.getAttribute('JOINTS_0'), wt = prim.getAttribute('WEIGHTS_0');
  const P = [], Jv = [], Wv = [];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, P); jn.getElement(i, Jv); wt.getElement(i, Wv);
    const dx = P[0] - pH[0], dz = P[2] - pH[2];
    const lateral = Math.hypot(dx, dz);
    // inside the head volume (generous radius), from just below the head joint up
    // whole head above the skull joint, plus the chin/jaw in front of it (collar at the back/sides stays free)
    const upper = smooth(pH[1] - headLen * 0.07, pH[1] + headLen * 0.04, P[1]);
    const chin = smooth(pH[1] - headLen * 0.24, pH[1] - headLen * 0.08, P[1]) * smooth(-0.01, 0.05, dz);
    const w = O.faceRigid ? Math.max(upper, chin) * (lateral < headLen * 0.9 ? 1 : 0) : 0;
    if (w > 0) {
      // blend toward 100% Head
      const nw = Wv.map((x) => x * (1 - w));
      let k = Jv.indexOf(head);
      if (k < 0) { k = nw.indexOf(Math.min(...nw)); Jv[k] = head; nw[k] = 0; }
      nw[k] += w;
      const s = nw.reduce((a, b) => a + b, 0);
      jn.setElement(i, Jv); wt.setElement(i, nw.map((x) => x / s));
      rigid++;
    }
    // optional cheek slimming: lower half of the face, front/sides, pulled toward the head's centre line
    if (O.cheek > 0) {
      const t = (P[1] - pH[1]) / headLen; // 0 at head joint (~jaw), 1 at top
      const band = smooth(0.0, 0.18, t) * (1 - smooth(0.42, 0.6, t));
      const front = smooth(-0.15 * headLen, 0.25 * headLen, dz);
      const k = O.cheek * band * front * (lateral < headLen * 0.9 ? 1 : 0);
      if (k > 0) { P[0] = pH[0] + dx * (1 - k); pos.setElement(i, P); slim++; }
    }
  }
}
console.log('rigid head vertices', rigid, 'slimmed vertices', slim);

// 4. optimise like L: 1024 textures, quantized, unused data removed
await doc.transform(
  resample(), prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [O.tex, O.tex], quality: 90 }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeTangent: 10, quantizeWeight: 8 }),
);
await io.write(out, doc);
console.log('animations', root.listAnimations().map((a) => a.getName()));
