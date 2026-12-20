import type { TileState } from '../scoring.ts';
import { STATE_LABEL } from './board.ts';
import { byId, el } from './dom.ts';

/** The one modal dialog, reused for help, stats and settings. */
export class Dialog {
  readonly #dialog = byId<HTMLDialogElement>('dialog');
  readonly #title = byId('dialog-title');
  readonly #body = byId('dialog-body');
  #onClose: (() => void) | undefined;

  constructor() {
    byId('dialog-close').addEventListener('click', () => this.#dialog.close());
    // A click on the backdrop lands on the <dialog> itself.
    this.#dialog.addEventListener('click', (event) => {
      if (event.target === this.#dialog) this.#dialog.close();
    });
    this.#dialog.addEventListener('close', () => {
      const onClose = this.#onClose;
      this.#onClose = undefined;
      onClose?.();
    });
  }

  get isOpen(): boolean {
    return this.#dialog.open;
  }

  /** Replaces the content; `onClose` runs once when this content is closed or replaced. */
  show(title: string, content: Node[], onClose?: () => void): void {
    const previous = this.#onClose;
    this.#onClose = onClose;
    previous?.();
    this.#title.textContent = title;
    this.#body.replaceChildren(...content);
    if (!this.#dialog.open) this.#dialog.showModal();
  }

  close(): void {
    this.#dialog.close();
  }
}

function exampleRow(letters: readonly string[], marked: number, state: TileState): HTMLElement {
  return el(
    'div',
    { class: 'example-row', role: 'img', 'aria-label': `${letters.join('').toUpperCase()}: ${letters[marked]!.toUpperCase()} ${STATE_LABEL[state]}` },
    ...letters.map((letter, i) =>
      el('div', { class: 'tile', 'data-state': i === marked ? state : 'tbd', 'data-len': letter.length }, letter),
    ),
  );
}

export function helpContent(maxGuesses: number): Node[] {
  return [
    el('p', {}, `Találd ki a szót ${maxGuesses} tippből! Minden tipp egy szótári alakú, ötbetűs magyar szó (például `, el('i', {}, 'ház'), ', de nem ', el('i', {}, 'házak'), ').'),
    el(
      'p',
      {},
      'A kétjegyű és háromjegyű betűk (cs, dz, dzs, gy, ly, ny, sz, ty, zs) egy mezőt foglalnak el: az ',
      el('i', {}, 'asszony'),
      ' öt betű (a·sz·sz·o·ny), a ',
      el('i', {}, 'szőlő'),
      ' csak négy. Az ékezetes betűk külön betűk: o, ó, ö, ő négy különböző betű.',
    ),
    el('p', {}, 'Tippelés után a mezők színe mutatja, mennyire jár közel a tipped:'),
    exampleRow(['cs', 'a', 'p', 'a', 't'], 0, 'correct'),
    el('p', {}, 'A ', el('b', {}, 'CS'), ' benne van a szóban, és jó helyen áll.'),
    exampleRow(['h', 'o', 'sz', 'sz', 'ú'], 2, 'present'),
    el('p', {}, 'Az ', el('b', {}, 'SZ'), ' benne van a szóban, de máshol áll.'),
    exampleRow(['f', 'e', 'h', 'é', 'r'], 4, 'absent'),
    el('p', {}, 'Az ', el('b', {}, 'R'), ' nincs benne a szóban.'),
    el(
      'p',
      {},
      'Egy betű annyiszor színeződik, ahányszor a szóban előfordul. Az S és a Z semmit nem árul el az SZ-ről, és fordítva.',
    ),
    el(
      'p',
      { class: 'hint' },
      'Ékezetek magyar billentyűzet nélkül: ',
      el('kbd', {}, ',a'),
      ' → á, ',
      el('kbd', {}, '.o'),
      ' → ö, ',
      el('kbd', {}, ',.o'),
      ' → ő (e, i, u hasonlóan). Az sz, cs, dzs… betűk maguktól összeállnak.',
    ),
    el('p', {}, 'Napi szó: minden nap új szó, magyar idő szerint éjfélkor. Gyakorlás: korlátlan játék, külön statisztikával.'),
    el(
      'p',
      { class: 'credits' },
      'Szólista: ',
      el('a', { href: 'https://magyarispell.sourceforge.net/', target: '_blank', rel: 'noopener' }, 'Magyar Ispell'),
      ' (MPL 2.0 / LGPL 3+), gyakorisági adatok: ',
      el('a', { href: 'https://github.com/hermitdave/FrequencyWords', target: '_blank', rel: 'noopener' }, 'FrequencyWords'),
      ' (CC BY-SA 4.0).',
    ),
  ];
}

export interface StatsView {
  heading: string;
  /** Label and value pairs. */
  numbers: ReadonlyArray<readonly [string, string]>;
  distribution: readonly number[];
  maxGuesses: number;
  /** Guess count of the finished game to highlight, if it was won. */
  highlight: number | null;
  /** Extra content below the distribution: countdown, buttons. */
  footer: Node[];
}

export function statsContent(view: StatsView): Node[] {
  const max = Math.max(1, ...view.distribution);
  const bars = Array.from({ length: view.maxGuesses }, (_, i) => {
    const count = view.distribution[i] ?? 0;
    return el(
      'div',
      { class: 'bar-row' },
      el('span', { class: 'bar-label' }, String(i + 1)),
      el(
        'div',
        { class: 'bar-track', role: 'img', 'aria-label': `${i + 1} tippből: ${count}` },
        el(
          'div',
          { class: i + 1 === view.highlight ? 'bar bar-highlight' : 'bar', style: `--share: ${count / max}` },
          String(count),
        ),
      ),
    );
  });
  return [
    el('p', { class: 'stats-heading' }, view.heading),
    el(
      'div',
      { class: 'stats-numbers' },
      ...view.numbers.map(([label, value]) =>
        el('div', { class: 'stat' }, el('div', { class: 'stat-value' }, value), el('div', { class: 'stat-label' }, label)),
      ),
    ),
    el('h3', {}, 'Tippek száma a nyert játékokban'),
    el('div', { class: 'distribution' }, ...bars),
    ...view.footer,
  ];
}

export function settingsContent(highContrast: boolean, onHighContrast: (on: boolean) => void): Node[] {
  const checkbox = el('input', { type: 'checkbox', class: 'switch', id: 'high-contrast', checked: highContrast });
  checkbox.addEventListener('change', () => onHighContrast(checkbox.checked));
  return [
    el(
      'div',
      { class: 'setting' },
      el(
        'label',
        { for: 'high-contrast' },
        el('span', { class: 'setting-title' }, 'Nagy kontraszt'),
        el('span', { class: 'setting-hint' }, 'Narancs és kék színek a zöld és sárga helyett, színtévesztőknek.'),
      ),
      checkbox,
    ),
    el(
      'p',
      { class: 'hint' },
      'A mezőkön a szín mellett jel is mutatja az állapotot: aláhúzás, ha a betű jó helyen van, pont, ha máshol van a szóban.',
    ),
  ];
}
