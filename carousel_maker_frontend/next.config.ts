import type { NextConfig } from 'next';
import path from 'path';
import { fileURLToPath } from 'url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  /**
   * Pin Turbopack root to this app so Next.js does not pick a parent lockfile
   * (e.g. ~/package-lock.json) when multiple monorepos exist on the machine.
   */
  turbopack: {
    root: projectRoot,
  },
};

export default nextConfig;
