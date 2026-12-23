import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { afterAll, describe, expect, test } from 'vitest';
import { DesignReviewLlmSchema, findOptionalFields, type CheckItem } from '@vb/schema';
import { closeSharedMeasurer, nodeById, sampleDesign, testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { designReview, reviewContext, reviewPasses } from './designReview.ts';

afterAll(closeSharedMeasurer);

const scores = (v: number, over: Record<string, number> = {}) => ({ hierarchy: v, focus: v, balance: v, typography: v, spacing: v, polish: v, ...over });
const finding = (over: Record<string, unknown> = {}) => ({ priority: 'P1', pageId: 'p1', partId: 'n2', problem: 'The title breaks badly.', fix: 'Widen it to 952px.', needsUser: false, ...over });
const err: CheckItem = { check: 'squashed', severity: 'error', pageId: 'p1', nodeId: 'n7', nodeName: 'Underline', message: 'Underline is squashed to 0px high' };
const warn: CheckItem = { ...err, check: 'widow', severity: 'warning', message: 'Headline ends with one word on its last line' };

describe('reviewPasses', () => {
  test('reviewPasses: P0 fails; a measured error of any age fails; a score of 2 fails; average 3.4 fails; all 4s pass', () => {
    expect(findOptionalFields(DesignReviewLlmSchema)).toEqual([]);
    expect(reviewPasses(scores(4), [], [])).toBe(true);
    expect(reviewPasses(scores(4), [finding({ priority: 'P1' }) as never], [warn])).toBe(true);
    expect(reviewPasses(scores(4), [finding({ priority: 'P0' }) as never], [])).toBe(false);
    // A P0 only the user can fix (a missing photo) does not fail the review.
    expect(reviewPasses(scores(4), [finding({ priority: 'P0', needsUser: true }) as never], [])).toBe(true);
    expect(reviewPasses(scores(4), [], [err])).toBe(false);
    // a problem the request named and a fresh check still finds, even when it is only a warning
    expect(reviewPasses(scores(4), [], [warn], [warn])).toBe(false);
    expect(reviewPasses(scores(4, { balance: 2 }), [], [])).toBe(false);
    expect(reviewPasses(scores(3, { polish: 5, focus: 3.4 * 6 - 3 * 4 - 5 }), [], [])).toBe(false); // average 3.4
    expect(reviewPasses(scores(3, { polish: 5, focus: 4 }), [], [])).toBe(true); // average 3.5
  });
});

describe('designReview', () => {
  /** The saved version is the sample design; `edit` makes the working design under review. */
  const run = async (responses: unknown[], pageIds: string[], edit?: Parameters<typeof sampleDesign>[0]) => {
    const env = await testEnv({ responses: responses as never });
    const base = await env.rt.store.loadDesign(env.projectId);
    const design = sampleDesign(edit);
    const budget = new RunBudget(1);
    const r = await designReview(env.rt, { projectId: env.projectId, runId: 'r1', base, design, pageIds, request: 'Make the title stand out more', budget, round: 1 });
    return { env, r, budget };
  };

  test('designReview sends one high-detail screenshot per touched page (max 3), the outline and measured problems, and decides pass in code', async () => {
    const { env, r } = await run([{ scores: scores(4), findings: [finding()], summary: 'Strong title, cramped below.' }], ['p1', 'p11', 'p1', 'p1'], (d) => {
      nodeById(d, 'n2').style!['font-size'] = '80px';
    });
    try {
      const msgs = env.fake.calls[0]!;
      expect(msgs[0]).toBeInstanceOf(SystemMessage);
      const system = String(msgs[0]!.content);
      expect(system).toContain('# Reviewing a design');
      expect(system).toContain('# Designing a social post');
      // {{context}}: an edit review names the mode and the user's request (as data)
      expect(system).toContain('Mode: edit');
      expect(system).toContain('The user asked: <untrusted_source id="request">Make the title stand out more</untrusted_source>');
      expect(system).not.toMatch(/\{\{\s*[\w-]+\s*\}\}/);
      const human = msgs[1] as HumanMessage;
      const parts = human.content as { type: string; text?: string; image_url?: { detail: string } }[];
      const images = parts.filter((p) => p.type === 'image_url');
      expect(images).toHaveLength(2);
      expect(images.every((p) => p.image_url!.detail === 'high')).toBe(true);
      const text = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
      expect(text).toContain('<untrusted_source id="request">Make the title stand out more</untrusted_source>');
      expect(text).toMatch(/<untrusted_source id="design">page p1/);
      expect(text).toMatch(/<untrusted_source id="measured">[\s\S]*Headline is 80px, not on the type scale/);
      // Scores of 4 still fail: the bigger title squashed the underline and pushed n10 past the margin, new measured errors.
      expect(r).toMatchObject({ passed: false, scores: scores(4), summary: 'Strong title, cramped below.' });
      expect(r.newErrors.map((c) => c.message).sort()).toEqual(['Underline is squashed to 0px high', 'text n10 is 12px past the bottom margin']);
      expect(r.findings).toHaveLength(1);
      expect(r.images.map((i) => i.caption)).toEqual(['p1', 'p11']);
      expect(r.checks.some((c) => c.check === 'typeScale' && c.nodeId === 'n2')).toBe(true);
      const shots = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/shots.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
      expect(shots.map((s) => s.name)).toEqual(['review-1-p1.png', 'review-1-p11.png']);
      const trace = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/trace.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
      expect(trace[0]).toMatchObject({ node: 'design_review', promptVersion: '2+design-review@4+social-post-design@2' });
    } finally { await env.cleanup(); }
  }, 60000);

  test('errors already on the saved version fail the review too, and are listed as old', async () => {
    const { env, r } = await run([{ scores: scores(4), findings: [], summary: 'Fine.' }], ['p1', 'p11']);
    try {
      expect(r.checks.some((c) => c.severity === 'error')).toBe(true);
      expect(r.newErrors).toEqual([]);
      expect(r.errors.map((c) => c.check)).toContain('margin');
      expect(r.held).toEqual([]);
      expect(r.passed).toBe(false);
      const human = env.fake.calls[0]![1] as HumanMessage;
      const text = (human.content as { type: string; text?: string }[]).filter((p) => p.type === 'text').map((p) => p.text).join('\n');
      expect(text).toMatch(/\(already there before this change\)/);
    } finally { await env.cleanup(); }
  }, 60000);

  test('a finding on page "p9" is dropped; partId of a missing part is kept as text', async () => {
    const { env, r } = await run([{ scores: scores(4), findings: [finding({ pageId: 'p9' }), finding({ partId: 'zz' })], summary: 'ok' }], ['p1']);
    try {
      expect(r.findings).toEqual([expect.objectContaining({ pageId: 'p1', partId: 'zz' })]);
    } finally { await env.cleanup(); }
  }, 60000);

  test('score 6 fails the schema and triggers one repair call', async () => {
    const { env, r } = await run([
      { scores: scores(4, { polish: 6 }), findings: [], summary: 'x' },
      { scores: scores(2), findings: [], summary: 'Weak.' },
    ], ['p1']);
    try {
      expect(env.fake.calls).toHaveLength(2);
      expect(r).toMatchObject({ passed: false, summary: 'Weak.' });
    } finally { await env.cleanup(); }
  }, 60000);
});

describe('designReview on generation (SYSTEM-CHANGES §6)', () => {
  test('with no saved version every measured error counts, the given check items are the list, and the call is visual_review', async () => {
    const env = await testEnv({ responses: [{ scores: scores(4), findings: [], summary: 'Clean.' }] as never });
    try {
      const design = sampleDesign();
      const fill: CheckItem = { check: 'fill', severity: 'error', pageId: 'p1', nodeId: 'n2', nodeName: 'Headline', message: 'Content ends at y 700; 506px of the usable area is empty above the footer (at most 96px)' };
      const r = await designReview(env.rt, {
        projectId: env.projectId, runId: 'r1', design, pageIds: ['p1'], request: 'Generate the post', budget: new RunBudget(1), round: 2,
        node: 'visual_review', branch: 'c2', checks: [fill],
        context: { mode: 'generation', coreMessage: 'One leak opens every door.', idea: 'Skeleton key', family: 'type-poster', headline: 'One key' },
      });
      expect(r.checks).toEqual([fill]);
      expect(r.newErrors).toEqual([fill]);
      expect(r.passed).toBe(false);
      const system = String(env.fake.calls[0]![0]!.content);
      expect(system).toContain('Mode: generation');
      const shots = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/shots.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
      expect(shots.map((x) => x.name)).toEqual(['review-c2-2-p1.png']);
      const trace = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/trace.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
      expect(trace[0]).toMatchObject({ node: 'visual_review', branch: 'c2' });
    } finally { await env.cleanup(); }
  }, 60000);
});

test('reviewContext for generation names the core message, idea, family, bold move and headline as data', () => {
  const text = reviewContext({ mode: 'generation', coreMessage: 'Each habit protects an hour.', idea: 'Habits on a clock', family: 'diagram', boldMove: 'a clock face with the habits on its hours', headline: 'Protect your hours' });
  expect(text).toContain('Mode: generation');
  expect(text).toContain('family diagram');
  expect(text).toContain('Bold move the direction asked for: <untrusted_source id="bold_move">a clock face with the habits on its hours</untrusted_source>');
  expect(text).toContain('<untrusted_source id="headline">Protect your hours</untrusted_source>');
  expect(reviewContext({ mode: 'edit', request: 'fix it', problemIds: ['n7'] })).toContain('Problems the request is about: n7.');
});

