import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { FILE_MAX_BYTES, FILE_MAX_PAGES, newDesign, SOURCE_MAX_CHARS } from '@vb/schema';
import { FileStore } from '@vb/store';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand } from '@vb/schema';
import { pdfOf } from '../../test/pdf.ts';
import { FileError, readFile } from './readFile.ts';
import { saveUpload, uploadedSource } from './uploads.ts';

const why = (data: Buffer) => readFile(data).then(() => 'read', (e: unknown) => (e instanceof FileError ? e.reason : e));

test('a PDF is read page by page into paragraphs', async () => {
  const r = await readFile(pdfOf(['One tap feeds the kitchen and the garden.', 'We saved 40 litres in one day.']));
  expect(r).toMatchObject({ type: 'pdf', pages: 2, truncated: false });
  expect(r.paragraphs.map((p) => p.text)).toEqual(['One tap feeds the kitchen and the garden.', 'We saved 40 litres in one day.']);
});
test('plain text keeps its paragraphs; a long one is cut at sentences; a very long file is cut and says so', async () => {
  expect((await readFile(Buffer.from('First paragraph here.\n\nSecond paragraph here.'))).paragraphs).toEqual([{ id: 'p1', text: 'First paragraph here.' }, { id: 'p2', text: 'Second paragraph here.' }]);
  const long = await readFile(Buffer.from('This sentence is one of very many in a row. '.repeat(60)));
  expect(long.paragraphs.length).toBeGreaterThan(3);
  expect(long.paragraphs.every((p) => p.text.length <= 600 && p.text.endsWith('.'))).toBe(true);
  expect((await readFile(Buffer.from('This sentence is one of very many in a row.\n\n'.repeat(SOURCE_MAX_CHARS / 20)))).truncated).toBe(true);
});
test('what cannot be read is named: other kinds, a broken or empty PDF, too large, too many pages', async () => {
  expect(await why(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]))).toBe('unsupported');
  expect(await why(Buffer.from('%PDF-1.4 and then nothing useful'))).toBe('corrupt');
  expect(await why(pdfOf(['']))).toBe('no_text');
  expect(await why(Buffer.alloc(FILE_MAX_BYTES + 1, 'a'))).toBe('too_large');
  expect(await why(pdfOf(Array.from({ length: FILE_MAX_PAGES + 1 }, () => 'A page')))).toBe('too_many_pages');
});
test('an upload is saved, and comes back as a source of the user\'s; a made-up id does not', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vb-up-'));
  try {
    const store = new FileStore(root);
    const { id: project } = await store.createProject({ name: 'Up', design: newDesign(loadBrand(brandJson), 'carousel') });
    const up = await saveUpload(store, project, '../../etc/My <notes>.txt', Buffer.from('We closed the tap for a day.'));
    expect(up).toMatchObject({ name: 'My notes.txt', type: 'text', pages: null, words: 7, truncated: false });
    expect(await uploadedSource(store, project, up.id)).toEqual({ kind: 'file', role: 'unknown', label: 'My notes.txt', paragraphs: [{ id: 'p1', text: 'We closed the tap for a day.' }] });
    for (const id of ['file-000000000000', '../project', 'nope']) expect(await uploadedSource(store, project, id)).toBeNull();
  } finally { await rm(root, { recursive: true, force: true }); }
});
