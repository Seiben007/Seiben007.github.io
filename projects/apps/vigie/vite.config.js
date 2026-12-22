import { defineConfig } from 'vite';

// En ligne : https://<compte>.github.io/vigie/
export default defineConfig({ base: process.env.BASE_PATH || '/vigie/' });
