import { describe, expect, it } from 'vitest';
import { ALPHABET, compose, normalizeKey, removeLastLetter, splitAt, splitGreedy, spells, type DeadKeyPrefix } from './letters.ts';

describe('alphabet', () => {
  it('has the 44 letters of the Hungarian alphabet', () => {
    expect(ALPHABET).toHaveLength(44);
    expect(new Set(ALPHABET).size).toBe(44);
  });
});

describe('splitting', () => {
  it.each([
    // PLAN.md §2: compound boundaries come from the dictionary, doubled consonants are expanded.
    ['házsor', [3], 'h á z s o r'],
    ['mézsör', [3], 'm é z s ö r'],
    ['asszony', [], 'a sz sz o ny'],
    ['meggy', [], 'm e gy gy'],
  ])('%s with boundaries %j → %s', (word, boundaries, letters) => {
    expect(splitAt(word, boundaries)).toEqual(letters.split(' '));
  });

  it('splits greedily without boundaries, which is wrong at compound boundaries', () => {
    expect(splitGreedy('házsor')).toEqual(['h', 'á', 'zs', 'o', 'r']);
    expect(splitGreedy('mézsör')).toEqual(['m', 'é', 'zs', 'ö', 'r']);
  });

  it('prefers dzs over dz', () => {
    expect(splitGreedy('lándzsa')).toEqual(['l', 'á', 'n', 'dzs', 'a']);
    expect(splitGreedy('bodza')).toEqual(['b', 'o', 'dz', 'a']);
    expect(splitGreedy('edzés')).toEqual(['e', 'dz', 'é', 's']);
    expect(splitGreedy('dzsem')).toEqual(['dzs', 'e', 'm']);
  });

  it.each([
    ['loccsan', 'l o cs cs a n'],
    ['briddzs', 'b r i dzs dzs'],
    ['eddz', 'e dz dz'],
    ['meggyes', 'm e gy gy e s'],
    ['gally', 'g a ly ly'],
    ['mennyi', 'm e ny ny i'],
    ['hosszú', 'h o sz sz ú'],
    ['pottyan', 'p o ty ty a n'],
    ['rizzsel', 'r i zs zs e l'],
  ])('expands the doubled digraph in %s', (word, letters) => {
    expect(splitGreedy(word)).toEqual(letters.split(' '));
  });

  it('keeps a compound boundary before a doubled-looking digraph', () => {
    // kis|szoba: s + sz, not sz·sz; üveg|gyöngy: g + gy, not gy·gy.
    expect(splitAt('kisszoba', [3])).toEqual(['k', 'i', 's', 'sz', 'o', 'b', 'a']);
    expect(splitAt('üveggyöngy', [4])).toEqual(['ü', 'v', 'e', 'g', 'gy', 'ö', 'n', 'gy']);
  });
});

describe('spells', () => {
  it('accepts letters written out or with doubled digraphs shortened', () => {
    expect(spells(['a', 'sz', 'sz', 'o', 'ny'], 'asszony')).toBe(true);
    expect(spells(['j', 'e', 'gy', 'gy', 'ű', 'r', 'ű'], 'jegygyűrű')).toBe(true);
    expect(spells(['h', 'á', 'z', 's', 'o', 'r'], 'házsor')).toBe(true);
    expect(spells(['b', 'r', 'i', 'dzs', 'dzs'], 'briddzs')).toBe(true);
  });

  it('rejects letters that spell another word', () => {
    expect(spells(['a', 'sz', 'o', 'ny'], 'asszony')).toBe(false);
    expect(spells(['h', 'á', 'z', 's', 'o'], 'házsor')).toBe(false);
  });
});

describe('removeLastLetter', () => {
  it('removes a whole digraph', () => {
    expect(removeLastLetter('asz')).toBe('a');
    expect(removeLastLetter('ládzs')).toBe('lá');
  });

  it('keeps the first half of a doubled digraph whole', () => {
    expect(removeLastLetter('assz')).toBe('asz');
    expect(removeLastLetter('briddzs')).toBe('bridzs');
  });

  it('does nothing to an empty string', () => {
    expect(removeLastLetter('')).toBe('');
  });
});

describe('dead keys', () => {
  it.each([
    [',', 'a', 'á'],
    [',', 'e', 'é'],
    [',', 'i', 'í'],
    [',', 'o', 'ó'],
    [',', 'u', 'ú'],
    ['.', 'o', 'ö'],
    ['.', 'u', 'ü'],
    [',.', 'o', 'ő'],
    [',.', 'u', 'ű'],
  ] as const)('%s + %s → %s', (prefix, key, char) => {
    expect(compose(prefix, key)).toEqual({ kind: 'char', char });
  });

  it('builds the ,. prefix only in that order', () => {
    expect(compose(null, ',')).toEqual({ kind: 'prefix', prefix: ',' });
    expect(compose(null, '.')).toEqual({ kind: 'prefix', prefix: '.' });
    expect(compose(',', '.')).toEqual({ kind: 'prefix', prefix: ',.' });
    expect(compose('.', ',')).toEqual({ kind: 'invalid' });
  });

  const vowels = ['a', 'á', 'e', 'é', 'i', 'í', 'o', 'ó', 'ö', 'ő', 'u', 'ú', 'ü', 'ű'];
  const valid: Readonly<Record<DeadKeyPrefix, readonly string[]>> = {
    ',': ['a', 'e', 'i', 'o', 'u', '.'],
    '.': ['o', 'u'],
    ',.': ['o', 'u'],
  };
  for (const prefix of [',', '.', ',.'] as const) {
    const invalid = [...vowels, 's', 'z', 'y', ',', '.'].filter((key) => !valid[prefix].includes(key));
    it(`rejects ${prefix} followed by ${invalid.join(' ')}`, () => {
      for (const key of invalid) expect(compose(prefix, key)).toEqual({ kind: 'invalid' });
    });
  }

  it('passes other keys through when no prefix waits', () => {
    expect(compose(null, 's')).toEqual({ kind: 'char', char: 's' });
  });
});

describe('normalizeKey', () => {
  it('lowercases letters, including accented ones', () => {
    expect(normalizeKey('A')).toBe('a');
    expect(normalizeKey('O')).toBe('o');
    expect(normalizeKey('Ő')).toBe('ő');
    expect(normalizeKey('ű')).toBe('ű');
  });

  it('maps Latin-1 substitutes to ő and ű', () => {
    expect(normalizeKey('õ')).toBe('ő');
    expect(normalizeKey('Û')).toBe('ű');
  });

  it('keeps the prefix keys and drops everything else', () => {
    expect(normalizeKey(',')).toBe(',');
    expect(normalizeKey('.')).toBe('.');
    for (const key of ['Shift', 'Enter', 'Dead', '1', ' ', 'ß', 'ä']) expect(normalizeKey(key)).toBeNull();
  });
});
