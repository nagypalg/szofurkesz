import { describe, expect, it } from 'vitest';
import { best, score } from './scoring.ts';

const word = (letters: string) => letters.split(' ');
const states = (guess: string, answer: string) =>
  score(word(guess), word(answer)).map((s) => ({ correct: 'G', present: 'Y', absent: '-' })[s]).join('');

describe('score', () => {
  it('marks greens, yellows and grays', () => {
    expect(states('k a r o l', 'k o r a l')).toBe('GYGYG');
    expect(states('a b c d e', 'f g h i j')).toBe('-----');
  });

  it('one in the guess, two in the answer', () => {
    expect(states('a l m a i', 'e l l e n')).toBe('-G---');
    expect(states('l a p o s', 'k e l l é')).toBe('Y----');
  });

  it('two in the guess, one in the answer: only the first copy is yellow', () => {
    expect(states('s s a b c', 'x y z s d')).toBe('Y----');
  });

  it('two in the guess, one in the answer: a green copy leaves nothing for a yellow', () => {
    expect(states('l e l k i', 'p a l á k')).toBe('--GY-');
  });

  it('green and yellow for the same letter', () => {
    // Answer has two a's; the guess has three: one green, one yellow, one gray.
    expect(states('a a a b c', 'a d e a f')).toBe('GY---');
    // The green copy is counted before yellows, even when it comes later.
    expect(states('a b c d a', 'x y z w a')).toBe('----G');
  });

  it('treats a digraph and its characters as different letters', () => {
    expect(states('s a l á t', 'sz a l o n')).toBe('-GG--');
    expect(states('z s á k s', 'zs á k o s')).toBe('--YYG');
    expect(states('sz e g é ly', 'cs e r e p')).toBe('-G---');
  });

  it('treats accented letters as unrelated letters', () => {
    expect(states('o ó ö ő u', 'ő ö ó o ü')).toBe('YYYY-');
  });
});

describe('best', () => {
  it('ranks green over yellow over gray', () => {
    expect(best(undefined, 'absent')).toBe('absent');
    expect(best('absent', 'present')).toBe('present');
    expect(best('correct', 'present')).toBe('correct');
    expect(best('present', 'absent')).toBe('present');
  });
});
