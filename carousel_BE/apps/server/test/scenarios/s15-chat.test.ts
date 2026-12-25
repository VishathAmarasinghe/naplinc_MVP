import { afterAll, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { FakeToolTurn, handleChatMessage, serverRenderCtx } from '@vb/agent';
import { renderPage } from '@vb/renderer';
import { loadBrand, type RunEvent } from '@vb/schema';
import { closeSharedMeasurer, nodeById, testEnv } from '../../../../packages/agent/test/helpers.ts';
import { createApp } from '../../src/app.ts';

afterAll(closeSharedMeasurer);

const SCRIPT = '<script>alert(1)</script>';

test('S15 (chat part): runs containing "<script>alert(1)</script>" render escaped; Debug JSON with a <script> tag node is rejected (tag not allowed)', async () => {
  const env = await testEnv({ responses: [
    new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Script', asked: null, ops: [
      { op: 'setRuns', id: 'n2', runs: [{ text: SCRIPT, mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] },
      { op: 'set', id: 'n9', path: 'tag', valueJson: '"script"' },
    ] } }]),
    'Done.',
  ] });
  try {
    const events: RunEvent[] = [];
    await handleChatMessage(env.rt, { projectId: env.projectId, message: `set the title to ${SCRIPT}`, selection: null, format: 'carousel', runId: 's15' }, { emit: (e) => events.push(e) });
    const applied = events.find((e) => e.type === 'ops_applied') as Extract<RunEvent, { type: 'ops_applied' }>;
    expect(applied.result.skipped).toEqual([expect.objectContaining({ reason: 'invalid', op: expect.objectContaining({ id: 'n9' }) })]);

    // The text is stored as text and rendered escaped; no part became a <script>.
    const design = await env.rt.store.loadDesign(env.projectId);
    expect(nodeById(design, 'n9').tag).toBe('p');
    const html = renderPage(design, 'p1', await serverRenderCtx(env.rt, env.projectId, 'export'));
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toMatch(/<script/i);

    // Debug JSON: replacing a part with a <script> node is refused.
    const app = createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
    const res = await app.request(`/api/projects/${env.projectId}/ops`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ baseVersion: design.version, author: 'user', label: 'Edit JSON', ops: [{ op: 'replace', id: 'n9', node: { id: 'n9', tag: 'script', runs: [{ text: 'alert(1)' }] } }] }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid', skipped: [{ reason: 'invalid', message: 'tag "script" is not allowed' }] });
    expect(nodeById(await env.rt.store.loadDesign(env.projectId), 'n9').tag).toBe('p');
  } finally {
    await env.cleanup();
  }
});
