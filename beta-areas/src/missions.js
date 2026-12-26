// Missions: three everyday missions at a time (they get harder each time you
// finish one) plus three holiday missions for each holiday. Finishing a mission
// earns stars. Progress is saved on this device (localStorage).
import { HOLIDAYS } from './holidays.js';

const KEY = 'holidayRushMissions';

// Everyday mission templates. scope 'run' resets at the start of each run.
const DAILY = [
  { id: 'candy_run', ev: 'coin', scope: 'run', base: 40, step: 30, text: (n) => `Collect ${n} treats in one run` },
  { id: 'dist_run', ev: 'distance', scope: 'run', base: 600, step: 400, max: true, text: (n) => `Run ${n} m in one run` },
  { id: 'jump_run', ev: 'jump', scope: 'run', base: 15, step: 10, text: (n) => `Jump ${n} times in one run` },
  { id: 'roll_run', ev: 'roll', scope: 'run', base: 10, step: 8, text: (n) => `Slide ${n} times in one run` },
  { id: 'roof_run', ev: 'roof', scope: 'run', base: 3, step: 2, text: (n) => `Land on ${n} train roofs in one run` },
  { id: 'lane_run', ev: 'lane', scope: 'run', base: 40, step: 30, text: (n) => `Switch lanes ${n} times in one run` },
  { id: 'low_run', ev: 'clearLow', scope: 'run', base: 8, step: 6, text: (n) => `Jump over ${n} barriers in one run` },
  { id: 'high_run', ev: 'clearHigh', scope: 'run', base: 6, step: 5, text: (n) => `Slide under ${n} signs in one run` },
  { id: 'candy_total', ev: 'coin', scope: 'total', base: 200, step: 150, text: (n) => `Collect ${n} treats in total` },
  { id: 'runs_total', ev: 'runStart', scope: 'total', base: 3, step: 2, text: (n) => `Play ${n} runs` },
  { id: 'house_total', ev: 'house', scope: 'total', base: 1, step: 1, text: (n) => n === 1 ? 'Run into the family house' : `Run into the family house ${n} times` },
];

// Holiday missions: done in order; only progress while in that holiday.
const NEXT = Object.fromEntries(HOLIDAYS.map((h, i) => [h.id, HOLIDAYS[(i + 1) % HOLIDAYS.length]]));
const HOLIDAY_MISSIONS = {
  halloween: [
    { ev: 'coin', n: 50, text: 'Collect 50 Halloween candies' },
    { ev: 'clearLow', n: 10, text: 'Jump over 10 Halloween barriers' },
    { ev: 'house', n: 1, text: 'Run into the house at the end of Halloween' },
  ],
  dead: [
    { ev: 'coin', n: 50, text: 'Collect 50 sugar skulls' },
    { ev: 'clearHigh', n: 8, text: 'Slide under 8 papel picado gates' },
    { ev: 'house', n: 1, text: 'Reach Thanksgiving' },
  ],
  thanksgiving: [
    { ev: 'coin', n: 50, text: 'Collect 50 candy corns' },
    { ev: 'clearLow', n: 10, text: 'Jump over 10 hay bales' },
    { ev: 'house', n: 1, text: 'Reach the Powwow' },
  ],
  powwow: [
    { ev: 'coin', n: 50, text: 'Collect 50 beadwork medallions' },
    { ev: 'clearHigh', n: 8, text: 'Slide under 8 powwow gates' },
    { ev: 'house', n: 1, text: 'Reach Christmas' },
  ],
  christmas: [
    { ev: 'coin', n: 50, text: 'Collect 50 candy canes' },
    { ev: 'roof', n: 5, text: 'Land on 5 Christmas trains' },
    { ev: 'house', n: 1, text: "Reach New Year's" },
  ],
  newyear: [
    { ev: 'coin', n: 50, text: 'Collect 50 gold stars' },
    { ev: 'clearLow', n: 10, text: 'Jump over 10 party tables' },
    { ev: 'house', n: 1, text: 'Reach Easter' },
  ],
  easter: [
    { ev: 'coin', n: 50, text: 'Collect 50 Easter eggs' },
    { ev: 'clearHigh', n: 8, text: 'Slide under 8 Easter signs' },
    { ev: 'house', n: 1, text: 'Run through the tunnel into the Jungle' },
  ],
  jungle: [
    { ev: 'coin', n: 50, text: 'Collect 50 bananas' },
    { ev: 'clearLow', n: 10, text: 'Jump over 10 fallen logs' },
    { ev: 'house', n: 1, text: 'Reach the Desert' },
  ],
  desert: [
    { ev: 'coin', n: 50, text: 'Collect 50 gold nuggets' },
    { ev: 'clearHigh', n: 8, text: 'Slide under 8 ranch gates' },
    { ev: 'house', n: 1, text: 'Blast off to Space' },
  ],
  space: [
    { ev: 'coin', n: 50, text: 'Collect 50 star crystals' },
    { ev: 'clearHigh', n: 8, text: 'Slide under 8 laser gates' },
    { ev: 'house', n: 1, text: 'Finish the loop: back to Halloween' },
  ],
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}

export class Missions {
  constructor() {
    const s = load() || {};
    this.stars = s.stars || 0;
    this.level = s.level || {};            // template id -> times finished
    this.active = s.active || [];          // [{id, n, p, done}]
    this.holiday = s.holiday || {};        // holiday id -> {i: mission index, p: progress}
    this.listeners = [];
    this._fill();
    this.save();
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify({ stars: this.stars, level: this.level, active: this.active, holiday: this.holiday })); } catch { /* private mode */ }
  }
  onComplete(fn) { this.listeners.push(fn); }
  _emit(m) { for (const fn of this.listeners) fn(m); }

  _target(t) { return t.base + t.step * (this.level[t.id] || 0); }
  _fill() {
    // keep three everyday missions, all different
    this.active = this.active.filter((a) => DAILY.some((t) => t.id === a.id));
    while (this.active.length < 3) {
      const used = new Set(this.active.map((a) => a.id));
      const pool = DAILY.filter((t) => !used.has(t.id));
      const t = pool[Math.floor(Math.random() * pool.length)];
      this.active.push({ id: t.id, n: this._target(t), p: 0, done: false });
    }
  }
  // Swap finished everyday missions for new, harder ones (called at the end of a run).
  refresh() {
    const before = this.active.length;
    this.active = this.active.filter((a) => !a.done);
    if (this.active.length !== before) { this._fill(); this.save(); }
  }

  // ev: event name; data: { holiday, amount, value }
  event(ev, data = {}) {
    let changed = false;
    if (ev === 'runStart') for (const a of this.active) { const t = DAILY.find((x) => x.id === a.id); if (t.scope === 'run' && !a.done) a.p = 0; }
    for (const a of this.active) {
      if (a.done) continue;
      const t = DAILY.find((x) => x.id === a.id);
      if (t.ev !== ev) continue;
      a.p = t.max ? Math.max(a.p, data.value || 0) : a.p + (data.amount || 1);
      changed = true;
      if (a.p >= a.n) {
        a.p = a.n; a.done = true;
        this.level[t.id] = (this.level[t.id] || 0) + 1;
        this.stars += 1;
        this._emit({ text: t.text(a.n), stars: 1 });
      }
    }
    // holiday missions
    const hid = ev === 'house' ? data.from : data.holiday;
    if (hid && HOLIDAY_MISSIONS[hid]) {
      const st = this.holiday[hid] || (this.holiday[hid] = { i: 0, p: 0 });
      const list = HOLIDAY_MISSIONS[hid];
      const m = list[st.i];
      if (m && m.ev === ev) {
        st.p += ev === 'house' ? 1 : (data.amount || 1);
        changed = true;
        if (st.p >= m.n) {
          st.i++; st.p = 0;
          this.stars += 2;
          const all = st.i >= list.length;
          this._emit({ text: m.text, stars: 2, holiday: hid, badge: all });
        }
      }
    }
    if (changed && ev !== 'distance') this.save();
    return changed;
  }
  runEnd() { this.save(); }
  spend(n) { if (this.stars < n) return false; this.stars -= n; this.save(); return true; }

  // ---------------------------------------------------------------- views
  dailyView() {
    return this.active.map((a) => {
      const t = DAILY.find((x) => x.id === a.id);
      return { text: t.text(a.n), p: Math.min(a.p, a.n), n: a.n, done: a.done };
    });
  }
  holidayView() {
    return HOLIDAYS.map((h) => {
      const st = this.holiday[h.id] || { i: 0, p: 0 };
      const list = HOLIDAY_MISSIONS[h.id];
      return { id: h.id, name: h.name, color: h.color, done: st.i, total: list.length,
        missions: list.map((m, i) => ({ text: m.text, n: m.n, p: i < st.i ? m.n : i === st.i ? st.p : 0, done: i < st.i, current: i === st.i })) };
    });
  }
}

// ---------------------------------------------------------------- DOM helpers
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function row(m, extra = '') {
  const pct = Math.round((m.p / m.n) * 100);
  return `<div class="mission${m.done ? ' done' : ''}${extra}">
    <div class="m-text">${esc(m.text)}</div>
    <div class="m-bar"><div style="width:${pct}%"></div></div>
    <div class="m-count">${m.done ? '\u2713' : `${m.p}/${m.n}`}</div>
  </div>`;
}
export function renderMissions(el, missions, holidayNow) {
  const hv = missions.holidayView();
  el.querySelector('.m-stars').textContent = missions.stars;
  el.querySelector('.m-daily').innerHTML = missions.dailyView().map((m) => row(m)).join('');
  el.querySelector('.m-holidays').innerHTML = hv.map((h) => `
    <div class="m-holiday${h.id === holidayNow ? ' now' : ''}" style="--hc:${h.color}">
      <div class="m-hname">${esc(h.name)} <span>${h.done >= h.total ? '\u2605 complete' : `${h.done}/${h.total}`}</span></div>
      ${h.missions.map((m) => row(m, m.current ? ' current' : '')).join('')}
    </div>`).join('');
}
export function renderOverMissions(el, missions) {
  el.innerHTML = missions.dailyView().map((m) => row(m)).join('');
}
const queue = [];
let showing = false;
export function toast(el, m) {
  queue.push(m);
  if (!showing) nextToast(el);
}
function nextToast(el) {
  const m = queue.shift();
  if (!m) { showing = false; return; }
  showing = true;
  el.innerHTML = `<span class="t-check">\u2713</span><span class="t-text">${esc(m.text)}</span>${m.stars ? `<span class="t-stars">+${m.stars} \u2605</span>` : ''}`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => nextToast(el), 250); }, 2400);
}
