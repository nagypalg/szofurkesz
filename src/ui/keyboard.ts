import { DROPPED_LETTERS } from '../config.ts';
import type { TileState } from '../scoring.ts';
import { STATE_LABEL } from './board.ts';
import { el } from './dom.ts';

export const ENTER = 'enter';
export const BACKSPACE = 'backspace';

/**
 * Hungarian QWERTZ. The accented vowels get a row of their own, in the order they appear on a Hungarian
 * keyboard; the digraphs get another, because key colors are per letter (PLAN.md §4).
 */
const LAYOUT: readonly (readonly string[])[] = [
  ['ö', 'ü', 'ó', 'ő', 'ú', 'é', 'á', 'ű', 'í'],
  ['q', 'w', 'e', 'r', 't', 'z', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  [ENTER, 'y', 'x', 'c', 'v', 'b', 'n', 'm', BACKSPACE],
  ['cs', 'dz', 'dzs', 'gy', 'ly', 'ny', 'sz', 'ty', 'zs'],
];

const ENTER_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 5v6a3 3 0 0 1-3 3H6m4-4-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BACKSPACE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m12 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export class Keyboard {
  readonly #keys = new Map<string, HTMLButtonElement>();

  /** `onKey` receives a letter, {@link ENTER} or {@link BACKSPACE}. */
  constructor(element: HTMLElement, onKey: (key: string) => void) {
    const dropped = new Set(DROPPED_LETTERS);
    const rows = LAYOUT.map((keys) =>
      el(
        'div',
        { class: 'keyboard-row' },
        ...keys
          .filter((key) => !dropped.has(key))
          .map((key) => {
            const label = key === ENTER ? 'Küldés' : key === BACKSPACE ? 'Törlés' : key.toUpperCase();
            const button = el('button', {
              type: 'button',
              class: key === ENTER || key === BACKSPACE ? 'key key-wide' : 'key',
              'data-key': key,
              'data-len': key.length,
              'aria-label': label,
            });
            if (key === ENTER) button.innerHTML = ENTER_ICON;
            else if (key === BACKSPACE) button.innerHTML = BACKSPACE_ICON;
            else button.textContent = key;
            button.addEventListener('click', () => onKey(key));
            this.#keys.set(key, button);
            return button;
          }),
      ),
    );
    element.replaceChildren(...rows);
  }

  setStates(states: ReadonlyMap<string, TileState>): void {
    for (const [key, button] of this.#keys) {
      if (key === ENTER || key === BACKSPACE) continue;
      const state = states.get(key);
      if (state) {
        button.dataset.state = state;
        button.setAttribute('aria-label', `${key.toUpperCase()}, ${STATE_LABEL[state]}`);
      } else {
        delete button.dataset.state;
        button.setAttribute('aria-label', key.toUpperCase());
      }
    }
  }
}
