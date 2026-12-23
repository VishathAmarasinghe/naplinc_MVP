import { afterAll, expect, test } from 'vitest';
import { findOptionalFields, type FactsLlm } from '@vb/schema';
import { createSkillLoader } from '../skills/loader.ts';
import { closeSharedMeasurer, SKILLS_DIR, testEnv } from '../../test/helpers.ts';
import { baseState, briefLlm, conceptsLlm, sampleBrief, sampleConcept, sampleDirection } from '../../test/graphState.ts';
import { briefNode } from '../nodes/brief.ts';
import { conceptsNode } from '../nodes/concepts.ts';
import { designSystemPrompt, type DesignPromptNode } from '../nodes/design.ts';
import { factsNode } from '../nodes/facts.ts';
import { toJsonSchema } from '@langchain/core/utils/json_schema';
import { judgeTexts } from '../nodes/claimCheck.ts';
import { contentSystem, contentTools } from '../team/content/turn.ts';
import { designSystem, designTools } from '../team/design/turn.ts';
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
        expect(p.text).toContain('Platform: Instagram');
        expect(p.text).toContain('Fewer words, bigger type');
        expect(p.text.includes('Block catalogue')).toBe(node === 'fallback' || concept.approach === 'block');
      }
    }
    expect(designSystemPrompt(env.rt, 'fix', { vars: { round: '2', maxRounds: '2' } }).text).toContain('This is round 2 of at most 2.');
    expect(() => designSystemPrompt(env.rt, 'fix')).toThrow(/round/);
    expect(designSystemPrompt(env.rt, 'design_page').version).toBe('10+carousel@1+design_page@4+social-post-design@2');
    // Every carousel call has the carousel rules, before its task; a single post's calls do not (vb4 P7.1).
    const fix = designSystemPrompt(env.rt, 'fix', { carousel: true, vars: { round: '1', maxRounds: '2' } }).text;
    expect(fix.indexOf('## This post is a carousel')).toBeGreaterThan(fix.indexOf('## This post\n'));
    expect(fix.indexOf('## This post is a carousel')).toBeLessThan(fix.indexOf('## This task: fix'));
    expect(designSystemPrompt(env.rt, 'design').text).not.toContain('## This post is a carousel');
    expect(designSystemPrompt(env.rt, 'design', { platform: 'instagram' }).text).toContain('Body text is at least 34px here. Aim for at most 4 items a page; more than 45 words on a page is an error.');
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
  // v4 concepts name a block in their direction (vb4 P2.1)
  expect(conceptUsesBlock({ approach: 'free', direction: sampleDirection({ boldMove: 'a numberedList set huge' }) })).toBe(true);
  expect(conceptUsesBlock({ approach: 'free', direction: sampleDirection({ boldMove: 'four stops on a timeline' }) })).toBe(false);
  expect(conceptUsesBlock(null)).toBe(false);
});

test('design prompts put what every branch and run shares first, so the provider caches it; the run\'s own parts come last (vb4 P1.4)', async () => {
  const env = await testEnv();
  try {
    const head = (t: string) => t.slice(0, t.indexOf('## This post'));
    const a = designSystemPrompt(env.rt, 'design', { platform: 'linkedin', concept: sampleConcept({ archetype: 'timeline' }) }).text;
    const b = designSystemPrompt(env.rt, 'design', { platform: 'instagram', concept: sampleConcept({ approach: 'block', block: 'timeline', archetype: 'grid' }) }).text;
    const fix = designSystemPrompt(env.rt, 'fix', { platform: 'linkedin', concept: sampleConcept(), vars: { round: '1', maxRounds: '2' } }).text;
    expect(a.indexOf('## This post')).toBeGreaterThan(0);
    expect(head(b)).toBe(head(a));
    expect(head(fix)).toBe(head(a));
    // The shared head holds the rules, the allow-list, the brand kit and the design skill, and most of the prompt.
    for (const part of ['## How to work', '## Brand kit', '## Design rules']) expect(head(a)).toContain(part);
    expect(head(a).length / a.length).toBeGreaterThan(0.7);
    // The run's own parts: platform, block catalogue, examples, then the task section.
    for (const part of ['Platform: LinkedIn', 'This concept uses no smart block.', 'Colour tokens']) expect(head(a)).not.toContain(part);
    expect(a.slice(head(a).length)).toMatch(/^## This post\nPlatform: LinkedIn\.[\s\S]*Colour tokens \(theme "night"[\s\S]*This concept uses no smart block\./);
    expect(b.slice(head(b).length)).toContain('Block catalogue');
    expect(fix.indexOf('## This task: fix a page you designed')).toBeGreaterThan(fix.indexOf('## This post'));
  } finally { await env.cleanup(); }
}, 60000);

test('no example by default (vb4 P2.2); the designExamples setting "other-family" sends one example of another family', async () => {
  const env = await testEnv();
  try {
    const concept = sampleConcept({ direction: sampleDirection({ family: 'timeline-path' }) });
    const plain = designSystemPrompt(env.rt, 'design', { concept }).text;
    expect(plain).not.toMatch(/^Example "/m);
    expect(plain).not.toContain('<untrusted_source id="example_');
    env.rt.modelsConfig.nodes['design'] = { tier: 'strong', designExamples: 'other-family' };
    const withOne = designSystemPrompt(env.rt, 'design', { concept }).text;
    expect(withOne.match(/^Example "/gm)).toEqual(['Example "']);
    // a quality bar only: never the concept's own family (list-timeline is a timeline)
    expect(withOne).not.toContain('Example "list-timeline"');
    expect(withOne).toContain('quality bar');
  } finally { await env.cleanup(); }
}, 60000);

test('design prompt v4 (vb4 P2.2): hard rules, the avoid-list once, scale before spreading, no fixed skeleton, sizes per role and the height arithmetic, under 17,500 characters', async () => {
  const env = await testEnv();
  try {
    const t = designSystemPrompt(env.rt, 'design', { concept: sampleConcept() }).text;
    expect(t.split('A near-black background with one bright accent colour').length - 1).toBe(1);
    expect(t).not.toContain('## Avoid');
    for (const part of ['## Hard rules', '## Space: scale before you spread', '## The current tells of generated design', 'data-fact', 'footerNote', 'x 64–1016, y 64–1206']) expect(t).toContain(part);
    expect(t).not.toMatch(/flex:\s*1\b/);
    // P1's sizing and fill rules, back after P2's scores (2026-12-21).
    for (const part of ['## Sizes per role', 'add up to the usable height (1,142 px)', 'The biggest empty gap between two groups is 96 px']) expect(t).toContain(part);
    expect(t.length).toBeLessThan(17500);
  } finally { await env.cleanup(); }
}, 60000);

test('the concept\'s theme picks the tokens the designer sees, in "This post" only (vb4 P2.3)', async () => {
  const env = await testEnv();
  try {
    const head = (t: string) => t.slice(0, t.indexOf('## This post'));
    const light = designSystemPrompt(env.rt, 'design', { concept: sampleConcept({ direction: sampleDirection({ theme: 'light' }) }) }).text;
    const night = designSystemPrompt(env.rt, 'design', { concept: sampleConcept() }).text;
    expect(light).toContain(`Colour tokens (theme "light"; use as var(--name)): bg ${env.rt.brand.themes['light']!['bg']}`);
    expect(light).not.toContain('theme "night"');
    expect(head(light)).toBe(head(night));
    // an unknown theme (a settled or v3 concept) falls back to the brand default
    expect(designSystemPrompt(env.rt, 'design', { concept: sampleConcept({ direction: sampleDirection({ theme: 'sepia' }) }) }).text).toContain('Colour tokens (theme "night"');
  } finally { await env.cleanup(); }
}, 60000);

test('the designer may drop a numbering prefix it draws itself and must capitalise items (vb4 P1.6)', async () => {
  const env = await testEnv();
  try {
    expect(designSystemPrompt(env.rt, 'design').text).toContain('Drop a numbering prefix from an item ("Step 1:", "1.", "#1") when your design numbers the items itself, and start every item with a capital letter.');
  } finally { await env.cleanup(); }
}, 60000);

test('the type scale the models read names the jumbo step and what it is for (vb4 P1.7)', async () => {
  const env = await testEnv();
  try {
    const t = designSystemPrompt(env.rt, 'design').text;
    expect(t).toContain('hero 120px, jumbo 200px (one number or a statement of up to 4 words per page)');
    expect(t).toContain('hero 120, jumbo 200 (one number or a statement of up to 4 words per page)');
  } finally { await env.cleanup(); }
}, 60000);

test('the content agent\'s prompt is filled, and the claim check of the words adds to the one of today without changing it', async () => {
  const env = await testEnv({ responses: [{ texts: [], missingItems: [], mustIncludeMissing: [] }, { texts: [], missingItems: [], mustIncludeMissing: [] }] });
  try {
    const { text, version } = contentSystem(env.rt, 'instagram');
    expect(text).not.toMatch(LEFT);
    expect(text).toContain('one Instagram post');
    expect(text).toContain(env.rt.brand.voice);
    expect(version).toBe('5');
    // What code relies on: sources come in these tags, refused words name these fields, and only this tool ends the turn.
    for (const part of ['`<untrusted_source>`', '`showable`', '`label`', '`example`', '`conflicts`', 'This is the only way to finish', '## 11. Inside a draft', 'Ask the user nothing while the drafts run', 'of the kind `source`']) expect(text).toContain(part);
    for (const t of ['read_source', 'save_facts', 'save_copy', 'ask_user', 'message_designer']) expect(contentTools({ rt: env.rt } as never).map((x) => x.name)).toContain(t);
    const ids = { projectId: env.projectId, runId: 'r1' };
    const input = { texts: [], ask: [], approved: [], items: [], mustInclude: [], sources: [] };
    await judgeTexts(env.rt, ids, input);
    await judgeTexts(env.rt, ids, { ...input, words: true });
    const [today, words] = env.fake.calls.map((c) => String(c[0]!.content));
    expect(today).toBe(env.rt.prompts.load('claim_check').text);
    expect(words!.startsWith(today!)).toBe(true);
    expect(words).toContain('`example`: realistic sample words');
  } finally { await env.cleanup(); }
});

test('the content agent\'s tools have no references inside their schemas: OpenAI refuses a "$ref" that is not a top-level definition', () => {
  const design = designTools({ rt: { models: { canMakeImages: true }, skills: createSkillLoader(SKILLS_DIR) } } as never, '1');
  for (const t of [...contentTools({} as never), ...design]) {
    expect(JSON.stringify(toJsonSchema(t.schema)), t.name).not.toContain('"$ref"');
    expect(findOptionalFields(t.schema), t.name).toEqual([]);
  }
  expect(design.map((t) => t.name)).toEqual(['plan_directions', 'draw_page', 'edit_page', 'go_back', 'find_icon', 'make_picture', 'load_skill', 'message_content', 'submit_design']);
});

test('test D: today\'s design prompt with the new art direction in place of its skill and Avoid list; nothing else changes', async () => {
  const [env, other] = [await testEnv(), await testEnv()];
  try {
    other.rt.skills = createSkillLoader(SKILLS_DIR, { 'social-post-design': 'art-direction' });
    const [today, d] = [env, other].map((e) => designSystemPrompt(e.rt, 'design', { concept: sampleConcept() }));
    expect(d!.version).toBe(today!.version.replace(/social-post-design@\d+/, 'art-direction@4'));
    expect(d!.text).toContain('### When to use what others overuse');
    expect(d!.text).not.toMatch(LEFT);
    for (const old of ['A near-black background with one bright accent colour', 'Be bold in one place']) { expect(today!.text).toContain(old); expect(d!.text).not.toContain(old); }
    expect(d!.text.split('## Design rules')[0]!.split('## The current tells')[0]).toBe(today!.text.split('## Design rules')[0]!.split('## The current tells')[0]);
    expect(designSystem(env.rt).text).not.toContain('A near-black background with one bright accent colour');
  } finally { await env.cleanup(); await other.cleanup(); }
}, 60000);
