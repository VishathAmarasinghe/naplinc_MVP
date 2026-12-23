import { afterAll, beforeAll, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { generateTool, registerAgentTool, unregisterAgentTool } from '@vb/agent';
import { loadBrand } from '@vb/schema';
import { sampleDesign } from '../../../../packages/agent/test/helpers.ts';
import { pdfOf } from '../../../../packages/agent/test/pdf.ts';
import { agentCalls, said, saveFacts, saveStory, teamEnv, write } from '../../../../packages/agent/test/team.ts';
import { createApp } from '../app.ts';

beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));
const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });

test('a PDF is uploaded and used by the next message; files that cannot be read say why; an unknown one is refused', async () => {
  const env = await teamEnv([saveFacts(), saveStory(), write()], { design: empty });
  try {
    const app = createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
    const upload = (data: Buffer, name: string, id = env.projectId) => {
      const form = new FormData();
      form.append('file', new File([new Uint8Array(data)], name));
      return app.request(`/api/projects/${id}/sources`, { method: 'POST', body: form });
    };
    const chat = (over: object) => app.request('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: env.projectId, message: 'Make it', selection: null, ...over }) });

    const res = await upload(pdfOf(['One tap feeds the kitchen, the bath and the garden.']), 'Taps.pdf');
    expect(res.status).toBe(201);
    const file = (await res.json()) as { id: string };
    expect(file).toMatchObject({ name: 'Taps.pdf', type: 'pdf', pages: 1, words: 10 });

    const bad = await upload(Buffer.from([1, 2, 3, 0, 5]), 'x.exe');
    expect([bad.status, await bad.json()]).toEqual([415, { error: 'unsupported', message: 'Only PDF, plain text and Markdown files can be read.' }]);
    expect((await upload(pdfOf(['']), 'scan.pdf')).status).toBe(422);
    expect((await upload(Buffer.from('Some text to read here.'), 'a.txt', 'nope-abc123')).status).toBe(404);
    expect((await app.request(`/api/projects/${env.projectId}/sources`, { method: 'POST', body: new FormData() })).status).toBe(400);

    expect(await (await chat({ files: ['file-000000000000'] })).json()).toEqual({ error: 'unknown_file', files: ['file-000000000000'] });
    for (const wrong of [{ files: ['../x'] }, { slides: 3 }, { slides: 11 }, { format: 'single' }, { research: 'maybe' }]) expect((await chat(wrong)).status, JSON.stringify(wrong)).toBe(400);
    await (await chat({ files: [file.id], slides: 4, research: 'off' })).text();
    const first = said(agentCalls(env)[0]!);
    for (const part of ['One tap feeds the kitchen, the bath and the garden.', 'The user wants 4 slides.', 'There is no web search in this run']) expect(first).toContain(part);
  } finally { await env.cleanup(); }
});
