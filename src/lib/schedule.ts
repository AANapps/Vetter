/**
 * When an automation runs, read from plain words and written back the same way (user, 2026-12-04: "every Monday and
 * Tuesday" in a prompt must show as that in How it runs). One reader for the AI's trigger names, the saved schedule
 * on the map and what people type, so they can't disagree. Pure, no imports.
 */

export type Frequency = 'instant' | '5m' | '15m' | '1h' | 'daily' | 'weekly' | 'every';

export interface When {
  frequency: Frequency;
  // For 'weekly': the days it runs, 0 = Monday … 6 = Sunday
  weekdays: number[];
  // For 'every'
  days: number;
  time: string;
}

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_WORDS: RegExp[] = [/\bmon(day)?s?\b/, /\btue(s|sday)?s?\b/, /\bwed(nesday)?s?\b/, /\bthu(r|rs|rsday)?s?\b/, /\bfri(day)?s?\b/, /\bsat(urday)?s\b|\bsaturday\b/, /\bsundays?\b/];

export const TIMED: Partial<Record<Frequency, string>> = { instant: 'Instantly', '5m': 'Every 5 minutes', '15m': 'Every 15 minutes', '1h': 'Every hour' };
export const isScheduled = (f: Frequency) => f === 'daily' || f === 'weekly' || f === 'every';

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const daysText = (weekdays: number[]) => {
  const d = [...new Set(weekdays)].sort();
  if (d.join() === '0,1,2,3,4') return 'weekday';
  if (d.length === 7) return 'day';
  return list(d.map((i) => DAY_NAMES[i]));
};

// "Every Monday and Tuesday at 9:00"; '' when it isn't on a schedule
export const scheduleText = (w: Pick<When, 'frequency' | 'weekdays' | 'days' | 'time'>) =>
  w.frequency === 'daily'
    ? `Every day at ${w.time}`
    : w.frequency === 'weekly'
      ? `Every ${daysText(w.weekdays.length ? w.weekdays : [0])} at ${w.time}`
      : w.frequency === 'every'
        ? `Every ${w.days} days at ${w.time}`
        : '';
export const whenText = (w: When) => TIMED[w.frequency] ?? scheduleText(w);

const TIME = /(?:\bat\s+)?\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b|\bat\s+(\d{1,2})(?:[:.](\d{2}))?\b|\b(\d{1,2}):(\d{2})\b/;
export function readTime(text: string): string | null {
  const m = text.toLowerCase().match(TIME);
  if (!m) return null;
  let h = Number(m[1] ?? m[4] ?? m[6]);
  const min = m[2] ?? m[5] ?? m[7] ?? '00';
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  return h > 23 || Number(min) > 59 ? null : `${h}:${min}`;
}

/** What a piece of text says about when it runs, or null when it says nothing. */
export function parseWhen(text: string): Partial<When> | null {
  const t = ` ${String(text ?? '').toLowerCase().replace(/[’']/g, "'")} `;
  const time = readTime(t) ?? undefined;
  const at = time ? { time } : {};
  const mins = t.match(/every\s+(\d{1,3})\s*(?:min|minutes?|mins?)\b/);
  if (mins) {
    const n = Number(mins[1]);
    return { frequency: n <= 5 ? '5m' : n <= 15 ? '15m' : '1h' };
  }
  if (/\bhourly\b|every hour\b|each hour\b/.test(t)) return { frequency: '1h' };
  const every = t.match(/every\s+(\d{1,2})\s+days?\b/);
  if (every) return { frequency: 'every', days: Math.max(2, Math.min(30, Number(every[1]))), ...at };
  if (/\bweekdays?\b|every working day|monday\s+(to|-|–|through)\s+friday|mon\s*(-|–|to)\s*fri/.test(t)) return { frequency: 'weekly', weekdays: [0, 1, 2, 3, 4], ...at };
  const named = DAY_WORDS.map((re, i) => (re.test(t) ? i : -1)).filter((i) => i >= 0);
  if (named.length) return { frequency: 'weekly', weekdays: named, ...at };
  if (/every day|\bdaily\b|each day|every (morning|evening|night)|once a day/.test(t)) return { frequency: 'daily', ...at };
  if (/every week|\bweekly\b|once a week/.test(t)) return { frequency: 'weekly', weekdays: [0], ...at };
  if (/instantly|as soon as|straight away|right away|real.?time|the moment/.test(t)) return { frequency: 'instant' };
  return null;
}
