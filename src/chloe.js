// In memory of Chloe. An old-fashioned grave in the family yard: a mound of dirt with a
// weathered, leaning headstone, dressed for Day of the Dead with marigolds, petals and
// candles. Local frame: +z points to the street, the headstone stands at the far (house) end.
import * as THREE from 'three';
import * as P from './props.js';

function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function stoneTexture(w, h, r) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8b83'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { // grain
    const v = 110 + r() * 70 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.25 + r() * 0.3})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  for (let i = 0; i < 14; i++) { // lichen and weathering stains
    const x = r() * w, y = r() * h, rad = 6 + r() * 22;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const col = r() < 0.5 ? '120,130,90' : '70,66,60';
    grd.addColorStop(0, `rgba(${col},0.35)`); grd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return c;
}

function faceTexture() {
  const r = rand(14022022), W = 320, H = 440;
  const c = stoneTexture(W, H, r), g = c.getContext('2d');
  // carved lettering: a dark groove with a light lower edge, like chiselled stone
  const carve = (text, y, size, spacing = 0) => {
    g.font = `700 ${size}px Georgia, 'Times New Roman', serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    g.fillStyle = 'rgba(235,230,220,0.55)'; g.fillText(text, W / 2 + 1.5, y + 2);
    g.fillStyle = 'rgba(38,34,30,0.92)'; g.fillText(text, W / 2, y);
  };
  // a carved border following the rounded top
  g.strokeStyle = 'rgba(40,36,32,0.55)'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(26, H - 30); g.lineTo(26, 160); g.arc(W / 2, 160, W / 2 - 26, Math.PI, 0); g.lineTo(W - 26, H - 30); g.stroke();
  g.strokeStyle = 'rgba(235,230,220,0.35)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(29, H - 30); g.lineTo(29, 162); g.arc(W / 2, 162, W / 2 - 29, Math.PI, 0); g.lineTo(W - 29, H - 30); g.stroke();
  // a little carved paw print up top
  const paw = (x, y, s) => {
    g.fillStyle = 'rgba(38,34,30,0.85)';
    g.beginPath(); g.ellipse(x, y + s * 0.5, s * 0.55, s * 0.45, 0, 0, 7); g.fill();
    for (const [dx, dy] of [[-0.62, -0.25], [-0.22, -0.62], [0.22, -0.62], [0.62, -0.25]]) { g.beginPath(); g.ellipse(x + dx * s, y + dy * s, s * 0.2, s * 0.26, 0, 0, 7); g.fill(); }
  };
  paw(W / 2, 110, 30);
  carve('CHLOE', 220, 76, 6);
  carve('2/14/2022', 305, 44, 2);
  // chips and cracks from the years
  g.strokeStyle = 'rgba(40,36,32,0.5)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(W - 40, 60); g.lineTo(W - 62, 96); g.lineTo(W - 58, 130); g.stroke();
  g.beginPath(); g.moveTo(40, H - 60); g.lineTo(62, H - 84); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.3, 'rgba(255,190,90,.6)'); gr.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

export function makeChloeGrave() {
  const root = new THREE.Group();
  root.name = 'ChloeGrave';
  const r = rand(2142022);

  // the mound: a long, lumpy heap of turned earth, settled a little at the edges
  const mound = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = mound.attributes.position, col = [];
  const dirt = new THREE.Color(0x5b3a22), dark = new THREE.Color(0x3e2716), light = new THREE.Color(0x7a5434), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 1 + (Math.sin(x * 9.1 + z * 4.3) + Math.sin(z * 11.7 - x * 3.1) + Math.sin((x + z) * 17.3)) * 0.045 + (r() - 0.5) * 0.06;
    pos.setXYZ(i, x * n, y * (0.85 + 0.25 * n), z * n);
    tmp.copy(dirt).lerp(r() < 0.5 ? dark : light, r() * 0.6);
    col.push(tmp.r, tmp.g, tmp.b);
  }
  mound.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  mound.computeVertexNormals();
  const earth = new THREE.MeshLambertMaterial({ vertexColors: true });
  const heap = new THREE.Mesh(mound, earth);
  heap.scale.set(0.5, 0.3, 0.88);
  heap.position.set(0, -0.02, 0.05);
  root.add(heap);
  // loose clods round the edge, and a ring of field stones laid around it the way graves
  // were marked back then; all merged into one mesh so it costs a single draw
  const deco = new P.Geo();
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, sz = 0.04 + r() * 0.05;
    deco.add(P.SPH_LO, r() < 0.5 ? 0x4a2f1c : 0x6a4529, [Math.cos(a) * (0.5 + r() * 0.12), sz * 0.3, 0.05 + Math.sin(a) * (0.86 + r() * 0.12)], [sz, sz * 0.7, sz], [r() * 3, r() * 3, r() * 3]);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + r() * 0.1, sz = 0.06 + r() * 0.04;
    deco.add(P.SPH_LO, i % 3 ? 0x9a958a : 0x8a857a, [Math.cos(a) * 0.62, sz * 0.45, 0.05 + Math.sin(a) * 1.02], [sz * 1.3, sz * 0.8, sz], [r(), r() * 3, r()]);
  }
  // the headstone: rounded top, weathered, leaning a little the way old ones do
  const W = 0.74, Hs = 0.66, R = W / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-R, 0); shape.lineTo(-R, Hs); shape.absarc(0, Hs, R, Math.PI, 0, true); shape.lineTo(R, 0); shape.lineTo(-R, 0);
  const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.13, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 18 });
  slab.translate(0, 0, -0.065);
  const sideTex = new THREE.CanvasTexture(stoneTexture(128, 128, rand(77)));
  sideTex.colorSpace = THREE.SRGBColorSpace; sideTex.wrapS = sideTex.wrapT = THREE.RepeatWrapping; sideTex.repeat.set(3, 3);
  const stone = new THREE.Mesh(slab, new THREE.MeshLambertMaterial({ map: sideTex, color: 0xc4c0b8, emissive: 0xffffff, emissiveMap: sideTex, emissiveIntensity: 0.18 }));
  const head = new THREE.Group();
  head.add(stone);
  // engraved face
  const faceW = W, faceH = Hs + R;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), (() => { const t = faceTexture(); return new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3, transparent: true, alphaTest: 0.5 }); })());
  // trim the plane to the stone's rounded outline with an alpha mask
  const mc = document.createElement('canvas'); mc.width = 320; mc.height = 440;
  const mg = mc.getContext('2d'); mg.fillStyle = '#000'; mg.fillRect(0, 0, 320, 440); mg.fillStyle = '#fff';
  mg.beginPath(); mg.moveTo(0, 440); mg.lineTo(0, 160); mg.arc(160, 160, 160, Math.PI, 0); mg.lineTo(320, 440); mg.fill();
  face.material.alphaMap = new THREE.CanvasTexture(mc);
  face.position.set(0, faceH / 2, 0.088);
  head.add(face);
  // moss creeping up the foot of the stone
  const moss = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.07, 0.19), new THREE.MeshLambertMaterial({ color: 0x55703a }));
  moss.position.set(0, 0.02, 0); head.add(moss);
  head.position.set(0, -0.04, -0.98);
  head.rotation.set(-0.07, 0.05, 0.05);
  root.add(head);

  // Day of the Dead: marigolds at the stone, petals on the earth, candles burning
  const potG = P.marigoldPotGeo(), candleG = P.candleGeo();
  for (const x of [-0.62, 0.62]) deco.add(potG, null, [x, 0, -0.95], [0.55, 0.55, 0.55]);
  const petals = [0xff9a0a, 0xffb81c, 0xff7a00], _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 70; i++) {
    const u = r() * Math.PI * 2, v = r() * 0.8;
    // lie each petal flat on the mound's surface
    const lx = Math.cos(u) * Math.sin(v * Math.PI / 2), lz = Math.sin(u) * Math.sin(v * Math.PI / 2), ly = Math.cos(v * Math.PI / 2);
    _n.set(lx / 0.5, ly / 0.3, lz / 0.88).normalize();
    _e.setFromQuaternion(_q.setFromUnitVectors(up, _n));
    deco.add(P.SPH_LO, petals[i % 3], [lx * 0.5, ly * 0.3 - 0.005, 0.05 + lz * 0.88], [0.035, 0.008, 0.03], [_e.x, _e.y, _e.z]);
  }
  const candles = [];
  for (const [x, z, sc] of [[-0.42, -0.62, 0.7], [0.44, -0.6, 0.6], [0.5, 0.85, 0.7]]) {
    deco.add(candleG, null, [x, 0, z], [sc, sc, sc]);
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc46a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.position.set(x, 0.43 * sc, z); g.scale.set(0.45, 0.45, 1); root.add(g);
    candles.push(g);
  }
  root.add(new THREE.Mesh(deco.build(), P.litVC));
  root.userData.candles = candles;
  // a soft warm glow over her grave and a little light on it, for the family gathering
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(0, 0.75, -0.45); halo.scale.set(2.6, 2.2, 1); halo.visible = false; root.add(halo);
  root.userData.halo = halo;
  // (no extra light: a point light would make every material in the street heavier to draw)
  root.userData.setGlow = (on) => {
    halo.visible = on;
    stone.material.emissiveIntensity = on ? 0.5 : 0.18; face.material.emissiveIntensity = on ? 0.62 : 0.3;
    candles.forEach((g) => { g.material.opacity = on ? 1 : 0.85; });
  };
  root.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = true; } });
  return root;
}

// make the candle glows flicker a little
export function flickerChloe(root, t) {
  const c = root?.userData.candles; if (!c) return;
  c.forEach((g, i) => { const k = 0.85 + Math.sin(t * 13 + i * 2.1) * 0.08 + Math.sin(t * 29 + i) * 0.07; g.scale.set(0.45 * k, 0.5 * k, 1); });
}
