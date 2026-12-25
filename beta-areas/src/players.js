// Who's playing: the person a run belongs to. A phone or computer can be passed around,
// so the player is picked before a run, not tied to the device.
//  - Family members have their own runner; picking them picks that runner too.
//  - Guests type their name (filtered) and pick any runner.
// The device remembers recent names so returning players are one tap away.
import { cleanName, pidOf } from './leaderboard.js';
export { pidOf };

// Runners who are real family members (in carousel order). Add new family characters here.
export const FAMILY = ['L', 'Cruz', 'Miles', 'Hoka', 'Maria', 'Lupe', 'Pillo', 'Hannia', 'Rico', 'Nicole', 'Isaiah', 'Abel'];

const KEY = 'holidayRushPlayer', RECENT = 'holidayRushRecentPlayers', OLD = 'holidayRushName';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };


export function current() {
  let p = get(KEY, null);
  if (!p) {
    const old = get(OLD, ''); // name saved by the earlier version of the game
    if (old) { p = { name: old, family: null }; set(KEY, p); }
  }
  return p ? { ...p, pid: pidOf(p.name) } : null;
}
export function recent() { return get(RECENT, []); }

export function choose(name, family = null) {
  const p = { name, family };
  set(KEY, p);
  set(RECENT, [name, ...recent().filter((n) => n !== name)].slice(0, 8));
  return { ...p, pid: pidOf(name) };
}
export function clear() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

// Typed guest name -> {ok, name, why}; family names are reserved for the family cards.
export function guestName(raw) {
  const c = cleanName(raw);
  if (c.ok && FAMILY.some((f) => f.toLowerCase() === c.name.toLowerCase())) {
    return { ok: false, name: c.name, why: `${c.name} has a family card above. Tap it to play as ${c.name}.` };
  }
  return c;
}
