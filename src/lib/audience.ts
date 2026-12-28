// Calendar day in India, independent of the server or browser time zone.
const dayMs = 86400000;
export function dayNumber(ms = Date.now()) {
  return Math.floor((ms + 330 * 60000) / dayMs);
}
export function dayKey(day: number) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}
export const visitKey = 'egaile-last-visit-day';
export function visitGap(previous: string | null, today: number) {
  const last = Number(previous);
  if (!Number.isInteger(last) || last > today || last <= 0) return 30;
  return Math.min(today - last, 30);
}

export type Kind = 'browser' | 'ai' | 'search' | 'other';
export type Counters = Record<string, number>;
export type Day = {
  date: string;
  browsers: Counters;
  ai: Counters;
  search: Counters;
  other: Counters;
  agents: Counters;
  referrals: Counters;
  gaps: Counters;
};
export function blank(date: string): Day {
  return { date, browsers: {}, ai: {}, search: {}, other: {}, agents: {}, referrals: {}, gaps: {} };
}
export function total(counters: Counters) {
  return Object.values(counters).reduce((n, value) => n + value, 0);
}
function combine(target: Counters, source: Counters) {
  for (const [key, count] of Object.entries(source)) target[key] = (target[key] ?? 0) + count;
}
// Days are oldest first. Count a browser only on its first visit inside the
// selected range, when its previous visit was before the start of the range.
export function report(days: Day[]) {
  const sums = blank('');
  let visitors = 0;
  const trend = days.map((day, index) => {
    for (const [gap, count] of Object.entries(day.gaps)) if (Number(gap) > index) visitors += count;
    for (const field of ['browsers', 'ai', 'search', 'other', 'agents', 'referrals'] as const)
      combine(sums[field], day[field]);
    return {
      date: day.date,
      browsers: total(day.browsers),
      ai: total(day.ai),
      visitors: total(day.gaps),
    };
  });
  return { sums, visitors, trend };
}
