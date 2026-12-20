import { describe, expect, it } from 'vitest';
import { LAUNCH_DATE } from './config.ts';
import { answerIndex, dayNumber, msUntilNextDay } from './daily.ts';

const at = (iso: string) => Date.parse(iso);
const HOUR = 3_600_000;

describe('dayNumber', () => {
  it('is 1 on the launch date and before it', () => {
    expect(dayNumber(at(`${LAUNCH_DATE}T12:00:00Z`))).toBe(1);
    expect(dayNumber(at('2000-01-01T12:00:00Z'))).toBe(1);
  });

  it('changes at midnight in Budapest in winter (UTC+1)', () => {
    const before = dayNumber(at('2030-01-15T22:59:59.999Z'));
    expect(dayNumber(at('2030-01-15T23:00:00Z'))).toBe(before + 1);
    // Midnight in UTC is 1 am in Budapest: same day.
    expect(dayNumber(at('2030-01-16T00:00:00Z'))).toBe(before + 1);
  });

  it('changes at midnight in Budapest in summer (UTC+2)', () => {
    const before = dayNumber(at('2030-07-15T21:59:59.999Z'));
    expect(dayNumber(at('2030-07-15T22:00:00Z'))).toBe(before + 1);
  });

  it('counts the 23-hour day when clocks go forward as one day', () => {
    // 31 March 2030 starts at 23:00 UTC the day before and ends at 22:00 UTC.
    const day = dayNumber(at('2030-03-30T23:00:00Z'));
    expect(dayNumber(at('2030-03-30T22:59:59.999Z'))).toBe(day - 1);
    expect(dayNumber(at('2030-03-31T21:59:59.999Z'))).toBe(day);
    expect(dayNumber(at('2030-03-31T22:00:00Z'))).toBe(day + 1);
  });

  it('counts the 25-hour day when clocks go back as one day', () => {
    // 27 October 2030 starts at 22:00 UTC the day before and ends at 23:00 UTC.
    const day = dayNumber(at('2030-10-26T22:00:00Z'));
    expect(dayNumber(at('2030-10-26T21:59:59.999Z'))).toBe(day - 1);
    expect(dayNumber(at('2030-10-27T22:59:59.999Z'))).toBe(day);
    expect(dayNumber(at('2030-10-27T23:00:00Z'))).toBe(day + 1);
  });

  it('advances by one per calendar day across a whole year', () => {
    let previous = dayNumber(at('2030-01-01T11:00:00Z'));
    for (let d = 1; d < 365; d++) {
      const day = dayNumber(at('2030-01-01T11:00:00Z') + d * 24 * HOUR);
      expect(day).toBe(previous + 1);
      previous = day;
    }
  });
});

describe('msUntilNextDay', () => {
  it('counts to the next midnight in Budapest', () => {
    expect(msUntilNextDay(at('2030-01-15T23:00:00Z'))).toBe(24 * HOUR);
    expect(msUntilNextDay(at('2030-01-15T22:59:59Z'))).toBe(1000);
    expect(msUntilNextDay(at('2030-07-15T12:00:00Z'))).toBe(10 * HOUR);
  });

  it('is 23 and 25 hours at the start of the days when clocks change', () => {
    expect(msUntilNextDay(at('2030-03-30T23:00:00Z'))).toBe(23 * HOUR);
    expect(msUntilNextDay(at('2030-10-26T22:00:00Z'))).toBe(25 * HOUR);
  });
});

describe('answerIndex', () => {
  it('starts at the first answer and wraps around', () => {
    expect(answerIndex(1, 3)).toBe(0);
    expect(answerIndex(3, 3)).toBe(2);
    expect(answerIndex(4, 3)).toBe(0);
  });
});
