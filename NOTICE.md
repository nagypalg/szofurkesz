# Third-party data

## Word lists

`public/words/guesses.txt`, `public/words/answers.txt` and the words in `data/` are derived from the
**Magyar Ispell** Hungarian Hunspell dictionary, version 1.9 (© László Németh and Ferenc Godó,
<https://magyarispell.sourceforge.net/>), as distributed in the LibreOffice dictionaries repository
(commit `74b6ae2a2df22fd9d6e253f0391ac3a67cb7b3f8`). The dictionary is available under the Mozilla Public
License 2.0 or the GNU Lesser General Public License 3 or later; the derived word lists are made available
under the same terms.

Changes: `scripts/build-words.ts` selects dictionary forms and common derived words of five letters, and
records how each word splits into letters.

## Word frequencies

`scripts/build-words.ts` and `scripts/answer-candidates.ts` use word frequencies from **FrequencyWords** by
Hermit Dave (<https://github.com/hermitdave/FrequencyWords>, commit `525f9b560de45753a5ea01069454e72e9aa541c6`),
built from the OpenSubtitles 2018 corpus (<https://opus.nlpl.eu/OpenSubtitles2018.php>) and licensed under
CC BY-SA 4.0. The frequencies only decide which derived words are accepted and which words were reviewed as
answers; they are not redistributed.

`npm run fetch-data` downloads both sources into `data/raw/`, which is not committed.
