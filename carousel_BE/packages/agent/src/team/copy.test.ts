import { expect, test } from 'vitest';
import { AskUserArgsSchema, BriefSchema, findOptionalFields, MessageArgsSchema, ReadSourceArgsSchema, ResearchArgsSchema, SaveFactsArgsSchema, SaveStorylineArgsSchema, type CopySheet, type Fact } from '@vb/schema';
import { TAP_INPUT, tapSlide, text, title, words } from '../../test/team.ts';
import { applyEdits, briefOf, codeVerdicts, compareWithPage, CTA_ID, diffCopy, editProblem, keyNumbers } from './copy.ts';
import { nextStoryline, pageWords, storyClaimTexts, wholeWords } from './storyline.ts';

const fact = (id: string, quote: string, over: Partial<Fact> = {}): Fact => ({ id, claim: quote, quote, sourceId: 's1', paragraphId: 'p1', numbers: [], approved: true, ...over });
const FACTS = [fact('f1', 'One tap feeds the kitchen, the bath and the garden.'), fact('f2', 'We closed it for a day and saved 40 litres.')];
const story = (over: Parameters<typeof words>[0] = {}) => nextStoryline(words(over), null);
/** The words of slide 2, as the designer's page has them. */
const sheet = (over: Parameters<typeof words>[0] = {}): CopySheet => pageWords(story(over), 'p2');

test('the tool arguments have no optional fields (strict outputs)', () => {
  for (const s of [SaveStorylineArgsSchema, SaveFactsArgsSchema, ResearchArgsSchema, ReadSourceArgsSchema, AskUserArgsSchema, MessageArgsSchema]) expect(findOptionalFields(s)).toEqual([]);
});

test('numbers worth comparing: percentages and amounts, not small counts or years', () => {
  expect([...keyNumbers('In 2026, 3 tips, 12 teams, 4.5% and 9 percent')]).toEqual(['12', '4.5%', '9%']);
});

test('code judges numbers in the words: from the linked fact, and no statistic in example words', () => {
  const s = story({ slide: { texts: [
    text('t1', 'It saved 40 litres', { factIds: ['f2'] }), text('t2', 'It saved 70 litres', { factIds: ['f2'] }), text('t3', '12 taps in every house'),
    text('e1', 'Your visit is on 14 May at 9:30', { kind: 'example' }), text('e2', 'Saved 30% this week', { kind: 'example' }), text('t4', 'Close it at night'),
  ] } });
  const v = codeVerdicts(storyClaimTexts(s), { facts: FACTS, sources: [], pages: 4, counts: [] });
  expect(['t2', 't3', 'e2'].map((id) => v.get(id)?.verdict)).toEqual(['overstated', 'unsupported', 'unsupported']);
  expect(v.get('e2')!.reason).toContain('example words may not state one');
  // no verdict: the model judges the words themselves
  for (const id of ['t1', 'e1', 't4']) expect(v.has(id), id).toBe(false);
});

test('the user\'s edits: a new version, marked as theirs; edits that cannot be are named', () => {
  const before = wholeWords(story({ callToAction: 'Check your tap' }));
  const t1 = before.texts.find((t) => t.id === 't1')!.text;
  const after = applyEdits(before, [{ id: 'c1', text: ' Close  one tap ' }, { id: 't1', text: t1 }, { id: CTA_ID, text: 'Look tonight' }]);
  expect(after).toMatchObject({ version: 2, headline: { text: 'Close one tap', byUser: true }, callToAction: 'Look tonight', callToActionByUser: true });
  expect(after.texts.find((t) => t.id === 't1')!.byUser).toBeUndefined();
  expect(diffCopy(before, after)).toEqual([
    { id: 'c1', before: 'Do you know your main tap?', after: 'Close one tap', byUser: true }, { id: CTA_ID, before: 'Check your tap', after: 'Look tonight', byUser: true },
  ]);
  expect(applyEdits(before, [{ id: 't1', text: t1 }])).toBe(before);
  expect(editProblem(before, [{ id: 'zz', text: 'x' }])).toEqual({ error: 'unknown_text', textId: 'zz' });
  expect(editProblem(before, [{ id: 'c1', text: ' ' }])).toEqual({ error: 'empty_text', textId: 'c1' });
  // Titles share the headline's limit, on every slide.
  for (const id of ['c1', 'h1']) expect(editProblem(before, [{ id, text: 'x'.repeat(71) }])).toEqual({ error: 'text_too_long', textId: id });
});

test('a page is compared with the words: parts of a text, small labels, foreign and missing words', () => {
  const c = sheet({ slide: { texts: [...tapSlide().texts, text('t5', 'Only in summer', { required: false })] } });
  const good = ['ONE TAP FEEDS', 'three places', 'Closed for a day, it saved', '40 litres', 'Kitchen', 'Garden.', '→', 'Before'];
  expect(compareWithPage(c, good)).toEqual({ foreign: [], missing: [], added: ['Before'] });
  const bad = compareWithPage(c, ['One tap feeds', 'Closed for a day, it saved 45 litres', 'Kitchen', 'Water is life for all of us', '7 taps']);
  expect(bad.foreign).toEqual(['Closed for a day, it saved 45 litres', 'Water is life for all of us', '7 taps']);
  expect(bad.missing.map((m) => m.id)).toEqual(['h1', 't1', 'l2']);
});

test('the words make a valid brief, with items only for shapes that have them', () => {
  const list = sheet({ contentShape: 'list', slide: { title: title('h1', 'Two things to do'), texts: [text('t1', 'Close the tap'), text('t2', 'Open the drain'), text('l1', 'Kitchen', { kind: 'label' })], groups: [] } });
  expect(BriefSchema.parse(briefOf(list, TAP_INPUT, 'linkedin'))).toMatchObject({ items: ['Close the tap', 'Open the drain'], hookOptions: [{ text: 'Two things to do' }], topicTags: ['water'] });
  expect(briefOf(sheet(), TAP_INPUT, 'linkedin').items).toBeNull();
});
