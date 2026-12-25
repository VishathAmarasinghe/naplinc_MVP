import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Pixels that differ between two same-size PNGs (pixelmatch threshold 0.1), as a count and a percent (4 decimals). */
export function pixelDiff(a: Buffer, b: Buffer): { diffPixels: number; percent: number } {
  // The same page drawn twice by the same browser is usually the same file.
  if (a.equals(b)) return { diffPixels: 0, percent: 0 };
  const pa = PNG.sync.read(a);
  const pb = PNG.sync.read(b);
  if (pa.width !== pb.width || pa.height !== pb.height) {
    throw new Error(`pixelDiff: sizes differ (${pa.width}x${pa.height} vs ${pb.width}x${pb.height})`);
  }
  const diffPixels = pixelmatch(pa.data, pb.data, undefined, pa.width, pa.height, { threshold: 0.1 });
  return { diffPixels, percent: Math.round((diffPixels / (pa.width * pa.height)) * 100 * 1e4) / 1e4 };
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

type Sheet = { columns: number; /** Whole number the pictures are scaled down by. */ factor: number; gap: number; /** Pads the result to this width ÷ height, the pictures in the middle. */ aspect?: number; ground?: number };

const breathe = () => new Promise<void>((done) => { setImmediate(done); });

/** PNGs of one size in rows on a plain ground, scaled down: one picture to compare them in. It lets other work in between two pictures. */
export async function contactSheet(pngs: Buffer[], { columns, factor, gap, aspect, ground = 255 }: Sheet): Promise<Buffer> {
  const srcs: PNG[] = [];
  for (const [i, p] of pngs.entries()) {
    // The same picture twice is read once.
    const same = pngs.findIndex((x) => x.equals(p));
    srcs.push(same < i ? srcs[same]! : PNG.sync.read(p));
    if (same === i) await breathe();
  }
  const cols = Math.min(columns, srcs.length);
  const h = Math.floor(srcs[0]!.height / factor);
  const w = Math.max(...srcs.map((s) => Math.floor((s.width * h) / s.height)));
  const inner = { w: cols * w + gap * (cols + 1), h: Math.ceil(srcs.length / cols) * (h + gap) + gap };
  const size = aspect ? { width: Math.max(inner.w, Math.round(inner.h * aspect)), height: Math.max(inner.h, Math.round(inner.w / aspect)) } : { width: inner.w, height: inner.h };
  const out = new PNG(size);
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = out.data[i + 1] = out.data[i + 2] = ground; out.data[i + 3] = 255; }
  const left = Math.floor((size.width - inner.w) / 2) + gap;
  const top = Math.floor((size.height - inner.h) / 2) + gap;
  for (const [i, s] of srcs.entries()) {
    drawScaled(out, s, { x: left + (i % cols) * (w + gap), y: top + Math.floor(i / cols) * (h + gap), w: Math.floor((s.width * h) / s.height), h });
    await breathe();
  }
  // One filter for every row: trying all five for each took most of the time, and the pixels are the same.
  return PNG.sync.write(out, { deflateLevel: 4, filterType: 2 });
}

/** Draws a picture into a box, each pixel the average of the ones it covers. */
function drawScaled(out: PNG, s: PNG, at: { x: number; y: number; w: number; h: number }): void {
  const { data, width } = s;
  for (let y = 0; y < at.h; y++) {
    const sy0 = Math.floor((y * s.height) / at.h), sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * s.height) / at.h));
    let to = ((y + at.y) * out.width + at.x) * 4;
    for (let x = 0; x < at.w; x++, to += 4) {
      const sx0 = Math.floor((x * width) / at.w), sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * width) / at.w));
      let r = 0, g = 0, b = 0;
      for (let yy = sy0; yy < sy1; yy++) for (let i = (yy * width + sx0) * 4, end = (yy * width + sx1) * 4; i < end; i += 4) { r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; }
      const n = (sy1 - sy0) * (sx1 - sx0);
      out.data[to] = r / n; out.data[to + 1] = g / n; out.data[to + 2] = b / n;
    }
  }
}

/** A PNG's pixels as RGBA. */
export function readPixels(png: Buffer): { data: Uint8Array; width: number; height: number } {
  const { data, width, height } = PNG.sync.read(png);
  return { data, width, height };
}
