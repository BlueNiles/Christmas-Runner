// The end of a "Race home": the whole family waits in the front yard of the family house,
// standing together in their groups and cheering, and Perro trots out of the front door to
// sit by Chloe's grave. Everything lives in the landmark's own frame (local +x points from
// the track towards the house front, z runs along the street), so it works on either side.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeArmsUpClip } from './cheerpose.js';

// Who stands with whom. Heights are for the yard (the runners are all one size in the race).
export const YARD_GROUPS = [
  [{ id: 'Pillo' }],
  [{ id: 'Lupe', h: 1.82 }, { id: 'Hoka', h: 1.66 }],
  [{ id: 'Abel', h: 1.8 }, { id: 'L', h: 1.22, kid: true }, { id: 'Cruz', h: 1.12, kid: true }, { id: 'Maria', h: 1.64 }],
  [{ id: 'Isaiah', h: 1.82 }, { id: 'Hannia', h: 1.63 }],
  [{ id: 'Nicole', h: 1.66 }],
  [{ id: 'Rico', h: 1.8 }],
  [{ id: 'Miles', h: 1.72 }],
];
export const YARD_IDS = YARD_GROUPS.flat().map((m) => m.id);

const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
// Keep a figure's head turned (at most ~12°) towards where their body faces: the street.
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _v = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
function faceStreet(f) {
  const h = f.head; if (!h || !h.parent) return;
  h.parent.updateWorldMatrix(true, false);
  h.parent.getWorldQuaternion(_qp);
  _q.copy(_qp).multiply(h.quaternion);
  _v.set(0, 0, 1).applyQuaternion(_q); const yawH = Math.atan2(_v.x, _v.z);
  f.holder.getWorldQuaternion(_qy); _v.set(0, 0, 1).applyQuaternion(_qy); const yawB = Math.atan2(_v.x, _v.z);
  let d = yawB - yawH; d = Math.atan2(Math.sin(d), Math.cos(d));
  const lim = 0.21; if (Math.abs(d) <= lim) return;
  d -= Math.sign(d) * lim;
  _qy.setFromAxisAngle(_Y, d);
  _q.premultiply(_qy);
  h.quaternion.copy(_qp.invert().multiply(_q));
}
const isCheer = (cl) => /cheer|celebrat|victory|happy/i.test(cl.name);

export class Finale {
  constructor({ landmark, characters, makeSitClip, inPlaceJump, perroURL }) {
    this.landmark = landmark; this.characters = characters;
    this.makeSitClip = makeSitClip; this.inPlaceJump = inPlaceJump; this.perroURL = perroURL;
    this.loads = new Map();   // id -> Promise<gltf>
    this.group = null; this.figures = []; this.on = false; this.t = 0;
    this.slots = new Map();   // id -> {x, z, yaw} in the landmark's frame
  }

  _load(id, url) {
    if (!this.loads.has(id)) {
      this.loads.set(id, new Promise((res) => new GLTFLoader().load(url, res, undefined, () => res(null))));
    }
    return this.loads.get(id);
  }
  // fetch the family's models one after another in the background during the race
  async preload(skip) {
    if (this._preloading) return;
    this._preloading = true;
    for (const id of [...YARD_IDS, 'Perro']) {
      if (id === skip || !this.characters[id]) continue;
      await this._load(id, id === 'Perro' ? this.perroURL : this.characters[id].url);
    }
  }

  // yard spots, in the landmark's frame
  layout() {
    const L = this.landmark, front = L.frontX, fence = front - 6;
    const grave = L.chloe ? L.chloe.position : new THREE.Vector3(front - 2, 0, -8);
    const half = L.halfLen - 0.6;
    // walk along the yard from the far end, skipping the grave's patch
    const gs = Math.sign(grave.z) || -1;        // which end the grave is at
    const start = -gs * half, dir = gs;        // begin at the other end, head towards the grave
    const rows = [];
    let z = start;
    const groups = YARD_GROUPS;
    const widths = groups.map((g) => (g.length === 1 ? 0.6 : g.some((m) => m.kid) ? 1.7 : 1.0));
    const total = widths.reduce((a, b) => a + b, 0);
    const room = Math.abs((grave.z - gs * 2.2) - start);   // keep Chloe's patch clear
    const gap = Math.max(0.55, (room - total) / (groups.length - 1));
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi], w = widths[gi];
      const cz = z + dir * w / 2;
      const depth = fence + 2.9 + (gi % 2 ? 0.45 : -0.15) + (rand() - 0.5) * 0.3; // not quite in a line
      const face = -Math.PI / 2;                  // towards the street
      if (g.length === 1) {
        rows.push({ id: g[0].id, h: g[0].h, x: depth, z: cz, yaw: face + (rand() - 0.5) * 0.35 });
      } else if (g.some((m) => m.kid)) {
        // mum and dad side by side, the two kids just in front of them
        const [dad, k1, k2, mum] = g;
        rows.push({ id: dad.id, h: dad.h, x: depth, z: cz - dir * 0.42, yaw: face - dir * 0.18 });
        rows.push({ id: mum.id, h: mum.h, x: depth, z: cz + dir * 0.42, yaw: face + dir * 0.18 });
        rows.push({ id: k1.id, h: k1.h, x: depth - 0.85, z: cz - dir * 0.4, yaw: face + (rand() - 0.5) * 0.3, kid: true });
        rows.push({ id: k2.id, h: k2.h, x: depth - 0.8, z: cz + dir * 0.38, yaw: face + (rand() - 0.5) * 0.3, kid: true });
      } else {
        // a couple: close together, turned a little towards each other
        rows.push({ id: g[0].id, h: g[0].h, x: depth, z: cz - dir * 0.36, yaw: face - dir * 0.3 });
        rows.push({ id: g[1].id, h: g[1].h, x: depth + 0.05, z: cz + dir * 0.36, yaw: face + dir * 0.3 });
      }
      z += dir * (w + gap);
    }
    this.slots = new Map(rows.map((r) => [r.id, r]));
    // the camera spot (across the street) and what it looks at: the middle of the crowd
    const zs = rows.map((r) => r.z);
    this.view = { camX: -0.6, camY: 4.0, lookX: fence + 2.9, lookY: 0.8, graveX: grave.x, fence,
      zA: Math.min(...zs, grave.z) + 2.2, zB: Math.max(...zs, grave.z) - 2.2, grave: grave.z };
    return rows;
  }

  _figure(gltf, spec) {
    const model = gltf.scene;
    model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    model.scale.setScalar(1); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);
    let bb = new THREE.Box3().setFromObject(model);
    model.scale.setScalar((spec.h || 1.75) / (bb.getSize(new THREE.Vector3()).y || 1));
    bb = new THREE.Box3().setFromObject(model);
    const c = bb.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -bb.min.y, -c.z);
    const holder = new THREE.Group();
    holder.add(model);
    holder.position.set(spec.x, 0, spec.z);
    holder.rotation.y = spec.yaw;
    model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); }); // back to the rest pose first
    const mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations || [];
    // The Meshy idle looks around (head turned up to ~100° away); in the yard everyone
    // looks out at the street, so drop the neck and head turns and keep the rest-pose head.
    const rawIdle = clips.find((c) => /idle/i.test(c.name));
    const idleClip = rawIdle && new THREE.AnimationClip(rawIdle.name, rawIdle.duration,
      rawIdle.tracks.filter((t) => !/(Neck|Head)\.quaternion$/.test(t.name)));
    const jumpClip = clips.find((c) => /jump/i.test(c.name) && !isCheer(c));
    let cheerClip = clips.find(isCheer);
    const act = {};
    if (idleClip) act.idle = mixer.clipAction(idleClip);
    if (jumpClip) {
      let hips = null; model.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
      act.joy = mixer.clipAction(this.inPlaceJump(jumpClip, hips?.position.toArray()));
      act.joy.setLoop(THREE.LoopOnce, 1); act.joy.clampWhenFinished = true;
    }
    if (cheerClip) {
      if (cheerClip.duration > 6.5) { cheerClip = cheerClip.clone(); cheerClip.duration = 6.5; cheerClip.trim(); }
      act.cheer = mixer.clipAction(cheerClip); act.cheer.setLoop(THREE.LoopOnce, 1); act.cheer.clampWhenFinished = true;
    } else {
      const up = makeArmsUpClip(model, idleClip);   // hands up, built from their own idle
      if (up) { act.cheer = mixer.clipAction(up); act.cheer.setLoop(THREE.LoopOnce, 1); act.cheer.clampWhenFinished = true; }
    }
    let head = null; model.traverse((o) => { if (!head && o.isBone && /Head$/.test(o.name)) head = o; });
    const f = { id: spec.id, holder, model, mixer, act, head, cur: null, wait: 0.2 + rand() * 1.6, kid: spec.kid };
    this._play(f, 'idle', 0);
    if (act.idle) act.idle.time = rand() * act.idle.getClip().duration; // not all in step
    return f;
  }

  _play(f, name, fade = 0.3) {
    const next = f.act[name] || f.act.idle;
    if (!next || next === f.cur) { if (next && name !== 'idle') next.reset().play(); return; }
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (f.cur) f.cur.fadeOut(fade);
    f.cur = next; f.state = name;
  }

  // build the scene in the yard; `skip` is the runner's own character (they walk in)
  start(skip) {
    this.stop();
    const L = this.landmark;
    if (!L.ready) return false;
    L.forceChloe = true; L.place(); L.manual = true;
    if (L.chloe) L.chloe.userData.setGlow?.(true);
    this.group = new THREE.Group(); this.group.name = 'finale';
    L.root.add(this.group);
    this.on = true; this.t = 0; this.figures = []; this.perro = null;
    const rows = this.layout();
    for (const spec of rows) {
      if (spec.id === skip || !this.characters[spec.id]) continue;
      this._load(spec.id, this.characters[spec.id].url).then((g) => {
        if (!g || !this.on) return;
        const f = this._figure(g, spec);
        this.group.add(f.holder); this.figures.push(f);
      });
    }
    if (skip !== 'Perro') this._load('Perro', this.perroURL).then((g) => { if (g && this.on) this._setupPerro(g); });
    return true;
  }

  _setupPerro(gltf) {
    const model = gltf.scene;
    model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    model.scale.setScalar(1); model.position.set(0, 0, 0);
    let bb = new THREE.Box3().setFromObject(model);
    model.scale.setScalar(0.8 / (bb.getSize(new THREE.Vector3()).y || 1));
    bb = new THREE.Box3().setFromObject(model);
    const c = bb.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -bb.min.y, -c.z);
    const holder = new THREE.Group(); holder.add(model); holder.visible = false;
    const mixer = new THREE.AnimationMixer(model), clips = gltf.animations || [];
    const act = {};
    const run = clips.find((c) => /run|walk/i.test(c.name)), idle = clips.find((c) => /idle/i.test(c.name));
    if (run) act.run = mixer.clipAction(run);
    if (idle) act.idle = mixer.clipAction(idle);
    const sit = this.makeSitClip(model);
    if (sit) { act.sit = mixer.clipAction(sit); act.sit.setLoop(THREE.LoopOnce, 1); act.sit.clampWhenFinished = true; }
    this.group.add(holder);
    this.perro = { holder, model, mixer, act, cur: null, phase: 'wait' };
  }

  // Perro's walk: from just outside the front door to beside Chloe's grave
  _perroPath() {
    const L = this.landmark, ex = L.doorExit(); if (!ex) return null;
    const inv = L.root.worldToLocal.bind(L.root);
    const door = inv(ex.position.clone());
    const sit = L.chloeSit.clone(), stone = L.chloeStone.clone();
    return { door, sit, stone, mid: new THREE.Vector3((door.x + sit.x) / 2 - 0.8, 0, (door.z + sit.z) / 2) };
  }

  update(dt) {
    if (!this.on) return;
    this.t += dt;
    for (const f of this.figures) {
      f.mixer.update(dt);
      faceStreet(f);
      f.wait -= dt;
      if (f.wait <= 0) {
        if (f.state === 'idle') {
          // celebrate: their own cheer if they have one, otherwise a jump for joy
          const useCheer = !!f.act.cheer; // (a jump on the spot just looks like crouching, so cheers only)
          if (!useCheer) { f.wait = 3; continue; }
          this._play(f, 'cheer', 0.2);
          const a = f.act.cheer;
          f.wait = a ? a.getClip().duration / Math.max(0.01, a.getEffectiveTimeScale()) : 1;
        } else {
          // keep cheering the whole time: start the cheer again straight away
          const a = f.act.cheer;
          if (a) { a.reset().play(); f.wait = a.getClip().duration / Math.max(0.01, a.getEffectiveTimeScale()); }
          else { this._play(f, 'idle', 0.35); f.wait = 3; }
        }
      }
    }
    // Chloe's grave glows softly
    const ch = this.landmark.chloe;
    if (ch?.userData.halo) { const k = 0.85 + Math.sin(this.t * 2.2) * 0.15; ch.userData.halo.material.opacity = 0.75 * k; ch.userData.halo.scale.set(2.6 * k, 2.2 * k, 1); }
    this._updatePerro(dt);
  }

  _updatePerro(dt) {
    const P = this.perro; if (!P) return;
    P.mixer.update(dt);
    const L = this.landmark;
    const play = (n) => { const a = P.act[n]; if (!a || a === P.cur) return; a.reset().fadeIn(0.25).play(); if (P.cur) P.cur.fadeOut(0.25); P.cur = a; };
    if (P.phase === 'wait' && this.t > 3.2) { L.openDoor(); P.phase = 'door'; P.t = 0; }
    else if (P.phase === 'door' && (P.t += dt) > 0.5) {
      P.path = this._perroPath(); if (!P.path) { P.phase = 'done'; return; }
      P.holder.visible = true; P.holder.position.copy(P.path.door); P.phase = 'walk'; P.u = 0;
      P.len = P.path.door.distanceTo(P.path.mid) + P.path.mid.distanceTo(P.path.sit);
      play('run'); if (P.act.run) P.act.run.timeScale = 0.75;
    } else if (P.phase === 'walk') {
      P.u = Math.min(1, P.u + dt * 2.6 / P.len);
      const a = P.path.door, b = P.path.mid, c = P.path.sit, u = P.u;
      const x = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * b.x + u * u * c.x;
      const z = (1 - u) * (1 - u) * a.z + 2 * (1 - u) * u * b.z + u * u * c.z;
      const dx = x - P.holder.position.x, dz = z - P.holder.position.z;
      if (dx * dx + dz * dz > 1e-7) P.holder.rotation.y = Math.atan2(dx, dz);
      P.holder.position.set(x, 0, z);
      if (P.u >= 1) { P.phase = 'turn'; P.t = 0; L.closeDoor(); }
    } else if (P.phase === 'turn') {
      const st = P.path.stone, want = Math.atan2(st.x - P.holder.position.x, st.z - P.holder.position.z);
      let d = want - P.holder.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      P.holder.rotation.y += d * Math.min(1, dt * 5);
      if ((P.t += dt) > 0.5) { play('sit'); P.phase = 'sit'; }
    }
  }

  // where the runner should stand (in world space) and face
  runnerSpot(id) {
    const L = this.landmark;
    let s = this.slots.get(id);
    if (id === 'Perro' && L.chloeSit) s = { x: L.chloeSit.x, z: L.chloeSit.z, yaw: 0, perro: true };
    if (!s) { // not one of the family groups: stand at the front of the crowd
      const v = this.view; s = { x: v.lookX - 1.4, z: (v.zA + v.zB) / 2, yaw: -Math.PI / 2 };
    }
    L.root.updateMatrixWorld(true);
    const p = L.root.localToWorld(new THREE.Vector3(s.x, 0, s.z));
    return { pos: p, yaw: s.yaw + L.root.rotation.y, h: s.h, perro: !!s.perro,
      stone: L.chloeStone ? L.root.localToWorld(L.chloeStone.clone()) : null };
  }
  // Across the street, looking into the yard. While the runner comes in it follows them;
  // then it drifts slowly along the family, ending on Perro and Chloe.
  camera(focusWorld, since) {
    const L = this.landmark, v = this.view; L.root.updateMatrixWorld(true);
    let z, g = 0;
    if (focusWorld) z = L.root.worldToLocal(focusWorld.clone()).z;
    else {
      // first along to the far end of the crowd, then all the way back to Chloe's grave
      const ease = (u) => 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, u)) * Math.PI);
      const graveEnd = Math.abs(v.grave - v.zA) < Math.abs(v.grave - v.zB) ? v.zA : v.zB, farEnd = graveEnd === v.zA ? v.zB : v.zA;
      const atGrave = v.grave + Math.sign(farEnd - graveEnd) * 1.0;
      z = since < 4.5 ? this._from + (farEnd - this._from) * ease(since / 4.5) : farEnd + (atGrave - farEnd) * ease((since - 4.5) / 7);
      g = ease((since - 7.5) / 4);   // and at the end, in a little closer on Perro and Chloe
    }
    z = Math.min(v.zB + 1.5, Math.max(v.zA - 1.5, z));
    if (focusWorld) this._from = z;
    // the last shot: close on Chloe's glowing grave with Perro sitting beside her
    const gs = Math.sign(v.grave) || 1;
    const cam = new THREE.Vector3(v.camX, v.camY, z + 0.01).lerp(new THREE.Vector3(v.graveX - 4.6, 2.0, v.grave + gs * 2.2), g);
    const look = new THREE.Vector3(v.lookX, v.lookY, z).lerp(new THREE.Vector3(v.graveX - 0.2, 0.45, v.grave - gs * 0.6), g);
    return { pos: L.root.localToWorld(cam), look: L.root.localToWorld(look) };
  }

  stop() {
    this.on = false;
    const L = this.landmark;
    if (this.group) { this.group.parent?.remove(this.group); this.group = null; }
    for (const f of this.figures) f.mixer.stopAllAction();
    this.figures = []; this.perro = null;
    if (L.forceChloe) { L.forceChloe = false; L.manual = false; if (L.chloe) L.chloe.userData.setGlow?.(false); L.place(); }
  }
}
