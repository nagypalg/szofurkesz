export const STORAGE_KEY = 'szofurkesz';

export interface DailyStats {
  played: number;
  won: number;
  /** Consecutive daily wins ending on `lastWonDay`. */
  streak: number;
  maxStreak: number;
  lastWonDay: number | null;
  lastPlayedDay: number | null;
  /** `distribution[n - 1]`: games won with n guesses. */
  distribution: number[];
}

export interface PracticeStats {
  played: number;
  won: number;
  distribution: number[];
}

export interface Settings {
  highContrast: boolean;
}

/** Everything kept in localStorage. Bump `version` and extend {@link migrate} when the format changes. */
export interface SavedState {
  version: 1;
  settings: Settings;
  helpSeen: boolean;
  daily: { stats: DailyStats; game: { day: number; guesses: string[] } | null };
  practice: { stats: PracticeStats; game: { answer: string; guesses: string[] } | null };
}

export function defaultState(): SavedState {
  return {
    version: 1,
    settings: { highContrast: false },
    helpSeen: false,
    daily: {
      stats: { played: 0, won: 0, streak: 0, maxStreak: 0, lastWonDay: null, lastPlayedDay: null, distribution: [] },
      game: null,
    },
    practice: { stats: { played: 0, won: 0, distribution: [] }, game: null },
  };
}

/** Brings stored data of any known version to the current format; anything unrecognized starts over. */
export function migrate(data: unknown): SavedState {
  if (typeof data === 'object' && data !== null && 'version' in data && data.version === 1) {
    return data as SavedState;
  }
  return defaultState();
}

/** Storage can be unavailable (disabled cookies, some private modes): the game then keeps nothing. */
export function loadState(storage: Storage | undefined = globalThis.localStorage): SavedState {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return text ? migrate(JSON.parse(text)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function saveState(state: SavedState, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Unavailable or full: progress is simply not kept.
  }
}

function addToDistribution(distribution: readonly number[], guesses: number): number[] {
  const next = [...distribution];
  while (next.length < guesses) next.push(0);
  next[guesses - 1]!++;
  return next;
}

/** Records a finished daily game. A day already recorded is not counted twice. */
export function recordDaily(stats: DailyStats, day: number, won: boolean, guesses: number): DailyStats {
  if (stats.lastPlayedDay === day) return stats;
  const streak = won ? (stats.lastWonDay === day - 1 ? stats.streak + 1 : 1) : 0;
  return {
    played: stats.played + 1,
    won: stats.won + (won ? 1 : 0),
    streak,
    maxStreak: Math.max(stats.maxStreak, streak),
    lastWonDay: won ? day : stats.lastWonDay,
    lastPlayedDay: day,
    distribution: won ? addToDistribution(stats.distribution, guesses) : stats.distribution,
  };
}

/** The streak as of `today`: broken if neither today nor yesterday was won. */
export function currentStreak(stats: DailyStats, today: number): number {
  return stats.lastWonDay !== null && stats.lastWonDay >= today - 1 ? stats.streak : 0;
}

export function recordPractice(stats: PracticeStats, won: boolean, guesses: number): PracticeStats {
  return {
    played: stats.played + 1,
    won: stats.won + (won ? 1 : 0),
    distribution: won ? addToDistribution(stats.distribution, guesses) : stats.distribution,
  };
}
