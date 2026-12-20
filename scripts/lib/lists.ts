import { existsSync, readFileSync } from 'node:fs';

/** Non-empty lines of a hand-maintained list, with `#` comments removed. A missing file is an empty list. */
export function readList(path: string): Array<{ line: number; text: string }> {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((raw, i) => ({ line: i + 1, text: raw.replace(/#.*/, '').trim() }))
    .filter((l) => l.text !== '');
}
