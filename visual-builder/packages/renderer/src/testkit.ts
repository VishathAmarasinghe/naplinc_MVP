// Test helpers for the renderer tests (not exported from the package).
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import sampleJson from '../../schema/fixtures/sample-design.json' with { type: 'json' };
import { loadBrand, type Design } from '@vb/schema';
import type { RenderCtx } from './context.ts';

export const brand = loadBrand(brandJson);
export const sample = (): Design => structuredClone(sampleJson) as unknown as Design;

const ICONS: Record<string, string> = {
  'tabler:key': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M1 1h2"/></svg>',
  'tabler:search': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M2 2h2"/></svg>',
  'tabler:hammer': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 3h2"/></svg>',
};

export function testCtx(over: Partial<RenderCtx> = {}): RenderCtx {
  return {
    brand,
    icon: (name) => ICONS[name],
    assetUrl: (id) => `/files/projects/p/assets/${id}.preview.jpg`,
    assets: { a1: { width: 2000, height: 1000, brightness: 0.8 } },
    filesBaseUrl: '/files',
    mode: 'canvas',
    ...over,
  };
}
