import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Pixels that differ between two same-size PNGs (pixelmatch threshold 0.1), as a count, a percent (4 decimals) and a diff image. */
export function pixelDiff(a: Buffer, b: Buffer): { diffPixels: number; percent: number; diffPng: Buffer } {
  const pa = PNG.sync.read(a);
  const pb = PNG.sync.read(b);
  if (pa.width !== pb.width || pa.height !== pb.height) {
    throw new Error(`pixelDiff: sizes differ (${pa.width}x${pa.height} vs ${pb.width}x${pb.height})`);
  }
  const out = new PNG({ width: pa.width, height: pa.height });
  const diffPixels = pixelmatch(pa.data, pb.data, out.data, pa.width, pa.height, { threshold: 0.1 });
  const percent = Math.round((diffPixels / (pa.width * pa.height)) * 100 * 1e4) / 1e4;
  return { diffPixels, percent, diffPng: PNG.sync.write(out) };
}

/** A PNG's pixels as RGBA. */
export function readPixels(png: Buffer): { data: Uint8Array; width: number; height: number } {
  const { data, width, height } = PNG.sync.read(png);
  return { data, width, height };
}
