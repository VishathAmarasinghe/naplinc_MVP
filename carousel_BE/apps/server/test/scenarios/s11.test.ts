import { afterAll, expect, test } from 'vitest';
import { FakeToolTurn, handleChatMessage } from '@vb/agent';
import type { RunEvent, TextNode } from '@vb/schema';
import { applyBatch } from '@vb/store';
import { closeSharedMeasurer, nodeById, testEnv } from '../../../../packages/agent/test/helpers.ts';

afterAll(closeSharedMeasurer);

const runsText = (n: unknown) => (n as TextNode).runs.map((r) => r.text).join('');
const run = (text: string) => ({ text, mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null });

test('S11: hand-edited title is unchanged after "make all text punchier"; the card lists it as skipped', async () => {
  const env = await testEnv({ responses: [
    new FakeToolTurn([{ name: 'read_design', args: {} }]),
    new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Punchier text', asked: null, ops: [
      { op: 'setRuns', id: 'n2', runs: [run('Every door. One key.')] },
      { op: 'setRuns', id: 'n10', runs: [run('Source: Sonar, 2026')] },
    ] } }]),
    'Made the text punchier. Your title is locked, so I left it.',
  ] });
  try {
    // The user rewrites the title by hand: the edit locks its runs.
    await applyBatch(env.rt.store, env.projectId, { baseVersion: 1, author: 'user', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'My own title' }] }] }, {});
    const events: RunEvent[] = [];
    await handleChatMessage(env.rt, { projectId: env.projectId, message: 'make all text punchier', selection: null, format: 'carousel', runId: 's11' }, { emit: (e) => events.push(e) });

    const design = await env.rt.store.loadDesign(env.projectId);
    expect(runsText(nodeById(design, 'n2'))).toBe('My own title');
    expect(runsText(nodeById(design, 'n10'))).toBe('Source: Sonar, 2026');
    expect(await env.rt.store.listVersions(env.projectId)).toHaveLength(3);

    const applied = events.find((e) => e.type === 'ops_applied') as Extract<RunEvent, { type: 'ops_applied' }>;
    expect(applied.result.entryId).not.toBeNull();
    expect((applied.result.applied as { id: string }[]).map((o) => o.id)).toEqual(['n10']);
    expect(applied.result.skipped).toEqual([expect.objectContaining({ reason: 'locked', op: expect.objectContaining({ id: 'n2' }) })]);
    // The agent was told about the skip in its tool result.
    expect(String(env.fake.calls[2]!.at(-1)!.content)).toMatch(/Skipped:[\s\S]*Headline text is hand-edited \(locked\)/);
  } finally {
    await env.cleanup();
  }
});
