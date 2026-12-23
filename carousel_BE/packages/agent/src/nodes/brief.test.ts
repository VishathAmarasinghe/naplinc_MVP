import { afterAll, expect, test } from 'vitest';
import { BriefSchema } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, briefLlm } from '../../test/graphState.ts';
import { briefNode } from './brief.ts';

afterAll(closeSharedMeasurer);


test('brief node stores a Brief: nulls dropped, format from the input, tags lowercased; writes brief.json', async () => {
  const env = await testEnv({ responses: [briefLlm({ format: 'carousel', pages: 4 })] });
  try {
    const s = baseState(env.projectId, { input: { kind: 'idea', text: "Don't reuse passwords", format: 'single' } });
    const out = await briefNode(env.rt, s);
    expect(out.brief).toEqual(BriefSchema.parse({
      platform: 'linkedin', audience: 'Office workers', contentShape: 'opinion', items: null,
      coreMessage: 'One leaked password unlocks every account you reuse it on.', angle: 'skeleton key', hookOptions: briefLlm().hookOptions, tone: 'direct',
      format: 'single', mustInclude: [], strategyHints: ['metaphor'], topicTags: ['security', 'passwords'],
    }));
    expect(out.costs).toHaveLength(1);
    expect(out.costs![0]!.node).toBe('brief');
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'source/brief.json'))!.toString('utf8'));
    expect(saved).toEqual(out.brief);
    // the source text reaches the model as untrusted data, after the fixed rules
    const [system, user] = env.fake.calls[0]!.map((m) => String(m.content));
    expect(system).toContain('missing');
    expect(system).toContain('You are the strategist for a LinkedIn visual post');
    expect(user).toContain('Platform: LinkedIn.');
    expect(user).toMatch(/<untrusted_source id="s1">[\s\S]*\[p1\] Don't reuse passwords[\s\S]*<\/untrusted_source>/);
  } finally { await env.cleanup(); }
});

test('carousel pages come from the input, else the model, within 3-8; missing is kept', async () => {
  const env = await testEnv({ responses: [briefLlm({ pages: 12, missing: { question: 'What happened to you?', reason: 'no personal angle or number' } }), briefLlm({ pages: null })] });
  try {
    const carousel = (pages?: number) => baseState(env.projectId, { input: { kind: 'notes', text: 'Notes', format: 'carousel', ...(pages ? { pages } : {}) } });
    const a = await briefNode(env.rt, carousel());
    expect(a.brief).toMatchObject({ format: 'carousel', pages: 8, missing: { question: 'What happened to you?', reason: 'no personal angle or number' } });
    const b = await briefNode(env.rt, carousel(6));
    expect(b.brief!.pages).toBe(6);
    expect(b.brief!.missing).toBeUndefined();
  } finally { await env.cleanup(); }
});

test('a carousel gets a page per item plus a cover and a closing page, unless the user chose the number (vb4 P7.1)', async () => {
  const llm = briefLlm({ format: 'carousel', pages: 4, items: ['a', 'b', 'c', 'd'] });
  const env = await testEnv({ responses: [llm, llm] });
  try {
    const state = (pages?: number) => baseState(env.projectId, { input: { kind: 'notes', text: 'Notes', format: 'carousel', ...(pages ? { pages } : {}) } });
    expect((await briefNode(env.rt, state())).brief!.pages).toBe(6);
    expect((await briefNode(env.rt, state(4))).brief!.pages).toBe(4);
  } finally { await env.cleanup(); }
});
