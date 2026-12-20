import { afterAll, expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import { cleanDesign, closeSharedMeasurer, nodeById, testEnv } from '../../test/helpers.ts';
import { loopState } from '../../test/state.ts';
import { checkLayoutTool } from './checkLayout.ts';

afterAll(closeSharedMeasurer);

/** Page 2 with nothing to report at all: on the type scale, content down to the footer. */
const tidy = (d: Design) => {
  nodeById(d, 'n13').style = { 'font-size': '72px' };
  nodeById(d, 'n16').style = { flex: '1' };
  nodeById(d, 'n12').style!['padding-bottom'] = '144px'; // the footer zone
};

test('check_layout on the draft reports an overflow the draft introduced; with no problems says "No layout problems."', async () => {
  const env = await testEnv({ design: cleanDesign(tidy) });
  try {
    const s = await loopState(env);
    const clean = await checkLayoutTool.run({ pages: ['p11'] }, s);
    expect(clean.text).toBe('No layout problems.');
    s.draft.apply([{ op: 'set', id: 'n13', path: 'style.font-size', value: '400px' }]);
    const out = await checkLayoutTool.run({ pages: [] }, s);
    expect(out.text).toMatch(/^<untrusted_source id="checks">/);
    expect(out.text).toMatch(/p11: n13 · Closing title · overflow error: .* · \d+px/);
    expect(await env.rt.store.readProjectFile(env.projectId, 'checks/latest.json')).toBeNull();
    expect(checkLayoutTool.label({ pages: [] }, s)).toBe('Checking layout');
  } finally { await env.cleanup(); }
}, 60000);

test('check_layout with unknown page ids reports them and checks only the known ones, instead of throwing', async () => {
  const env = await testEnv({ design: cleanDesign(tidy) });
  try {
    const s = await loopState(env);
    expect((await checkLayoutTool.run({ pages: ['page-1', 'p11'] }, s)).text).toBe('Page page-1 not found. Pages: p1, p11.\nNo layout problems.');
    expect((await checkLayoutTool.run({ pages: ['3'] }, s)).text).toBe('Page 3 not found. Pages: p1, p11.');
  } finally { await env.cleanup(); }
});
