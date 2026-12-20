import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import modelsJson from '../workspace/models.json' with { type: 'json' };
import { createModelClient, createPromptLoader, FakeChatModel } from '@vb/agent';
import { LibraryItemSchema, ModelsConfigSchema } from '@vb/schema';
import { importInbox } from './import-library.ts';

const PROMPTS = fileURLToPath(new URL('../prompts', import.meta.url));

test('import-library describes each inbox screenshot, writes item.json for review and moves the file to done/', async () => {
  const lib = await mkdtemp(join(tmpdir(), 'vb-lib-'));
  try {
    await mkdir(join(lib, 'inbox'), { recursive: true });
    await mkdir(join(lib, 'stat-01'));
    await writeFile(join(lib, 'inbox', 'big-number.png'), await sharp({ create: { width: 2160, height: 2700, channels: 3, background: '#223344' } }).png().toBuffer());
    await writeFile(join(lib, 'inbox', 'big-number.html'), '<div data-name="Page"></div>');
    const fake = new FakeChatModel([{
      category: 'Stat', archetype: 'big-number', goodFor: ['data'], style: ['bold', 'dark'], ideas: ['one giant number'], whyItWorks: ['number about 4× the label'],
      layout: { zones: [{ role: 'number', area: [0.05, 0.2, 0.9, 0.4] }], density: 'low', colourRoles: ['dark base'] },
    }]);
    const models = createModelClient({ config: ModelsConfigSchema.parse(modelsJson), trace: { write: async () => undefined }, chatFactory: () => fake });
    const done = await importInbox({ libraryDir: lib, models, prompts: createPromptLoader(PROMPTS) });

    expect(done).toEqual(['stat-02']);
    const item = LibraryItemSchema.parse(JSON.parse(await readFile(join(lib, 'stat-02', 'item.json'), 'utf8')));
    expect(item).toMatchObject({ id: 'stat-02', category: 'stat', archetype: 'big-number', whyItWorks: ['number about 4× the label'], rights: null, status: 'review', preview: 'preview.png', html: 'design.html', format: '1080x1350' });
    expect((await sharp(join(lib, 'stat-02', 'preview.png')).metadata()).width).toBe(1080);
    expect(await readdir(join(lib, 'inbox', 'done'))).toEqual(['big-number.html', 'big-number.png']);
    expect((await readdir(join(lib, 'inbox'))).filter((f) => f !== 'done')).toEqual([]);
    // the screenshot went to the model as an image
    expect(JSON.stringify(fake.calls[0])).toContain('image_url');
  } finally { await rm(lib, { recursive: true, force: true }); }
});
