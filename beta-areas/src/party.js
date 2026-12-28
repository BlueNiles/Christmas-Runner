// Play Together: a phone's side of a party room.
// Room layout (Realtime Database, rooms/<CODE>):
//   meta     {state: lobby|countdown|done, mode: timed|last, secs, seed, raceNo, startAt, created, host}
//   players  {<uid>: {name, runner, pid, seen}}         who is in the room
//   live     {<uid>: {r: raceNo, d, lane, y, s, a, t}}   positions during a race (5 per second)
//   results  {<raceNo>: {<uid>: {name, runner, d, alive, outAt}}}
//   board    {<uid>_<pid>: {name, runner, best, races, wins}}   tonight's party leaderboard
//   hits / hitres                                       sabotage throws (see sabotage.js)
// A race starts at meta.startAt (server time); every phone counts down to the same moment and
// builds the same course from meta.seed.
import * as DB from './rtdb.js';
import { idToken } from './leaderboard.js';

export const MODES = {
  timed: { label: 'Race home', secs: 300, blurb: 'Race through every holiday to the family house. First one home wins! A crash costs you a few seconds.' },
  last: { label: 'Last one standing', secs: 600, blurb: 'One crash and you are out. The last runner going wins.' },
};
const LIVE_EVERY = 0.2; // seconds between position updates
export const ARENA_SECS = 180; // a Snowball Arena round
export const isArena = (meta) => !!meta && !meta.mode && (meta.state === 'countdown' || meta.state === 'done') && !!meta.raceNo;

export class PartyClient {
  constructor({ onRoom = () => {}, onStatus = () => {} } = {}) {
    this.onRoom = onRoom; this.onStatus = onStatus;
    this.code = null; this.uid = null; this.player = null; this.room = null; this.w = null;
    this._lastLive = 0; this._sending = false;
  }

  get meta() { return this.room?.meta || null; }
  get players() { return this.room?.players || {}; }

  // Create a fresh room (used by the TV, or by a phone when there's no TV).
  static async create({ host = 'phone' } = {}) {
    const a = await idToken();
    for (let i = 0; i < 6; i++) {
      const code = DB.newCode();
      const meta = await DB.get(`rooms/${code}/meta`).catch(() => null);
      if (meta && Date.now() - (meta.created || 0) < 12 * 3600e3) continue; // in use today
      await DB.put(`rooms/${code}/meta`, { state: 'lobby', created: DB.SERVER_TIME, host: `${host}:${a.uid}`, mode: 'timed', secs: MODES.timed.secs, raceNo: 0 });
      return code;
    }
    throw new Error('Could not find a free room code. Try again.');
  }

  async join(code, player) {
    code = DB.cleanCode(code);
    if (code.length !== 4) throw new Error('Room codes have 4 letters.');
    const a = await idToken();
    const meta = await DB.get(`rooms/${code}/meta`);
    if (!meta) throw new Error(`There's no room called ${code}. Check the code on the TV.`);
    this.code = code; this.uid = a.uid; this.player = player;
    await DB.put(`rooms/${code}/players/${a.uid}`, { name: player.name, runner: player.runner, pid: player.pid, seen: DB.SERVER_TIME });
    await DB.syncClock(`rooms/${code}/players/${a.uid}/seen`);
    this.w = DB.watch(`rooms/${code}`, (tree) => { this.room = tree; this.onRoom(tree); }, this.onStatus);
    return code;
  }

  async setRunner(runner) {
    if (!this.code) return;
    this.player.runner = runner;
    await DB.patch(`rooms/${this.code}/players/${this.uid}`, { runner }).catch(() => {});
  }

  // The phone changed hands: same seat in the room, new name.
  async rename(name, pid) {
    if (!this.code) return;
    Object.assign(this.player, { name, pid });
    await DB.patch(`rooms/${this.code}/players/${this.uid}`, { name, pid }).catch(() => {});
  }

  async leave() {
    const { code, uid } = this;
    this.w?.stop(); this.w = null; this.room = null; this.code = null;
    if (code) {
      await DB.remove(`rooms/${code}/live/${uid}`).catch(() => {});
      await DB.remove(`rooms/${code}/players/${uid}`).catch(() => {});
    }
  }

  serverNow() { return DB.serverNow(); }

  // Anyone in the room (or the TV) can start a race.
  async startRace(mode = 'timed') {
    const m = this.meta || await DB.get(`rooms/${this.code}/meta`).catch(() => null) || {}; // (just joined: not here yet)
    const next = {
      state: 'countdown', mode, secs: MODES[mode].secs, raceNo: (m.raceNo || 0) + 1,
      seed: Math.floor(Math.random() * 2 ** 31), startAt: Math.round(DB.serverNow() + 6000),
      items: m.items !== false, // items stay on unless someone switched them off
    };
    await DB.patch(`rooms/${this.code}/meta`, next);
  }

  // Snowball Arena: a round for everyone in the room (a countdown with no race mode).
  // `items` says teams (true) or everyone for themselves (false).
  async startArena(teams = true) {
    const m = this.meta || await DB.get(`rooms/${this.code}/meta`).catch(() => null) || {}; // (just joined: not here yet)
    await DB.patch(`rooms/${this.code}/meta`, {
      state: 'countdown', mode: null, secs: ARENA_SECS, raceNo: (m.raceNo || 0) + 1,
      seed: Math.floor(Math.random() * 2 ** 31), startAt: Math.round(DB.serverNow() + 6000), items: !!teams,
    });
  }

  // Called every frame during a race; sends at most 5 updates a second.
  live(now, s) {
    if (!this.code || this._sending || now - this._lastLive < LIVE_EVERY) return;
    this._lastLive = now; this._sending = true;
    DB.put(`rooms/${this.code}/live/${this.uid}`, { r: this.meta?.raceNo || 0, ...s, t: DB.SERVER_TIME })
      .catch(() => {}).finally(() => { this._sending = false; });
  }

  // A runner finished (time up) or is out (last one standing).
  async finish({ d, alive, outAt }) {
    const raceNo = this.meta?.raceNo || 0, { name, runner, pid } = this.player;
    await DB.put(`rooms/${this.code}/live/${this.uid}`, { r: raceNo, d, a: false, t: DB.SERVER_TIME }).catch(() => {});
    await DB.put(`rooms/${this.code}/results/${raceNo}/${this.uid}`, { name, runner, d: Math.round(d), alive: !!alive, outAt: Math.round(outAt || DB.serverNow()) });
    const key = `${this.uid}_${pid}`;
    const old = await DB.get(`rooms/${this.code}/board/${key}`).catch(() => null);
    await DB.put(`rooms/${this.code}/board/${key}`, {
      name, runner, best: Math.max(old?.best || 0, Math.round(d)), races: (old?.races || 0) + 1, wins: old?.wins || 0,
    }).catch(() => {});
  }

  // Record a win on tonight's board (called by the winner's own phone).
  async addWin() {
    const key = `${this.uid}_${this.player.pid}`;
    const old = await DB.get(`rooms/${this.code}/board/${key}`).catch(() => null);
    if (old) await DB.patch(`rooms/${this.code}/board/${key}`, { wins: (old.wins || 0) + 1 }).catch(() => {});
  }

  // Sabotage: items on/off for the room's races, a throw at someone, and what happened to it.
  async setItems(on) { await DB.patch(`rooms/${this.code}/meta`, { items: !!on }); }
  async throwAt(to, item, s) {
    this._n = (this._n || 0) + 1;
    const key = `${this.uid}_${Date.now().toString(36)}${this._n}`;
    await DB.put(`rooms/${this.code}/hits/${this.meta?.raceNo || 0}/${key}`, { to, item, s, at: DB.SERVER_TIME }).catch(() => {});
    return key;
  }
  async resolveHit(hitKey, r) {
    this._m = (this._m || 0) + 1;
    await DB.put(`rooms/${this.code}/hitres/${this.meta?.raceNo || 0}/${this.uid}_${this._m}`, { hit: hitKey, r }).catch(() => {});
  }

  // Stop the race for everyone (someone started it before all were in, or the others left).
  // The room goes back to the lobby; every phone still in that race drops back to the room.
  async stopRace() { await DB.patch(`rooms/${this.code}/meta`, { state: 'lobby' }); }

  async markDone() { if (this.meta?.state !== 'done') await DB.patch(`rooms/${this.code}/meta`, { state: 'done' }).catch(() => {}); }
}

// Who is in race `raceNo`: everyone who sent a position for it or has a result.
export function racers(room, raceNo) {
  const out = {};
  for (const [uid, l] of Object.entries(room?.live || {})) if (l?.r === raceNo) out[uid] = { ...l };
  for (const [uid, r] of Object.entries(room?.results?.[raceNo] || {})) out[uid] = { ...(out[uid] || {}), result: r };
  for (const uid of Object.keys(out)) {
    const p = room?.players?.[uid] || out[uid].result || {};
    out[uid].name = p.name || '?'; out[uid].runner = p.runner || 'L';
  }
  return out;
}

// Standings: timed -> furthest first; last one standing -> still running first, then who lasted longest.
export function standings(room, raceNo, mode) {
  const list = Object.entries(racers(room, raceNo)).map(([uid, x]) => ({
    uid, name: x.name, runner: x.runner,
    d: Math.round(x.result ? x.result.d : x.d || 0),
    out: x.result ? !x.result.alive : false, outAt: x.result?.outAt || 0, done: !!x.result,
  }));
  if (mode === 'last') list.sort((a, b) => (a.out - b.out) || (b.outAt - a.outAt) || (b.d - a.d));
  else list.sort((a, b) => (b.d - a.d) || (a.outAt - b.outAt)); // race home: everyone home has the same d, first one in wins
  return list;
}
