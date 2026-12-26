// Sabotage for Play Together races: mystery boxes on the track give you an item to throw at
// the runner just ahead of you. Nothing knocks anyone out: a hit splats their screen, slows
// them, or drops something slippery in their lane. They get a second's warning to dodge, and
// a snow-globe shield blocks one hit.
//
// Room layout addition (Realtime Database, rooms/<CODE>):
//   meta.items  true/false                          items on for this room's races
//   hits   {<raceNo>: {<fromUid>_<n>: {to, item, s, at}}}     throws
//   hitres {<raceNo>: {<toUid>_<n>: {hit, r}}}                  what happened (hit|dodged|blocked)
import * as THREE from 'three';

// what each season throws
export const ITEMS = {
  web:       { icon: '\u{1F578}\u{FE0F}', name: 'spider web',  verb: 'tangled', kind: 'slow' },
  popper:    { icon: '\u{1F389}', name: 'party popper', verb: 'popped', kind: 'splat', color: '#ffcf4a' },
  confetti:  { icon: '\u{1F38A}', name: 'confetti blast', verb: 'blasted', kind: 'splat', color: '#ff5ac8' },
  pie:       { icon: '\u{1F967}', name: 'pie',          verb: 'pied',    kind: 'splat', color: '#e8b46a' },
  snowball:  { icon: '\u{2744}\u{FE0F}', name: 'snowball', verb: 'hit',   kind: 'splat', color: '#ffffff' },
  egg:       { icon: '\u{1F95A}', name: 'egg',          verb: 'egged',   kind: 'slip' },
  banana:    { icon: '\u{1F34C}', name: 'banana peel',  verb: 'tripped', kind: 'slip' },
  tumbleweed:{ icon: '\u{1F335}', name: 'tumbleweed',   verb: 'bowled over', kind: 'roll' },
  meteor:    { icon: '\u{2604}\u{FE0F}', name: 'meteor', verb: 'zapped', kind: 'meteor' },
  snowstorm: { icon: '\u{1F328}\u{FE0F}', name: 'snowstorm', verb: 'snowed on', kind: 'splat', color: '#dff2ff', all: true },
  shield:    { icon: '\u{1F52E}', name: 'snow-globe shield', kind: 'shield' },
};
export const THEME_ITEM = { halloween: 'web', dead: 'confetti', thanksgiving: 'pie', powwow: 'confetti', christmas: 'snowball', newyear: 'popper', easter: 'egg', jungle: 'banana', desert: 'tumbleweed', space: 'meteor' };

export const RULES = {
  boxEvery: 150,   // metres between mystery boxes (at least)
  warn: 1.0,       // seconds of warning before a throw lands
  immune: 8,       // seconds a runner can't be hit again after a hit
  maxAge: 6000,    // ms: throws older than this are ignored (phone was asleep)
};

// place: 0 = in the lead .. 1 = last. Whoever is behind gets the stronger stuff.
export function pickItem(place, themeId, rnd = Math.random) {
  const r = rnd();
  if (place <= 0.01) return r < 0.55 ? 'shield' : THEME_ITEM[themeId] || 'snowball'; // the leader mostly defends
  if (place >= 0.99 && r < 0.3) return 'snowstorm';                                   // last place: hits everyone ahead
  if (r < 0.12) return 'shield';
  return THEME_ITEM[themeId] || 'snowball';
}
// how long/strong an effect is: a bit stronger for whoever is further behind
export const strengthFor = (place) => Math.round((0.75 + 0.5 * place) * 100) / 100;

// Who to throw at: the runner just ahead of me (or 2nd place if I'm leading). `list` is the
// race standings (furthest first) without runners who are out or finished.
export function targetsFor(list, myUid, itemId) {
  const alive = list.filter((x) => !x.out && !x.done);
  const me = alive.findIndex((x) => x.uid === myUid);
  if (me < 0 || alive.length < 2) return [];
  if (ITEMS[itemId]?.all) return alive.slice(0, Math.max(1, me)).map((x) => x.uid).filter((u) => u !== myUid);
  return [me === 0 ? alive[1].uid : alive[me - 1].uid];
}

// ---------------------------------------------------------------- the mystery box
export function makeBox() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const grd = x.createLinearGradient(0, 0, 128, 128); grd.addColorStop(0, '#ffcf3a'); grd.addColorStop(1, '#ff7a2a');
  x.fillStyle = grd; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#d22f6a'; x.fillRect(54, 0, 20, 128); x.fillRect(0, 54, 128, 20);
  x.fillStyle = '#fff'; x.font = '900 70px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.strokeStyle = '#7a1a3a'; x.lineWidth = 8; x.strokeText('?', 64, 68); x.fillText('?', 64, 68);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45 }));
  g.add(box);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 12), new THREE.MeshLambertMaterial({ color: 0xd22f6a }));
  bow.position.y = 0.52; bow.rotation.x = Math.PI / 2; g.add(bow);
  g.userData.box = box;
  return g;
}

// ---------------------------------------------------------------- on-screen effects
let styleDone = false;
function style() {
  if (styleDone) return; styleDone = true;
  const s = document.createElement('style');
  s.textContent = `
  #sab-splat { position:fixed; inset:0; pointer-events:none; z-index:4; opacity:0; transition:opacity .25s; }
  #sab-splat.on { opacity:1; }
  #sab-splat .blob { position:absolute; border-radius:50%; filter:blur(1px); }
  #sab-warn { position:fixed; left:50%; top:30%; transform:translate(-50%,-50%) scale(.6); z-index:6; pointer-events:none;
    font:900 22px system-ui,sans-serif; color:#fff; text-shadow:0 2px 6px #000; text-align:center; opacity:0; transition:all .15s; }
  #sab-warn.on { opacity:1; transform:translate(-50%,-50%) scale(1); animation: sabpulse .3s infinite alternate; }
  #sab-warn .big { font-size:64px; display:block; }
  @keyframes sabpulse { to { transform:translate(-50%,-50%) scale(1.08); } }
  #item-btn { position:fixed; right:max(14px, env(safe-area-inset-right)); bottom:calc(max(18px, env(safe-area-inset-bottom)) + 70px); z-index:5;
    width:76px; height:76px; border-radius:50%; border:4px solid #ffd23f; background:#2a1d40e6; font-size:40px; line-height:1;
    box-shadow:0 6px 20px #0008; pointer-events:auto; touch-action:manipulation; animation: sabpop .5s; }
  #item-btn.hidden { display:none; }
  #item-btn small { position:absolute; left:50%; bottom:-20px; transform:translateX(-50%); font:800 11px system-ui,sans-serif; color:#fff; white-space:nowrap; text-shadow:0 1px 3px #000; }
  @keyframes sabpop { from { transform:scale(.3); } 60% { transform:scale(1.15); } }
  #sab-shield { position:fixed; inset:0; pointer-events:none; z-index:3; box-shadow: inset 0 0 60px 18px #9fd8ffaa; border-radius:24px; opacity:0; transition:opacity .3s; }
  #sab-shield.on { opacity:1; }
  .sab-fly { position:fixed; z-index:6; font-size:46px; pointer-events:none; transition: transform .7s cubic-bezier(.3,.7,.4,1), opacity .7s; }
  `;
  document.head.appendChild(s);
}
const el = (id, tag = 'div') => { let e = document.getElementById(id); if (!e) { e = document.createElement(tag); e.id = id; document.body.appendChild(e); } return e; };

export function showWarning(item, fromName) {
  style();
  const w = el('sab-warn');
  w.innerHTML = `<span class="big">${ITEMS[item].icon}</span>${escape(fromName)} threw a ${ITEMS[item].name}!<br><small>Dodge it!</small>`;
  w.classList.add('on');
  clearTimeout(w._t); w._t = setTimeout(() => w.classList.remove('on'), RULES.warn * 1000);
}
export function splat(item, secs) {
  style();
  const s = el('sab-splat');
  const col = ITEMS[item].color || '#fff';
  let html = '';
  const n = ITEMS[item].all ? 26 : 9;
  for (let i = 0; i < n; i++) {
    const w = 60 + Math.random() * (ITEMS[item].all ? 160 : 220), x = 10 + Math.random() * 80, y = 15 + Math.random() * 70;
    html += `<div class="blob" style="left:calc(${x}% - ${w / 2}px);top:calc(${y}% - ${w / 2}px);width:${w}px;height:${w * (0.7 + Math.random() * 0.5)}px;background:radial-gradient(circle at 40% 35%, ${col}, ${col}ee 55%, ${col}00 72%)"></div>`;
  }
  if (item === 'pie') html += `<div class="blob" style="left:50%;top:45%;width:120vw;height:120vh;transform:translate(-50%,-50%);background:radial-gradient(${col}cc 30%, ${col}00 70%)"></div>`;
  s.innerHTML = html;
  s.classList.add('on');
  clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('on'), secs * 1000);
}
export function setShieldGlow(on) { style(); el('sab-shield').classList.toggle('on', on); }
// a little icon flying off up the track when you throw
export function flyIcon(item) {
  style();
  const f = document.createElement('div'); f.className = 'sab-fly'; f.textContent = ITEMS[item].icon;
  f.style.left = 'calc(50% - 23px)'; f.style.top = '70%';
  document.body.appendChild(f);
  requestAnimationFrame(() => { f.style.transform = 'translateY(-45vh) scale(.35) rotate(540deg)'; f.style.opacity = '0'; });
  setTimeout(() => f.remove(), 800);
}
export function itemButton(onThrow) {
  style();
  const b = el('item-btn', 'button');
  b.classList.add('hidden');
  b.setAttribute('aria-label', 'Throw your item');
  b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onThrow(); });
  b.addEventListener('click', (e) => e.stopPropagation());
  return {
    show(item) { b.innerHTML = `${ITEMS[item].icon}<small>${item === 'shield' ? 'tap: shield' : 'tap to throw'}</small>`; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; },
    hide() { b.classList.add('hidden'); },
  };
}
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
