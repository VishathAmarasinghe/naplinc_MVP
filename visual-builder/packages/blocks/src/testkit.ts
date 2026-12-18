// Test helpers for block tests (not exported from the package).
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, themeTokens } from '@vb/schema';
import { PALETTES } from './palettes.ts';
import type { BlockEnv } from './types.ts';

export const brand = loadBrand(brandJson);

export const env = (over: Partial<BlockEnv> = {}): BlockEnv => ({
  blockId: 'n3',
  tokens: themeTokens(brand, 'night'),
  brand,
  icon: (name) => (name === 'tabler:missing' ? undefined : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><path d="M1 1"/></svg>`),
  palette: PALETTES.brand,
  ...over,
});

export const count = (html: string, needle: string) => html.split(needle).length - 1;
