import { defineConfig } from 'vite';

// En ligne, le jeu est servi sous https://<compte>.github.io/shapes/
export default defineConfig({
  base: process.env.BASE_PATH || '/shapes/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
