// Lists the most frequent valid guesses that are neither curated answers nor rejected, for manual review.
// Usage: npm run candidates -- [count]   (default 200)
// Reviewed words go to data/answers-curated.txt (kept) or data/answers-rejected.txt (not suitable).
import { readFileSync } from 'node:fs';
import { parseWordList } from '../src/words.ts';
import { readFrequencies } from './lib/frequency.ts';
import { readList } from './lib/lists.ts';
import { dataPath, wordsPath } from './lib/paths.ts';

const count = Number(process.argv[2] ?? 200);
const reviewed = new Set(
  [...readList(dataPath('answers-curated.txt')), ...readList(dataPath('answers-rejected.txt'))].map((l) => l.text),
);
const unreviewed = new Set(
  parseWordList(readFileSync(wordsPath('guesses.txt'), 'utf8'))
    .map((w) => w.raw)
    .filter((raw) => !reviewed.has(raw)),
);

const ranked = [...(await readFrequencies(unreviewed))].sort((a, b) => b[1] - a[1]).slice(0, count);
for (const [word, n] of ranked) console.log(`${word} ${n}`);
console.error(`${ranked.length} candidates; ${reviewed.size} words already reviewed`);
