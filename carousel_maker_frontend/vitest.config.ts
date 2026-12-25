import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const packages = path.join(root, '../carousel_BE/packages');

export default defineConfig({
  resolve: {
    alias: {
      '@vb/measure/dom': path.join(packages, 'measure/src/dom/index.ts'),
      ...Object.fromEntries(['schema', 'renderer', 'ops', 'blocks', 'hands'].map((p) => [`@vb/${p}`, path.join(packages, p, 'src/index.ts')])),
      '@': root,
    },
  },
  test: { include: ['lib/**/*.test.ts'] },
});
