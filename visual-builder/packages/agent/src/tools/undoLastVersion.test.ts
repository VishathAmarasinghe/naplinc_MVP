import { afterAll, expect, test } from 'vitest';
import { applyBatch } from '@vb/store';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { loopState } from '../../test/state.ts';
import { undoLastVersionTool } from './undoLastVersion.ts';

afterAll(closeSharedMeasurer);

test('undo_last_version restores, rebases the draft and emits ops_applied; refuses once the draft changed', async () => {
  const env = await testEnv();
  try {
    await applyBatch(env.rt.store, env.projectId, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '90px' }] }, {});
    const s = await loopState(env);
    expect(s.draft.base.version).toBe(2);
    const out = await undoLastVersionTool.run({}, s);
    expect(out.text).toBe('Restored version 1.');
    expect(s.draft.base.version).toBe(1);
    expect(env.events).toEqual([{ type: 'ops_applied', result: { version: 1, applied: [], skipped: [], entryId: null }, author: 'agent' }]);
    s.draft.apply([{ op: 'set', id: 'n2', path: 'style.font-size', value: '80px' }]);
    expect((await undoLastVersionTool.run({}, s)).text).toMatch(/^Refused: this message already changed the design/);
  } finally { await env.cleanup(); }
});

test('undo_last_version with nothing to undo says so', async () => {
  const env = await testEnv();
  try {
    expect((await undoLastVersionTool.run({}, await loopState(env))).text).toBe('Nothing to undo.');
  } finally { await env.cleanup(); }
});
