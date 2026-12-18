import { WEEKDAYS, WEEKDAY_LABELS, type OpenHours, type Weekday } from './types';

/** A moment in a space's local week: 0 = Sunday, minutes since midnight. */
export interface WeekMoment {
  day: number;
  minutes: number;
}

const MIN_PER_DAY = 24 * 60;

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Current local time in the given IANA time zone. Falls back to the browser's zone. */
export function nowIn(timezone: string, at: Date = new Date()): WeekMoment {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = Object.fromEntries(fmt.formatToParts(at).map((p) => [p.type, p.value]));
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
    return { day: day < 0 ? at.getDay() : day, minutes: Number(parts.hour) % 24 * 60 + Number(parts.minute) };
  } catch {
    return { day: at.getDay(), minutes: at.getHours() * 60 + at.getMinutes() };
  }
}

interface Interval { day: number; start: number; end: number }

function intervals(h: OpenHours): Interval[] {
  const out: Interval[] = [];
  WEEKDAYS.forEach((d, i) => {
    for (const [s, e] of h.weekly[d] ?? []) out.push({ day: i, start: toMinutes(s), end: toMinutes(e) });
  });
  return out;
}

export interface OpenStatus {
  state: 'open' | 'closed' | 'unknown';
  /** Minutes until the current state changes, if known. */
  changeIn: number | null;
  /** Human text such as "Open until 8:30pm" or "Closed · opens Mon 9am". */
  text: string;
}

/** Is the space open at the given local moment? */
export function isOpenAt(h: OpenHours, at: WeekMoment): boolean {
  return findOpenInterval(h, at) !== null;
}

/** Open at any point on the given local day? */
export function isOpenOn(h: OpenHours, day: number): boolean {
  return (h.weekly[WEEKDAYS[day]] ?? []).length > 0;
}

function findOpenInterval(h: OpenHours, at: WeekMoment): Interval | null {
  for (const iv of intervals(h)) {
    if (iv.day === at.day && at.minutes >= iv.start && at.minutes < iv.end) return iv;
    // Spill-over from the previous day (e.g. 6:00–26:00 covers 0:00–2:00 the next day).
    if ((iv.day + 1) % 7 === at.day && iv.end > MIN_PER_DAY && at.minutes + MIN_PER_DAY < iv.end) return iv;
  }
  return null;
}

export function openStatus(h: OpenHours | null, at: WeekMoment): OpenStatus {
  if (!h) return { state: 'unknown', changeIn: null, text: 'Hours vary' };
  const iv = findOpenInterval(h, at);
  if (iv) {
    const endAbs = iv.day * MIN_PER_DAY + iv.end;
    let nowAbs = at.day * MIN_PER_DAY + at.minutes;
    if (nowAbs > endAbs) nowAbs -= 7 * MIN_PER_DAY; // spill-over across the Sat→Sun boundary
    const changeIn = endAbs - nowAbs;
    const closesSoon = changeIn <= 60;
    return {
      state: 'open',
      changeIn,
      text: `Open until ${formatTime(iv.end)}${closesSoon ? ' (closing soon)' : ''}`,
    };
  }
  // Next opening within the coming week.
  const nowAbs = at.day * MIN_PER_DAY + at.minutes;
  let best: { abs: number; iv: Interval } | null = null;
  for (const cand of intervals(h)) {
    let abs = cand.day * MIN_PER_DAY + cand.start;
    if (abs <= nowAbs) abs += 7 * MIN_PER_DAY;
    if (!best || abs < best.abs) best = { abs, iv: cand };
  }
  if (!best) return { state: 'closed', changeIn: null, text: 'Closed' };
  const changeIn = best.abs - nowAbs;
  const sameDay = best.iv.day === at.day && best.abs - nowAbs < MIN_PER_DAY;
  const tomorrow = best.iv.day === (at.day + 1) % 7 && changeIn < 2 * MIN_PER_DAY;
  const when = sameDay ? `at ${formatTime(best.iv.start)}` : tomorrow ? `tomorrow ${formatTime(best.iv.start)}` : `${WEEKDAY_LABELS[WEEKDAYS[best.iv.day]]} ${formatTime(best.iv.start)}`;
  return { state: 'closed', changeIn, text: `Closed · opens ${when}` };
}

/** "9am", "8:30pm"; minutes past 24h wrap ("26:00" → "2am"). */
export function formatTime(min: number): string {
  const m = ((min % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  if (h24 === 0 && mm === 0) return 'midnight';
  if (h24 === 12 && mm === 0) return 'noon';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = h24 < 12 ? 'am' : 'pm';
  return mm === 0 ? `${h12}${suffix}` : `${h12}:${String(mm).padStart(2, '0')}${suffix}`;
}

/** Rows for a weekly table, Monday first, consecutive identical days merged. */
export function weeklyRows(h: OpenHours): Array<{ days: string; hours: string; today: boolean }> {
  const order: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const todayIdx = nowIn(h.timezone).day;
  const text = (d: Weekday) => {
    const ivs = h.weekly[d] ?? [];
    if (!ivs.length) return 'Closed';
    return ivs.map(([s, e]) => `${formatTime(toMinutes(s))}–${formatTime(toMinutes(e))}`).join(', ');
  };
  const rows: Array<{ from: Weekday; to: Weekday; hours: string; today: boolean }> = [];
  for (const d of order) {
    const t = text(d);
    const last = rows[rows.length - 1];
    const isToday = WEEKDAYS[todayIdx] === d;
    if (last && last.hours === t) {
      last.to = d;
      last.today ||= isToday;
    } else {
      rows.push({ from: d, to: d, hours: t, today: isToday });
    }
  }
  return rows.map((r) => ({
    days: r.from === r.to ? WEEKDAY_LABELS[r.from] : `${WEEKDAY_LABELS[r.from]}–${WEEKDAY_LABELS[r.to]}`,
    hours: r.hours,
    today: r.today,
  }));
}
