import { LAUNCH_DATE, TIME_ZONE } from './config.ts';

const DAY_MS = 86_400_000;
const LAUNCH_DAY = Date.parse(`${LAUNCH_DATE}T00:00:00Z`) / DAY_MS;

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** The calendar date in Budapest at `time` (ms since the epoch), as days since 1970-01-01. */
function budapestDate(time: number): number {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of dateFormat.formatToParts(time)) parts[part.type] = Number(part.value);
  return Date.UTC(parts.year!, parts.month! - 1, parts.day!) / DAY_MS;
}

/** Number of the daily puzzle at `now`: 1 on the launch date in Budapest, 1 before it as well. */
export function dayNumber(now: number): number {
  return Math.max(1, budapestDate(now) - LAUNCH_DAY + 1);
}

/** Index of the day's answer in the answer list, which is already in daily order. */
export function answerIndex(day: number, answerCount: number): number {
  return (day - 1) % answerCount;
}

/** Milliseconds from `now` to the next midnight in Budapest. */
export function msUntilNextDay(now: number): number {
  const today = budapestDate(now);
  // Days are 23–25 hours long; find the first millisecond of the next date by bisection.
  let low = now;
  let high = now + 26 * 3_600_000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (budapestDate(mid) > today) high = mid;
    else low = mid;
  }
  return high - now;
}
