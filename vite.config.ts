import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build runs from any folder or host (e.g. GitHub Pages).
  base: './',
  // Music, models and sound effects are served as static files from Assets/.
  publicDir: 'Assets',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
