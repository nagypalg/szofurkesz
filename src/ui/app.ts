import { DROPPED_LETTERS, MAX_GUESSES, WORD_LENGTH } from '../config.ts';
import { answerIndex, dayNumber, msUntilNextDay } from '../daily.ts';
import { Game } from '../game.ts';
import { ALPHABET } from '../letters.ts';
import { share, shareText } from '../share.ts';
import {
  STORAGE_KEY,
  currentStreak,
  loadState,
  recordDaily,
  recordPractice,
  saveState,
  type SavedState,
} from '../storage.ts';
import { TypingBuffer, type KeyOutcome } from '../typing.ts';
import type { WordData, WordEntry } from '../words.ts';
import { Board, STATE_LABEL } from './board.ts';
import { Dialog, helpContent, settingsContent, statsContent, type StatsView } from './dialogs.ts';
import { byId, el } from './dom.ts';
import { BACKSPACE, ENTER, Keyboard } from './keyboard.ts';
import { toast } from './toast.ts';

type Mode = 'daily' | 'practice';

/** By number of guesses; the last guess always gets the last message. */
const WIN_MESSAGES = ['Zseniális!', 'Lenyűgöző!', 'Nagyszerű!', 'Szép munka!', 'Ügyes!', 'Meglett!', 'Huh, ez meleg volt!'];

/** Every letter with an on-screen key. */
const TYPABLE_LETTERS: ReadonlySet<string> = new Set(ALPHABET.filter((l) => !DROPPED_LETTERS.includes(l)));

const percent = (part: number, whole: number) => (whole === 0 ? '0' : String(Math.round((100 * part) / whole)));

export class App {
  readonly #words: WordData;
  #state: SavedState;
  readonly #board = new Board(byId('board'));
  readonly #keyboard: Keyboard;
  readonly #dialog = new Dialog();
  readonly #buffer = new TypingBuffer(WORD_LENGTH, TYPABLE_LETTERS);
  #mode: Mode = 'daily';
  #day: number;
  #daily: Game;
  #practice: Game;
  /** A guess is being revealed; input waits for it. */
  #revealing = false;

  constructor(words: WordData) {
    this.#words = words;
    this.#state = loadState();
    this.#day = dayNumber(Date.now());
    this.#daily = this.#dailyGame();
    this.#practice = this.#restorePractice() ?? this.#newPracticeGame();
    this.#keyboard = new Keyboard(byId('keyboard'), (key) => this.#onScreenKey(key));

    document.addEventListener('keydown', (event) => this.#onPhysicalKey(event));
    // A button clicked with the mouse would keep focus, and the Enter key would press it again instead of
    // submitting the guess. Blurring before the click is handled also keeps dialogs from returning focus to it.
    document.addEventListener(
      'click',
      (event) => {
        const button = (event.target as Element).closest('button');
        if (event.detail > 0 && button && !button.closest('dialog')) button.blur();
      },
      true,
    );
    byId('help-button').addEventListener('click', () => this.#showHelp());
    byId('stats-button').addEventListener('click', () => this.#showStats());
    byId('settings-button').addEventListener('click', () => this.#showSettings());
    for (const button of document.querySelectorAll<HTMLElement>('[data-mode]')) {
      button.addEventListener('click', () => this.#setMode(button.dataset.mode as Mode));
    }
    byId('new-practice').addEventListener('click', () => this.#newPracticeRequested());
    document.addEventListener('visibilitychange', () => this.#checkDay());
    // Another tab saved: take its state, so that saving here does not overwrite its progress.
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) this.#reload();
    });
    setInterval(() => this.#checkDay(), 30_000);

    this.#applySettings();
    this.#render();
    if (!this.#state.helpSeen) {
      this.#state.helpSeen = true;
      this.#save();
      this.#showHelp();
    } else if (this.#daily.status !== 'playing') {
      this.#showStats();
    }
  }

  get #game(): Game {
    return this.#mode === 'daily' ? this.#daily : this.#practice;
  }

  #dailyGame(): Game {
    const answer = this.#words.answers[answerIndex(this.#day, this.#words.answers.length)]!;
    const saved = this.#state.daily.game;
    const history = saved?.day === this.#day ? saved.guesses : [];
    return new Game(answer, this.#words.guesses, MAX_GUESSES, history);
  }

  #restorePractice(): Game | null {
    const saved = this.#state.practice.game;
    if (!saved) return null;
    const answer = this.#words.answers.find((a) => a.raw === saved.answer);
    return answer ? new Game(answer, this.#words.guesses, MAX_GUESSES, saved.guesses) : null;
  }

  #newPracticeGame(): Game {
    const { answers } = this.#words;
    let answer: WordEntry;
    do answer = answers[Math.floor(Math.random() * answers.length)]!;
    while (answers.length > 1 && answer.raw === this.#state.practice.game?.answer);
    this.#state.practice.game = { answer: answer.raw, guesses: [] };
    this.#save();
    return new Game(answer, this.#words.guesses, MAX_GUESSES);
  }

  #save(): void {
    saveState(this.#state);
  }

  #reload(): void {
    this.#state = loadState();
    this.#daily = this.#dailyGame();
    this.#practice = this.#restorePractice() ?? this.#newPracticeGame();
    this.#applySettings();
    this.#render();
  }

  #render(): void {
    const game = this.#game;
    this.#buffer.clear();
    this.#board.reset(game.rows, game.maxGuesses, WORD_LENGTH);
    this.#keyboard.setStates(game.keyStates());
    for (const button of document.querySelectorAll<HTMLElement>('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === this.#mode));
    }
    byId('new-practice').hidden = this.#mode !== 'practice';
  }

  #setMode(mode: Mode): void {
    if (mode === this.#mode || this.#revealing) return;
    this.#mode = mode;
    this.#render();
  }

  /** Starts the next daily game once midnight has passed in Budapest. */
  #checkDay(): void {
    const day = dayNumber(Date.now());
    if (day === this.#day) return;
    this.#day = day;
    this.#daily = this.#dailyGame();
    if (this.#mode === 'daily') {
      this.#dialog.close();
      this.#render();
    }
  }

  #canType(): boolean {
    return !this.#revealing && this.#game.status === 'playing';
  }

  #onPhysicalKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || this.#dialog.isOpen) return;
    // Enter and Space keep activating a focused control.
    if ((event.key === 'Enter' || event.key === ' ') && (event.target as Element).closest('button, a, input')) return;
    if (event.key === 'Enter') this.#submit();
    else if (event.key === 'Backspace') this.#backspace();
    else {
      if (!this.#canType()) return;
      const outcome = this.#buffer.key(event.key);
      if (outcome === 'ignored') return;
      this.#afterInput(outcome);
    }
    event.preventDefault();
  }

  #onScreenKey(key: string): void {
    if (key === ENTER) this.#submit();
    else if (key === BACKSPACE) this.#backspace();
    else if (this.#canType()) this.#afterInput(this.#buffer.insert(key));
  }

  #afterInput(outcome: KeyOutcome): void {
    if (outcome === 'invalid') this.#board.shake(this.#game.rows.length);
    this.#showInput();
  }

  #showInput(): void {
    this.#board.setInput(this.#game.rows.length, this.#buffer.letters, this.#buffer.prefix);
  }

  #backspace(): void {
    if (!this.#canType()) return;
    this.#buffer.backspace();
    this.#showInput();
  }

  #submit(): void {
    if (this.#revealing) return;
    const game = this.#game;
    if (game.status !== 'playing') {
      // Enter after a finished practice game starts the next one.
      if (this.#mode === 'practice') this.#startPractice();
      return;
    }
    if (this.#buffer.prefix !== null) this.#buffer.backspace();
    const r = game.rows.length;
    const result = game.submit(this.#buffer.raw);
    if (!result.ok) {
      this.#showInput();
      this.#board.shake(r);
      toast(result.reason === 'too-short' ? 'Kevés betű' : 'Nincs a szólistában');
      return;
    }
    this.#buffer.clear();
    this.#record(game);
    byId('announcer').textContent = result.row.letters
      .map((letter, i) => `${letter.toUpperCase()} ${STATE_LABEL[result.row.states[i]!]}`)
      .join(', ');
    this.#revealing = true;
    setTimeout(() => {
      this.#revealing = false;
      if (game !== this.#game) return;
      this.#keyboard.setStates(game.keyStates());
      if (game.status !== 'playing') this.#finish(game, r);
    }, this.#board.reveal(r, result.row));
  }

  /** Saves the guesses and, when the game is over, the stats. */
  #record(game: Game): void {
    const guesses = game.rows.map((row) => row.raw);
    const won = game.status === 'won';
    if (game === this.#daily) {
      this.#state.daily.game = { day: this.#day, guesses };
      if (game.status !== 'playing') {
        this.#state.daily.stats = recordDaily(this.#state.daily.stats, this.#day, won, guesses.length);
      }
    } else {
      this.#state.practice.game = { answer: game.answer.raw, guesses };
      if (game.status !== 'playing') {
        this.#state.practice.stats = recordPractice(this.#state.practice.stats, won, guesses.length);
      }
    }
    this.#save();
  }

  #finish(game: Game, r: number): void {
    if (game.status === 'won') {
      this.#board.bounce(r);
      const guesses = game.rows.length;
      toast(guesses === game.maxGuesses ? WIN_MESSAGES.at(-1)! : WIN_MESSAGES[Math.min(guesses, WIN_MESSAGES.length - 1) - 1]!);
    } else {
      toast(game.answer.raw.toUpperCase(), 3000);
    }
    setTimeout(() => {
      if (game === this.#game && !this.#dialog.isOpen) this.#showStats();
    }, 1800);
  }

  #startPractice(): void {
    this.#practice = this.#newPracticeGame();
    if (this.#mode === 'practice') this.#render();
  }

  /**
   * A new practice word before the current game is over. A game with guesses counts as lost once confirmed,
   * so that skipping hard words does not raise the win rate; one without guesses is just replaced.
   */
  #newPracticeRequested(): void {
    if (this.#revealing) return;
    const game = this.#practice;
    if (game.status !== 'playing' || game.rows.length === 0) {
      this.#startPractice();
      return;
    }
    const giveUp = () => {
      this.#dialog.close();
      this.#state.practice.stats = recordPractice(this.#state.practice.stats, false, game.rows.length);
      toast(`A szó: ${game.answer.raw.toUpperCase()}`, 3000);
      this.#startPractice();
    };
    this.#dialog.show('Új szó?', [
      el('p', {}, 'Ha most új szót kérsz, ez a játék vereségnek számít.'),
      el(
        'div',
        { class: 'dialog-actions' },
        el('button', { type: 'button', class: 'button button-primary', onclick: giveUp }, 'Feladom'),
        el('button', { type: 'button', class: 'button', onclick: () => this.#dialog.close() }, 'Mégse'),
      ),
    ]);
  }

  #applySettings(): void {
    document.documentElement.classList.toggle('high-contrast', this.#state.settings.highContrast);
  }

  #showHelp(): void {
    this.#dialog.show('Hogyan játssz?', helpContent(MAX_GUESSES));
  }

  #showSettings(): void {
    this.#dialog.show(
      'Beállítások',
      settingsContent(this.#state.settings.highContrast, (on) => {
        this.#state.settings.highContrast = on;
        this.#save();
        this.#applySettings();
      }),
    );
  }

  #showStats(): void {
    const game = this.#game;
    const over = game.status !== 'playing';
    const footer: Node[] = [];
    if (over) footer.push(el('p', { class: 'answer' }, 'A megfejtés: ', el('b', {}, game.answer.raw.toUpperCase())));
    let onClose: (() => void) | undefined;
    if (this.#mode === 'daily') {
      const countdown = el('span', { class: 'countdown' });
      const tick = () => {
        // Past midnight: the next game starts, which closes this dialog.
        if (dayNumber(Date.now()) !== this.#day) return this.#checkDay();
        const left = Math.ceil(msUntilNextDay(Date.now()) / 1000);
        const units = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
        countdown.textContent = units.map((n) => String(n).padStart(2, '0')).join(':');
      };
      tick();
      const timer = setInterval(tick, 1000);
      onClose = () => clearInterval(timer);
      footer.push(el('p', { class: 'next-word' }, 'Következő szó: ', countdown));
    }
    const actions = el('div', { class: 'dialog-actions' });
    if (over) {
      actions.append(el('button', { type: 'button', class: 'button button-primary', onclick: () => void this.#share(game) }, 'Megosztás'));
    }
    if (over && this.#mode === 'practice') {
      const next = () => {
        this.#dialog.close();
        this.#startPractice();
      };
      actions.append(el('button', { type: 'button', class: 'button', onclick: next }, 'Új szó'));
    }
    if (actions.childElementCount > 0) footer.push(actions);

    const highlight = game.status === 'won' ? game.rows.length : null;
    let view: StatsView;
    if (this.#mode === 'daily') {
      const { stats } = this.#state.daily;
      view = {
        heading: `Napi szó · ${this.#day}. nap`,
        numbers: [
          ['Játszott', String(stats.played)],
          ['Nyert %', percent(stats.won, stats.played)],
          ['Sorozat', String(currentStreak(stats, this.#day))],
          ['Leghosszabb sorozat', String(stats.maxStreak)],
        ],
        distribution: stats.distribution,
        maxGuesses: MAX_GUESSES,
        highlight,
        footer,
      };
    } else {
      const { stats } = this.#state.practice;
      view = {
        heading: 'Gyakorlás',
        numbers: [
          ['Játszott', String(stats.played)],
          ['Nyert %', percent(stats.won, stats.played)],
        ],
        distribution: stats.distribution,
        maxGuesses: MAX_GUESSES,
        highlight,
        footer,
      };
    }
    this.#dialog.show('Statisztika', statsContent(view), onClose);
  }

  async #share(game: Game): Promise<void> {
    const text = shareText({
      day: game === this.#daily ? this.#day : null,
      rows: game.rows,
      won: game.status === 'won',
      maxGuesses: game.maxGuesses,
      highContrast: this.#state.settings.highContrast,
    });
    const result = await share(text);
    if (result === 'copied') toast('Az eredmény a vágólapon');
    else if (result === 'failed') toast('Nem sikerült megosztani');
  }
}
