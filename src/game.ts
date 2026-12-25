import { splitGreedy } from './letters.ts';
import { best, score, type TileState } from './scoring.ts';
import type { WordEntry } from './words.ts';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface Row {
  raw: string;
  /** The stored split of the guess, which may differ from the greedy split shown while typing. */
  letters: string[];
  states: TileState[];
}

export type SubmitResult = { ok: true; row: Row } | { ok: false; reason: 'too-short' | 'unknown' };

export class Game {
  readonly answer: WordEntry;
  readonly maxGuesses: number;
  readonly rows: Row[] = [];
  status: GameStatus = 'playing';
  readonly #guesses: ReadonlyMap<string, WordEntry>;

  /**
   * `guesses`: valid guesses by every string that types them (see `guessIndex`). `history`: raw guesses to
   * replay, e.g. from storage. Guesses no longer in the word list are skipped.
   */
  constructor(answer: WordEntry, guesses: ReadonlyMap<string, WordEntry>, maxGuesses: number, history: readonly string[] = []) {
    this.answer = answer;
    this.maxGuesses = maxGuesses;
    this.#guesses = guesses;
    for (const raw of history) if (this.status === 'playing') this.submit(raw);
  }

  /**
   * Looks the raw input up in the word list. A greedy preview shorter than the word is still looked up, because
   * the preview can have fewer letters than the stored split.
   */
  submit(raw: string): SubmitResult {
    if (this.status !== 'playing') throw new Error('The game is over');
    const entry = this.#guesses.get(raw);
    if (!entry) {
      return { ok: false, reason: splitGreedy(raw).length < this.answer.letters.length ? 'too-short' : 'unknown' };
    }
    const row: Row = { raw: entry.raw, letters: entry.letters, states: score(entry.letters, this.answer.letters) };
    this.rows.push(row);
    if (row.states.every((s) => s === 'correct')) this.status = 'won';
    else if (this.rows.length >= this.maxGuesses) this.status = 'lost';
    return { ok: true, row };
  }

  /** The best state each letter has reached so far, for key colors. */
  keyStates(): Map<string, TileState> {
    const states = new Map<string, TileState>();
    for (const row of this.rows) row.letters.forEach((l, i) => states.set(l, best(states.get(l), row.states[i]!)));
    return states;
  }
}
