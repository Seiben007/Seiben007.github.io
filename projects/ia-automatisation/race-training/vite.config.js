import { defineConfig } from 'vite';

// En ligne, la simulation est servie sous https://<compte>.github.io/race-training/
export default defineConfig({
  base: process.env.BASE_PATH || '/race-training/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
