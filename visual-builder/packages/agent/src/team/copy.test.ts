import { describe, expect, test } from 'vitest';
import { DEFAULT_PLATFORMS, findOptionalFields, AskUserArgsSchema, BriefSchema, FactsLlmSchema, MessageArgsSchema, ReadSourceArgsSchema, SaveCopyArgsSchema, type CopySheet, type Fact } from '@vb/schema';
import { TAP_INPUT, text, words } from '../../test/team.ts';
import { keyNumbers, applyEdits, briefOf, cleanCopy, codeVerdicts, compareWithPage, copyClaimTexts, CTA_ID, diffCopy, editProblem, nextCopy, requiredWords, structureProblems, wordProblems } from './copy.ts';

const fact = (id: string, quote: string, over: Partial<Fact> = {}): Fact => ({ id, claim: quote, quote, sourceId: 's1', paragraphId: 'p1', numbers: [], approved: true, ...over });
const FACTS = [fact('f1', 'One tap feeds the kitchen, the bath and the garden.'), fact('f2', 'We closed it for a day and saved 40 litres.'), fact('f3', 'It saved 90 litres.', { approved: false, conflictsWith: ['f2'] })];
const ctx = { facts: FACTS, platform: DEFAULT_PLATFORMS.linkedin! };
const sheet = (over: Parameters<typeof words>[0] = {}): CopySheet => nextCopy(cleanCopy(words(over)), null);

test('the tool arguments have no optional fields (strict outputs)', () => {
  for (const s of [SaveCopyArgsSchema, FactsLlmSchema, ReadSourceArgsSchema, AskUserArgsSchema, MessageArgsSchema]) expect(findOptionalFields(s)).toEqual([]);
});

describe('problems in the words', () => {
  test('good words have none', () => {
    expect(structureProblems(cleanCopy(words()))).toEqual([]);
    expect(wordProblems(cleanCopy(words()), ctx)).toEqual([]);
  });

  test('ids that clash or point nowhere, and texts of the wrong kind', () => {
    const p = structureProblems(cleanCopy(words({
      headlineOptions: [text('h1', 'Again', { kind: 'headline' }), text('h2', 'Not one', { kind: 'item' })], texts: [text('t1', ' '), text('t2', 'x', { kind: 'headline' })],
      groups: [{ name: 'g', textIds: ['t9'], note: '' }], showable: [{ what: 'a tap', labelIds: ['l9'], factIds: ['f1'], note: '' }],
    }))).join('\n');
    for (const part of ['"h1" is used twice', 'h2 is given as a headline but has the kind "item"', 't1 has no words', 't2 has the kind "headline"', 'names the text "t9"', 'names the text "l9"']) expect(p).toContain(part);
  });

  test('limits, unknown and contradicted facts, and a missing term', () => {
    const p = wordProblems(cleanCopy(words({
      headline: text('h1', 'One two three four five six seven eight nine ten eleven', { kind: 'headline' }), mustInclude: ['40 litres', 'Brunnthal'],
      texts: [text('t1', 'It saved 40 litres', { factIds: ['f3', 'f7'] }), text('l1', 'Kitchen and bath and garden', { kind: 'label' }), text('l2', 'Garden', { kind: 'label' })],
    })), ctx).join('\n');
    for (const part of ['has 11 words; the limit is 10', 't1 uses f3, which another fact contradicts (f2)', 'the fact "f7", which is not saved', 'Label l1 has 5 words', '"Brunnthal" is in mustInclude']) expect(p).toContain(part);
    expect(p).not.toContain('"40 litres" is in mustInclude');
  });

  test('a term counts in a headline only when every headline has it', () => {
    const h = (id: string, t: string) => text(id, t, { kind: 'headline' });
    const at = (option: string) => wordProblems(cleanCopy(words({ mustInclude: ['one tap'], headlineOptions: [h('h2', option)] })), ctx);
    expect(at('Who closes the water?').join()).toContain('"one tap" is in mustInclude');
    expect(at('Close one tap')).toEqual([]);
  });

  test('a drawn relation needs a fact; a panel of sample words does not', () => {
    const show = (over: object) => wordProblems(cleanCopy(words({ texts: [...words().texts, text('e1', 'Is the garden tap closed?', { kind: 'example' })], showable: [{ what: 'a drawing', labelIds: ['l1'], factIds: [], note: '', ...over }] })), ctx).join();
    expect(show({})).toContain('has no fact behind it');
    expect(show({ labelIds: ['e1'] })).toBe('');
    expect(wordProblems(cleanCopy(words({ showable: [] })), ctx).join()).toContain('showable is empty');
  });

  test('a strict platform refuses more required words than its page holds', () => {
    const long = words({ texts: [...words().texts, ...[1, 2, 3].map((n) => text(`x${n}`, `Text number ${'word '.repeat(14)}${'abc'[n - 1]}`))] });
    expect(requiredWords(cleanCopy(long))).toBeGreaterThan(45);
    expect(wordProblems(cleanCopy(long), { ...ctx, platform: DEFAULT_PLATFORMS.instagram! }).join()).toContain('a page on Instagram holds 45');
    expect(wordProblems(cleanCopy(long), ctx)).toEqual([]);
  });
});

test('a number the headline says is not said again in a text; small numbers, years and the source line may repeat', () => {
  const ctx = { facts: [] as Fact[], platform: DEFAULT_PLATFORMS.linkedin! };
  const h = text('h1', '61% of engineers lose an hour a day', { kind: 'headline' });
  const p = wordProblems(cleanCopy(words({ headline: h, mustInclude: [], texts: [
    text('t1', 'In our survey of 412 engineers, 61 percent said they lose at least 1 hour a day'), text('s1', 'Survey 2026: 61% of 412 engineers', { kind: 'source' }), text('t2', 'Builds take 10 minutes'),
  ] })), ctx).filter((x) => x.includes('again'));
  expect(p).toEqual(['t1 says 61% again, which the headline already says. Say what the headline leaves out (who, where, how it was found) without the number.']);
  expect([...keyNumbers('In 2026, 3 tips, 12 teams, 4.5% and 9 percent')]).toEqual(['12', '4.5%', '9%']);
});

test('code judges numbers in the words: from the linked fact, and no statistic in example words', () => {
  const c = sheet({ texts: [
    text('t1', 'It saved 40 litres', { factIds: ['f2'] }), text('t2', 'It saved 70 litres', { factIds: ['f2'] }), text('t3', '12 taps in every house'),
    text('e1', 'Your visit is on 14 May at 9:30', { kind: 'example' }), text('e2', 'Saved 30% this week', { kind: 'example' }), text('t4', 'Close it at night'),
  ] });
  const v = codeVerdicts(c, copyClaimTexts(c), FACTS, []);
  expect(['t2', 't3', 'e2'].map((id) => v.get(id)?.verdict)).toEqual(['overstated', 'unsupported', 'unsupported']);
  expect(v.get('e2')!.reason).toContain('example words may not state one');
  // no verdict: the model judges the words themselves
  for (const id of ['t1', 'e1', 't4']) expect(v.has(id), id).toBe(false);
});

test('the user\'s edits: a new version, marked as theirs, and kept when the agent saves the same words again', () => {
  const before = sheet({ callToAction: 'Check your tap' });
  const after = applyEdits(before, [{ id: 'h1', text: ' Close  one tap ' }, { id: 't1', text: before.texts[0]!.text }, { id: CTA_ID, text: 'Look tonight' }]);
  expect(after).toMatchObject({ version: 2, headline: { text: 'Close one tap', byUser: true }, callToAction: 'Look tonight', callToActionByUser: true });
  expect(after.texts[0]!.byUser).toBeUndefined();
  expect(diffCopy(before, after)).toEqual([
    { id: 'h1', before: 'One tap feeds three places', after: 'Close one tap', byUser: true }, { id: CTA_ID, before: 'Check your tap', after: 'Look tonight', byUser: true },
  ]);
  expect(applyEdits(before, [{ id: 't1', text: before.texts[0]!.text }])).toBe(before);

  const again = nextCopy(cleanCopy(words({ headline: text('h1', 'Close one tap', { kind: 'headline' }), callToAction: 'Another line' })), after);
  expect(again).toMatchObject({ version: 3, headline: { byUser: true } });
  expect(again.callToActionByUser).toBeUndefined();
  expect(editProblem(before, [{ id: 'zz', text: 'x' }])).toEqual({ error: 'unknown_text', textId: 'zz' });
  expect(editProblem(before, [{ id: 'h1', text: ' ' }])).toEqual({ error: 'empty_text', textId: 'h1' });
  expect(editProblem(before, [{ id: 'h1', text: 'x'.repeat(71) }])).toEqual({ error: 'text_too_long', textId: 'h1' });
});

test('a page is compared with the words: parts of a text, one of the headlines, small labels, foreign and missing words', () => {
  const c = sheet({ headlineOptions: [text('h2', 'Close one tap tonight', { kind: 'headline' })], texts: [...words().texts, text('t5', 'Only in summer', { required: false })] });
  const good = ['CLOSE ONE TAP', 'tonight', 'Closed for a day, it saved', '40 litres', 'Kitchen', 'Garden.', '→', 'Before'];
  expect(compareWithPage(c, good)).toEqual({ foreign: [], missing: [], added: ['Before'] });
  const bad = compareWithPage(c, ['One tap feeds', 'Closed for a day, it saved 45 litres', 'Kitchen', 'Water is life for all of us', '7 taps']);
  expect(bad.foreign).toEqual(['Closed for a day, it saved 45 litres', 'Water is life for all of us', '7 taps']);
  expect(bad.missing.map((m) => m.id)).toEqual(['h1', 't1', 'l2']);
});

test('the words make a valid brief, with items only for shapes that have them', () => {
  const list = sheet({ contentShape: 'list', texts: [text('t1', 'Close the tap'), text('t2', 'Open the drain'), text('l1', 'Kitchen', { kind: 'label' })], groups: [] });
  expect(BriefSchema.parse(briefOf(list, TAP_INPUT, 'linkedin'))).toMatchObject({ items: ['Close the tap', 'Open the drain'], hookOptions: [{ text: 'One tap feeds three places' }], topicTags: ['water'] });
  expect(briefOf(sheet(), TAP_INPUT, 'linkedin').items).toBeNull();
});
