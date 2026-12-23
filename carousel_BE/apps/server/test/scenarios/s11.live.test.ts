import { afterAll, expect, test } from 'vitest';
import { handleChatMessage } from '@vb/agent';
import type { RunEvent, TextNode } from '@vb/schema';
import { applyBatch } from '@vb/store';
import { closeSharedMeasurer, nodeById, testEnv } from '../../../../packages/agent/test/helpers.ts';

afterAll(closeSharedMeasurer);

const runsText = (n: unknown) => (n as TextNode).runs.map((r) => r.text).join('');

test('S11 live: same flow with the real cheap model', async () => {
  const env = await testEnv({ live: true });
  try {
    await applyBatch(env.rt.store, env.projectId, { baseVersion: 1, author: 'user', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'My own title' }] }] }, {});
    const events: RunEvent[] = [];
    await handleChatMessage(env.rt, { projectId: env.projectId, message: 'make all text punchier', selection: null, format: 'carousel', runId: 's11live' }, { emit: (e) => events.push(e) });
    const design = await env.rt.store.loadDesign(env.projectId);
    const reply = events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('');
    console.log(`S11 live reply: ${reply}`);
    console.log(`S11 live tools: ${events.filter((e) => e.type === "step_started").map((e) => { const s = e as { node: string; label?: string }; return `${s.node}(${s.label ?? ""})`; }).join(", ")}`);
    expect(events.find((e) => e.type === 'error')).toBeUndefined();
    expect(runsText(nodeById(design, 'n2'))).toBe('My own title');
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(3);
  } finally {
    await env.cleanup();
  }
}, 120000);
