import { describe, expect, it } from 'vitest';
import { addDays, isBookable, istDate, istInstant, openSlots, weekday } from '../server/schedule.js';

const provider = { work_start: 9, work_end: 12, day_off: 0 };
const now = new Date('2026-03-02T00:00:00Z'); // Monday, 05:30 in India
const monday = '2026-03-02';
const at = (hhmm, date = monday) => {
  const [h, m] = hhmm.split(':').map(Number);
  return istInstant(date, h * 60 + m);
};
const times = (options) =>
  openSlots({ provider, date: monday, durationMin: 60, busy: [], now, ...options })
    .map((d) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(11, 16));

describe('India dates', () => {
  it('uses the Indian calendar day, not the UTC one', () => {
    expect(istDate('2026-03-01T19:00:00Z')).toBe('2026-03-02');
    expect(istDate('2026-03-01T18:00:00Z')).toBe('2026-03-01');
  });
  it('crosses month ends', () => expect(addDays('2026-02-28', 1)).toBe('2026-03-01'));
  it('knows weekdays', () => expect(weekday(monday)).toBe(1));
});

describe('openSlots', () => {
  it('only offers times where the whole job fits in the working day', () => {
    expect(times()).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
  });
  it('removes times that overlap a booking, but allows back-to-back jobs', () => {
    const busy = [{ starts_at: at('10:00'), ends_at: at('10:30') }];
    expect(times({ busy })).toEqual(['09:00', '10:30', '11:00']);
  });
  it('needs an hour of notice', () => {
    expect(times({ now: at('09:10') })).toEqual(['10:30', '11:00']);
  });
  it('is empty on the day off, in the past and too far ahead', () => {
    expect(times({ date: '2026-03-08' })).toEqual([]);
    expect(times({ date: '2026-02-27' })).toEqual([]);
    expect(times({ date: addDays(monday, 31) })).toEqual([]);
  });
  it('is empty when the job is longer than the working day', () => {
    expect(times({ durationMin: 240 })).toEqual([]);
  });
});

describe('isBookable', () => {
  const check = (startsAt) => isBookable({ provider, startsAt, durationMin: 60, now });
  it('accepts a time on the grid', () => expect(check(at('09:30'))).toBe(true));
  it('rejects times off the grid, before opening and past closing', () => {
    expect(check(at('09:10'))).toBe(false);
    expect(check(at('08:30'))).toBe(false);
    expect(check(at('11:30'))).toBe(false);
  });
});
