import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { rawPath } from './paths.ts';

export const FREQUENCY_FILE = rawPath('hu_full.txt');

/**
 * Occurrence counts of the given words in the frequency list (`<word> <count>` per line, most frequent
 * first). Words that do not occur are missing from the result.
 */
export async function readFrequencies(words: ReadonlySet<string>): Promise<Map<string, number>> {
  if (!existsSync(FREQUENCY_FILE)) throw new Error('data/raw/hu_full.txt missing: run `npm run fetch-data` first.');
  const counts = new Map<string, number>();
  for await (const line of createInterface({ input: createReadStream(FREQUENCY_FILE, 'utf8') })) {
    const space = line.indexOf(' ');
    const word = line.slice(0, space);
    if (words.has(word) && !counts.has(word)) counts.set(word, Number(line.slice(space + 1)));
  }
  return counts;
}
