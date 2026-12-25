// Builds public/words/{guesses,answers}.txt from the Hunspell dictionary (PLAN.md §2–3).
//
// Guesses: words with exactly WORD_LENGTH letters and no dropped letters that are either dictionary forms
// (headwords), derived from one with a common derivational suffix, or verbs with a verbal prefix (el|fog),
// the last two only if attested in the frequency list, plus the words in data/guesses-extra.txt.
// Answers: data/answers-curated.txt, minus words that are not guesses or whose letter split is uncertain, in
// daily order: the order of the existing public/words/answers.txt, with new words shuffled in with a fixed seed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ANSWER_SHUFFLE_SEED, DROPPED_LETTERS, WORD_LENGTH } from '../src/config.ts';
import { dayNumber } from '../src/daily.ts';
import { LETTERS, splitAt, splitSpans, spells } from '../src/letters.ts';
import { formatWordList, parseWordList, type WordEntry } from '../src/words.ts';
import { extendDailyOrder } from './lib/daily-order.ts';
import { readFrequencies } from './lib/frequency.ts';
import { hyBoundaries, readHunspell, type DicEntry } from './lib/hunspell.ts';
import { WORDS_DIR, dataPath, rawPath, wordsPath } from './lib/paths.ts';
import { readList } from './lib/lists.ts';

/** Parts of speech whose entries can be headwords. Proper nouns (`noun_prs`) and abbreviations are not. */
const HEADWORD_POS: ReadonlySet<string> = new Set([
  'noun', 'adj', 'vrb', 'adj_num', 'adv', 'con', 'post', 'sentint', 'prv', 'noun_pron', 'adj_wh', 'adj_num_wh',
]);
/** Suffix tags of dictionary forms: nominative, and present indicative 3rd person singular for verbs. */
const DICTIONARY_FORM_TAGS: ReadonlySet<string> = new Set(['NOM', 'PRES_INDIC_INDEF_SG_3']);
/**
 * Derivational suffixes that make ordinary words: -ás/-és (futás), -ság/-ség (hűség), -s (almás, dobos),
 * -ó/-ő (ápoló), -cska/-cske (szócska).
 */
const DERIVATIONS: ReadonlySet<string> = new Set([
  'Ás_PROCESS/RESULT_noun',
  'sÁg_ABSTRACT_noun',
  's_ATTRIBUTE_adj',
  's_OCCUPATION_noun',
  'Ó_PRESPART_adj',
  'cskA_DIMINUTIVE_(noun,adj)',
]);
/** Occurrences in the frequency list that a derived word needs, so that only words in actual use count. */
const MIN_DERIVED_FREQUENCY = 5;
/** Flags of entries that are not standalone, correct words. */
const EXCLUDING_FLAG_DIRECTIVES = ['FORBIDDENWORD', 'NEEDAFFIX', 'ONLYINCOMPOUND', 'SUBSTANDARD'];
const WORD_PATTERN = /^[a-záéíóöőúüű]+$/;

const affPath = rawPath('hu_HU.aff');
const dicPath = rawPath('hu_HU.dic');
if (!existsSync(affPath) || !existsSync(dicPath)) {
  console.error('data/raw/hu_HU.{aff,dic} missing: run `npm run fetch-data` first.');
  process.exit(1);
}
const { directives, suffixes, prefixes, entries } = readHunspell(affPath, dicPath);
const excludingFlags = EXCLUDING_FLAG_DIRECTIVES.map((name) => {
  const flag = directives.get(name);
  if (!flag) throw new Error(`hu_HU.aff has no ${name} directive`);
  return flag;
});

/** Whether the suffix tags are those of a dictionary form. Irregular verbs (alszik) tag it as an inflection. */
function isDictionaryForm(morph: ReadonlyMap<string, string[]>): boolean {
  return [...(morph.get('ts') ?? []), ...(morph.get('is') ?? [])].every((tag) => DICTIONARY_FORM_TAGS.has(tag));
}

function isHeadword(entry: DicEntry): boolean {
  const { word, flags, morph } = entry;
  if (!WORD_PATTERN.test(word)) return false;
  const pos = morph.get('po');
  if (!pos || !pos.every((p) => HEADWORD_POS.has(p))) return false;
  if (!isDictionaryForm(morph)) return false;
  // A stem field marks an inflected form or allomorph of another entry, unless the word is derived from it.
  // Irregular verbs name themselves as their stem.
  const stem = morph.get('st');
  if (stem && !morph.has('ds') && !(morph.has('is') && stem.includes(word))) return false;
  return !excludingFlags.some((flag) => flags.includes(flag));
}

// Every lowercase word in the dictionary, used to spot compounds whose boundary falls inside a digraph.
const dictionaryWords = new Set(
  entries.filter((e) => WORD_PATTERN.test(e.word) && e.morph.has('po') && !e.morph.has('is')).map((e) => e.word),
);

/**
 * Offsets inside a multi-character letter where the word splits into two dictionary words (`pác|só` reads as
 * p·á·cs·ó), unless a known boundary already separates them.
 */
function compoundSuspects(word: string, boundaries: readonly number[]): number[] {
  const suspects: number[] = [];
  const segments = [0, ...boundaries, word.length];
  for (let s = 0; s + 1 < segments.length; s++) {
    const offset = segments[s]!;
    for (const span of splitSpans(word.slice(offset, segments[s + 1]))) {
      for (let k = offset + span.start + 1; k < offset + span.end; k++) {
        const [head, tail] = [word.slice(0, k), word.slice(k)];
        if (head.length >= 2 && tail.length >= 2 && dictionaryWords.has(head) && dictionaryWords.has(tail)) {
          suspects.push(k);
        }
      }
    }
  }
  return [...new Set(suspects)];
}

interface Candidate {
  letters: string[];
  /** Why the split may be wrong; empty if certain. */
  doubts: Set<string>;
}

/**
 * Adds a word and its split; a word seen before keeps its first split and collects the doubts. `structured`:
 * the boundaries come from a dictionary rule, so another compound reading is not a doubt.
 */
function addCandidate(
  to: Map<string, Candidate>,
  word: string,
  boundaries: readonly number[],
  doubts: string[],
  structured = false,
): void {
  const letters = splitAt(word, boundaries);
  if (!structured) {
    for (const k of compoundSuspects(word, boundaries)) doubts.push(`may be a compound ${word.slice(0, k)}|${word.slice(k)}`);
  }
  const known = to.get(word);
  if (!known) to.set(word, { letters, doubts: new Set(doubts) });
  else if (known.letters.join(' ') !== letters.join(' ')) {
    known.doubts.add(`split differently elsewhere: ${known.letters.join('·')} / ${letters.join('·')}`);
  } else for (const doubt of doubts) known.doubts.add(doubt);
}

const candidates = new Map<string, Candidate>();
const headwords: Array<{ entry: DicEntry; boundaries: number[] }> = [];
for (const entry of entries) {
  if (!isHeadword(entry)) continue;
  const { word } = entry;
  const { boundaries, mismatch } = hyBoundaries(word, entry.morph.get('hy') ?? []);
  headwords.push({ entry, boundaries });
  addCandidate(candidates, word, boundaries, mismatch ? [`hy field does not spell the word: ${entry.morph.get('hy')!.join(' ')}`] : []);
}
const headwordCount = candidates.size;

// Words derived from headwords. The suffix boundary is known, so gaz|ság splits as g·a·z·s·á·g, and so is the
// prefix boundary, so meg|gyón splits as m·e·g·gy·ó·n.
const derived = new Map<string, Candidate>();
for (const { entry, boundaries } of headwords) {
  const { word } = entry;
  if (entry.morph.get('po')?.includes('vrb')) {
    for (const flag of new Set(entry.flags)) {
      for (const rule of prefixes.get(flag) ?? []) {
        // Verbal prefixes only (`ip:PREF`), not e.g. the leg- of superlatives.
        if (rule.morph.get('ip')?.join() !== 'PREF' || excludingFlags.some((f) => rule.flags.includes(f))) continue;
        if (!word.startsWith(rule.strip) || (rule.condition && !rule.condition.test(word))) continue;
        const form = rule.add + word.slice(rule.strip.length);
        if (candidates.has(form) || !WORD_PATTERN.test(form)) continue;
        const shift = rule.add.length - rule.strip.length;
        const formBoundaries = [rule.add.length, ...boundaries.map((b) => b + shift).filter((b) => b > rule.add.length)];
        // ki|szűr, not kis|zűr: the prefix boundary is the dictionary's, and the verb's own split was checked.
        if (splitAt(form, formBoundaries).length === WORD_LENGTH) addCandidate(derived, form, formBoundaries, [], true);
      }
    }
  }
  for (const flag of new Set(entry.flags)) {
    for (const rule of suffixes.get(flag) ?? []) {
      if (!rule.morph.get('ds')?.every((ds) => DERIVATIONS.has(ds)) || !isDictionaryForm(rule.morph)) continue;
      if (excludingFlags.some((f) => rule.flags.includes(f))) continue;
      if (!word.endsWith(rule.strip) || (rule.condition && !rule.condition.test(word))) continue;
      const stem = word.slice(0, word.length - rule.strip.length);
      const form = stem + rule.add;
      if (candidates.has(form) || !WORD_PATTERN.test(form)) continue;
      const formBoundaries = [...boundaries.filter((b) => b < stem.length), stem.length];
      if (splitAt(form, formBoundaries).length === WORD_LENGTH) addCandidate(derived, form, formBoundaries, []);
    }
  }
}
const frequencies = await readFrequencies(new Set(derived.keys()));
for (const [form, candidate] of derived) {
  if ((frequencies.get(form) ?? 0) >= MIN_DERIVED_FREQUENCY) candidates.set(form, candidate);
}
const derivedCount = candidates.size - headwordCount;

// Hand-added guesses: a word, optionally followed by its letters. Without letters the word gets the computed
// split, and if that may be wrong, the word is a guess but never an answer.
const extrasFile = dataPath('guesses-extra.txt');
for (const { line, text } of readList(extrasFile)) {
  const [word, ...letters] = text.split(/\s+/) as [string, ...string[]];
  const where = `data/guesses-extra.txt:${line}`;
  if (!WORD_PATTERN.test(word)) throw new Error(`${where}: ${word} is not a lowercase Hungarian word`);
  if (candidates.has(word)) console.warn(`${where}: ${word} is already a word`);
  if (letters.length === 0) {
    addCandidate(candidates, word, [], []);
    continue;
  }
  checkLetters(where, word, letters);
  candidates.set(word, { letters, doubts: new Set() });
}

// Hand-maintained splits override the computed ones and settle any doubt.
const exceptionsFile = dataPath('exceptions.txt');
for (const { line, text } of readList(exceptionsFile)) {
  const [word, ...letters] = text.split(/\s+/);
  const where = `data/exceptions.txt:${line}`;
  if (!word || letters.length === 0) throw new Error(`${where}: expected a word followed by its letters`);
  checkLetters(where, word, letters);
  if (!candidates.has(word)) console.warn(`${where}: ${word} is not a word; add it to data/guesses-extra.txt`);
  candidates.set(word, { letters, doubts: new Set() });
}

function checkLetters(where: string, word: string, letters: readonly string[]): void {
  const unknown = letters.filter((l) => !LETTERS.has(l));
  if (unknown.length > 0) throw new Error(`${where}: not letters: ${unknown.join(' ')}`);
  if (!spells(letters, word)) throw new Error(`${where}: ${letters.join(' ')} does not spell ${word}`);
}

const dropped: ReadonlySet<string> = new Set(DROPPED_LETTERS);
const guesses = new Map<string, WordEntry & { doubts: ReadonlySet<string> }>();
let droppedGuesses = 0;
for (const [raw, { letters, doubts }] of candidates) {
  if (letters.length !== WORD_LENGTH) continue;
  if (letters.some((l) => dropped.has(l))) {
    droppedGuesses++;
    continue;
  }
  guesses.set(raw, { raw, letters, doubts });
}

const answers: WordEntry[] = [];
const seen = new Set<string>();
const rejected: string[] = [];
for (const { line, text } of readList(dataPath('answers-curated.txt'))) {
  const where = `data/answers-curated.txt:${line}`;
  if (seen.has(text)) throw new Error(`${where}: duplicate ${text}`);
  seen.add(text);
  const guess = guesses.get(text);
  if (!guess) {
    const known = candidates.get(text);
    rejected.push(`${where}: ${text}: ${known ? `${known.letters.join('·')} is not a valid guess` : 'not a known word'}`);
  } else if (guess.doubts.size > 0) {
    rejected.push(`${where}: ${text}: uncertain split ${guess.letters.join('·')} (${[...guess.doubts].join('; ')})`);
  } else answers.push({ raw: guess.raw, letters: guess.letters });
}

const collator = new Intl.Collator('hu');
const byRaw = (a: WordEntry, b: WordEntry) => collator.compare(a.raw, b.raw);
const sortedGuesses = [...guesses.values()].map(({ raw, letters }) => ({ raw, letters })).sort(byRaw);
const answersFile = wordsPath('answers.txt');
const previousOrder = existsSync(answersFile) ? parseWordList(readFileSync(answersFile, 'utf8')).map((w) => w.raw) : [];
const { order: dailyOrder, replaced } = extendDailyOrder(previousOrder, answers, ANSWER_SHUFFLE_SEED);
const today = dayNumber(Date.now());
for (const i of replaced) {
  const change = `day ${i + 1}: ${previousOrder[i]} → ${dailyOrder[i]!.raw}`;
  if (i + 1 <= today) console.warn(`warning: the answer of a day already played changes (${change})`);
  else console.log(`answer replaced: ${change}`);
}

mkdirSync(WORDS_DIR, { recursive: true });
writeFileSync(wordsPath('guesses.txt'), formatWordList(sortedGuesses));
writeFileSync(wordsPath('answers.txt'), formatWordList(dailyOrder));

const uncertainGuesses = [...guesses.values()].filter((g) => g.doubts.size > 0);
console.log(`words: ${headwordCount} headwords of any length, ${derivedCount} derived or prefixed ${WORD_LENGTH}-letter words`);
console.log(`guesses: ${sortedGuesses.length} (${droppedGuesses} left out for containing ${DROPPED_LETTERS.join('/')})`);
console.log(`answers: ${dailyOrder.length}`);
console.log(`guesses with an uncertain split: ${uncertainGuesses.length} (allowed as guesses, never answers)`);
if (process.argv.includes('--verbose')) {
  for (const g of uncertainGuesses) console.log(`  ${g.raw}: ${g.letters.join('·')} (${[...g.doubts].join('; ')})`);
}
const rareLetters = ['q', 'w', 'x', 'y'].map((l) => {
  const users = dailyOrder.filter((a) => a.letters.includes(l)).map((a) => a.raw);
  return `${l}: ${users.length ? users.join(', ') : 'none'}`;
});
console.log(`answers with q/w/x/y: ${rareLetters.join('; ')}`);
if (rejected.length > 0) {
  console.warn(`\n${rejected.length} curated answers left out:`);
  for (const r of rejected) console.warn(`  ${r}`);
}
