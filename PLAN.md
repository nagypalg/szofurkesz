# Szófürkész — plan

A Hungarian Wordle clone that runs in any browser as a static site. This file records the decisions made during planning; §11 lists the ones settled during implementation.

Name checked on 2026-12-20: `szofurkesz.hu` and `szofurkesz.com` had no DNS records, Google Play had no results, and a web search found no game with this name. This is not a trademark search.

## 1. Rules

- **A tile is a letter of the Hungarian alphabet, not a character.** The alphabet has 44 letters:
  a á b c **cs** d **dz dzs** e é f g **gy** h i í j k l **ly** m n **ny** o ó ö ő p q r s **sz** t **ty** u ú ü ű v w x y z **zs**.
  - dz and dzs are letters (as in standard spelling, unlike Hungarian Scrabble).
- **Word length: 5 letters.** For example, *szőlő* = sz·ő·l·ő has 4 letters and is not a valid word; *asszony* = a·sz·sz·o·ny has 5.
- **Accented letters are separate letters.** `o`, `ó`, `ö` and `ő` are four letters with no special relationship in scoring.
- **Doubled long consonants are split into two digraphs**, following the spelling rules (only the first character is written twice, and hyphenation separates them as *asz-szony*):
  `ssz` → sz·sz, `ccs` → cs·cs, `ggy` → gy·gy, `lly` → ly·ly, `nny` → ny·ny, `tty` → ty·ty, `zzs` → zs·zs, `ddz` → dz·dz, `ddzs` → dzs·dzs.
- **Tile states: the original three** (green = right letter in the right position, yellow = letter is elsewhere in the word, gray = not in the word).
- **Scoring:** Wordle's two-pass algorithm applied to letters. First mark greens, then mark yellows from left to right, limited by how many of that letter remain in the answer after the greens.
- **Number of guesses:** a config value (`maxGuesses`), set using the solver simulation (§5). Expected result: 6 or 7.

## 2. Letter splitting and data format

Splitting greedily into the longest letters at runtime is wrong at compound-word boundaries and for doubled consonants:

| Word | Greedy split | Correct split |
|---|---|---|
| házsor (ház+sor) | h·á·**zs**·o·r | h·á·z·s·o·r |
| mézsör (méz+sör) | m·é·**zs**·ö·r | m·é·z·s·ö·r |
| asszony | a·s·**sz**·o·ny | a·**sz·sz**·o·ny |
| meggy | m·e·g·**gy** | m·e·**gy·gy** |

Decisions:

- **The split is stored in the data, not computed at runtime.** Each word is stored as its raw string plus its letters, e.g. `asszony` → `a sz sz o ny`. A compact format is fine (one word per line, letters separated by spaces).
- A **build-time script** splits each word:
  1. Expand doubled digraphs (the table in §1).
  2. Split greedily, checking `dzs` before 2-character digraphs.
  3. Apply a hand-maintained exceptions file for compound-word boundaries (`házsor`, `mézsör`, …).
  - Answer candidates whose split is uncertain are dropped from the answer list.
- **At runtime:** typed input is kept as a raw string. The grid shows a greedy split while typing. On submit, the game looks up the raw string, accepts it only if the stored split has 5 letters, and redraws the row using the stored split.
  - A greedy split never has more letters than the correct one, so the 5-tile row limit never blocks a valid word. Submitting is allowed when the greedy preview has fewer than 5 letters; the lookup decides.

## 3. Word lists

Both lists contain **dictionary forms only**. No inflected forms (*házak*, *házba*), because they could never be answers and accepting them as guesses would confuse players. No proper nouns, place names or brand names (*Xanax*, *Xantus*).

- **Valid guesses:** dictionary forms (headwords) with exactly 5 letters. Possible source: Hunspell `hu_HU` (magyarispell) headwords, without the generated inflected forms. **Check the license before shipping.**
- **Answers:** a hand-curated subset of the valid guesses: common words. Offensive words are not excluded. Possible source: the top of a Hungarian word-frequency list (e.g. built from the Hungarian Webcorpus), intersected with the valid guesses, then reviewed by hand.
- The data build outputs two files: `answers` and `guesses`. The guess list includes every answer.

### To decide during implementation: Q, W, X, Y keys

These letters appear almost only in names and brand names, which are already excluded. If no answer contains them, drop their on-screen keys (this saves space on mobile).

- Check the actual list first. Some dictionary-form words do contain them, e.g. *fixál*, *boxol*, *boxer*, *taxis*.
- If the keys are dropped, also remove every guess containing these letters, so that every valid guess can be typed on the on-screen keyboard. On a physical keyboard, these keys then shake the row and insert nothing.

## 4. Input

### On-screen keyboard

- Hungarian QWERTZ layout, including the accented vowels.
- A separate row for digraphs: `cs dz dzs gy ly ny sz ty zs`. Separate keys are required because key colors are per letter: a green `sz` says nothing about `s` or `z`.
- Key color = the best state that letter has reached so far (green > yellow > gray).
- If the layout is too wide on a 360px-wide phone, fall back to a long-press on the base letter (`s` → `sz` / `zs`, and so on).

### Physical keyboard

- **Digraphs merge automatically:** typing `s` then `z` shows `sz` in one tile. Backspace removes the whole last letter.
- **Dead-key accent input** (prefix composition):

  | Prefix | Valid vowels | Result |
  |---|---|---|
  | `,` | a e i o u | á é í ó ú |
  | `.` | o u | ö ü |
  | `,.` | o u | ő ű |

  - Only the `,.` order is accepted; `.,` is invalid.
  - While a prefix is waiting, it is shown in the next empty tile in a muted style.
  - An invalid combination (`.i`, `,.a`, `,s`, `.,o`, …) shakes the row, drops the prefix and inserts nothing.
  - Backspace while a prefix is waiting removes only the prefix.
  - Works with uppercase. Accented letters typed directly (from a Hungarian keyboard layout) are accepted as well.
  - Prefixes only change vowels, so they never conflict with digraph merging.
- The help dialog shows a one-line explanation of the dead keys.

## 5. Solver simulation: choosing `maxGuesses`

- An offline script in `scripts/` plays every answer using an entropy-based strategy: each guess is the valid guess that is expected to narrow down the remaining answers the most.
- It reports the average number of guesses and how many answers are not solved within 6, 7 and 8 guesses.
- Pick the smallest `maxGuesses` where the solver almost never fails. Run it again whenever the answer list changes noticeably.

## 6. Modes and stats

- **Daily:** one shared word per day. Answers are shuffled once with a fixed seed; the index is the number of days since the launch date, counted in the Europe/Budapest timezone, so every player gets the same word on the same day. Stats: games played, win rate, current and longest streak, distribution of guess counts.
- **Practice:** unlimited random answers, no login. Separate stats: win rate and distribution of guess counts only, no streak. Practice games never affect daily stats.
- Everything is stored in `localStorage`, with a version key so the format can be migrated later.
- Since the answers ship with the site, the daily word can be found by reading the source. This is acceptable.

## 7. Sharing

A share button copies the result as text: the game name, the day number, the score (`n/maxGuesses`) and an emoji grid (🟩 🟨 ⬛). It uses the Web Share API when available and falls back to the clipboard.

## 8. Tech stack

- TypeScript + Vite; the UI is a plain DOM/CSS grid, with no game engine. Use Preact only if the UI state gets complicated.
- Word data is static JSON or text, loaded when needed.
- Node scripts for building the word lists and running the solver simulation.
- Vitest for tests.
- Hosted as a static site (GitHub Pages or Cloudflare Pages). Optional: make it an installable PWA that works offline.
- Support colorblind players: a high-contrast color option, and tile states that differ in more than color alone.

Planned layout:

```
szofurkesz/
  PLAN.md
  data/
    raw/              # downloaded source dictionaries and frequency lists (not committed if the license forbids it)
    exceptions.txt    # manual letter splits for compound words
    answers-curated.txt
  scripts/
    build-words.ts    # source data → split guesses/answers
    simulate.ts       # solver simulation → maxGuesses
  src/
    letters.ts        # alphabet, digraphs, greedy split, dead-key composition
    scoring.ts        # two-pass scoring on letters
    daily.ts          # date → answer index
    storage.ts        # stats, versioned
    ui/               # grid, keyboard, dialogs
  public/words/       # generated word data
```

## 9. Tests

Tests cover the cases that are easy to get wrong:

- **Splitting:** each row of the table in §2, `dzs` vs `dz`, and every doubled-digraph form.
- **Scoring:** repeated letters (one in the guess and two in the answer, two in the guess and one in the answer, green and yellow for the same letter) and digraph vs single letter (`s` in the guess, `sz` in the answer → gray).
- **Dead keys:** every valid combination, every invalid one, backspace with a prefix waiting, uppercase.
- **Daily index:** around midnight in the Europe/Budapest timezone and across daylight-saving changes.
- **Typing:** digraph merging while typing, submitting when the preview has fewer than 5 letters.

## 10. Build order

1. Word-list build script: splitting, exceptions file, outputs both lists.
2. Solver simulation, then set `maxGuesses`.
3. Letter, scoring and dead-key code, with the tests from §9.
4. Grid and keyboard UI, both input methods.
5. Daily mode, practice mode, stats, sharing.
6. Mobile polish, accessibility, PWA, deployment.

## 11. Decisions made during implementation

- **`maxGuesses` = 6.** With 2,453 answers and 6,276 guesses, the solver averages 3.6 guesses and solves every answer within 6 (worst case: one answer needs exactly 6).
- **Q, W and Y keys dropped; X kept.** No answer contains Q, W or a standalone Y, so the 21 guesses that do (e.g. *proxy*, *curry*) were removed. Fifteen answers contain X (*extra*, *index*, *luxus*, …).
- **Answer curation.** About 3,100 of the most frequent guesses were reviewed. Rejected: inflected forms and unlexicalized participles, rare, archaic, technical or foreign words, proper nouns, slang and ad hoc -s adjectives (`data/answers-rejected.txt`, with reasons). Vulgar, sexual, insulting and sensitive words are kept.
- **Licenses.** Magyar Ispell is MPL 2.0 or LGPL 3+; the generated word lists carry the same terms. FrequencyWords (OpenSubtitles 2018) is CC BY-SA 4.0 and is used only to rank and filter, never shipped. Attribution: `NOTICE.md` and the help dialog.
- **Guess list.** Besides headwords, the guesses include words formed from a headword with a common derivational suffix (-ás/-és, -ság/-ség, -s, -ó/-ő, -cska/-cske) that occur at least 5 times in the frequency list, e.g. *futás*, *hűség*, *almás*, *ápoló*. The suffix boundary is known, so *gazság* splits as g·a·z·s·á·g. Likewise verbs with a verbal prefix (the dictionary's `PFX` rules with `ip:PREF`: el-, le-, meg-, ki-, be-, át-, rá-, …), e.g. *elfog*, *lefog*, *kiszűr* (k·i·sz·ű·r, by the prefix boundary). Words no rule produces go in `data/guesses-extra.txt` (word, optionally its letters).
- **Colors.** Green `#467e40` and gray `#6e7275` with white text, yellow `#c9b458` with dark text (every key label has at least 4.5:1 contrast); high-contrast option: orange `#f5793a` and blue `#85c0f9` with black text. Correct tiles and keys also get a bar, present ones a dot.
- **`.,` is rejected at the `,`:** the row shakes as soon as the sequence becomes invalid, and the next key is typed normally, so `.,o` types `o`.
- **Doubled digraphs typed out are accepted:** SZ SZ on the on-screen keyboard gives `aszszony`, which is looked up as *asszony*.
- **The daily order is append-only** (`scripts/lib/daily-order.ts`): rebuilding the word lists keeps every word on its day, gives the day of a removed answer to a new one, and appends the other new answers in a seeded shuffle. The build warns if a day already played changes.
- **New practice word at any time:** the *Új szó* button next to the mode tabs. A game without guesses is simply replaced; one with guesses asks for confirmation, counts as a loss in the practice stats and shows the answer.
- **Launch date: 2026-12-20** (`LAUNCH_DATE` in `src/config.ts`).

## 12. Deferred ideas

- **Five-state accent hint**, as an optional easy mode, only if the simulation shows the three-state rules need an unreasonable number of guesses (8 or more). On top of the Wordle states it would add "different letter from the same accent family, right position" and "different letter from the same accent family, elsewhere". Accent families: a/á, e/é, i/í, o/ó/ö/ő, u/ú/ü/ű. Scoring: first mark greens and yellows on exact letters, then mark the family matches on whatever is left, with the same counting. Rejected for now: it gives away too much information, five colors are hard to tell apart, key colors become ambiguous, and it's harder to explain.

## 13. Prior art

**Szótipp** on [pazli.hu](http://pazli.hu/) is an existing Hungarian Wordle clone. It uses 5 letters, 6 guesses, digraphs including dz and dzs as single tiles, doubled-consonant splitting, a separate keyboard row for digraphs, no Q/W/X/Y keys, and daily and practice modes (practice is limited to 5 words per session without login).

Planned differences: dead-key accent input, unlimited practice without login, and a guess count based on the solver simulation.
