import { compose, normalizeKey, removeLastLetter, splitGreedy, type DeadKeyPrefix } from './letters.ts';

/**
 * - `typed`: the input changed.
 * - `prefix`: a dead-key prefix is waiting.
 * - `invalid`: invalid dead-key combination or a letter without a key; nothing was inserted (shake the row).
 * - `full`: the row has no room for another letter; nothing was inserted.
 * - `ignored`: not a typing key.
 */
export type KeyOutcome = 'typed' | 'prefix' | 'invalid' | 'full' | 'ignored';

/**
 * The row being typed: a raw string, shown split greedily into letters, plus a waiting dead-key prefix
 * (PLAN.md §2, §4).
 */
export class TypingBuffer {
  raw = '';
  prefix: DeadKeyPrefix | null = null;
  readonly #maxLetters: number;
  readonly #letters: ReadonlySet<string>;

  /** `letters`: the letters that can be typed; any other letter is rejected. */
  constructor(maxLetters: number, letters: ReadonlySet<string>) {
    this.#maxLetters = maxLetters;
    this.#letters = letters;
  }

  /** The greedy split shown while typing. */
  get letters(): string[] {
    return splitGreedy(this.raw);
  }

  /** Handles one physical key (a `KeyboardEvent.key` value), composing dead-key prefixes. */
  key(key: string): KeyOutcome {
    const normalized = normalizeKey(key);
    if (normalized === null) return 'ignored';
    const result = compose(this.prefix, normalized);
    switch (result.kind) {
      case 'prefix':
        // A prefix always becomes a vowel, which needs a tile of its own.
        if (this.prefix === null && this.letters.length >= this.#maxLetters) return 'full';
        this.prefix = result.prefix;
        return 'prefix';
      case 'invalid':
        this.prefix = null;
        return 'invalid';
      case 'char':
        return this.insert(result.char);
    }
  }

  /** Appends a character or a whole letter (on-screen keys), dropping any waiting prefix. */
  insert(text: string): KeyOutcome {
    this.prefix = null;
    const next = this.raw + text;
    const letters = splitGreedy(next);
    if (letters.some((l) => !this.#letters.has(l))) return 'invalid';
    if (letters.length > this.#maxLetters) return 'full';
    this.raw = next;
    return 'typed';
  }

  /** Removes the waiting prefix if there is one, else the whole last letter. */
  backspace(): void {
    if (this.prefix !== null) this.prefix = null;
    else this.raw = removeLastLetter(this.raw);
  }

  clear(): void {
    this.raw = '';
    this.prefix = null;
  }
}
