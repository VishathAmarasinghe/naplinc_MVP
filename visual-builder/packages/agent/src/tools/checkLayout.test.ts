import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, nodeById, sampleDesign, testEnv } from '../../test/helpers.ts';
import { loopState } from '../../test/state.ts';
import { checkLayoutTool } from './checkLayout.ts';

afterAll(closeSharedMeasurer);

test('check_layout on the draft reports an overflow the draft introduced; with no problems says "No layout problems."', async () => {
  // Page 2 without its badge (whose text is a known low-contrast case) has no layout problems.
  const env = await testEnv({ design: sampleDesign((d) => {
    const root = nodeById(d, 'n12') as { children: { id: string }[] };
    root.children = root.children.filter((c) => c.id !== 'n14' && c.id !== 'n15');
    d.claims = d.claims.filter((c) => c.nodeId !== 'n17');
  }) });
  try {
    const s = await loopState(env);
    const clean = await checkLayoutTool.run({ pages: ['p11'] }, s);
    expect(clean.text).toBe('No layout problems.');
    s.draft.apply([{ op: 'set', id: 'n13', path: 'style.font-size', value: '400px' }]);
    const out = await checkLayoutTool.run({ pages: [] }, s);
    expect(out.text).toMatch(/^<untrusted_source id="checks">/);
    expect(out.text).toMatch(/p11 error overflow n13 "Closing title": /);
    expect(await env.rt.store.readProjectFile(env.projectId, 'checks/latest.json')).toBeNull();
    expect(checkLayoutTool.label({ pages: [] }, s)).toBe('Checking layout');
  } finally { await env.cleanup(); }
}, 60000);

test('check_layout with unknown page ids reports them and checks only the known ones, instead of throwing', async () => {
  const env = await testEnv({ design: sampleDesign((d) => {
    const root = nodeById(d, 'n12') as { children: { id: string }[] };
    root.children = root.children.filter((c) => c.id !== 'n14' && c.id !== 'n15');
    d.claims = d.claims.filter((c) => c.nodeId !== 'n17');
  }) });
  try {
    const s = await loopState(env);
    expect((await checkLayoutTool.run({ pages: ['page-1', 'p11'] }, s)).text).toBe('Page page-1 not found. Pages: p1, p11.\nNo layout problems.');
    expect((await checkLayoutTool.run({ pages: ['3'] }, s)).text).toBe('Page 3 not found. Pages: p1, p11.');
  } finally { await env.cleanup(); }
});
