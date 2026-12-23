import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
    resolveAlias: {
      "~": path.join(__dirname),
    },
  },
  webpack: (config, { dev }) => {
    if (dev) {
      // Next.js sets `ignored` as a RegExp, but webpack only accepts string globs
      // inside an array. Replace with equivalent glob patterns plus our custom paths.
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.next/**",
          "**/public/templates/svg-diagrams/assets/**",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;
