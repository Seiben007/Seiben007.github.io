import { defineConfig } from 'vite';

// En ligne : https://<compte>.github.io/budget/
export default defineConfig({ base: process.env.BASE_PATH || '/budget/' });
