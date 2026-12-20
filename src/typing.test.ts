import { describe, expect, it } from 'vitest';
import { ALPHABET } from './letters.ts';
import { TypingBuffer, type KeyOutcome } from './typing.ts';

const TYPABLE = new Set(ALPHABET.filter((l) => !['q', 'w', 'y'].includes(l)));

function typed(keys: string, buffer = new TypingBuffer(5, TYPABLE)): { buffer: TypingBuffer; outcomes: KeyOutcome[] } {
  return { buffer, outcomes: [...keys].map((key) => buffer.key(key)) };
}

describe('digraph merging while typing', () => {
  it('merges characters into one letter', () => {
    const { buffer } = typed('asz');
    expect(buffer.letters).toEqual(['a', 'sz']);
    expect(typed('dzs').buffer.letters).toEqual(['dzs']);
    expect(typed('dz').buffer.letters).toEqual(['dz']);
  });

  it('shows a doubled digraph as two letters', () => {
    expect(typed('asszony').buffer.letters).toEqual(['a', 'sz', 'sz', 'o', 'ny']);
  });

  it('lets a character merge into the last letter of a full row', () => {
    const { buffer, outcomes } = typed('kolbas');
    expect(outcomes.at(-1)).toBe('full');
    expect(typed('asszon').buffer.letters).toHaveLength(5);
    const merged = typed('asszony').buffer;
    expect(merged.raw).toBe('asszony');
    expect(buffer.raw).toBe('kolba');
  });

  it('removes the whole last letter on backspace', () => {
    const { buffer } = typed('kasz');
    buffer.backspace();
    expect(buffer.raw).toBe('ka');
    const doubled = typed('assz').buffer;
    doubled.backspace();
    expect(doubled.letters).toEqual(['a', 'sz']);
  });

  it('rejects letters without a key, but not digraphs that contain them', () => {
    const { buffer, outcomes } = typed('aqy');
    expect(outcomes).toEqual(['typed', 'invalid', 'invalid']);
    expect(buffer.raw).toBe('a');
    expect(typed('gy').buffer.letters).toEqual(['gy']);
    expect(typed('nyly').buffer.letters).toEqual(['ny', 'ly']);
  });

  it('inserts whole letters from on-screen keys', () => {
    const buffer = new TypingBuffer(5, TYPABLE);
    for (const letter of ['a', 'sz', 'sz', 'o', 'ny']) expect(buffer.insert(letter)).toBe('typed');
    expect(buffer.raw).toBe('aszszony');
    expect(buffer.letters).toEqual(['a', 'sz', 'sz', 'o', 'ny']);
    expect(buffer.insert('a')).toBe('full');
  });
});

describe('dead keys while typing', () => {
  it.each([
    [',a', 'á'],
    [',e', 'é'],
    [',i', 'í'],
    [',o', 'ó'],
    [',u', 'ú'],
    ['.o', 'ö'],
    ['.u', 'ü'],
    [',.o', 'ő'],
    [',.u', 'ű'],
  ])('%s types %s', (keys, char) => {
    const { buffer, outcomes } = typed(keys);
    expect(outcomes.at(-1)).toBe('typed');
    expect(buffer.raw).toBe(char);
    expect(buffer.prefix).toBeNull();
  });

  it('works with uppercase letters', () => {
    expect(typed(',A').buffer.raw).toBe('á');
    expect(typed(',.O').buffer.raw).toBe('ő');
    expect(typed('SZ').buffer.letters).toEqual(['sz']);
  });

  it('accepts accented letters typed directly', () => {
    expect(typed('őÜ').buffer.raw).toBe('őü');
  });

  it('keeps the prefix waiting until the next key', () => {
    const { buffer, outcomes } = typed('k,.');
    expect(outcomes).toEqual(['typed', 'prefix', 'prefix']);
    expect(buffer.prefix).toBe(',.');
    expect(buffer.raw).toBe('k');
  });

  it.each(['.i', ',.a', ',s', '.,', ',,', '..', ',.,', ',..', '.a'])(
    'rejects %s: shakes, drops the prefix, inserts nothing',
    (keys) => {
      const { buffer, outcomes } = typed(`k${keys}`);
      expect(outcomes.at(-1)).toBe('invalid');
      expect(buffer.raw).toBe('k');
      expect(buffer.prefix).toBeNull();
    },
  );

  it('types the vowel after a rejected .,', () => {
    expect(typed('.,o').buffer.raw).toBe('o');
  });

  it('backspace with a prefix waiting removes only the prefix', () => {
    const { buffer } = typed('ka,.');
    buffer.backspace();
    expect(buffer.prefix).toBeNull();
    expect(buffer.raw).toBe('ka');
    buffer.backspace();
    expect(buffer.raw).toBe('k');
  });

  it('ignores a prefix when the row is full', () => {
    const { buffer, outcomes } = typed('almás,');
    expect(outcomes.at(-1)).toBe('full');
    expect(buffer.prefix).toBeNull();
  });

  it('ignores keys that type nothing', () => {
    const buffer = new TypingBuffer(5, TYPABLE);
    expect(buffer.key('Shift')).toBe('ignored');
    expect(buffer.key('1')).toBe('ignored');
    expect(buffer.raw).toBe('');
  });
});
