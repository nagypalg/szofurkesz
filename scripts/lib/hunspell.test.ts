import { describe, expect, it } from 'vitest';
import { splitAt } from '../../src/letters.ts';
import { hyBoundaries, parseMorph } from './hunspell.ts';

describe('hyBoundaries', () => {
  it('reads a single offset', () => {
    expect(hyBoundaries('üzletág', ['5'])).toEqual({ boundaries: [5], mismatch: false });
  });

  it('reads compound boundaries, ignoring hyphenation points', () => {
    expect(hyBoundaries('házsor', ['ház|sor'])).toEqual({ boundaries: [3], mismatch: false });
    expect(hyBoundaries('üveggyöngy', ['ü=veg|gyöngy'])).toEqual({ boundaries: [4], mismatch: false });
    expect(hyBoundaries('vízsugár', ['víz|su-gár'])).toEqual({ boundaries: [3], mismatch: false });
    expect(hyBoundaries('üzemanyagár', ['üzem|anyag||ár'])).toEqual({ boundaries: [4, 9], mismatch: false });
  });

  it('accepts a field cut short and merges several fields', () => {
    expect(hyBoundaries('kisszoba', ['kis|szo-b'])).toEqual({ boundaries: [3], mismatch: false });
    expect(hyBoundaries('miegymás', ['2', 'mi|egy|más'])).toEqual({ boundaries: [2, 5], mismatch: false });
  });

  it('flags a field that does not spell the word', () => {
    expect(hyBoundaries('sakkör', ['sakk|kör'])).toEqual({ boundaries: [], mismatch: true });
  });

  it('gives the correct splits of PLAN.md §2 together with splitAt', () => {
    const split = (word: string, hy: string[]) => splitAt(word, hyBoundaries(word, hy).boundaries).join(' ');
    expect(split('házsor', ['ház|sor'])).toBe('h á z s o r');
    expect(split('mézsör', ['méz|sör'])).toBe('m é z s ö r');
    expect(split('asszony', [])).toBe('a sz sz o ny');
    expect(split('meggy', [])).toBe('m e gy gy');
    expect(split('pácsó', ['pác|só'])).toBe('p á c s ó');
  });
});

describe('parseMorph', () => {
  it('groups fields by tag', () => {
    const morph = parseMorph('st:edz po:vrb ds:Ás_PROCESS/RESULT_noun ts:NOM hy:4 hy:ab|cd');
    expect(morph.get('po')).toEqual(['vrb']);
    expect(morph.get('hy')).toEqual(['4', 'ab|cd']);
    expect(morph.has('is')).toBe(false);
  });
});
