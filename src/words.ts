/** A word as typed (`raw`) and its letters (`asszony` → a·sz·sz·o·ny). */
export interface WordEntry {
  raw: string;
  letters: string[];
}

/** Word list format: one word per line, the raw word followed by its letters, separated by spaces. */
export function parseWordList(text: string): WordEntry[] {
  const words: WordEntry[] = [];
  for (const line of text.split('\n')) {
    const [raw, ...letters] = line.trim().split(' ');
    if (raw) words.push({ raw, letters });
  }
  return words;
}

export function formatWordList(words: readonly WordEntry[]): string {
  return words.map((w) => `${w.raw} ${w.letters.join(' ')}\n`).join('');
}

export interface WordData {
  /** In daily order. */
  answers: WordEntry[];
  /** Every valid guess by raw string, answers included. */
  guesses: Map<string, WordEntry>;
}

export async function loadWords(baseUrl: string): Promise<WordData> {
  const [answers, guesses] = await Promise.all(
    ['answers.txt', 'guesses.txt'].map(async (file) => {
      const response = await fetch(`${baseUrl}words/${file}`);
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      return parseWordList(await response.text());
    }),
  );
  return { answers: answers!, guesses: new Map(guesses!.map((w) => [w.raw, w])) };
}
