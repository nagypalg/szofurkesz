import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so the site works from any path (e.g. GitHub Pages project sites).
  base: './',
  build: { target: 'es2022' },
});
