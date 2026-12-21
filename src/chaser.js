// Perro the chihuahua as the house's guard dog: when a runner comes back out of the
// family house, Perro runs out of the door after them, barking, and chases them down the
// track a couple of metres behind, following their own trail (so he even hops where they
// jumped). Then he gives up: turns toward the fence on the house's side, hops over it
// onto the sidewalk and trots back home.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addSpaceGear } from './spacegear.js';

export class Chaser {
  constructor(scene, { url, height = 0.8, fenceX = 9.6 }) {
    this.fenceX = fenceX;
    this.root = new THREE.Group();
    this.root.visible = false;
    this.root.name = 'PerroChaser';
    scene.add(this.root);
    this.ready = false;
    this.active = false;
    this.trail = [];
    this.onBark = null;
    new GLTFLoader().loadAsync(url).then((g) => {
      const model = g.scene;
      model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; } });
      const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
      model.scale.setScalar(height / (size.y || 1));
      // the dog faces +Z in its file; the track runs toward -Z
      const inner = new THREE.Group();
      inner.rotation.y = Math.PI;
      inner.add(model);
      this.root.add(inner);
      this.root.updateMatrixWorld(true);
      this.gear = addSpaceGear(model);
      this.mixer = new THREE.AnimationMixer(model);
      const clip = g.animations.find((a) => /run/i.test(a.name));
      if (clip) this.mixer.clipAction(clip).play();
      this.ready = true;
    }).catch((e) => console.warn('Perro (chaser) could not load', e));
  }

  // Start recording the runner's path at the door; Perro comes out `wait` seconds later.
  // door: { inside, exit } positions, side: +1 house on the right, -1 on the left.
  // behind: { x, z } start a chase from just behind the camera instead (after a stumble).
  start(now, { wait = 0.7, chase = 6.5, door = null, side = 1, behind = null } = {}) {
    if (!this.ready) return false;
    this.active = true;
    this.t0 = now + (behind ? 0 : wait);
    this.chase = chase;
    this.door = door;
    this.side = side;
    this.ret = null;
    this.pounce = null;
    this.gap = 1.6;
    this.catchRate = behind ? 1.1 : 0.45;
    this.trailT0 = now;
    this.trail.length = 0;
    if (behind) {
      // he comes tearing up the track from behind the camera and catches up
      this.trail.push({ t: now - 0.9, x: behind.x, y: 0, z: behind.z + 14 }, { t: now, x: behind.x, y: 0, z: behind.z });
      this.trailT0 = now - 0.9;
    }
    this.nextBark = this.t0 + 0.1;
    this.root.visible = false;
    return true;
  }
  // is he right behind the runner, still chasing?
  chasing(now) { return this.active && !this.ret && !this.pounce && now >= this.t0; }
  // the runner stumbled: he closes right in and keeps chasing a bit longer
  closeIn(now) {
    if (!this.chasing(now)) return;
    this.gap = 0.7;
    this.chase = Math.max(this.chase, now - this.t0 + 3.5);
    this.nextBark = now;
  }
  // caught! he leaps onto the runner
  catchRunner(now, x, z) {
    this.active = true;
    this.ret = null;
    this.pounce = { t: 0, x0: this.root.position.x, z0: this.root.position.z, x, z };
    this.root.visible = true;
    this.nextBark = now;
  }
  stop() {
    this.active = false;
    this.pounce = null;
    this.root.visible = false;
    this.trail.length = 0;
  }
  // Call every frame while running: where the runner is now.
  record(now, x, y, z) {
    if (!this.active) return;
    const last = this.trail[this.trail.length - 1];
    if (last && now - last.t < 1 / 90) return;
    this.trail.push({ t: now, x, y, z });
    if (this.trail.length > 1200) this.trail.splice(0, 300);
  }
  _at(t) {
    const tr = this.trail;
    if (!tr.length) return null;
    if (t <= tr[0].t) return tr[0];
    for (let i = tr.length - 1; i > 0; i--) {
      if (tr[i - 1].t <= t) {
        const a = tr[i - 1], b = tr[i], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      }
    }
    return tr[tr.length - 1];
  }
  update(dt, now, speed = 15, runnerZ = 0) {
    if (!this.active || !this.ready) return;
    const age = now - this.t0;
    if (age < 0) return;
    this.root.visible = true;
    if (this.pounce) {
      // leap onto the runner, then stay there yapping
      const P = this.pounce;
      P.t += dt;
      const u = Math.min(1, P.t / 0.4);
      this.root.position.set(P.x0 + (P.x - P.x0) * u, Math.sin(u * Math.PI) * 0.9 + (u >= 1 ? 0.3 : 0), P.z0 + (P.z - P.z0) * u);
      if (u < 1) this.root.rotation.y = Math.atan2(-(P.x - P.x0), -(P.z - P.z0));
      this.mixer?.update(dt * (u < 1 ? 1.2 : 0.4));
      this._bark(now);
      return;
    }
    this.mixer?.update(dt * (this.ret?.phase === 'home' ? 0.9 : 1.15));
    const face = (dx, dz) => { if (dx * dx + dz * dz > 1e-6) this.root.rotation.y = Math.atan2(-dx, -dz); };
    // 1) out of the front door: from just inside the doorway to the step
    const outT = 0.35;
    if (this.door && age < outT) {
      const k = age / outT, a = this.door.inside, b = this.door.exit;
      this.root.position.set(a.x + (b.x - a.x) * k, 0, a.z + (b.z - a.z) * k);
      face(b.x - a.x, b.z - a.z);
      this._bark(now);
      return;
    }
    // 2) the chase: a couple of metres behind the runner, on their exact path
    if (age < this.chase) {
      // he leaves the door well behind the runner and catches up to ~1.6 m
      const gapLag = this.gap / Math.max(5, speed);
      const startLag = this.t0 + (this.door ? outT : 0) - this.trailT0;
      const lag = Math.max(gapLag, startLag - (age - (this.door ? outT : 0)) * this.catchRate);
      const p = this._at(now - lag), q = this._at(now - lag - 0.08);
      if (!p) return;
      this.root.position.set(p.x, Math.max(0, p.y * 0.85), p.z);
      if (q) face(p.x - q.x, p.z - q.z);
      this._bark(now);
      return;
    }
    // 3) give up: put on a burst toward the fence on the house's side (ahead of the runner,
    //    where the chase camera can see him), hop over it onto the sidewalk, turn round and
    //    trot back home past the runner.
    const pos = this.root.position;
    if (!this.ret) {
      const walkX = this.side * (this.fenceX + 1.3);
      this.ret = { phase: 'veer', t: 0, x0: pos.x, dz0: pos.z - runnerZ, walkX };
    }
    const R = this.ret;
    R.t += dt;
    const ease = (u) => u * u * (3 - 2 * u);
    if (R.phase === 'veer') {
      const T = 1.5, u = Math.min(1, R.t / T);
      const x = R.x0 + (R.walkX - R.x0) * ease(u);
      const z = runnerZ + R.dz0 + (-7 - R.dz0) * ease(Math.min(1, u * 1.25)); // from behind to ~7 m ahead
      const cross = Math.abs(x - R.x0) / Math.max(1e-3, Math.abs(R.walkX - R.x0));
      const hop = cross > 0.6 && cross < 0.95 ? Math.sin(((cross - 0.6) / 0.35) * Math.PI) * 0.8 : 0;
      face(x - pos.x, z - pos.z);
      pos.set(x, hop, z);
      this._bark(now);
      if (u >= 1) { R.phase = 'turn'; R.t = 0; R.yaw0 = this.root.rotation.y; }
    } else if (R.phase === 'turn') {
      // stop and turn round to face back up the track (rotation PI faces +Z, toward the house)
      const u = Math.min(1, R.t / 0.3);
      let d = Math.PI - R.yaw0; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.root.rotation.y = R.yaw0 + d * ease(u);
      pos.y = 0;
      if (u >= 1) { R.phase = 'home'; R.t = 0; }
    } else {
      pos.z += 6 * dt;
      pos.x = R.walkX;
      this.root.rotation.y = Math.PI;
      if (R.t > 4) this.stop();
    }
  }
  _bark(now) {
    if (now >= this.nextBark) {
      this.nextBark = now + 0.45 + Math.random() * 0.7;
      this.onBark?.(this.root.position);
    }
  }
}

// Real bark: four short barks from a public-domain (CC0) small-dog recording, in one file.
let barkBuf = null, barkLoading = false;
const BARKS = [0, 0.30, 0.60, 0.90], BARK_LEN = 0.25;
export function loadBark(actx, url) {
  if (!actx || barkBuf || barkLoading) return;
  barkLoading = true;
  fetch(url).then((r) => r.arrayBuffer()).then((b) => actx.decodeAudioData(b)).then((buf) => { barkBuf = buf; })
    .catch((e) => { console.warn('bark sound unavailable', e); barkLoading = false; });
}
export function playBark(actx, { volume = 0.55 } = {}) {
  if (!actx) return;
  if (!barkBuf) { bark(actx); return; }
  const n = Math.random() < 0.55 ? 2 : 1; // a single yap or a quick "yap-yap"
  let at = actx.currentTime;
  for (let i = 0; i < n; i++) {
    const src = actx.createBufferSource(), g = actx.createGain();
    src.buffer = barkBuf;
    src.playbackRate.value = 1.08 + Math.random() * 0.14; // chihuahua-high, a little different each time
    g.gain.value = volume;
    src.connect(g); g.connect(actx.destination);
    src.start(at, BARKS[Math.floor(Math.random() * BARKS.length)], BARK_LEN);
    at += BARK_LEN / src.playbackRate.value + 0.03;
  }
}

// Fallback "yip-yip" made with Web Audio, used until the recording has loaded.
export function bark(actx, { volume = 0.12, double = Math.random() < 0.6 } = {}) {
  if (!actx) return;
  const one = (at, pitch) => {
    const t = actx.currentTime + at;
    const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.11);
    f.type = 'bandpass'; f.frequency.setValueAtTime(1500, t); f.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    // a burst of breathy noise for the "h" of the bark
    const len = Math.floor(actx.sampleRate * 0.06), nb = actx.createBuffer(1, len, actx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const ns = actx.createBufferSource(), ng = actx.createGain();
    ns.buffer = nb; ng.gain.value = volume * 0.5;
    o.connect(f); f.connect(g); g.connect(actx.destination);
    ns.connect(ng); ng.connect(f);
    o.start(t); o.stop(t + 0.15); ns.start(t);
  };
  one(0, 880 + Math.random() * 160);
  if (double) one(0.16, 980 + Math.random() * 160);
}
