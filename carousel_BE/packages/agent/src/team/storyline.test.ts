import { describe, expect, test } from 'vitest';
import { DEFAULT_PLATFORMS, SLIDE_LIMITS, StorylineSchema, type Fact, type SaveStorylineArgs } from '@vb/schema';
import { tapSlide, text, title, words } from '../../test/team.ts';
import { alike, diffStoryline, editStoryline, nextStoryline, pageWords, storyClaimTexts, storyCounts, storyProblems, sameSlidesProblems, stepOf, structureProblems, wholeWords, withoutSamples } from './storyline.ts';

const fact = (id: string, quote: string, over: Partial<Fact> = {}): Fact => ({ id, claim: quote, quote, sourceId: 's1', paragraphId: 'p1', numbers: [], approved: true, ...over });
const FACTS = [fact('f1', 'One tap feeds the kitchen, the bath and the garden.'), fact('f2', 'We closed it for a day and saved 40 litres.'), fact('f3', 'It saved 90 litres.', { approved: false, conflictsWith: ['f2'] })];
const ctx = { facts: FACTS, platform: DEFAULT_PLATFORMS.linkedin! };
const story = (over: Parameters<typeof words>[0] = {}) => nextStoryline(words(over), null);
const problems = (over: Parameters<typeof words>[0] = {}, at = ctx) => storyProblems(story(over), at);
/** The storyline with one slide changed. */
const withSlide = (i: number, over: Partial<SaveStorylineArgs['slides'][number]>) => { const a = words(); a.slides[i] = { ...a.slides[i]!, ...over }; return a; };

describe('what makes a storyline', () => {
  test('a good one has no problems and is valid data', () => {
    expect(StorylineSchema.parse(story())).toBeTruthy();
    expect(structureProblems(story())).toEqual([]);
    expect(problems()).toEqual([]);
  });

  test('the number of slides: 4 to 10, or exactly what the user asked for', () => {
    const s = story();
    expect(structureProblems({ ...s, slides: s.slides.slice(0, 3) }).join()).toContain('3 slides; a carousel has 4 to 10');
    expect(structureProblems(s, 6)).toEqual(['The user asked for 6 slides; there are 4.']);
    expect(structureProblems(s, 4)).toEqual([]);
  });

  test('the cover is first and the closing last, and nowhere else', () => {
    const a = words();
    a.slides[0]!.job = 'point'; a.slides[2]!.job = 'closing';
    const p = structureProblems(nextStoryline(a, null)).join('\n');
    expect(p).toContain('Slide 1 has the job "point": the first slide is the cover.');
    expect(p).toContain('Slide 3 has the job "closing": only the last slide has it.');
  });

  test('ids are unique in the whole carousel, and groups and drawings use the texts of their own slide', () => {
    const p = structureProblems(nextStoryline(withSlide(2, {
      title: title('h1', 'We shut the valve for a day'), texts: [text('x1', ' ')], groups: [{ name: 'g', textIds: ['l1'], note: '' }], showable: [{ what: 'a bucket', labelIds: ['l2'], factIds: ['f2'], note: '' }],
    }), null)).join('\n');
    for (const part of ['The id "h1" is used twice', 'x1 has no words', 'names the text "l1", which is not on this slide', 'names the text "l2", which is not on this slide']) expect(p).toContain(part);
  });
});

describe('the checks of the story', () => {
  test('limits of titles, labels and the words of a slide, by its job', () => {
    const p = problems({ slide: { title: title('h1', 'One two three four five six seven eight nine ten eleven'), texts: [text('t1', `40 litres ${'word '.repeat(SLIDE_LIMITS.point.words)}`.trim()), text('l1', 'Kitchen and bath and garden', { kind: 'label' }), text('l2', 'Garden', { kind: 'label' })] } }).join('\n');
    for (const part of ['Title h1 has 11 words; the limit is 10', `a point slide holds ${SLIDE_LIMITS.point.words}`, 'Label l1 has 5 words']) expect(p).toContain(part);
    // Optional texts may stay out, so they do not count.
    expect(problems({ slide: { texts: [...tapSlide().texts, ...[1, 2, 3].map((n) => text(`o${n}`, `${'word '.repeat(20)}${n}`, { required: false }))] } })).toEqual([]);
  });

  test('a source line says who and when, not how the survey was made', () => {
    const at = (line: string) => problems({ slide: { texts: [...tapSlide().texts, text('q1', line, { kind: 'source', factIds: ['f2'] })] } }).join();
    expect(at('Source: Water Board survey of 1,000 homes, May 2026')).toBe('');
    expect(at('Source: Water Board, May 2026; 1,000 homes; voluntary sample, no error estimate')).toContain('Source q1 has 12 words; the limit is 10');
  });

  test('a platform with a hard, smaller limit wins', () => {
    const long = { slide: { texts: [...tapSlide().texts, text('t9', 'word '.repeat(27).trim())] } };
    const small = { ...ctx, platform: { ...DEFAULT_PLATFORMS.instagram!, maxWords: 30, strictWords: true } };
    expect(problems(long)).toEqual([]);
    expect(problems(long, small).join()).toContain('a point slide holds 30');
  });

  test('facts that are not saved or that another one contradicts', () => {
    const p = problems({ slide: { texts: [text('t1', 'It saved 40 litres', { factIds: ['f3', 'f7'] }), ...tapSlide().texts.slice(1)] } }).join('\n');
    expect(p).toContain('t1 uses f3, which another fact contradicts (f2)');
    expect(p).toContain('t1 names the fact "f7", which is not saved');
  });

  test('two slides never say the same', () => {
    const same = storyProblems(nextStoryline(withSlide(2, { title: title('st', 'Three places, one tap') }), null), ctx);
    expect(same.join()).toContain('Slides 2 and 3 have nearly the same title');
    const message = storyProblems(nextStoryline(withSlide(2, { message: 'One closed tap saves water in three places!' }), null), ctx);
    expect(message.join()).toContain('Slides 2 and 3 have the same message');
  });

  test('the cover does not give the answers away', () => {
    expect(storyProblems(nextStoryline(withSlide(0, { texts: [text('c2', 'One tap feeds three places', { kind: 'subtitle' })] }), null), ctx).join()).toContain('The cover gives slide 2 away: c2');
  });

  test('every slide between cover and closing offers something to draw, with a fact behind it', () => {
    expect(problems({ slide: { showable: [] } }).join()).toContain('Slide 2: showable is empty');
    const show = (over: object) => problems({ slide: { texts: [...tapSlide().texts, text('e1', 'Is the garden tap closed?', { kind: 'example' })], showable: [{ what: 'a drawing', labelIds: ['l1'], factIds: [], note: '', ...over }] } }).join();
    expect(show({})).toContain('has no fact behind it');
    expect(show({ labelIds: ['e1'] })).toBe('');
  });

  test('a number in the title is not said again under it', () => {
    const p = problems({ mustInclude: [], slide: { title: title('h1', '61% lose an hour a day'), texts: [text('t1', 'In our survey, 61 percent said so'), text('s9', 'Survey 2026: 61% of 412 engineers', { kind: 'source' })] } });
    expect(p.filter((x) => x.includes('again'))).toEqual([expect.stringContaining('t1 says 61% again')]);
  });

  test('a term that must be there counts in a cover title only when every cover title has it', () => {
    const at = (option: string) => problems({ mustInclude: ['main tap'], coverOptions: [title('c9', option)] }).join();
    expect(at('Who closes the water?')).toContain('"main tap" is in mustInclude');
    expect(at('The main tap at your wall')).toBe('');
  });
});

test('the call to action does not say again what another text of the closing says (paid run C2)', () => {
  const closing = (over: object) => storyProblems(nextStoryline({ ...withSlide(3, over), callToAction: 'Use the five steps at your next incident review.' }, null), ctx);
  expect(closing({ texts: [text('cx', 'Use these five steps at your next incident review.')] })).toEqual([expect.stringContaining('callToAction says the same as cx on the closing')]);
  expect(closing({ texts: [text('cx', 'It takes ten minutes.')] })).toEqual([]);
});

test('steps are counted by code: a carousel of steps marks them, a single one has no number', () => {
  const jobs = (...at: ('step' | 'point')[]) => { const a = words(); at.forEach((job, i) => { a.slides[i + 1]!.job = job; }); return a; };
  const two = nextStoryline(jobs('step', 'step'), null);
  expect(['p1', 'p2', 'p3', 'p4'].map((id) => stepOf(two, id))).toEqual([null, { n: 1, of: 2 }, { n: 2, of: 2 }, null]);
  expect(stepOf(nextStoryline(jobs('point', 'step'), null), 'p3')).toBeNull();
  expect(storyProblems(nextStoryline({ ...jobs('point', 'point'), contentShape: 'steps' }, null), ctx)).toEqual([expect.stringContaining('no slide has the job "step"')]);
  expect(storyCounts(two)).toContain(2);
});

test('alike: the same content words in another order, not one shared word', () => {
  expect(alike('Sleep better with a dark room', 'A dark room, better sleep')).toBe(true);
  expect(alike('Close the tap at night', 'Paint the tap blue')).toBe(false);
  expect(alike('Tap', 'Taps')).toBe(false);
});

test('views: all words as one list, and the words of one slide with only its own must-haves', () => {
  const s = story({ callToAction: 'Look tonight', mustInclude: ['40 litres', 'main tap'] });
  expect(wholeWords(s)).toMatchObject({ headline: { id: 'c1', kind: 'headline' }, texts: [{ id: 'h1', kind: 'title' }, { id: 't1' }, { id: 'l1' }, { id: 'l2' }, { id: 'st' }, { id: 'cl' }] });
  expect(pageWords(s, 'p2')).toMatchObject({ headline: { id: 'h1', kind: 'headline' }, callToAction: null, mustInclude: ['40 litres'], coreMessage: s.slides[1]!.message });
  expect(pageWords(s, 'p4').callToAction).toBe('Look tonight');
  expect(() => pageWords(s, 'p9')).toThrow('There is no slide "p9"');
});

test('while slides are drawn only words may change: not the number, the order or the jobs of the slides', () => {
  const before = story();
  expect(sameSlidesProblems(before, nextStoryline(words({ slide: { title: title('h1', 'Close one tap') } }), before))).toEqual([]);
  const [a, b, c, d] = words().slides;
  for (const slides of [[a!, b!, d!], [a!, c!, b!, d!], [a!, { ...b!, job: 'story' as const }, c!, d!]]) {
    expect(sameSlidesProblems(before, nextStoryline(words({ slides }), before))).toEqual([expect.stringContaining('keep their number, order, ids and jobs as they are (p1 (cover), p2 (point), p3 (story), p4 (closing))')]);
  }
});

test('the user\'s edits reach their slide, and stay theirs when the agent saves the same words again', () => {
  const before = story();
  const after = editStoryline(before, [{ id: 'h1', text: 'Close one tap' }]);
  expect(after).toMatchObject({ version: 2, slides: [{}, { title: { text: 'Close one tap', byUser: true } }, {}, {}] });
  expect(diffStoryline(before, after)).toEqual([{ id: 'h1', before: 'One tap feeds three places', after: 'Close one tap', byUser: true }]);
  expect(editStoryline(before, [])).toBe(before);
  expect(nextStoryline(words({ slide: { title: title('h1', 'Close one tap') } }), after)).toMatchObject({ version: 3, slides: [{}, { title: { byUser: true } }, {}, {}] });
  expect(nextStoryline(words(), after).slides[1]!.title.byUser).toBeUndefined();
});

test('the claim check knows the slide of each text, and what a count such as "2 steps" may count', () => {
  const s = story({ callToAction: 'Look tonight' });
  expect(storyClaimTexts(s).map((t) => [t.partId, t.name])).toContainEqual(['t1', 'slide 2, point: item']);
  expect(storyClaimTexts(s).slice(-2)).toMatchObject([{ partId: 'callToAction', pageId: 'p4' }, { partId: 'post', name: 'the text of the post' }]);
  expect(storyCounts(s)).toEqual([2]);
});

test('pictures without sample words are named: not on a data slide, and not when somebody wrote what stands in them', () => {
  expect(withoutSamples(story()).map((x) => x.id)).toEqual(['p2', 'p3']);
  const a = withSlide(2, { texts: [text('e1', '08:10 Bucket under the tap', { kind: 'example' })] });
  a.slides[1]!.job = 'data';
  expect(withoutSamples(nextStoryline(a, null))).toEqual([]);
  // A sample may say the number of the title again: it is what stands on the thing.
  const twice = withSlide(2, { title: title('st', 'We saved 40 litres', { factIds: ['f2'] }), texts: [text('e1', '40 litres in the bucket', { kind: 'example' })] });
  expect(storyProblems(nextStoryline(twice, null), ctx).join()).not.toContain('again');
});
