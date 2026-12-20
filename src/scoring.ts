export type TileState = 'correct' | 'present' | 'absent';

/**
 * Wordle's two-pass scoring on letters. Greens first; then yellows from left to right, each limited by how
 * many of that letter the answer has left after the greens.
 */
export function score(guess: readonly string[], answer: readonly string[]): TileState[] {
  const result: TileState[] = guess.map(() => 'absent');
  const remaining = new Map<string, number>();
  guess.forEach((letter, i) => {
    const target = answer[i];
    if (letter === target) result[i] = 'correct';
    else if (target !== undefined) remaining.set(target, (remaining.get(target) ?? 0) + 1);
  });
  guess.forEach((letter, i) => {
    if (result[i] === 'correct') return;
    const left = remaining.get(letter) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      remaining.set(letter, left - 1);
    }
  });
  return result;
}

const RANK: Readonly<Record<TileState, number>> = { absent: 0, present: 1, correct: 2 };

/** The more informative of two states, for key colors: green > yellow > gray. */
export function best(a: TileState | undefined, b: TileState): TileState {
  return a !== undefined && RANK[a] >= RANK[b] ? a : b;
}
