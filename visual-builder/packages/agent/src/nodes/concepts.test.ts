import { afterAll, expect, test } from 'vitest';
import type { ConceptsLlm, LibraryItem } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, conceptsLlm, sampleBrief } from '../../test/graphState.ts';
import { readTrace } from '../trace/trace.ts';
import { conceptsNode } from './concepts.ts';

afterAll(closeSharedMeasurer);

const libItem: LibraryItem = {
  id: 'ref-news-01', kind: 'reference', category: 'news-post', version: 1, format: '1080x1350', tags: { goodFor: ['news'], style: ['bold'] },
  ideas: ['key words in highlight boxes'], layout: { zones: [], density: 'low', colourRoles: [] }, rights: 'idea-only', origin: 'test', status: 'ready',
};
const library = { items: [{ item: libItem, closeness: 'loose' as const }], enabled: true };

test('node regenerates once on failure, then accepts', async () => {
  const same: ConceptsLlm = conceptsLlm();
  same.concepts[1]!.strategy = 'metaphor';
  const env = await testEnv({ responses: [same, same] });
  try {
    const out = await conceptsNode(env.rt, baseState(env.projectId, { brief: sampleBrief(), library }));
    expect(out.concepts!.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(env.fake.calls).toHaveLength(2);
    expect(String(env.fake.calls[1]![1]!.content)).toContain('strategies must differ');
    const trace = await readTrace(env.rt.store, env.projectId, 'r1');
    expect(trace.some((t) => t.node === 'concepts' && t.model === 'code' && JSON.stringify(t.output).includes('strategies must differ'))).toBe(true);
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'concepts/c2/concept.json'))!.toString('utf8'));
    expect(saved.id).toBe('c2');
  } finally { await env.cleanup(); }
});

test('prompt carries the cliché lists for the topic, the library ideas and the brief', async () => {
  const env = await testEnv({ responses: [conceptsLlm()] });
  try {
    await conceptsNode(env.rt, baseState(env.projectId, { brief: sampleBrief({ topicTags: ['security'] }), library }));
    const user = String(env.fake.calls[0]![1]!.content);
    expect(user).toContain('padlock');
    expect(user).toContain('key words in highlight boxes');
    expect(user).toContain('One leaked password unlocks every account');
  } finally { await env.cleanup(); }
});

test('unknown borrow item ids are removed', async () => {
  const llm = conceptsLlm();
  llm.concepts[0]!.borrows = [{ itemId: 'ref-news-01', what: 'highlight boxes' }, { itemId: 'ref-made-up', what: 'x' }];
  const env = await testEnv({ responses: [llm] });
  try {
    const out = await conceptsNode(env.rt, baseState(env.projectId, { brief: sampleBrief(), library }));
    expect(out.concepts![0]!.borrows).toEqual([{ itemId: 'ref-news-01', what: 'highlight boxes' }]);
    expect(out.concepts![0]!.block).toBeUndefined();
    expect(out.concepts![0]!.pages).toBeUndefined();
  } finally { await env.cleanup(); }
});

test('three more continues ids at c4 and passes excludeIdeas', async () => {
  const env = await testEnv({ responses: [conceptsLlm(), conceptsLlm('more')] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), library });
    const first = await conceptsNode(env.rt, s);
    const more = await conceptsNode(env.rt, { ...s, concepts: first.concepts!, excludeIdeas: first.concepts!.map((c) => c.idea) });
    expect(more.concepts!.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    const user = String(env.fake.calls[1]![1]!.content);
    for (const c of first.concepts!) expect(user).toContain(c.idea);
  } finally { await env.cleanup(); }
});

test('carousel plans: 3-8 pages starting with cover, trimmed to the brief pages; a bad plan regenerates', async () => {
  const bad = conceptsLlm('carousel', 2);
  const good = conceptsLlm('carousel', 7);
  const env = await testEnv({ responses: [bad, good] });
  try {
    const out = await conceptsNode(env.rt, baseState(env.projectId, {
      input: { kind: 'notes', text: 'n', format: 'carousel', pages: 6 }, brief: sampleBrief({ format: 'carousel', pages: 6 }), library,
    }));
    expect(String(env.fake.calls[1]![1]!.content)).toContain('page plan');
    for (const c of out.concepts!) {
      expect(c.pages).toHaveLength(6);
      expect(c.pages![0]!.role).toBe('cover');
    }
  } finally { await env.cleanup(); }
});
