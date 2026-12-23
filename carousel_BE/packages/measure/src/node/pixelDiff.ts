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

/** The part of a PNG inside a box, clamped to its edges; null when nothing of the box is on it. */
export function cropPng(png: Buffer, box: { x: number; y: number; w: number; h: number }): Buffer | null {
  const src = PNG.sync.read(png);
  const x = Math.max(0, Math.floor(box.x)), y = Math.max(0, Math.floor(box.y));
  const w = Math.min(src.width, Math.ceil(box.x + box.w)) - x, h = Math.min(src.height, Math.ceil(box.y + box.h)) - y;
  if (w < 1 || h < 1) return null;
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(src, out, x, y, w, h, 0, 0);
  return PNG.sync.write(out);
}

/**
 * PNGs side by side on white, each scaled down by `factor` (a whole number) to the height of the first: one picture
 * to compare them in.
 */
export function sideBySide(pngs: Buffer[], factor = 2, gap = 24): Buffer {
  const srcs = pngs.map((p) => PNG.sync.read(p));
  const h = Math.floor(srcs[0]!.height / factor);
  const widths = srcs.map((s) => Math.floor((s.width * h) / s.height));
  const out = new PNG({ width: widths.reduce((a, w) => a + w, 0) + gap * (srcs.length + 1), height: h + 2 * gap });
  out.data.fill(255);
  let x0 = gap;
  srcs.forEach((s, i) => {
    const w = widths[i]!;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Area average over the source pixels this one covers.
        const sx0 = Math.floor((x * s.width) / w), sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * s.width) / w));
        const sy0 = Math.floor((y * s.height) / h), sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * s.height) / h));
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) sum += s.data[(yy * s.width + xx) * 4 + c]!;
          out.data[((y + gap) * out.width + x0 + x) * 4 + c] = Math.round(sum / ((sy1 - sy0) * (sx1 - sx0)));
        }
      }
    }
    x0 += w + gap;
  });
  return PNG.sync.write(out);
}

/** A PNG's pixels as RGBA. */
export function readPixels(png: Buffer): { data: Uint8Array; width: number; height: number } {
  const { data, width, height } = PNG.sync.read(png);
  return { data, width, height };
}
