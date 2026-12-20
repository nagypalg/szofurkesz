import { GAME_NAME } from './config.ts';
import type { Row } from './game.ts';
import type { TileState } from './scoring.ts';

const EMOJI: Readonly<Record<TileState, string>> = { correct: '🟩', present: '🟨', absent: '⬛' };
const HIGH_CONTRAST_EMOJI: Readonly<Record<TileState, string>> = { correct: '🟧', present: '🟦', absent: '⬛' };

export interface ShareInput {
  /** Day number of a daily game; null for practice. */
  day: number | null;
  rows: readonly Row[];
  won: boolean;
  maxGuesses: number;
  highContrast: boolean;
}

/** `Szófürkész 12 4/6` (or `Szófürkész gyakorló X/6`) followed by the emoji grid. */
export function shareText({ day, rows, won, maxGuesses, highContrast }: ShareInput): string {
  const emoji = highContrast ? HIGH_CONTRAST_EMOJI : EMOJI;
  const title = `${GAME_NAME} ${day ?? 'gyakorló'} ${won ? rows.length : 'X'}/${maxGuesses}`;
  return [title, '', ...rows.map((row) => row.states.map((s) => emoji[s]).join(''))].join('\n');
}

/** Shares with the Web Share API when available, else copies to the clipboard. */
export async function share(text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Not allowed here (e.g. no user activation): fall back to the clipboard.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
