import { afterAll, expect, test } from 'vitest';
import { applyBatch } from '@vb/store';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { commitDraft } from './commit.ts';
import { Draft } from './draft.ts';

afterAll(closeSharedMeasurer);

test('commitDraft with no ops returns null and writes no version', async () => {
  const env = await testEnv();
  try {
    const draft = new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId));
    expect(await commitDraft(env.rt, draft, { label: 'x' })).toBeNull();
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(1);
  } finally { await env.cleanup(); }
});

test('commitDraft commits all ops of the message as one version with author agent and the label', async () => {
  const env = await testEnv();
  try {
    const draft = new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId));
    draft.apply([{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }]);
    draft.apply([{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    const result = (await commitDraft(env.rt, draft, { label: 'Bigger title' }))!;
    expect(result.applied).toHaveLength(2);
    expect(result.version).toBe(2);
    const log = await env.rt.store.readOpsLog(env.projectId);
    expect(log.at(-1)).toMatchObject({ author: 'agent', label: 'Bigger title', version: 2 });
    expect(draft.changed).toBe(false);
    expect(draft.base.version).toBe(2);
  } finally { await env.cleanup(); }
});

test('commitDraft on 409 reloads and re-applies once; a user lock added meanwhile makes that op skipped', async () => {
  const env = await testEnv();
  try {
    const draft = new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId));
    draft.apply([{ op: 'setRuns', id: 'n2', runs: [{ text: 'Agent title' }] }, { op: 'set', id: 'n9', path: 'style.color', value: '$accent' }]);
    // The user edits the title meanwhile: version 2, and n2 runs become locked.
    const user = await applyBatch(env.rt.store, env.projectId, { baseVersion: 1, author: 'user', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'User title' }] }] }, {});
    expect(user.status).toBe(200);
    const result = (await commitDraft(env.rt, draft, { label: 'Edit' }))!;
    expect(result.version).toBe(3);
    expect(result.skipped.map((s) => [s.op.op, s.reason])).toEqual([['setRuns', 'locked']]);
    expect(result.applied.map((o) => o.op)).toEqual(['set']);
    expect(JSON.stringify(await env.rt.store.loadDesign(env.projectId))).toContain('User title');
  } finally { await env.cleanup(); }
});
