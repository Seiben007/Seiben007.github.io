import { defineConfig } from 'vite';

// En ligne, le jeu est servi sous https://<compte>.github.io/formidable/
export default defineConfig({
  base: process.env.BASE_PATH || '/formidable/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
