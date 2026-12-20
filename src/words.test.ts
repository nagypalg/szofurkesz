import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DROPPED_LETTERS, WORD_LENGTH } from './config.ts';
import { LETTERS, spells } from './letters.ts';
import { formatWordList, parseWordList } from './words.ts';

const load = (file: string) => parseWordList(readFileSync(new URL(`../public/words/${file}`, import.meta.url), 'utf8'));

describe('word list format', () => {
  it('round-trips', () => {
    const words = [{ raw: 'asszony', letters: ['a', 'sz', 'sz', 'o', 'ny'] }];
    expect(formatWordList(words)).toBe('asszony a sz sz o ny\n');
    expect(parseWordList(formatWordList(words))).toEqual(words);
  });
});

// The generated lists (npm run words) must satisfy what the game relies on.
describe('generated word lists', () => {
  const answers = load('answers.txt');
  const guesses = load('guesses.txt');
  const byRaw = new Map(guesses.map((g) => [g.raw, g]));

  it('has words of exactly WORD_LENGTH letters that spell the raw word', () => {
    for (const word of guesses) {
      expect(word.letters, word.raw).toHaveLength(WORD_LENGTH);
      expect(word.letters.every((l) => LETTERS.has(l) && !DROPPED_LETTERS.includes(l)), word.raw).toBe(true);
      expect(spells(word.letters, word.raw), word.raw).toBe(true);
    }
    expect(byRaw.size).toBe(guesses.length);
  });

  it('has every answer among the guesses, with the same split, once', () => {
    expect(answers.length).toBeGreaterThan(1000);
    expect(new Set(answers.map((a) => a.raw)).size).toBe(answers.length);
    for (const answer of answers) expect(byRaw.get(answer.raw), answer.raw).toEqual(answer);
  });
});
