// The run goes through the year's holidays in calendar order, then three adventure
// areas, then starts over: Halloween → Day of the Dead → Thanksgiving → Powwow →
// Christmas → New Year's → Easter → Jungle → Desert → Space → ...
// Each holiday is HOLIDAY.length metres long. Near its end the street gradually
// turns into the next holiday, and the family house stands at the very end:
// the runner goes in, and comes back out into the next holiday.
export const HOLIDAYS = [
  { id: 'halloween', name: 'Halloween', color: '#ffcf70' },
  { id: 'dead', name: 'Day of the Dead', color: '#ff8fd8' },
  { id: 'thanksgiving', name: 'Thanksgiving', color: '#ffb35c' },
  { id: 'powwow', name: 'Powwow', color: '#5ee0d2' },
  { id: 'christmas', name: 'Christmas', color: '#d1f6ff' },
  { id: 'newyear', name: "New Year's", color: '#ffd76a' },
  { id: 'easter', name: 'Easter', color: '#c9f59a' },
  // adventure areas: reached through a tunnel instead of the family house
  { id: 'jungle', name: 'The Jungle', short: 'Jungle', color: '#8df07a', area: true },
  { id: 'desert', name: 'The Desert', short: 'Desert', color: '#ffc46a', area: true },
  { id: 'space', name: 'Space', short: 'Space', color: '#9fd8ff', area: true },
];
export const HOLIDAY_IDS = HOLIDAYS.map((h) => h.id);
export const HOLIDAY = {
  length: 800,                    // metres per holiday
  blendStart: 560, blendEnd: 760, // the street turns into the next holiday here
  houseAt: 790,                   // the family house: run in, come out in the next holiday
};

// The way from segment n to the next: the family house between two holidays, a tunnel
// whenever an adventure area is on either side.
export function edgeAt(n) {
  const a = HOLIDAYS[n % HOLIDAYS.length], b = HOLIDAYS[(n + 1) % HOLIDAYS.length];
  return a.area || b.area ? 'tunnel' : 'house';
}
// A tunnel covers the track from TUNNEL.before metres before the switch point
// (HOLIDAY.houseAt) to TUNNEL.after metres past it; the scenery swaps inside.
export const TUNNEL = { before: 60, after: 45 };

const smooth = (f) => f * f * (3 - 2 * f);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Where in the year a distance falls: the holiday index n (keeps counting past
// Easter), the current and next holiday ids, and how far the blend has gone.
// A race home stays in its last holiday right up to the finish (the street doesn't start
// turning into the next one): SEASON.cap holds every distance past it at that point.
export const SEASON = { cap: Infinity };
export function holidayAt(distance) {
  const d = Math.min(SEASON.cap, Math.max(0, distance)), L = HOLIDAY.length;
  const n = Math.floor(d / L), off = d - n * L;
  const cur = HOLIDAYS[n % HOLIDAYS.length], next = HOLIDAYS[(n + 1) % HOLIDAYS.length];
  // a tunnel switches straight over (out of sight); the house way blends gradually
  const f = edgeAt(n) === 'tunnel' ? (off >= HOLIDAY.houseAt ? 1 : 0)
    : smooth(clamp01((off - HOLIDAY.blendStart) / (HOLIDAY.blendEnd - HOLIDAY.blendStart)));
  return { n, off, cur: cur.id, next: next.id, f, name: f < 0.5 ? cur.name : next.name,
    color: f < 0.5 ? cur.color : next.color, progress: clamp01(off / HOLIDAY.houseAt) };
}
// How much of each holiday is in the air at this distance (sums to 1).
export function holidayWeights(distance) {
  const h = holidayAt(distance), w = {};
  for (const id of HOLIDAY_IDS) w[id] = 0;
  w[h.cur] += 1 - h.f; w[h.next] += h.f;
  return w;
}
// Pick one holiday for a prop or obstacle, mixing in the blend zone.
export function holidayPick(distance, r = Math.random()) {
  const h = holidayAt(distance);
  return r < h.f ? h.next : h.cur;
}
export const holidayIndex = (id) => HOLIDAY_IDS.indexOf(id);
// Distance of the house (or tunnel middle) at the end of segment n (0 = end of the first Halloween).
export const houseDistance = (n) => n * HOLIDAY.length + HOLIDAY.houseAt;
// Play Together "Race home": through the holidays in calendar order, finishing at the family
// house at the end of the last holiday before Easter (Easter is skipped in races for now).
export const RACE_HOME_SLOT = HOLIDAYS.findIndex((h) => h.id === 'easter') - 1;
export const RACE_HOME_D = houseDistance(RACE_HOME_SLOT);
export const RACE_SEASON_CAP = RACE_HOME_SLOT * HOLIDAY.length + HOLIDAY.blendStart - 1;
// The tunnel nearest distance d, if there is one close by: {n, at, start, end}.
export function tunnelNear(d) {
  const n = Math.max(0, Math.round((d - HOLIDAY.houseAt) / HOLIDAY.length));
  if (edgeAt(n) !== 'tunnel') return null;
  const at = houseDistance(n);
  return { n, at, start: at - TUNNEL.before, end: at + TUNNEL.after };
}
// How "Christmassy" (snowy) a distance is: drives snow on roofs, fences and the house.
export const snowAt = (distance) => { const w = holidayWeights(distance); return w.christmas + w.newyear * 0.6; }; // New Year's keeps a frosting of snow
