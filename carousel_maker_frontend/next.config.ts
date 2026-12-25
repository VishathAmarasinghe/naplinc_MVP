import type { NextConfig } from 'next';
import path from 'path';
import { fileURLToPath } from 'url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
/** The renderer, operations, measuring and schema of the backend: canvas and export then follow the same rules. */
const packages = path.join(projectRoot, '../carousel_BE/packages');
const backend = process.env.CAROUSEL_BE_URL || 'http://127.0.0.1:5520';

const nextConfig: NextConfig = {
  // Tests run beside a normal `npm run dev`, which holds a lock on its own folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Every corner of the editor has buttons of its own; errors still show without it.
  devIndicators: false,
  // The packages lie beside this app, not in its node_modules.
  experimental: {
    externalDir: true,
    // A carousel takes minutes; the default would cut its stream after 30 s of silence.
    proxyTimeout: 30 * 60 * 1000,
  },
  // gzip would hold back the live events of the agents until a block is full.
  compress: false,
  outputFileTracingRoot: path.join(projectRoot, '..'),
  // One address for the browser: the API and the files come through this app.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/files/:path*', destination: `${backend}/files/:path*` },
    ];
  },
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      ...Object.fromEntries(['schema', 'renderer', 'ops', 'blocks', 'hands'].map((p) => [`@vb/${p}$`, path.join(packages, p, 'src/index.ts')])),
      '@vb/measure/dom$': path.join(packages, 'measure/src/dom/index.ts'),
    };
    return config;
  },
};

export default nextConfig;
