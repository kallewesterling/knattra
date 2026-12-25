import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The font may be published only together with its licence. */
const fontLicense: Plugin = {
  name: 'font-license',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'licenses-font.txt', source: readFileSync('node_modules/@fontsource/andika/LICENSE') });
  },
};

// `--mode web` makes the version for a browser. Every address in it is relative, so the folder can
// lie anywhere on a site. It brings the sounds along; Electron reads those from the disk.
export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  return {
    root: 'app/renderer',
    base: './',
    publicDir: web ? '../assets' : false,
    plugins: web ? [fontLicense] : [],
    build: { outDir: web ? '../../dist/web' : '../../dist/renderer', emptyOutDir: true, license: web && { fileName: 'licenses.md' } },
    test: { root: '.', include: ['tests/*.test.ts'] },
  };
});
