import { defineConfig } from 'astro/config';

// SITE_URL / BASE_PATH sont fournis par le workflow GitHub Pages.
// En local : http://localhost:4321/
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  // CSS intégré dans chaque page : aucune feuille de style ne bloque le premier affichage.
  build: { inlineStylesheets: 'always' },
});
