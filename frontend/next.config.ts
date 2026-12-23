import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this folder (a stray package-lock.json in a parent dir confuses root inference)
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
