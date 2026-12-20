import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const DATA_DIR = join(ROOT, 'data');
export const RAW_DIR = join(DATA_DIR, 'raw');
export const WORDS_DIR = join(ROOT, 'public', 'words');

export const rawPath = (file: string): string => join(RAW_DIR, file);
export const dataPath = (file: string): string => join(DATA_DIR, file);
export const wordsPath = (file: string): string => join(WORDS_DIR, file);
