// Downloads the source dictionary and frequency list into data/raw/, pinned to fixed upstream commits.
import { mkdirSync, writeFileSync } from 'node:fs';
import { RAW_DIR, rawPath } from './lib/paths.ts';

const LIBREOFFICE = 'https://raw.githubusercontent.com/LibreOffice/dictionaries/74b6ae2a2df22fd9d6e253f0391ac3a67cb7b3f8/hu_HU';
const FREQUENCY_WORDS =
  'https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/hu';

const SOURCES: ReadonlyArray<{ file: string; url: string }> = [
  // Magyar Ispell 1.9 (MPL 2.0 or LGPL 3+)
  { file: 'hu_HU.aff', url: `${LIBREOFFICE}/hu_HU.aff` },
  { file: 'hu_HU.dic', url: `${LIBREOFFICE}/hu_HU.dic` },
  { file: 'README_hu_HU.txt', url: `${LIBREOFFICE}/README_hu_HU.txt` },
  // Word frequencies from OpenSubtitles 2018 (CC BY-SA 4.0); used only to rank answer candidates
  { file: 'hu_full.txt', url: `${FREQUENCY_WORDS}/hu_full.txt` },
];

mkdirSync(RAW_DIR, { recursive: true });
for (const { file, url } of SOURCES) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  writeFileSync(rawPath(file), data);
  console.log(`${file}: ${data.length} bytes`);
}
