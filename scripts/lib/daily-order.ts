import type { WordEntry } from '../../src/words.ts';

export interface DailyOrder {
  order: WordEntry[];
  /** Indices whose word differs from the previous order, because the previous word is no longer an answer. */
  replaced: number[];
}

/**
 * Daily order of the answers, append-only (PLAN.md §6: shuffled once). Words of the previous order keep their
 * day. A word that is no longer an answer gives its day to a new word, or to the last word of the order if
 * there is no new word. The remaining new words are shuffled with the seed and appended.
 */
export function extendDailyOrder(previous: readonly string[], answers: readonly WordEntry[], seed: number): DailyOrder {
  const byRaw = new Map(answers.map((a) => [a.raw, a]));
  const previousSet = new Set(previous);
  const collator = new Intl.Collator('hu');
  const fresh = shuffle(
    answers.filter((a) => !previousSet.has(a.raw)).sort((a, b) => collator.compare(a.raw, b.raw)),
    seed,
  );
  const slots = previous.map((raw) => byRaw.get(raw));
  const replaced: number[] = [];
  for (let i = 0; i < slots.length; i++) {
    if (slots[i]) continue;
    let filler = fresh.shift();
    while (!filler && slots.length > i + 1) filler = slots.pop();
    if (!filler) {
      slots.length = i;
      break;
    }
    slots[i] = filler;
    replaced.push(i);
  }
  return { order: [...(slots as WordEntry[]), ...fresh], replaced };
}

/** Seeded Fisher–Yates shuffle (mulberry32). */
function shuffle<T>(items: T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}
