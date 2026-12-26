// Shared high scores (Firebase: anonymous sign-in + Firestore), using their plain web APIs so
// the game needs no extra libraries. Each device signs in anonymously and keeps one best
// score per runner. Scores go to `scores` (all time) and `week_YYYY_WW` (this week).
// The database rules (firestore.rules) only accept sensible scores from the signed-in
// device itself, and only ever raise a score.
export const FIREBASE = {
  // Firebase web keys are public identifiers (they ship inside every web app); what keeps the
  // data safe is the database rules.
  apiKey: 'AIzaSyDz_x2o9LyDkHntmDGspbC4nZk-yewkY8Q',
  projectId: 'holiday-rush-8d942',
  databaseURL: 'https://holiday-rush-8d942-default-rtdb.firebaseio.com', // live party rooms
};

const LS = { auth: 'holidayRushAuth', name: 'holidayRushName', pending: 'holidayRushPending' };
const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
export const enabled = () => !!(FIREBASE.apiKey && FIREBASE.projectId);
// Automated tests point the game at a stand-in server (tests/mock_firebase.py) instead.
const TEST = globalThis.__rushTestBackend || null;
if (TEST) FIREBASE.databaseURL = TEST + '/db';
const AUTH = TEST ? { token: TEST + '/token', signUp: TEST + '/signUp' } : {
  token: 'https://securetoken.googleapis.com/v1/token', signUp: 'https://identitytoolkit.googleapis.com/v1/accounts:signUp',
};

// ---------------------------------------------------------------- names
const ADJ = ['Speedy', 'Snow', 'Pumpkin', 'Turbo', 'Candy', 'Jolly', 'Spooky', 'Sunny', 'Zippy', 'Lucky', 'Frosty', 'Rocket', 'Merry', 'Sparky', 'Cosmic'];
const NOUN = ['Fox', 'Taco', 'Comet', 'Bunny', 'Ghost', 'Elf', 'Tiger', 'Panda', 'Star', 'Llama', 'Owl', 'Moose', 'Gecko', 'Pup', 'Yeti'];
export function suggestNames(n = 3) {
  const out = new Set();
  while (out.size < n) out.add(ADJ[Math.floor(Math.random() * ADJ.length)] + ' ' + NOUN[Math.floor(Math.random() * NOUN.length)]);
  return [...out];
}
// A short, family-friendly filter (English and Spanish), also catching l33t spellings.
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'fag', 'nigg', 'nazi', 'sex', 'porn', 'rape', 'kill', 'puta', 'puto', 'mierda', 'pendejo', 'chinga', 'verga', 'culo', 'cabron', 'joto', 'pinche', 'damn', 'hell', 'crap', 'penis', 'vagina', 'boob', 'tits', 'anal', 'hitler'];
export function cleanName(raw) {
  const name = String(raw || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (name.length < 2) return { ok: false, name, why: 'Use at least 2 letters' };
  const flat = name.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/[^a-zñ]/g, '');
  if (BAD.some((w) => flat.includes(w))) return { ok: false, name, why: 'Please pick a friendlier name' };
  return { ok: true, name };
}
export const savedName = () => ls.get(LS.name, '');
export const saveName = (n) => ls.set(LS.name, n);

// ---------------------------------------------------------------- auth (anonymous)
export async function idToken() {
  let a = ls.get(LS.auth);
  const now = Date.now();
  if (a && a.exp > now + 60e3) return a;
  if (a?.refresh) {
    const r = await fetch(`${AUTH.token}?key=${FIREBASE.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(a.refresh)}` });
    if (r.ok) {
      const j = await r.json();
      a = { uid: j.user_id, token: j.id_token, refresh: j.refresh_token, exp: now + (+j.expires_in) * 1000 };
      ls.set(LS.auth, a); return a;
    }
  }
  const r = await fetch(`${AUTH.signUp}?key=${FIREBASE.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
  if (!r.ok) throw new Error('sign-in failed ' + r.status);
  const j = await r.json();
  a = { uid: j.localId, token: j.idToken, refresh: j.refreshToken, exp: now + (+j.expiresIn) * 1000 };
  ls.set(LS.auth, a);
  return a;
}

// ---------------------------------------------------------------- Firestore helpers
const base = () => `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents`;
export function weekKey(d = new Date()) {
  // ISO week number
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `week_${y}_${String(w).padStart(2, '0')}`;
}
const val = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : { stringValue: String(v) });
const unval = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.integerValue !== undefined ? +v.integerValue : v.doubleValue ?? v.stringValue ?? v.timestampValue]));

// Fresh start: the boards were cleared on 25 Dec 2026, 9 pm Central. Scores from before
// then are no longer shown, and new runs are saved as new entries (pid + FRESH), because the
// database rules only ever let a stored score go up.
export const FRESH_AT = Date.parse('2026-12-26T03:00:00Z');
const FRESH = 'x1';
// A short id made from the player's name, so several people sharing a device keep separate scores.
export const pidOf = (name) => (String(name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 16) || 'player');

async function writeBest(collection, rec, auth) {
  const pid = pidOf(rec.name) + FRESH; // names are at most 12 letters, so this stays within 16
  const docName = `projects/${FIREBASE.projectId}/databases/(default)/documents/${collection}/${auth.uid}_${rec.character}_${pid}`;
  const fields = {
    name: val(rec.name), score: val(Math.floor(rec.score)), character: val(rec.character), holiday: val(rec.holiday),
    coins: val(Math.floor(rec.coins)), secs: val(Math.round(rec.secs * 10) / 10 || 0.1), uid: val(auth.uid), pid: val(pid),
  };
  const r = await fetch(`${base()}:commit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
    body: JSON.stringify({ writes: [{ update: { name: docName, fields }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }] }) });
  return r.ok; // a lower score than the stored best is refused by the rules: that's fine
}

// Post a finished run. It is always sent: the database rules keep only a higher score, so if
// the board is ever cleared, the next run posts again whatever this device scored before.
export async function submit(rec) {
  if (!enabled() || !rec.name || rec.score <= 0) return false;
  try {
    const auth = await idToken();
    await writeBest('scores', rec, auth);
    await writeBest(weekKey(), rec, auth);
    ls.set(LS.pending, null);
    return true;
  } catch (e) {
    // offline: keep the best unsent run and try again next time
    const p = ls.get(LS.pending);
    if (!p || rec.score > p.score) ls.set(LS.pending, rec);
    console.info('[scores] saved for later', e.message);
    return false;
  }
}
export async function retryPending() {
  const p = ls.get(LS.pending);
  if (p && navigator.onLine !== false) await submit(p);
}

// Top scores: one entry per person (their best runner), highest first.
export async function top(which = 'all', limit = 10) {
  if (!enabled()) throw new Error('not set up');
  const collectionId = which === 'week' ? weekKey() : 'scores';
  const r = await fetch(`${base()}:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }], limit: 300 } }) });
  if (!r.ok) throw new Error('scores ' + r.status);
  const rows = (await r.json()).filter((x) => x.document).map((x) => unval(x.document.fields))
    .filter((row) => String(row.pid || '').endsWith(FRESH) && Date.parse(row.at) >= FRESH_AT)
    .map((row) => ({ ...row, pid: row.pid.slice(0, -FRESH.length) }));
  const seen = new Set(), out = [];
  for (const row of rows) { const who = row.uid + '/' + (row.pid || ''); if (seen.has(who)) continue; seen.add(who); out.push(row); if (out.length >= limit) break; }
  return out;
}
export const myUid = () => ls.get(LS.auth)?.uid || null;
