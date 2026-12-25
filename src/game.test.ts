import { describe, expect, it } from 'vitest';
import { Game } from './game.ts';
import { ALPHABET } from './letters.ts';
import { TypingBuffer } from './typing.ts';
import { guessIndex, type WordEntry } from './words.ts';

const entry = (raw: string, letters: string): WordEntry => ({ raw, letters: letters.split(' ') });
const WORDS = [
  entry('asszony', 'a sz sz o ny'),
  entry('karol', 'k a r o l'),
  entry('szoba', 'sz o b a'),
  // pác|só: the greedy split p·á·cs·ó has only 4 letters.
  entry('pácsó', 'p á c s ó'),
  entry('sakál', 's a k á l'),
  entry('szalon', 'sz a l o n'),
].filter((w) => w.letters.length === 5);
const GUESSES = guessIndex(WORDS);
const answer = (raw: string) => GUESSES.get(raw)!;

describe('Game', () => {
  it('submits a word whose typed preview has fewer letters than the stored split', () => {
    const buffer = new TypingBuffer(5, new Set(ALPHABET));
    for (const key of 'pácsó') buffer.key(key);
    expect(buffer.letters).toEqual(['p', 'á', 'cs', 'ó']);
    const game = new Game(answer('sakál'), GUESSES, 6);
    const result = game.submit(buffer.raw);
    expect(result.ok && result.row.letters).toEqual(['p', 'á', 'c', 's', 'ó']);
    expect(result.ok && result.row.states).toEqual(['absent', 'present', 'absent', 'present', 'absent']);
  });

  it('accepts a doubled digraph typed as two digraph keys, keeping the word as spelled', () => {
    const buffer = new TypingBuffer(5, new Set(ALPHABET));
    for (const letter of ['a', 'sz', 'sz', 'o', 'ny']) buffer.insert(letter);
    expect(buffer.raw).toBe('aszszony');
    const game = new Game(answer('karol'), GUESSES, 6);
    const result = game.submit(buffer.raw);
    expect(result.ok && result.row).toMatchObject({ raw: 'asszony', letters: ['a', 'sz', 'sz', 'o', 'ny'] });
  });

  it('rejects unknown words, telling short input apart', () => {
    const game = new Game(answer('karol'), GUESSES, 6);
    expect(game.submit('szob')).toEqual({ ok: false, reason: 'too-short' });
    expect(game.submit('kalap')).toEqual({ ok: false, reason: 'unknown' });
    expect(game.rows).toHaveLength(0);
  });

  it('is won on a guess with every letter correct', () => {
    const game = new Game(answer('karol'), GUESSES, 6);
    game.submit('asszony');
    expect(game.status).toBe('playing');
    game.submit('karol');
    expect(game.status).toBe('won');
    expect(() => game.submit('karol')).toThrow();
  });

  it('is lost after the last guess', () => {
    const game = new Game(answer('karol'), GUESSES, 2);
    game.submit('asszony');
    game.submit('szalon');
    expect(game.status).toBe('lost');
  });

  it('replays a saved history, skipping words no longer in the list', () => {
    const game = new Game(answer('karol'), GUESSES, 6, ['asszony', 'nincsilyen', 'karol', 'szalon']);
    expect(game.rows.map((r) => r.raw)).toEqual(['asszony', 'karol']);
    expect(game.status).toBe('won');
  });

  it('colors each key with the best state of its letter', () => {
    const game = new Game(answer('szalon'), GUESSES, 6, ['sakál', 'asszony']);
    const keys = game.keyStates();
    expect(keys.get('s')).toBe('absent');
    expect(keys.get('sz')).toBe('present');
    expect(keys.get('a')).toBe('correct');
    expect(keys.get('l')).toBe('present');
    expect(keys.get('o')).toBe('correct');
    expect(keys.has('b')).toBe(false);
  });
});
