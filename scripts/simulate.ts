// Plays every answer with an entropy-maximizing solver to choose MAX_GUESSES (PLAN.md §5).
//
// Each guess is the valid guess whose feedback is expected to narrow down the remaining answers the most
// (maximum entropy of the feedback pattern), preferring possible answers on ties.
// Usage: npm run simulate
import { readFileSync } from 'node:fs';
import { WORD_LENGTH } from '../src/config.ts';
import { ALPHABET } from '../src/letters.ts';
import { score, type TileState } from '../src/scoring.ts';
import { parseWordList, type WordEntry } from '../src/words.ts';
import { wordsPath } from './lib/paths.ts';

const answers = parseWordList(readFileSync(wordsPath('answers.txt'), 'utf8'));
const guesses = parseWordList(readFileSync(wordsPath('guesses.txt'), 'utf8'));
const guessIndex = new Map(guesses.map((g, i) => [g.raw, i]));
const answerGuess = answers.map((a) => {
  const index = guessIndex.get(a.raw);
  if (index === undefined) throw new Error(`answer ${a.raw} is not a valid guess`);
  return index;
});

const PATTERNS = 3 ** WORD_LENGTH;
const SOLVED = PATTERNS - 1;
const letterCode = new Map<string, number>(ALPHABET.map((l, i) => [l, i]));
const encode = (w: WordEntry) => Uint8Array.from(w.letters, (l) => letterCode.get(l)!);
const guessCodes = guesses.map(encode);
const answerCodes = answers.map(encode);

/** Feedback as a base-3 number (absent 0, present 1, correct 2; first letter most significant). */
function pattern(guess: Uint8Array, answer: Uint8Array): number {
  const counts = new Uint8Array(ALPHABET.length);
  const marks = new Uint8Array(WORD_LENGTH);
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = 2;
    else counts[answer[i]!]!++;
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (marks[i] === 0 && counts[guess[i]!]! > 0) {
      marks[i] = 1;
      counts[guess[i]!]!--;
    }
  }
  return marks.reduce((p, m) => p * 3 + m, 0);
}

const STATE_CODE: Readonly<Record<TileState, number>> = { absent: 0, present: 1, correct: 2 };
// The fast pattern must agree with the game's scoring.
for (let k = 0; k < 20000; k++) {
  const g = (k * 7919) % guesses.length;
  const a = (k * 104729) % answers.length;
  const expected = score(guesses[g]!.letters, answers[a]!.letters).reduce((p, s) => p * 3 + STATE_CODE[s], 0);
  if (pattern(guessCodes[g]!, answerCodes[a]!) !== expected) throw new Error(`pattern mismatch: ${guesses[g]!.raw}/${answers[a]!.raw}`);
}

console.log(`${answers.length} answers, ${guesses.length} guesses: computing feedback table…`);
const table = new Uint8Array(guesses.length * answers.length);
for (let g = 0; g < guesses.length; g++) {
  for (let a = 0; a < answers.length; a++) table[g * answers.length + a] = pattern(guessCodes[g]!, answerCodes[a]!);
}

const counts = new Uint32Array(PATTERNS);
function bestGuess(candidates: readonly number[]): number {
  if (candidates.length <= 2) return answerGuess[candidates[0]!]!;
  const isCandidate = new Set(candidates.map((a) => answerGuess[a]!));
  let best = -1;
  let bestScore = -Infinity;
  for (let g = 0; g < guesses.length; g++) {
    counts.fill(0);
    const row = g * answers.length;
    for (const a of candidates) counts[table[row + a]!]!++;
    let entropy = 0;
    for (const c of counts) if (c > 0) entropy -= (c / candidates.length) * Math.log2(c / candidates.length);
    const value = entropy + (isCandidate.has(g) ? 1e-6 : 0);
    if (value > bestScore) {
      bestScore = value;
      best = g;
    }
  }
  return best;
}

const turns = new Uint8Array(answers.length);
let firstGuess = '';
function play(candidates: readonly number[], turn: number): void {
  const guess = bestGuess(candidates);
  if (turn === 1) firstGuess = guesses[guess]!.raw;
  const groups = new Map<number, number[]>();
  for (const a of candidates) {
    const p = table[guess * answers.length + a]!;
    if (p === SOLVED) turns[a] = turn;
    else {
      const group = groups.get(p);
      if (group) group.push(a);
      else groups.set(p, [a]);
    }
  }
  for (const group of groups.values()) play(group, turn + 1);
}

const started = performance.now();
play(answers.map((_, i) => i), 1);
const histogram = new Map<number, number>();
for (const t of turns) histogram.set(t, (histogram.get(t) ?? 0) + 1);
const average = turns.reduce((sum, t) => sum + t, 0) / answers.length;

console.log(`first guess: ${firstGuess}; solved in ${((performance.now() - started) / 1000).toFixed(1)} s`);
console.log(`average guesses: ${average.toFixed(3)}`);
for (const [t, n] of [...histogram].sort((x, y) => x[0] - y[0])) console.log(`  ${t}: ${n}`);
const failures = (max: number) => turns.filter((t) => t > max).length;
for (const max of [6, 7, 8]) console.log(`not solved within ${max}: ${failures(max)}`);
// "Almost never fails": at most 0.1% of the answers. Fewer than 6 would be harsher than Wordle for players,
// who, unlike the solver, do not know the answer list.
const suggestion = [6, 7, 8].find((max) => failures(max) <= answers.length * 0.001);
console.log(`suggested MAX_GUESSES: ${suggestion ?? '> 8'}`);
