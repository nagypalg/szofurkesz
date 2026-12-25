// Minimal reader for the Hungarian Hunspell dictionary (Magyar Ispell): flag aliases (AF), morphological
// aliases (AM) and the .dic entries with their morphological fields.
import { readFileSync } from 'node:fs';

export interface DicEntry {
  word: string;
  /** Flag characters, one byte each (the default FLAG type). */
  flags: string;
  /** Morphological fields by tag, e.g. `po` → ['noun'], `hy` → ['ház|sor']. */
  morph: Map<string, string[]>;
}

export interface AffixRule {
  /**
   * Characters removed from the end (suffix) or the start (prefix) of the word before `add` is attached in
   * their place.
   */
  strip: string;
  add: string;
  /** Continuation flags: flags of the word the rule makes. */
  flags: string;
  /** Matches the end (suffix) or the start (prefix) of the words the rule applies to; null for any word. */
  condition: RegExp | null;
  morph: Map<string, string[]>;
}

export interface Hunspell {
  /** Single-value .aff directives, e.g. `NEEDAFFIX` → `u`. */
  directives: Map<string, string>;
  /** Suffix rules by flag. */
  suffixes: Map<string, AffixRule[]>;
  /** Prefix rules by flag. */
  prefixes: Map<string, AffixRule[]>;
  entries: DicEntry[];
}

const utf8 = (latin1: string) => Buffer.from(latin1, 'latin1').toString('utf8');
/**
 * Fields of an .aff line read as Latin-1. Only ASCII spaces and tabs separate fields: `\s` would also match
 * byte 0xA0, which occurs inside UTF-8 characters (à) and can be a flag.
 */
const fields = (line: string) => line.split(/[ \t\r]+/).filter((field) => field !== '');

export function readHunspell(affPath: string, dicPath: string): Hunspell {
  // Read as Latin-1 so every byte stays one character: flags are bytes, morphological data is UTF-8.
  const affLines = readFileSync(affPath, 'latin1').split('\n');
  const flagAliases: string[] = [];
  const morphAliases: string[] = [];
  const directives = new Map<string, string>();
  // `SFX|PFX <flag> <strip> <add>[/<flags>] <condition> [<morph>]`; the header lines have fewer fields.
  const affixLines: string[][] = [];
  for (const line of affLines) {
    const parts = fields(line);
    // `AF <flags> # <n>`
    if (parts[0] === 'AF') flagAliases.push(parts[1]!);
    else if (parts[0] === 'AM') morphAliases.push(utf8(parts.slice(1).join(' ')));
    else if ((parts[0] === 'SFX' || parts[0] === 'PFX') && parts.length >= 5) affixLines.push(parts);
    else if (parts.length === 2 && /^[A-Z_]+$/.test(parts[0]!) && !directives.has(parts[0]!)) {
      directives.set(parts[0]!, parts[1]!);
    }
  }
  // The first AF and AM lines hold the counts; aliases are numbered from 1.
  flagAliases.shift();
  morphAliases.shift();

  const suffixes = new Map<string, AffixRule[]>();
  const prefixes = new Map<string, AffixRule[]>();
  for (const [type, flag, strip, addField, condition, morph = ''] of affixLines as [string, string, string, string, string, string?][]) {
    const [add, flagField = ''] = addField.split('/') as [string, string?];
    const isPrefix = type === 'PFX';
    const rule: AffixRule = {
      strip: strip === '0' ? '' : utf8(strip),
      add: add === '0' ? '' : utf8(add),
      flags: /^\d+$/.test(flagField) ? alias(flagAliases, flagField) : flagField,
      condition: conditionRegExp(utf8(condition), isPrefix),
      morph: parseMorph(/^\d+$/.test(morph) ? alias(morphAliases, morph) : utf8(morph)),
    };
    const byFlag = isPrefix ? prefixes : suffixes;
    const rules = byFlag.get(flag);
    if (rules) rules.push(rule);
    else byFlag.set(flag, [rule]);
  }

  const dicLines = readFileSync(dicPath, 'utf8').split('\n').slice(1);
  const entries: DicEntry[] = [];
  for (const line of dicLines) {
    if (!line.trim()) continue;
    const tab = line.indexOf('\t');
    const head = tab < 0 ? line.trim() : line.slice(0, tab);
    const rest = tab < 0 ? '' : line.slice(tab + 1).trim();
    const slash = head.indexOf('/');
    const word = slash < 0 ? head : head.slice(0, slash);
    const flagField = slash < 0 ? '' : head.slice(slash + 1);
    const flags = /^\d+$/.test(flagField) ? alias(flagAliases, flagField) : flagField;
    const morphText = /^\d+$/.test(rest) ? alias(morphAliases, rest) : rest;
    entries.push({ word, flags, morph: parseMorph(morphText) });
  }
  return { directives, suffixes, prefixes, entries };
}

/**
 * Affix conditions are character classes and literal characters, anchored at the end of the word for
 * suffixes and at the start for prefixes.
 */
function conditionRegExp(condition: string, atStart: boolean): RegExp | null {
  if (condition === '.') return null;
  // A hyphen in a class is a literal character, not a range.
  const source = condition.replace(/\[([^\]]*)\]/g, (_, body: string) => `[${body.replace(/-/g, '\\-')}]`);
  return new RegExp(atStart ? `^(?:${source})` : `(?:${source})$`, 'u');
}

function alias(list: readonly string[], index: string): string {
  const value = list[Number(index) - 1];
  if (value === undefined) throw new Error(`Unknown alias ${index}`);
  return value;
}

/**
 * Compound boundaries (character offsets) from the `hy:` fields: either a single offset (`hy:5`) or the word
 * with `|` at compound boundaries and `=`/`-` at hyphenation points (`hy:ü=veg|gyöngy`), possibly cut short.
 * `mismatch` is set when a field does not spell the word.
 */
export function hyBoundaries(word: string, fields: readonly string[]): { boundaries: number[]; mismatch: boolean } {
  const boundaries = new Set<number>();
  let mismatch = false;
  for (const field of fields) {
    if (/^\d+$/.test(field)) {
      boundaries.add(Number(field));
      continue;
    }
    const parts = field.replace(/[=-]/g, '').split(/\|+/);
    if (!word.startsWith(parts.join(''))) {
      mismatch = true;
      continue;
    }
    let offset = 0;
    for (const part of parts.slice(0, -1)) boundaries.add((offset += part.length));
  }
  return { boundaries: [...boundaries].filter((b) => b > 0 && b < word.length).sort((a, b) => a - b), mismatch };
}

export function parseMorph(text: string): Map<string, string[]> {
  const fields = new Map<string, string[]>();
  for (const token of text.split(/\s+/)) {
    const match = /^([a-z]{2}):(.*)$/.exec(token);
    if (!match) continue;
    const [, tag, value] = match as unknown as [string, string, string];
    const values = fields.get(tag);
    if (values) values.push(value);
    else fields.set(tag, [value]);
  }
  return fields;
}
