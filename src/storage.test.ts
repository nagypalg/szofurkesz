import { describe, expect, it } from 'vitest';
import { currentStreak, defaultState, loadState, migrate, recordDaily, recordPractice, saveState } from './storage.ts';

const fresh = () => defaultState().daily.stats;

describe('daily stats', () => {
  it('counts consecutive wins as a streak', () => {
    let stats = recordDaily(fresh(), 10, true, 3);
    stats = recordDaily(stats, 11, true, 4);
    expect(stats).toMatchObject({ played: 2, won: 2, streak: 2, maxStreak: 2, distribution: [0, 0, 1, 1] });
    expect(currentStreak(stats, 11)).toBe(2);
    expect(currentStreak(stats, 12)).toBe(2);
  });

  it('breaks the streak on a loss or a missed day, keeping the longest', () => {
    let stats = recordDaily(fresh(), 10, true, 3);
    stats = recordDaily(stats, 11, true, 2);
    expect(currentStreak(stats, 13)).toBe(0);
    stats = recordDaily(stats, 13, true, 5);
    expect(stats.streak).toBe(1);
    stats = recordDaily(stats, 14, false, 6);
    expect(stats).toMatchObject({ played: 4, won: 3, streak: 0, maxStreak: 2, distribution: [0, 1, 1, 0, 1] });
    expect(currentStreak(stats, 14)).toBe(0);
  });

  it('records each day once', () => {
    const stats = recordDaily(fresh(), 10, true, 3);
    expect(recordDaily(stats, 10, true, 3)).toBe(stats);
  });
});

describe('practice stats', () => {
  it('counts games and wins without a streak', () => {
    let stats = recordPractice(defaultState().practice.stats, true, 2);
    stats = recordPractice(stats, false, 6);
    expect(stats).toEqual({ played: 2, won: 1, distribution: [0, 1] });
  });
});

describe('storage', () => {
  it('starts over on data it does not recognize', () => {
    expect(migrate(null)).toEqual(defaultState());
    expect(migrate({ version: 99 })).toEqual(defaultState());
    expect(migrate('garbage')).toEqual(defaultState());
  });

  it('round-trips the saved state', () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    } as Storage;
    const state = defaultState();
    state.daily.game = { day: 3, guesses: ['karol'] };
    saveState(state, storage);
    expect(loadState(storage)).toEqual(state);
  });

  it('falls back to defaults when storage is unavailable', () => {
    const storage = {
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    } as unknown as Storage;
    expect(loadState(storage)).toEqual(defaultState());
  });
});
