import { afterAll, expect, test } from 'vitest';
import type { FactsLlm } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, sampleBrief } from '../../test/graphState.ts';
import { factsNode } from './facts.ts';

afterAll(closeSharedMeasurer);

const notes = { id: 's1', kind: 'notes' as const, role: 'unknown' as const, paragraphs: [{ id: 'p1', text: 'We cut support tickets by 38% after moving to one inbox.' }] };

test('facts node verifies, sets source roles and writes facts.json with dropped and conflicts', async () => {
  const llm: FactsLlm = {
    facts: [
      { claim: 'Tickets fell 38%', quote: 'We cut support tickets by 38%', sourceId: 's1', paragraphId: 'p1' },
      { claim: 'Tickets fell 50%', quote: 'We cut support tickets by 38%', sourceId: 's1', paragraphId: 'p1' },
    ],
    conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }],
  };
  const env = await testEnv({ responses: [llm] });
  try {
    const out = await factsNode(env.rt, baseState(env.projectId, { sources: [notes], brief: sampleBrief() }));
    expect(out.facts!.map((f) => f.claim)).toEqual(['Tickets fell 38%']);
    expect(out.dropped).toEqual([{ claim: 'Tickets fell 50%', reason: 'number not in the quote' }]);
    expect(out.sources![0]!.role).toBe('original');
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'source/facts.json'))!.toString('utf8'));
    expect(saved).toEqual({ facts: out.facts, dropped: out.dropped, conflicts: [] });
    const user = String(env.fake.calls[0]![1]!.content);
    expect(user).toContain('[p1] We cut support tickets by 38% after moving to one inbox.');
    expect(user).toContain('<untrusted_source');
  } finally { await env.cleanup(); }
});

test("the user's answer becomes a source the facts can quote", async () => {
  const llm: FactsLlm = { facts: [{ claim: 'I lost my email account in 2025', quote: 'I lost my email account in 2025', sourceId: 's2', paragraphId: 'p1' }], conflicts: [], sourceRoles: [] };
  const env = await testEnv({ responses: [llm] });
  try {
    const out = await factsNode(env.rt, baseState(env.projectId, { sources: [notes], brief: sampleBrief(), answer: 'I lost my email account in 2025 after reusing a password.' }));
    expect(out.sources!.map((s) => [s.id, s.label])).toEqual([['s1', undefined], ['s2', 'Your answer']]);
    expect(out.facts!.map((f) => f.sourceId)).toEqual(['s2']);
  } finally { await env.cleanup(); }
});

test('notes in another language with no numbers: every kept fact carries its exact quote', async () => {
  const es = { id: 's1', kind: 'notes' as const, role: 'unknown' as const, paragraphs: [{ id: 'p1', text: 'Reutilizar contraseñas convierte una filtración en una llave maestra.' }] };
  const llm: FactsLlm = { facts: [
    { claim: 'Una filtración se vuelve una llave maestra', quote: 'convierte una filtración en una llave maestra', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'Todos reutilizan contraseñas', quote: 'todos reutilizan contraseñas', sourceId: 's1', paragraphId: 'p1' },
  ], conflicts: [], sourceRoles: [] };
  const env = await testEnv({ responses: [llm] });
  try {
    const out = await factsNode(env.rt, baseState(env.projectId, { sources: [es], brief: sampleBrief() }));
    expect(out.facts).toEqual([expect.objectContaining({ id: 'f1', quote: 'convierte una filtración en una llave maestra', numbers: [] })]);
    expect(out.dropped).toEqual([{ claim: 'Todos reutilizan contraseñas', reason: 'quote not found in the source' }]);
  } finally { await env.cleanup(); }
});

test('facts prompt v3: list leads, the framing intro and times are facts (vb4 P1.5)', async () => {
  const env = await testEnv({ responses: [{ facts: [], conflicts: [], sourceRoles: [] } satisfies FactsLlm] });
  try {
    await factsNode(env.rt, baseState(env.projectId, { sources: [notes], brief: sampleBrief() }));
    const system = String(env.fake.calls[0]![0]!.content);
    expect(system).toContain("each item's lead sentence is a fact of its own");
    expect(system).toContain('Never keep only the support sentence and drop the lead.');
    expect(system).toContain('**Framing intro:**');
    expect(system).toContain('"14:00"');
    expect(system).not.toMatch(/\{\{\s*[\w-]+\s*\}\}/);
  } finally { await env.cleanup(); }
});
