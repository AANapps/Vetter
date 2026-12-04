import { describe, expect, it } from 'vitest';
import { parseWhen, scheduleText, whenText } from './schedule';

describe('when it runs, from words', () => {
  it('reads days of the week, times and intervals', () => {
    expect(parseWhen('Run it every Monday and Tuesday at 9am')).toEqual({ frequency: 'weekly', weekdays: [0, 1], time: '9:00' });
    expect(parseWhen('Mondays, Wednesdays and Fridays at 2:30pm')).toEqual({ frequency: 'weekly', weekdays: [0, 2, 4], time: '14:30' });
    expect(parseWhen('every weekday at 8')).toEqual({ frequency: 'weekly', weekdays: [0, 1, 2, 3, 4], time: '8:00' });
    expect(parseWhen('daily at 7am')).toEqual({ frequency: 'daily', time: '7:00' });
    expect(parseWhen('every 3 days')).toEqual({ frequency: 'every', days: 3 });
    expect(parseWhen('check every 10 minutes')).toEqual({ frequency: '15m' });
    expect(parseWhen('Every hour')).toEqual({ frequency: '1h' });
    expect(parseWhen('Instantly')).toEqual({ frequency: 'instant' });
    expect(parseWhen('New row in the monthly sheet')).toBeNull();
  });
  it('writes it back so it reads the same', () => {
    const w = { frequency: 'weekly' as const, weekdays: [0, 1], days: 3, time: '9:00' };
    expect(scheduleText(w)).toBe('Every Monday and Tuesday at 9:00');
    expect(parseWhen(scheduleText(w))).toEqual({ frequency: 'weekly', weekdays: [0, 1], time: '9:00' });
    expect(whenText({ ...w, weekdays: [0, 1, 2, 3, 4] })).toBe('Every weekday at 9:00');
    expect(whenText({ ...w, frequency: '15m' })).toBe('Every 15 minutes');
  });
});
