import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrandError, loadBrand, type BrandKit } from '@vb/schema';

const DIRS = ['projects', 'library/inbox', 'scenarios', 'reports', 'icons', 'fonts'];

/** Read and validate `<root>/brand.json`; throws an Error with a clear message. */
export async function readBrand(root: string): Promise<BrandKit> {
  const file = join(root, 'brand.json');
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new Error(`Missing ${file}. Copy the brand kit from visual-builder/docs/architecture.md (Brand kit and type scale) into it.`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${(e as Error).message}`);
  }
  try {
    return loadBrand(json);
  } catch (e) {
    if (e instanceof BrandError) throw new Error(`${file} is invalid: ${e.message}`);
    throw e;
  }
}

/** Create the workspace folders and check the brand kit. */
export async function ensureWorkspace(root: string): Promise<void> {
  await readBrand(root);
  for (const d of DIRS) await mkdir(join(root, d), { recursive: true });
}
