import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';
import { loadLibrary } from './load.ts';
import { libraryPayload } from './payload.ts';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
const read = (itemId: string, file: string) => readFile(join(FIXTURES, itemId, file)).catch(() => null);

async function pickOf(id: string) {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const item = (await loadLibrary(FIXTURES)).find((i) => i.id === id)!;
  return { items: [{ item, closeness: 'loose' as const }], enabled: true };
}

test('idea-only items send no image and no html; own items send both', async () => {
  const idea = await libraryPayload(await pickOf('ref-process-01'), read);
  expect(idea.images).toEqual([]);
  expect(idea.text).toContain('numbered circles joined by a dashed line');
  expect(idea.text).toContain('steps');
  expect(idea.text).not.toContain('untrusted_source');

  const own = await libraryPayload(await pickOf('ref-news-01'), read);
  expect(own.images).toHaveLength(1);
  expect(own.images[0]!.detail).toBe('low');
  expect(own.images[0]!.png.subarray(1, 4).toString()).toBe('PNG');
  expect(own.text).toMatch(/<untrusted_source id="[^"]*ref-news-01[^"]*">[\s\S]*Reference text[\s\S]*<\/untrusted_source>/);
  expect(own.text).toContain('structure only');
  expect(own.text).toContain('photo fades into solid colour');
});

test('licensed items send the preview but no html', async () => {
  const lic = await libraryPayload(await pickOf('ref-stat-01'), read);
  expect(lic.images).toHaveLength(1);
  expect(lic.text).not.toContain('untrusted_source');
  expect(lic.text).toContain('one giant number with a short label');
});

test('an empty or disabled pick gives empty text and no images', async () => {
  expect(await libraryPayload({ items: [], enabled: false }, read)).toEqual({ text: '', images: [] });
});
