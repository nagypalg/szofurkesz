import type { Row } from '../game.ts';
import type { TileState } from '../scoring.ts';
import { el, prefersReducedMotion } from './dom.ts';

export const STATE_LABEL: Readonly<Record<TileState, string>> = {
  correct: 'jó helyen',
  present: 'máshol van a szóban',
  absent: 'nincs a szóban',
};

/** Per-tile reveal delay and flip duration; must match `--reveal-step` and `--flip-duration` in style.css. */
const REVEAL_STEP_MS = 250;
const FLIP_MS = 500;

function setTile(tile: HTMLElement, letter: string, state: TileState | 'tbd' | 'pending' | 'empty'): void {
  tile.textContent = letter;
  tile.dataset.state = state;
  tile.dataset.len = String(letter.length);
}

/** The guess grid: one row per guess, one tile per letter. */
export class Board {
  readonly #element: HTMLElement;
  #rows: HTMLElement[] = [];
  #typed = 0;

  constructor(element: HTMLElement) {
    this.#element = element;
  }

  /** Rebuilds the grid showing the submitted rows of a game. */
  reset(rows: readonly Row[], maxGuesses: number, wordLength: number): void {
    this.#element.style.setProperty('--rows', String(maxGuesses));
    this.#rows = Array.from({ length: maxGuesses }, (_, r) =>
      el(
        'div',
        { class: 'row', role: 'group', 'aria-label': `${r + 1}. tipp` },
        ...Array.from({ length: wordLength }, () => el('div', { class: 'tile', 'data-state': 'empty' })),
      ),
    );
    this.#element.replaceChildren(...this.#rows);
    rows.forEach((row, r) => this.#showRow(r, row));
    this.#typed = 0;
  }

  /** Shows the greedy split being typed in row `r`, and a waiting dead-key prefix in the next tile. */
  setInput(r: number, letters: readonly string[], prefix: string | null): void {
    const tiles = this.#tiles(r);
    tiles.forEach((tile, i) => {
      if (i < letters.length) setTile(tile, letters[i]!, 'tbd');
      else if (i === letters.length && prefix !== null) setTile(tile, prefix, 'pending');
      else setTile(tile, '', 'empty');
      tile.removeAttribute('role');
      tile.removeAttribute('aria-label');
    });
    const added = tiles[letters.length - 1];
    if (letters.length > this.#typed && added) this.#replay(added, 'pop');
    this.#typed = letters.length;
  }

  /** Redraws row `r` with the stored split and flips its tiles one by one. Returns the duration in ms. */
  reveal(r: number, row: Row): number {
    this.#typed = 0;
    this.#showRow(r, row);
    const tiles = this.#tiles(r);
    if (prefersReducedMotion()) return 0;
    tiles.forEach((tile, i) => {
      tile.style.setProperty('--i', String(i));
      this.#replay(tile, 'reveal');
    });
    return (tiles.length - 1) * REVEAL_STEP_MS + FLIP_MS;
  }

  shake(r: number): void {
    const row = this.#rows[r];
    if (row) this.#replay(row, 'shake');
  }

  bounce(r: number): void {
    if (prefersReducedMotion()) return;
    this.#tiles(r).forEach((tile, i) => {
      tile.style.setProperty('--i', String(i));
      this.#replay(tile, 'bounce');
    });
  }

  #showRow(r: number, row: Row): void {
    this.#tiles(r).forEach((tile, i) => {
      const letter = row.letters[i] ?? '';
      const state = row.states[i]!;
      setTile(tile, letter, state);
      // A role is needed for screen readers to read the label of a div.
      tile.setAttribute('role', 'img');
      tile.setAttribute('aria-label', `${letter.toUpperCase()}, ${STATE_LABEL[state]}`);
    });
  }

  #tiles(r: number): HTMLElement[] {
    return [...(this.#rows[r]?.children ?? [])] as HTMLElement[];
  }

  /** Restarts a CSS animation class. */
  #replay(element: HTMLElement, className: string): void {
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
    element.addEventListener('animationend', () => element.classList.remove(className), { once: true });
  }
}
