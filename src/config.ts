export const GAME_NAME = 'Szófürkész';

/** Letters (tiles) per word. */
export const WORD_LENGTH = 5;

/** Chosen with `npm run simulate` (PLAN.md §5). */
export const MAX_GUESSES = 6;

/** Day 1 of the daily sequence, a calendar date in {@link TIME_ZONE}. */
export const LAUNCH_DATE = '2026-12-20';

export const TIME_ZONE = 'Europe/Budapest';

/**
 * Letters without an on-screen key (PLAN.md §3). No answer contains them, and guesses that contain them are
 * left out of the word list, so every valid guess can be typed on the on-screen keyboard.
 */
export const DROPPED_LETTERS: readonly string[] = ['q', 'w', 'y'];

/** Seed of the shuffle that fixes the order of the daily answers. Changing it reorders every future day. */
export const ANSWER_SHUFFLE_SEED = 20261220;
