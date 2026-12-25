import { PNG } from 'pngjs';
import type { Measurer } from '@vb/measure/node';
import { CANVAS } from '@vb/schema';

/** One plain 1080x1350 PNG for every screenshot (pixel differences are 0); measurements with no nodes (no layout items). */
export function fakeMeasurer(): Measurer & { screenshots: number } {
  const png = new PNG({ width: CANVAS.w, height: CANVAS.h });
  png.data.fill(255);
  const buf = PNG.sync.write(png);
  const m = {
    screenshots: 0,
    async measure(_html: string, pageId: string) { return { pageId, w: CANVAS.w, h: CANVAS.h, nodes: [], fontsReady: true }; },
    async screenshot() { m.screenshots++; return buf; },
    async pdf() { return Buffer.from('%PDF-1.4\n'); },
    async run() { throw new Error('the fake measurer has no browser'); },
    async close() {},
  };
  return m;
}
