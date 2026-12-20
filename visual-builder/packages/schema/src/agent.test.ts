import { describe, expect, test } from 'vitest';
import modelsJson from '../../../workspace/models.json' with { type: 'json' };
import { BriefSchema, ConceptSchema, FactSchema, SourceSchema } from './agent.ts';
import { LibraryItemSchema } from './library.ts';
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
  id: 'c1', strategy: 'data', archetype: 'big-number', idea: 'Tickets down 38%', headline: 'One inbox, a third fewer tickets',
  structure: [{ zone: 'Number', share: 0.6, holds: '38%' }, { zone: 'Meaning', share: 0.4, holds: 'what it means' }], itemTreatment: null,
  visual: 'A big number over a falling bar chart',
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
  test('concept v3: archetype from the list; headline over 70 chars fails', () => {
    expect(ConceptSchema.safeParse({ ...concept, archetype: 'collage' }).success).toBe(false);
    expect(ConceptSchema.safeParse({ ...concept, headline: 'x'.repeat(71) }).success).toBe(false);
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

describe('run, library, scenario, measurement and models schemas', () => {
  test('project meta parses', () => {
    expect(ProjectMetaSchema.parse({ id: 'my-post-abc123', name: 'My post', createdAt: '2026-12-18T00:00:00.000Z', head: 1, latest: 1, undo: [], redo: [] })).toBeTruthy();
  });
  test('run events include run_status and the split proposal', () => {
    expect(RunEventSchema.parse({ type: 'run_status', runId: 'r1', status: 'interrupted' })).toBeTruthy();
    expect(RunEventSchema.parse({ type: 'proposal', kind: 'split', data: { pageId: 'p1' } })).toBeTruthy();
    expect(RunEventSchema.safeParse({ type: 'run_status', runId: 'r1', status: 'paused' }).success).toBe(false);
  });
  test('library item rights and status', () => {
    const item = {
      id: 'tpl-news-01', kind: 'template', category: 'news-post', version: 1, format: '1080x1350', preview: 'preview.png', html: 'design.html',
      tags: { goodFor: ['news'], style: ['bold'] }, ideas: ['photo fades into solid colour'],
      layout: { zones: [{ role: 'photo', area: [0, 0, 1, 0.66] }], density: 'low', colourRoles: ['dark base'] },
      rights: 'own', origin: 'inhouse', status: 'ready',
    };
    expect(LibraryItemSchema.parse(item)).toBeTruthy();
    expect(LibraryItemSchema.parse({ ...item, rights: null }).rights).toBeNull();
    expect(LibraryItemSchema.safeParse({ ...item, rights: 'stolen' }).success).toBe(false);
  });
  test('scenario with extra sources and references', () => {
    expect(ScenarioSchema.parse({
      id: 's1', title: 'Notes to a single post', input: { kind: 'notes', text: 'Our tickets fell 38%.', format: 'single' },
      passCriteria: ['postable'], automated: true, extraSources: [{ kind: 'link', url: 'https://example.com' }], references: 'off',
    })).toBeTruthy();
  });
  test('page measurement parses', () => {
    expect(PageMeasurementSchema.parse({
      pageId: 'p1', w: 1080, h: 1350, fontsReady: true,
      nodes: [{ id: 'n2', kind: 'text', box: { x: 64, y: 64, w: 900, h: 80 }, clipped: { x: 0, y: 0 }, fontSizePx: 72, color: '#FFFFFF', bgColor: null, free: false, decoration: false }],
    })).toBeTruthy();
  });
  test('workspace/models.json parses and routes every node to a tier', () => {
    const m = ModelsConfigSchema.parse(modelsJson);
    for (const node of ['brief', 'facts', 'concepts', 'design', 'design_page', 'fix', 'fallback', 'restyle', 'split', 'chat_agent', 'claim_check', 'visual_review', 'library_import']) {
      const step = m.nodes[node]!;
      expect(m.tiers[typeof step === 'string' ? step : step.tier], node).toBeTruthy();
    }
  });
});
