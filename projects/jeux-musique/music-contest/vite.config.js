import { defineConfig } from 'vite';

// En ligne, le jeu est servi sous https://<compte>.github.io/music-contest/
export default defineConfig({
  base: process.env.BASE_PATH || '/music-contest/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1100 },
  // l'IA d'écoute tourne dans un worker qui charge ses modèles à la demande
  worker: { format: 'es' },
});
