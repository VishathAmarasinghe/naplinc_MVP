import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMeasurer, pixelDiff, type Measurer } from '@vb/measure/node';
import { loadBrand } from '@vb/schema';
import { indexSettings, loadDotEnv, type IndexSettings, type Studio } from '@vb/templates';

/** The settings and the browser the template scripts share. Close `measurer` at the end. */
export async function openStudio(): Promise<{ settings: IndexSettings; studio: Studio; measurer: Measurer }> {
  const root = fileURLToPath(new URL('..', import.meta.url));
  loadDotEnv(root);
  const workspace = join(root, 'workspace');
  const brand = loadBrand(JSON.parse(await readFile(join(workspace, 'brand.json'), 'utf8')));
  const measurer = await createMeasurer({ filesRoot: workspace });
  return { settings: indexSettings(root), studio: { brand, measurer, diff: pixelDiff }, measurer };
}
