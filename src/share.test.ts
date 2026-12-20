import { describe, expect, it } from 'vitest';
import type { Row } from './game.ts';
import { shareText } from './share.ts';

const rows: Row[] = [
  { raw: 'asszony', letters: ['a', 'sz', 'sz', 'o', 'ny'], states: ['present', 'absent', 'absent', 'correct', 'absent'] },
  { raw: 'karol', letters: ['k', 'a', 'r', 'o', 'l'], states: ['correct', 'correct', 'correct', 'correct', 'correct'] },
];

describe('shareText', () => {
  it('has the game name, day number, score and one emoji per letter', () => {
    expect(shareText({ day: 12, rows, won: true, maxGuesses: 6, highContrast: false })).toBe(
      'Szófürkész 12 2/6\n\n🟨⬛⬛🟩⬛\n🟩🟩🟩🟩🟩',
    );
  });

  it('marks a loss with X and practice games without a day', () => {
    expect(shareText({ day: null, rows: rows.slice(0, 1), won: false, maxGuesses: 6, highContrast: true })).toBe(
      'Szófürkész gyakorló X/6\n\n🟦⬛⬛🟧⬛',
    );
  });
});
