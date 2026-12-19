import * as THREE from 'three';
import { findBones, skinnedBounds } from './character.js';

// Cruz's personal touches, added in the game (the Meshy model is untouched):
//  1. a red-and-blue kid's watch on his left wrist that moves with his arm
//  2. his open plaid shirt flutters in the wind, more the faster he runs

const tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3();

// ------------------------------------------------------------------ watch
// Meshy modelled his watch (black). Repaint it in Spidey colours in the texture:
// red band, blue dial with a red rim. No logo or character art is drawn.
// Meshy's left/right bone names can be mirrored, so try both wrists and repaint
// the one that actually has the dark watch on it.
export function addWatch(model) {
  const { byName } = findBones(model);
  let best = null;
  for (const side of ['Left', 'Right']) {
    const fore = byName(side + 'ForeArm'), hand = byName(side + 'Hand');
    if (!fore || !hand) continue;
    const dark = paintWatch(model, fore, hand, true);
    if (!best || dark > best.dark) best = { side, fore, hand, dark };
  }
  if (!best || best.dark < 20) return null;
  const painted = paintWatch(model, best.fore, best.hand, false);
  return painted ? { painted, side: best.side } : null;
}

function paintWatch(model, fore, hand, dryRun) {
  model.updateWorldMatrix(true, true);
  const a = fore.getWorldPosition(new THREE.Vector3());
  const axis = hand.getWorldPosition(new THREE.Vector3()).sub(a);
  const len = axis.length();
  axis.normalize();
  let painted = 0;
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.material?.map?.image) return;
    const map = mesh.material.map, img = map.image;
    const W = img.width, H = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, W, H).data;
    const geo = mesh.geometry, pos = geo.attributes.position, uv = geo.attributes.uv, idx = geo.index;
    if (!uv || !idx) return;
    const vy = (v) => (map.flipY ? 1 - v : v) * H;
    // 1. wrist-band triangles: around the wrist end of the left forearm
    const radialOf = new Float32Array(pos.count), inSlab = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      mesh.getVertexPosition(i, tmpV);
      tmpV.applyMatrix4(mesh.matrixWorld);
      tmpW.copy(tmpV).sub(a);
      const along = tmpW.dot(axis);
      if (along < len * 0.62 || along > len * 1.06) continue;
      const radial = tmpW.addScaledVector(axis, -along).length();
      if (radial > len * 0.4) continue;
      inSlab[i] = 1; radialOf[i] = radial;
    }
    const tris = [];
    for (let t = 0; t < idx.count; t += 3) {
      const i0 = idx.getX(t), i1 = idx.getX(t + 1), i2 = idx.getX(t + 2);
      if (inSlab[i0] && inSlab[i1] && inSlab[i2]) tris.push([i0, i1, i2, Math.max(radialOf[i0], radialOf[i1], radialOf[i2])]);
    }
    if (tris.length < 4) return;
    const sorted = tris.map((t) => t[3]).sort((x, y) => x - y);
    const dialCut = sorted[Math.floor(sorted.length * 0.8)];
    // 2. recolour only the dark (watch) pixels inside those triangles, keeping their shading
    const out = g.getImageData(0, 0, W, H);
    const d = out.data;
    const RED = [214, 30, 44], BLUE = [32, 82, 200];
    let n = 0;
    for (const [i0, i1, i2, r] of tris) {
      const P = [i0, i1, i2].map((i) => [uv.getX(i) * W, vy(uv.getY(i))]);
      const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])) - 1), x1 = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])) + 1);
      const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])) - 1), y1 = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])) + 1);
      const den = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]);
      if (Math.abs(den) < 1e-9) continue;
      const col = r >= dialCut ? BLUE : RED;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const l1 = ((P[1][1] - P[2][1]) * (x + 0.5 - P[2][0]) + (P[2][0] - P[1][0]) * (y + 0.5 - P[2][1])) / den;
        const l2 = ((P[2][1] - P[0][1]) * (x + 0.5 - P[2][0]) + (P[0][0] - P[2][0]) * (y + 0.5 - P[2][1])) / den;
        const l3 = 1 - l1 - l2;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
        const k = (y * W + x) * 4;
        const lum = (d[k] + d[k + 1] + d[k + 2]) / 765;
        if (lum > 0.24) continue; // skin and cuff stay untouched
        const shade = 0.55 + lum * 2.2;
        d[k] = Math.min(255, col[0] * shade); d[k + 1] = Math.min(255, col[1] * shade); d[k + 2] = Math.min(255, col[2] * shade);
        n++;
      }
    }
    if (dryRun || !n) { painted += n; return; }
    g.putImageData(out, 0, 0);
    painted += n;
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = map.flipY; tex.colorSpace = map.colorSpace; tex.wrapS = map.wrapS; tex.wrapT = map.wrapT;
    tex.anisotropy = map.anisotropy; tex.channel = map.channel;
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
    map.dispose();
  });
  return painted;
}

// ------------------------------------------------------------------ shirt flutter
// Each vertex gets a "flutter" weight: shirt cloth (plaid = low saturation,
// mid/dark grey, not the white tee or skin), stronger toward the hem and the
// open front edges, zero near the shoulders so the shirt stays attached.
function textureSampler(tex) {
  const img = tex?.image;
  if (!img || !img.width) return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, S, S);
  const data = g.getImageData(0, 0, S, S).data;
  const flipY = tex.flipY;
  return (u, v) => {
    u = ((u % 1) + 1) % 1; v = ((v % 1) + 1) % 1;
    const x = Math.min(S - 1, Math.floor(u * S)), y = Math.min(S - 1, Math.floor((flipY ? 1 - v : v) * S));
    const k = (y * S + x) * 4;
    // local contrast over a 7x7 patch: plaid is high-contrast, denim is flat
    let sum = 0, sum2 = 0, cnt = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = Math.min(S - 1, Math.max(0, x + dx)), yy = Math.min(S - 1, Math.max(0, y + dy));
      const kk = (yy * S + xx) * 4, l = (data[kk] + data[kk + 1] + data[kk + 2]) / 765;
      sum += l; sum2 += l * l; cnt++;
    }
    const mean = sum / cnt, std = Math.sqrt(Math.max(0, sum2 / cnt - mean * mean));
    return [data[k] / 255, data[k + 1] / 255, data[k + 2] / 255, std, mean];
  };
}

export function addShirtFlutter(model, { hemY, shoulderY, centreX }) {
  const meshes = [];
  model.traverse((o) => { if (o.isSkinnedMesh && o.material?.map) meshes.push(o); });
  const uniforms = { uWind: { value: 0 }, uTime: { value: 0 }, uDir: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3() } };
  let flutterVerts = 0;
  for (const mesh of meshes) {
    const sample = textureSampler(mesh.material.map);
    const geo = mesh.geometry, pos = geo.attributes.position, uv = geo.attributes.uv;
    if (!sample || !uv) continue;
    const w = new Float32Array(pos.count), side = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      mesh.getVertexPosition(i, tmpV);
      tmpV.applyMatrix4(mesh.matrixWorld);
      const y = tmpV.y;
      if (y > shoulderY || y < hemY - 0.06) continue;
      const [r, g, b, std, mean] = sample(uv.getX(i), uv.getY(i));
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (r + g + b) / 3;
      const sat = mx > 0 ? (mx - mn) / mx : 0;
      if (sat > 0.28 || lum > 0.72) continue; // skin / white tee
      if (std < 0.07 && mean < 0.3) continue;  // flat dark denim (jeans), not plaid
      // lower = freer; shoulders pinned
      const h = 1 - THREE.MathUtils.smoothstep(y, hemY, hemY + (shoulderY - hemY) * 0.75);
      // open front edges move more than the back
      const sideAmt = Math.min(1, Math.abs(tmpV.x - centreX) / 0.25);
      w[i] = h * (0.55 + 0.45 * sideAmt);
      side[i] = Math.sign(tmpV.x - centreX) * Math.min(1, Math.abs(tmpV.x - centreX) / 0.12);
      if (w[i] > 0.05) flutterVerts++;
    }
    geo.setAttribute('aFlutter', new THREE.BufferAttribute(w, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    const mat = mesh.material;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aFlutter, aSide;\nuniform float uWind, uTime;\nuniform vec3 uDir, uLift, uSide;')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          if (aFlutter > 0.0) {
            float ph = uTime * 11.0 + transformed.y * 9.0 + transformed.x * 7.0;
            float wave = 0.65 + 0.35 * sin(ph) + 0.15 * sin(ph * 2.3 + 1.7);
            float swing = sin(ph * 0.8 + aSide * 1.3);
            transformed += (uDir * wave + uLift * (0.5 + 0.5 * sin(ph * 0.7)) + uSide * aSide * (0.6 + 0.4 * swing)) * aFlutter * uWind;
          }`);
    };
    mat.customProgramCacheKey = () => 'cruz-flutter';
    mat.needsUpdate = true;
    mesh.userData.flutter = true;
  }
  return { uniforms, meshes, flutterVerts };
}

// Per frame: wind strength from running speed / air time, expressed in each mesh's local units.
const inv = new THREE.Matrix4(), dirW = new THREE.Vector3(), liftW = new THREE.Vector3(), sideW = new THREE.Vector3();
export function updateShirtFlutter(state, model, { time, wind }) {
  if (!state) return;
  state.uniforms.uTime.value = time;
  state.uniforms.uWind.value = wind;
  const mesh = state.meshes[0];
  if (!mesh) return;
  // backwards relative to Cruz (he faces -Z in the world), metres
  model.updateWorldMatrix(true, false);
  const q = model.getWorldQuaternion(new THREE.Quaternion());
  dirW.set(0, 0, -0.12).applyQuaternion(q);   // his local -Z = behind him
  liftW.set(0, 0.035, 0);
  sideW.set(0.05, 0, 0);                       // open front panels swing outward (world X; aSide carries the sign)
  inv.copy(mesh.matrixWorld).invert();
  const m3 = new THREE.Matrix3().setFromMatrix4(inv);
  state.uniforms.uDir.value.copy(dirW).applyMatrix3(m3);
  state.uniforms.uLift.value.copy(liftW).applyMatrix3(m3);
  state.uniforms.uSide.value.copy(sideW).applyMatrix3(m3);
}

export function cruzRegions(model) {
  const box = skinnedBounds(model);
  const H = box.max.y - box.min.y;
  return { hemY: box.min.y + H * 0.43, shoulderY: box.min.y + H * 0.74, centreX: (box.min.x + box.max.x) / 2 };
}
