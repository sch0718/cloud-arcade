import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 5183, strictPort: true },
  build: { target: 'safari16', outDir: 'dist' },
  test: { include: ['src/**/*.test.ts'] },
});
