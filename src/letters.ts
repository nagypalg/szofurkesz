/** The 44 letters of the Hungarian alphabet, in alphabetical order. A tile holds one letter. */
export const ALPHABET = [
  'a', 'á', 'b', 'c', 'cs', 'd', 'dz', 'dzs', 'e', 'é', 'f', 'g', 'gy', 'h', 'i', 'í', 'j', 'k', 'l', 'ly', 'm', 'n',
  'ny', 'o', 'ó', 'ö', 'ő', 'p', 'q', 'r', 's', 'sz', 't', 'ty', 'u', 'ú', 'ü', 'ű', 'v', 'w', 'x', 'y', 'z', 'zs',
] as const;

export const LETTERS: ReadonlySet<string> = new Set(ALPHABET);

/** Letters written with more than one character. */
export const DIGRAPHS = ['cs', 'dz', 'dzs', 'gy', 'ly', 'ny', 'sz', 'ty', 'zs'] as const;

const TWO_CHAR_DIGRAPHS: Readonly<Record<string, true>> = {
  cs: true,
  dz: true,
  gy: true,
  ly: true,
  ny: true,
  sz: true,
  ty: true,
  zs: true,
};

/**
 * Doubled long consonants: only the first character is written twice (`asszony` = a·sz·sz·o·ny).
 * `ddzs` comes first so it wins over `ddz`.
 */
const DOUBLED: ReadonlyArray<readonly [chunk: string, letter: string]> = [
  ['ddzs', 'dzs'],
  ['ccs', 'cs'],
  ['ddz', 'dz'],
  ['ggy', 'gy'],
  ['lly', 'ly'],
  ['nny', 'ny'],
  ['ssz', 'sz'],
  ['tty', 'ty'],
  ['zzs', 'zs'],
];

/** Characters that can appear in a word: the single-character letters. */
const WORD_CHARS: ReadonlySet<string> = new Set(ALPHABET.filter((l) => l.length === 1));

export interface LetterSpan {
  letter: string;
  /**
   * Range of the raw characters the letter was read from. Both letters of a doubled digraph share the range
   * of the whole chunk (`ssz` → two `sz` letters spanning the same 3 characters).
   */
  start: number;
  end: number;
}

/**
 * Splits a lowercase string into letters greedily: doubled digraphs first, then `dzs`, then two-character
 * digraphs, then single characters. Wrong at compound boundaries (`házsor`); see {@link splitAt}.
 */
export function splitSpans(raw: string): LetterSpan[] {
  const spans: LetterSpan[] = [];
  let i = 0;
  outer: while (i < raw.length) {
    for (const [chunk, letter] of DOUBLED) {
      if (raw.startsWith(chunk, i)) {
        const end = i + chunk.length;
        spans.push({ letter, start: i, end }, { letter, start: i, end });
        i = end;
        continue outer;
      }
    }
    const len = raw.startsWith('dzs', i) ? 3 : TWO_CHAR_DIGRAPHS[raw.slice(i, i + 2)] ? 2 : 1;
    spans.push({ letter: raw.slice(i, i + len), start: i, end: i + len });
    i += len;
  }
  return spans;
}

export function splitGreedy(raw: string): string[] {
  return splitSpans(raw).map((s) => s.letter);
}

/**
 * Splits greedily within the segments between morpheme boundaries (character offsets), so that no letter
 * crosses a boundary: `splitAt('házsor', [3])` → h·á·z·s·o·r.
 */
export function splitAt(raw: string, boundaries: readonly number[]): string[] {
  const letters: string[] = [];
  let prev = 0;
  for (const b of [...boundaries].sort((x, y) => x - y)) {
    if (b <= prev || b >= raw.length) continue;
    letters.push(...splitGreedy(raw.slice(prev, b)));
    prev = b;
  }
  letters.push(...splitGreedy(raw.slice(prev)));
  return letters;
}

/**
 * Whether `letters` is a valid spelling of `raw`: either written out letter by letter, or with doubled
 * digraphs shortened (`sz sz` → `ssz`) wherever they occur.
 */
export function spells(letters: readonly string[], raw: string): boolean {
  if (letters.join('') === raw) return true;
  let i = 0;
  for (let k = 0; k < letters.length; k++) {
    const letter = letters[k]!;
    if (letter.length > 1 && letters[k + 1] === letter && raw.startsWith(letter[0] + letter, i)) {
      i += letter.length + 1;
      k++;
    } else if (raw.startsWith(letter, i)) {
      i += letter.length;
    } else {
      return false;
    }
  }
  return i === raw.length;
}

/**
 * Removes the last letter of the greedy split. Removing the second half of a doubled digraph keeps the
 * first one whole: `assz` (a·sz·sz) → `asz` (a·sz).
 */
export function removeLastLetter(raw: string): string {
  const spans = splitSpans(raw);
  const last = spans.at(-1);
  if (!last) return raw;
  const prev = spans.at(-2);
  if (prev && prev.start === last.start) return raw.slice(0, last.start) + last.letter;
  return raw.slice(0, last.start);
}

/** Dead-key prefixes for typing accented vowels on a keyboard without them. */
export type DeadKeyPrefix = ',' | '.' | ',.';

const COMPOSE: Readonly<Record<DeadKeyPrefix, Readonly<Record<string, string>>>> = {
  ',': { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' },
  '.': { o: 'ö', u: 'ü' },
  ',.': { o: 'ő', u: 'ű' },
};

export type ComposeResult =
  | { kind: 'prefix'; prefix: DeadKeyPrefix }
  | { kind: 'char'; char: string }
  | { kind: 'invalid' };

/**
 * Feeds one normalized key (see {@link normalizeKey}) to the dead-key state. `prefix` is the waiting prefix,
 * or null. Without a prefix, `,` and `.` start one and any other key passes through. With a prefix, only
 * `,` followed by `.` extends it; a vowel listed for the prefix composes; anything else is invalid.
 */
export function compose(prefix: DeadKeyPrefix | null, key: string): ComposeResult {
  if (prefix === null) {
    return key === ',' || key === '.' ? { kind: 'prefix', prefix: key } : { kind: 'char', char: key };
  }
  if (prefix === ',' && key === '.') return { kind: 'prefix', prefix: ',.' };
  const char = COMPOSE[prefix][key];
  return char ? { kind: 'char', char } : { kind: 'invalid' };
}

/** Substitutes for ő and ű produced by Latin-1 keyboard layouts. */
const LOOKALIKES: Readonly<Record<string, string>> = { õ: 'ő', ô: 'ő', û: 'ű' };

/**
 * Maps a `KeyboardEvent.key` value to a lowercase word character or dead-key prefix (`,` or `.`), or null
 * if the key types neither.
 */
export function normalizeKey(key: string): string | null {
  if (key === ',' || key === '.') return key;
  if ([...key].length !== 1) return null;
  const lower = key.toLowerCase();
  const char = LOOKALIKES[lower] ?? lower;
  return WORD_CHARS.has(char) ? char : null;
}
