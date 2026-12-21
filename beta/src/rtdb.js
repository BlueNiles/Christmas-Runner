// A tiny Firebase Realtime Database client over its REST API (no SDK): read, write, and a
// live stream of a room (Server-Sent Events). Used by the phones and by the TV board.
import { FIREBASE, idToken } from './leaderboard.js';

const url = (path, token) => `${FIREBASE.databaseURL}/${path}.json?auth=${encodeURIComponent(token)}`;

async function call(method, path, body) {
  const a = await idToken();
  const r = await fetch(url(path, a.token), { method, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`);
  return r.json();
}
export const get = (path) => call('GET', path);
export const put = (path, v) => call('PUT', path, v);
export const patch = (path, v) => call('PATCH', path, v);
export const remove = (path) => call('DELETE', path);
export const SERVER_TIME = { '.sv': 'timestamp' };

// Server clock: what the server's clock says right now (ms), measured once per page.
let offset = 0;
export async function syncClock(path) {
  const best = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const v = await put(path, SERVER_TIME);
    const t1 = Date.now();
    best.push({ rtt: t1 - t0, off: v - (t0 + t1) / 2 });
  }
  best.sort((a, b) => a.rtt - b.rtt);
  offset = best[0].off;
  return offset;
}
export const serverNow = () => Date.now() + offset;

// Keep a live copy of the data at `path`; calls onChange(tree) after every change.
// Reconnects by itself (with a fresh sign-in token) if the connection drops.
export function watch(path, onChange, onStatus = () => {}) {
  let tree = null, es = null, stopped = false, retry = 0;
  const setAt = (p, data, merge) => {
    const keys = p.split('/').filter(Boolean);
    if (!keys.length) { tree = merge && tree && typeof tree === 'object' ? { ...tree, ...data } : data; return; }
    if (!tree || typeof tree !== 'object') tree = {};
    let node = tree;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!node[keys[i]] || typeof node[keys[i]] !== 'object') node[keys[i]] = {};
      node = node[keys[i]];
    }
    const k = keys[keys.length - 1];
    if (merge) {
      node[k] = node[k] && typeof node[k] === 'object' ? { ...node[k] } : {};
      for (const [kk, vv] of Object.entries(data || {})) { if (vv === null) delete node[k][kk]; else node[k][kk] = vv; }
    } else if (data === null) delete node[k];
    else node[k] = data;
  };
  const open = async () => {
    if (stopped) return;
    let a;
    try { a = await idToken(); } catch { onStatus('offline'); setTimeout(open, 3000); return; }
    es = new EventSource(url(path, a.token));
    const handle = (merge) => (e) => {
      try { const m = JSON.parse(e.data); setAt(m.path, m.data, merge); retry = 0; onStatus('live'); onChange(tree); } catch { /* ignore bad event */ }
    };
    es.addEventListener('put', handle(false));
    es.addEventListener('patch', handle(true));
    const reopen = () => { es?.close(); if (!stopped) setTimeout(open, Math.min(5000, 500 * 2 ** retry++)); };
    es.addEventListener('auth_revoked', reopen);
    es.addEventListener('cancel', reopen);
    es.onerror = () => { onStatus('reconnecting'); if (es.readyState === 2) reopen(); };
  };
  open();
  return { stop() { stopped = true; es?.close(); }, get tree() { return tree; } };
}

// Room codes: 4 letters, without ones that are easy to mix up.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
