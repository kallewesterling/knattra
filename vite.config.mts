import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'app/renderer',
  base: './',
  build: { outDir: '../../dist/renderer', emptyOutDir: true },
  test: { root: '.', include: ['tests/*.test.ts'] },
});
