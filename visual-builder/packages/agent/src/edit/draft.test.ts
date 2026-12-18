import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { Draft } from './draft.ts';

afterAll(closeSharedMeasurer);

test('draft.apply keeps applied ops only; base design is unchanged', async () => {
  const env = await testEnv();
  try {
    const base = await env.rt.store.loadDesign(env.projectId);
    const draft = new Draft(env.rt, env.projectId, base);
    const out = draft.apply([{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }, { op: 'delete', id: 'nope' }]);
    expect(out.skipped.map((s) => s.reason)).toEqual(['missing']);
    expect(draft.ops).toEqual([{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }]);
    expect(draft.changed).toBe(true);
    expect(JSON.stringify(draft.base)).toBe(JSON.stringify(base));
    expect(JSON.stringify(draft.design)).toContain('96px');
    expect(JSON.stringify(base)).not.toContain('96px');
  } finally { await env.cleanup(); }
});

test('moved: a size change moves page p1; a colour change, no ops or a page that is not touched move nothing', async () => {
  const env = await testEnv();
  try {
    const base = await env.rt.store.loadDesign(env.projectId);
    const draft = new Draft(env.rt, env.projectId, base);
    expect(await draft.moved(['p1'])).toEqual([]);
    draft.apply([{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    expect(await draft.moved(['p1'])).toEqual([]);
    draft.apply([{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }]);
    expect(await draft.moved(['p1', 'p11'])).toEqual(['p1']);
  } finally { await env.cleanup(); }
}, 60000);
