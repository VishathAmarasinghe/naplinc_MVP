// Test helpers for the store tests (not exported from the package).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, newDesign, type Design } from '@vb/schema';

export const brand = loadBrand(brandJson);

/** A single-page design with one headline n2. */
export function design(locked?: string[]): Design {
  const d = newDesign(brand, 'single');
  d.pages[0]!.root.children = [{ id: 'n2', tag: 'h1', name: 'Headline', runs: [{ text: 'Hello' }], ...(locked ? { locked } : {}) }];
  d.nextId = 3;
  return d;
}

export async function tempWorkspace(): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), 'vb-store-'));
  return { root, cleanup: () => rm(root, { recursive: true, force: true }) };
}
