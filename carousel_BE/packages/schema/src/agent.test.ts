import { describe, expect, test } from 'vitest';
import modelsJson from '../../../workspace/models.json' with { type: 'json' };
import { BriefSchema, ConceptSchema, FactSchema, SourceSchema } from './agent.ts';
import { PageMeasurementSchema } from './measurement.ts';
import { ModelsConfigSchema } from './models.ts';
import { ProjectMetaSchema, RunEventSchema } from './run.ts';
import { ScenarioSchema } from './scenario.ts';

const fact = {
  id: 'f1', claim: 'Support tickets fell by 38%.', quote: 'tickets fell 38% in the first quarter',
  sourceId: 's1', paragraphId: 'p2', numbers: [{ raw: '38%', value: 38, unit: '%' }], approved: true,
};
const brief = {
  platform: 'linkedin', audience: 'Support leads', contentShape: 'single-number', items: null,
  coreMessage: 'One shared inbox cut tickets by a third.', angle: 'before and after', tone: 'plain',
  hookOptions: [{ text: 'A third fewer tickets', basis: 'the 38% drop' }],
  format: 'single', mustInclude: ['38%'], strategyHints: ['data', 'contrast'], topicTags: ['support', 'inbox'],
};
const concept = {
  id: 'c1', strategy: 'data', idea: 'Tickets down 38%', headline: 'One inbox, a third fewer tickets',
  approach: 'block', block: 'bigStat', borrows: [], newIdea: 'Numbers drawn as a staircase',
};

describe('agent data schemas', () => {
  test('valid fact, brief and concept parse', () => {
    expect(FactSchema.parse(fact)).toBeTruthy();
    expect(BriefSchema.parse(brief)).toBeTruthy();
    expect(ConceptSchema.parse(concept)).toBeTruthy();
  });
  test('brief v2: content shape, items and strategy hints from the v3 pools; hook text over 60 chars fails', () => {
    expect(BriefSchema.safeParse({ ...brief, contentShape: 'poem' }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...brief, strategyHints: ['vibes'] }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...brief, hookOptions: [{ text: 'x'.repeat(61), basis: '' }] }).success).toBe(false);
    expect(BriefSchema.parse({ ...brief, contentShape: 'list', items: ['Agenda', 'Timebox'] }).items).toEqual(['Agenda', 'Timebox']);
  });
  test('concept: a headline over 70 chars fails', () => {
    expect(ConceptSchema.safeParse({ ...concept, headline: 'x'.repeat(71) }).success).toBe(false);
  });
  test('concept: an art direction with a family, theme, type, wireframe, bold move and material', () => {
    const direction = {
      family: 'hero-number', theme: 'light', type: 'one jumbo number, everything else at body size', wireframe: '+------+\n| 38%  |\n+------+',
      boldMove: 'the number fills the width', material: 'number', imageBrief: null, avoid: 'no cards, no accent word',
    };
    expect(ConceptSchema.parse({ ...concept, direction }).direction?.family).toBe('hero-number');
    expect(ConceptSchema.safeParse({ ...concept, direction: { ...direction, family: 'collage' } }).success).toBe(false);
    expect(ConceptSchema.safeParse({ ...concept, direction: { ...direction, material: 'video' } }).success).toBe(false);
  });
  test('fact quote over 300 chars fails', () => expect(FactSchema.safeParse({ ...fact, quote: 'x'.repeat(301) }).success).toBe(false));
  test('fact claim over 200 chars fails', () => expect(FactSchema.safeParse({ ...fact, claim: 'x'.repeat(201) }).success).toBe(false));
  test('concept idea over 120 chars fails', () => expect(ConceptSchema.safeParse({ ...concept, idea: 'x'.repeat(121) }).success).toBe(false));
  test('concept strategy outside the pool fails', () => expect(ConceptSchema.safeParse({ ...concept, strategy: 'poem' }).success).toBe(false));
  test('brief coreMessage over 140 chars fails', () => expect(BriefSchema.safeParse({ ...brief, coreMessage: 'x'.repeat(141) }).success).toBe(false));
  test('brief topicTags are 1–6 lowercase tags', () => {
    expect(BriefSchema.safeParse({ ...brief, topicTags: [] }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...brief, topicTags: ['Support'] }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...brief, topicTags: Array.from({ length: 7 }, (_, i) => `t${i}`) }).success).toBe(false);
  });
  test('source carries role', () => {
    const s = { id: 's1', kind: 'link', url: 'https://example.com', role: 'original', paragraphs: [{ id: 'p1', text: 'Hi' }] };
    expect(SourceSchema.parse(s).role).toBe('original');
    expect(SourceSchema.safeParse({ ...s, role: 'blog' }).success).toBe(false);
  });
});

describe('run, scenario, measurement and models schemas', () => {
  test('project meta parses', () => {
    expect(ProjectMetaSchema.parse({ id: 'my-post-abc123', name: 'My post', createdAt: '2026-12-18T00:00:00.000Z', head: 1, latest: 1, undo: [], redo: [] })).toBeTruthy();
  });
  test('run events include run_status', () => {
    expect(RunEventSchema.parse({ type: 'run_status', runId: 'r1', status: 'interrupted' })).toBeTruthy();
    expect(RunEventSchema.safeParse({ type: 'run_status', runId: 'r1', status: 'paused' }).success).toBe(false);
  });
  test('scenario with extra sources', () => {
    expect(ScenarioSchema.parse({
      id: 's1', title: 'Notes to a carousel', input: { kind: 'notes', text: 'Our tickets fell 38%.', slides: 6 },
      passCriteria: ['postable'], extraSources: [{ kind: 'link', url: 'https://example.com' }],
    })).toBeTruthy();
  });
  test('page measurement parses', () => {
    expect(PageMeasurementSchema.parse({
      pageId: 'p1', w: 1080, h: 1350, fontsReady: true,
      nodes: [{ id: 'n2', kind: 'text', box: { x: 64, y: 64, w: 900, h: 80 }, clipped: { x: 0, y: 0 }, fontSizePx: 72, color: '#FFFFFF', bgColor: null, free: false, decoration: false }],
    })).toBeTruthy();
  });
  test('a node may set its own timeoutMs (vb4 P1.3): design steps 150 s, writing and research 120 s, reviews 90 s', () => {
    const m = ModelsConfigSchema.parse(modelsJson);
    const timeout = (node: string) => { const step = m.nodes[node]!; return typeof step === 'string' ? undefined : step.timeoutMs; };
    for (const node of ['design_agent', 'restyle']) expect(timeout(node), node).toBe(150000);
    for (const node of ['content_agent', 'research']) expect(timeout(node), node).toBe(120000);
    expect(timeout('design_review')).toBe(90000);
    // v4-p1: three claim checks hit the 60 s default (a carousel's 34 texts); on the cheap tier, 90 s
    expect(m.nodes['claim_check']).toEqual({ tier: 'cheap', timeoutMs: 90000 });
    const bad = (timeoutMs: number) => ModelsConfigSchema.safeParse({ ...m, nodes: { design: { tier: 'strong', timeoutMs } } }).success;
    expect([bad(999), bad(600001), bad(1.5), bad(150000)]).toEqual([false, false, false, true]);
  });

  test('workspace/models.json parses and routes every node to a tier', () => {
    const m = ModelsConfigSchema.parse(modelsJson);
    for (const node of ['content_agent', 'research', 'design_agent', 'image_brief', 'restyle', 'chat_agent', 'claim_check', 'design_review']) {
      const step = m.nodes[node]!;
      expect(m.tiers[typeof step === 'string' ? step : step.tier], node).toBeTruthy();
    }
    // Nothing left over from steps that are gone, one model for all, and search with its price.
    expect(Object.keys(m.nodes)).toHaveLength(8);
    expect(new Set(Object.values(m.tiers).map((x) => x.model))).toEqual(new Set(['gpt-6-luna']));
    expect(m.search).toMatchObject({ enabled: true, usdPerCall: 0.01 });
  });
});
