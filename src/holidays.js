// The run goes through the year's holidays in calendar order, then starts the
// next year: Halloween → Day of the Dead → Thanksgiving → Christmas → Easter → ...
// Each holiday is HOLIDAY.length metres long. Near its end the street gradually
// turns into the next holiday, and the family house stands at the very end:
// the runner goes in, and comes back out into the next holiday.
export const HOLIDAYS = [
  { id: 'halloween', name: 'Halloween', color: '#ffcf70' },
  { id: 'dead', name: 'Day of the Dead', color: '#ff8fd8' },
  { id: 'thanksgiving', name: 'Thanksgiving', color: '#ffb35c' },
  { id: 'christmas', name: 'Christmas', color: '#d1f6ff' },
  { id: 'easter', name: 'Easter', color: '#c9f59a' },
];
export const HOLIDAY_IDS = HOLIDAYS.map((h) => h.id);
export const HOLIDAY = {
  length: 800,                    // metres per holiday
  blendStart: 560, blendEnd: 760, // the street turns into the next holiday here
  houseAt: 790,                   // the family house: run in, come out in the next holiday
};

const smooth = (f) => f * f * (3 - 2 * f);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Where in the year a distance falls: the holiday index n (keeps counting past
// Easter), the current and next holiday ids, and how far the blend has gone.
export function holidayAt(distance) {
  const d = Math.max(0, distance), L = HOLIDAY.length;
  const n = Math.floor(d / L), off = d - n * L;
  const cur = HOLIDAYS[n % HOLIDAYS.length], next = HOLIDAYS[(n + 1) % HOLIDAYS.length];
  const f = smooth(clamp01((off - HOLIDAY.blendStart) / (HOLIDAY.blendEnd - HOLIDAY.blendStart)));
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
// Distance of the house at the end of holiday number n (0 = end of the first Halloween).
export const houseDistance = (n) => n * HOLIDAY.length + HOLIDAY.houseAt;
// How "Christmassy" (snowy) a distance is: drives snow on roofs, fences and the house.
export const snowAt = (distance) => holidayWeights(distance).christmas;
