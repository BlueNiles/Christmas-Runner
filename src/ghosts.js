// Ghost runners: during a party race, the other players appear as see-through copies of
// their runner, with their name above, at the spot they've reached on the (shared) track.
// Positions arrive about 5 times a second; in between, ghosts keep running at their last
// speed so they move smoothly. Only the nearest few are drawn, to keep phones fast.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const MAX_SHOWN = 4, RANGE = 70; // metres ahead/behind

export class Ghosts {
  constructor(scene, { characters, defaultHeight, rotY = 0, laneX }) {
    this.scene = scene; this.characters = characters; this.defaultHeight = defaultHeight; this.rotY = rotY; this.laneX = laneX;
    this.types = new Map();  // runner id -> Promise<{scene, run clip}>
    this.ghosts = new Map(); // uid -> ghost
    this.loader = new GLTFLoader();
    this.last = performance.now();
  }

  // Start loading the runners the other players picked (during the countdown).
  preload(ids) { for (const id of ids) this._type(id); }

  _type(id) {
    if (!this.characters[id]) id = Object.keys(this.characters)[0];
    if (!this.types.has(id)) {
      this.types.set(id, this.loader.loadAsync(this.characters[id].url).then((g) => {
        const clips = g.animations || [];
        const run = clips.find((c) => /run|sprint|jog/i.test(c.name)) || clips[0] || null;
        // see-through materials, shared by every ghost of this runner
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.frustumCulled = false;
          o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
            const c = m.clone(); c.transparent = true; c.opacity = 0.6; c.depthWrite = false;
            if (c.emissive) { c.emissive = new THREE.Color(0x9fd8ff); c.emissiveIntensity = 0.45; } // a soft ghostly glow
            return c;
          });
          if (o.material.length === 1) o.material = o.material[0];
        });
        return { scene: g.scene, run, height: this.characters[id].height || this.defaultHeight };
      }).catch(() => null));
    }
    return this.types.get(id);
  }

  _make(uid, info) {
    const g = { uid, runner: info.runner, root: new THREE.Group(), ready: false, d: info.d, dShown: info.d, speed: 15, lastD: info.d, lastT: performance.now(), x: this.laneX(info.lane ?? 1), y: 0 };
    g.root.visible = false;
    g.tag = nameTag(info.name);
    g.root.add(g.tag);
    this.scene.add(g.root);
    this._type(info.runner).then((t) => {
      if (!t || !this.ghosts.has(uid)) return;
      const model = cloneSkinned(t.scene);
      const inner = new THREE.Group(); inner.add(model);
      let bb = new THREE.Box3().setFromObject(model);
      model.scale.setScalar(t.height / (bb.getSize(new THREE.Vector3()).y || 1));
      bb = new THREE.Box3().setFromObject(model);
      const c = bb.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -bb.min.y, -c.z);
      inner.rotation.y = this.rotY;
      g.root.add(inner);
      g.tag.position.y = t.height + 0.45;
      if (t.run) { g.mixer = new THREE.AnimationMixer(model); g.mixer.clipAction(t.run).play(); }
      g.ready = true;
    });
    this.ghosts.set(uid, g);
    return g;
  }

  // others: [{uid, name, runner, d, lane, y, a}] from the room; myD: my distance; startD: race start
  update(others, myD, startD) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const seen = new Set();
    for (const o of others) {
      seen.add(o.uid);
      const g = this.ghosts.get(o.uid) || this._make(o.uid, o);
      if (o.d !== g.lastD) {
        const span = (now - g.lastT) / 1000;
        if (span > 0.05) g.speed = THREE.MathUtils.clamp((o.d - g.lastD) / span, 0, 45);
        g.lastD = o.d; g.lastT = now;
      }
      g.alive = o.a !== false;
      // keep running at the last known speed until the next update (but not for long)
      const ahead = g.alive ? g.speed * Math.min(0.6, (now - g.lastT) / 1000) : 0;
      const target = o.d + ahead;
      g.dShown += (target - g.dShown) * Math.min(1, dt * 8);
      g.x += (this.laneX(o.lane ?? 1) - g.x) * Math.min(1, dt * 10);
      g.y += ((o.y || 0) - g.y) * Math.min(1, dt * 12);
      g.gap = g.dShown - myD;
    }
    for (const [uid, g] of this.ghosts) if (!seen.has(uid)) { this.scene.remove(g.root); this.ghosts.delete(uid); }
    // show the nearest few that are close by
    const near = [...this.ghosts.values()].filter((g) => g.ready && g.alive && Math.abs(g.gap) < RANGE)
      .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap)).slice(0, MAX_SHOWN);
    for (const g of this.ghosts.values()) g.root.visible = near.includes(g);
    for (const g of near) {
      g.root.position.set(g.x, g.y, -(startD + g.dShown));
      g.mixer?.update(dt * Math.max(0.6, Math.min(2, g.speed / 15)));
    }
  }

  clear() { for (const g of this.ghosts.values()) this.scene.remove(g.root); this.ghosts.clear(); }
  get info() { return [...this.ghosts.values()].map((g) => ({ uid: g.uid, ready: g.ready, visible: g.root.visible, d: Math.round(g.dShown), z: Math.round(g.root.position.z) })); }
}

function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '800 34px system-ui, sans-serif';
  const w = Math.min(248, g.measureText(name).width + 36);
  g.fillStyle = 'rgba(20,12,40,0.75)';
  g.beginPath(); g.roundRect?.((256 - w) / 2, 6, w, 52, 26); if (!g.roundRect) g.rect((256 - w) / 2, 6, w, 52); g.fill();
  g.fillStyle = '#ffd23f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 128, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  // same size on screen however far away the ghost is, so names stay readable
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.2, 0.05, 1);
  s.renderOrder = 10;
  return s;
}
