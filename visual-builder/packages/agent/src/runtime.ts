import { join } from 'node:path';
import { createIconIndex, emptyIconIndex, type IconIndex } from '@vb/assets';
import { createMeasurer, type Measurer } from '@vb/measure/node';
import { loadBrand, type BrandKit } from '@vb/schema';
import { FileStore, type Storage } from '@vb/store';

export type Runtime = {
  store: Storage;
  brand: BrandKit;
  icons: IconIndex;
  measurer: Measurer;
  workspace: string;
};

export type RuntimeOptions = {
  workspace: string;
  apiKey?: string;
  /** Reuse a running measurer (tests); otherwise one is launched. */
  measurer?: Measurer;
};

/** Everything the agent needs, created once by the server. */
export async function createRuntime(opts: RuntimeOptions): Promise<Runtime> {
  const store = new FileStore(opts.workspace);
  const brandBuf = await store.readWorkspaceFile('brand.json');
  if (!brandBuf) throw new Error(`Missing brand.json in ${opts.workspace}`);
  const brand = loadBrand(JSON.parse(brandBuf.toString('utf8')));
  const icons = await createIconIndex(join(opts.workspace, 'icons', 'tabler')).catch(() => emptyIconIndex);
  const measurer = opts.measurer ?? (await createMeasurer({ filesRoot: opts.workspace }));
  return { store, brand, icons, measurer, workspace: opts.workspace };
}
