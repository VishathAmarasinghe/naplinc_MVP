import { afterAll, expect, test } from 'vitest';
import type { FactsLlm } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, briefLlm, conceptsLlm, sampleBrief, sampleConcept } from '../../test/graphState.ts';
import { briefNode } from '../nodes/brief.ts';
import { conceptsNode } from '../nodes/concepts.ts';
import { designSystemPrompt, type DesignPromptNode } from '../nodes/design.ts';
import { factsNode } from '../nodes/facts.ts';
import { assertFilled, conceptUsesBlock } from './vars.ts';

afterAll(closeSharedMeasurer);

const LEFT = /\{\{\s*[\w-]+\s*\}\}/;

test('assertFilled names a placeholder left after assembly', () => {
  expect(() => assertFilled('Hello {{name}}', 'demo prompt')).toThrow('demo prompt: placeholder {{name}} is still unfilled after assembly');
  expect(assertFilled('Hello Ana', 'demo prompt')).toBe('Hello Ana');
});

test('every design system prompt (design, design_page, restyle, fix, fallback) is fully filled, with and without a block', async () => {
  const env = await testEnv();
  try {
    const nodes: DesignPromptNode[] = ['design', 'design_page', 'restyle', 'fix', 'fallback'];
    for (const node of nodes) {
      for (const concept of [sampleConcept(), sampleConcept({ approach: 'block', block: 'timeline', archetype: 'timeline' })]) {
        const vars: Record<string, string> = node === 'fix' ? { round: '1', maxRounds: '2' } : {};
        const p = designSystemPrompt(env.rt, node, { platform: 'instagram', concept, vars });
        expect(p.text, `${node} / ${concept.approach}`).not.toMatch(LEFT);
        expect(p.text).toContain('Instagram post page');
        expect(p.text).toContain('Fewer words, bigger type');
        expect(p.text.includes('Block catalogue')).toBe(node === 'fallback' || concept.approach === 'block');
      }
    }
    expect(designSystemPrompt(env.rt, 'fix', { vars: { round: '2', maxRounds: '2' } }).text).toContain('This is round 2 of at most 2.');
    expect(() => designSystemPrompt(env.rt, 'fix')).toThrow(/round/);
    expect(designSystemPrompt(env.rt, 'design_page').version).toBe('3+design_page@2+social-post-design@1');
  } finally { await env.cleanup(); }
}, 60000);

test('brief, facts and concepts prompts are filled with the platform and the block limits', async () => {
  const facts: FactsLlm = { facts: [], conflicts: [], sourceRoles: [] };
  const env = await testEnv({ responses: [briefLlm(), facts, conceptsLlm()] });
  try {
    const input = { kind: 'idea' as const, text: "Don't reuse passwords", format: 'single' as const, platform: 'instagram' };
    await briefNode(env.rt, baseState(env.projectId, { input }));
    await factsNode(env.rt, baseState(env.projectId, { input, brief: sampleBrief({ platform: 'instagram' }) }));
    await conceptsNode(env.rt, baseState(env.projectId, { input, brief: sampleBrief({ platform: 'instagram' }) }));
    const systems = env.fake.calls.map((c) => String(c[0]!.content));
    expect(systems).toHaveLength(3);
    for (const s of systems) {
      expect(s).not.toMatch(LEFT);
      expect(s).toContain('Instagram');
    }
    expect(systems[2]).toContain('- timeline: Two to six steps in order');
    expect(systems[2]).toContain('item title ≤ 24 chars');
    // the concepts node's user message carries the v3 brief fields
    const user = String(env.fake.calls[2]![1]!.content);
    expect(user).toContain('Content shape: opinion.');
    expect(user).toContain('Hook options: "One key, every door" (reuse)');
  } finally { await env.cleanup(); }
}, 60000);

test('the block catalogue goes in only for a block concept or a visual that names a block', () => {
  expect(conceptUsesBlock({ approach: 'block', visual: 'x' })).toBe(true);
  expect(conceptUsesBlock({ approach: 'free', visual: 'A numberedList of four tips' })).toBe(true);
  expect(conceptUsesBlock({ approach: 'free', visual: 'a timeline block with five steps' })).toBe(true);
  expect(conceptUsesBlock({ approach: 'free', visual: 'Four stops on a vertical timeline' })).toBe(false);
  expect(conceptUsesBlock(null)).toBe(false);
});
