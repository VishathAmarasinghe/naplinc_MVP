import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { PNG } from 'pngjs';
import { afterAll, expect, test, vi } from 'vitest';
import { cleanDesign, closeSharedMeasurer, sharedMeasurer, testEnv } from '../../test/helpers.ts';
import { claimRoute } from '../../test/team.ts';
import { exportDesign, pdfOf } from './exportDesign.ts';
import { altTexts, POST_TEXT_FILE } from './postText.ts';
import { zipOf } from './zip.ts';

vi.setConfig({ testTimeout: 30_000 });
afterAll(closeSharedMeasurer);

const plain = () => { const d = cleanDesign(); return d; };
const pagesOf = (pdf: Buffer) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1]!.trim());

test('the ZIP opens with the system\'s own program and holds every file unchanged', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vb-zip-'));
  try {
    const files = [{ name: '01.png', data: randomBytes(5000) }, { name: 'post-text.txt', data: Buffer.from('Grüße\n') }];
    await writeFile(join(dir, 'a.zip'), zipOf(files));
    execFileSync('unzip', ['-q', join(dir, 'a.zip'), '-d', dir]);
    for (const f of files) expect(await readFile(join(dir, f.name))).toEqual(f.data);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('PDF: one page per slide, all the same size; too large, it is made of pictures and stays under the limit', async () => {
  const measurer = await sharedMeasurer();
  // Noise cannot be compressed as a PNG; as a JPEG it can.
  const noise = new PNG({ width: 700, height: 700 });
  noise.data = randomBytes(700 * 700 * 4);
  const heavy = `<html><body style="margin:0"><img style="width:1080px;height:1350px" src="data:image/png;base64,${PNG.sync.write(noise).toString('base64')}"></body></html>`;
  const rt = { measurer } as never;
  const full = await pdfOf(rt, [heavy, '<p>two</p>', '<p>three</p>']);
  const limit = Math.round(full.length * 0.7);
  const small = await pdfOf(rt, [heavy, '<p>two</p>', '<p>three</p>'], limit);
  expect(small.length).toBeLessThanOrEqual(limit);
  for (const pdf of [full, small]) { const boxes = pagesOf(pdf); expect(boxes).toHaveLength(3); expect(new Set(boxes).size).toBe(1); }
});

test('an export brings the post text and a description of each slide; ZIP and PDF are one file each', async () => {
  const env = await testEnv({ design: plain(), measurer: await sharedMeasurer(), route: claimRoute() });
  try {
    const first = await exportDesign(env.rt, env.projectId, 'zip');
    if (!first.ok && first.reason === 'claims_open') { const { acceptClaim } = await import('../nodes/claimCheck.ts'); for (const t of first.report.texts) await acceptClaim(env.rt, env.projectId, t.partId, true); }
    await env.rt.store.writeProjectFile(env.projectId, POST_TEXT_FILE, 'Read this before Monday.\n');
    const zip = await exportDesign(env.rt, env.projectId, 'zip');
    const pdf = await exportDesign(env.rt, env.projectId, 'pdf');
    if (!zip.ok || !pdf.ok) throw new Error('not exported');
    expect([zip.files.map((f) => f.name), pdf.files.map((f) => f.name)]).toEqual([['carousel.zip'], ['carousel.pdf']]);
    expect(zip.postText).toBe('Read this before Monday.');
    expect(zip.altTexts).toHaveLength(2);
    expect(zip.altTexts[0]!.text).toMatch(/^Slide 1 of 2\. /);
    const names = (await env.rt.store.readProjectFile(env.projectId, `exports/v${zip.version}/carousel.zip`))!.toString('latin1');
    for (const n of ['01.png', '02.png', 'post-text.txt', 'image-descriptions.txt']) expect(names).toContain(n);
  } finally { await env.cleanup(); }
});

test('a description says the words once, then the planned picture; the footer is left out', () => {
  const page = (id: string, children: object[]) => ({ id, background: [], root: { id: `r${id}`, tag: 'div', children } });
  const t = (id: string, text: string, more = {}) => ({ id, tag: 'p', runs: [{ text }], ...more });
  const design = { pages: [
    page('p1', [t('a', 'One tap')]),
    page('p2', [t('b', 'Close it', { role: 'headline' }), t('c', 'Close it'), t('d', 'behind', { role: 'decoration' }), { id: 'f', tag: 'div', name: 'Page footer', children: [t('g', '2/2')] }]),
  ] } as never;
  expect(altTexts(design, { p1: 'a large tap', p2: 'a hand on a valve' }).map((x) => x.text)).toEqual([
    'Slide 1 of 2. One tap. The picture: a large tap.', 'Slide 2 of 2. Close it. The picture: a hand on a valve.',
  ]);
});
