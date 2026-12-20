import './style.css';
import { App } from './ui/app.ts';
import { byId, el } from './ui/dom.ts';
import { loadWords } from './words.ts';

try {
  new App(await loadWords(import.meta.env.BASE_URL));
} catch (error) {
  console.error(error);
  byId('board').replaceChildren(el('p', { class: 'load-error' }, 'Nem sikerült betölteni a szólistát. Próbáld újra később!'));
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => console.warn(error));
}
