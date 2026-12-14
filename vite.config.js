import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** KaTeX ships each font as woff2, woff and ttf. Every browser we target reads woff2, so drop the rest. */
const katexWoff2Only = {
  name: 'katex-woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/katex[\\/]dist[\\/]katex(\.min)?\.css/.test(id)) return null;
    return code
      .replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, '')
      .replace(/,\s*url\([^)]*\.ttf\)\s*format\(["']truetype["']\)/g, '');
  },
};

// One self-contained index.html: runs from GitHub Pages, a USB stick, or by double-clicking (file://).
export default defineConfig({
  base: './',
  plugins: [katexWoff2Only, viteSingleFile()],
  build: { target: 'es2020', assetsInlineLimit: 100_000_000 },
  test: { include: ['tests/**/*.test.js'] },
});
