import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Files from public/ that the game needs offline. */
const PUBLIC_PRECACHE = ['./words/answers.txt', './words/guesses.txt', './manifest.webmanifest', './icon.svg'];

/** Emits sw.js from the src/sw.js template with the cache name and the build's files to precache. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const template = readFileSync(new URL('src/sw.js', import.meta.url), 'utf8');
      const assets = Object.keys(bundle)
        .filter((file) => file.startsWith('assets/'))
        .sort();
      const version = createHash('sha256').update(template).update(assets.join('\n')).digest('hex').slice(0, 12);
      const precache = ['./', ...assets.map((file) => `./${file}`), ...PUBLIC_PRECACHE];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__CACHE__', `szofurkesz-${version}`).replace('__PRECACHE__', JSON.stringify(precache)),
      });
    },
  };
}

export default defineConfig({
  // Relative URLs, so the site works from any path (e.g. GitHub Pages project sites).
  base: './',
  build: { target: 'es2022' },
  plugins: [serviceWorker()],
});
