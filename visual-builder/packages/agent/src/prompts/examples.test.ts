import { expect, test } from 'vitest';
import { createIdGen, sanitise, toDesignPage } from '@vb/converter';
import { TEXT_ROLES, walkNodes, type ElementNode } from '@vb/schema';
import { PROMPTS_DIR } from '../../test/helpers.ts';
import { exampleArchetype, examplesForPrompt, loadExamples, pickExamples, pickOtherFamily, toArchetype } from './examples.ts';

const examples = loadExamples(`${PROMPTS_DIR}/examples`);

test('the four examples load with their archetype read from the header comment', () => {
  expect(examples.map((e) => [e.name, e.archetype])).toEqual([
    ['groups-keep-cut', 'split'],
    ['list-card-grid', 'grid'],
    ['list-timeline', 'timeline'],
    ['statement-contrast', 'big-statement'],
  ]);
  expect(toArchetype('big statement')).toBe('big-statement');
  expect(toArchetype('split (stacked groups)')).toBe('split');
  expect(toArchetype('collage')).toBeNull();
  expect(exampleArchetype('<div></div>')).toBeNull();
});

test('pickExamples gives one example by default: the archetype match, else the first (vb4 P1.4)', () => {
  expect(pickExamples(examples, 'timeline').map((e) => e.name)).toEqual(['list-timeline']);
  expect(pickExamples(examples, 'big-number').map((e) => e.name)).toEqual(['groups-keep-cut']);
});

test('pickExamples: the archetype match first, then one of another archetype; without a match the first two', () => {
  expect(pickExamples(examples, 'timeline', 2).map((e) => e.name)).toEqual(['list-timeline', 'groups-keep-cut']);
  expect(pickExamples(examples, 'grid', 2).map((e) => e.name)).toEqual(['list-card-grid', 'groups-keep-cut']);
  expect(pickExamples(examples, 'big-number', 2).map((e) => e.name)).toEqual(['groups-keep-cut', 'list-card-grid']);
  expect(examplesForPrompt(pickExamples(examples, 'grid'))).toMatch(/^Example "list-card-grid" \(archetype grid\):\n<untrusted_source id="example_list-card-grid">/);
});

/**
 * SYSTEM-CHANGES §2 and §13: the examples use only allowed markup, so they survive the sanitiser untouched and convert
 * with a role on every text. If an allow-list or converter change breaks one, this fails.
 */
test.each(examples.map((e) => [e.name, e.html] as const))('example %s passes the sanitiser and converter with nothing lost', (_name, html) => {
  const clean = sanitise(html);
  expect(clean.lost).toEqual([]);
  expect(clean.overLimit).toBe(false);
  const conv = toDesignPage(clean.html, { ids: createIdGen(1), iconSearch: (q) => `tabler:${q.replace(/\s+/g, '-')}`, assetIds: new Set(), pageId: 'p1' });
  expect(conv.lost).toEqual([]);
  const texts = [...walkNodes(conv.root)].filter((n): n is ElementNode => 'runs' in n && Array.isArray(n.runs) && n.runs.length > 0 && n.tag !== 'text');
  expect(texts.length).toBeGreaterThan(3);
  for (const t of texts) expect(TEXT_ROLES as readonly string[], `${t.name} has a text role`).toContain(t.role);
  expect(texts.some((t) => t.role === 'headline')).toBe(true);
});

test('pickOtherFamily (vb4 P2.2): one example whose layout is not the concept\'s family, as a quality bar only', () => {
  expect(pickOtherFamily(examples, 'split').map((e) => e.name)).toEqual(['list-card-grid']);
  expect(pickOtherFamily(examples, 'grid').map((e) => e.name)).toEqual(['groups-keep-cut']);
  expect(pickOtherFamily(examples, 'type-poster').map((e) => e.name)).toEqual(['groups-keep-cut']);
  expect(pickOtherFamily(examples.filter((e) => e.name === 'list-timeline'), 'timeline-path')).toEqual([]);
});
