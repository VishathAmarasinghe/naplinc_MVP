import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { PostTemplateCard } from '@vb/schema';
import { densitiesOf, freeName, NO_FILTER, shown, stylesOf } from './gallery.ts';
import { initialTemplatesState, useTemplates } from './templatesStore.ts';

const card = (slug: string, styleTags: string[], density: PostTemplateCard['density']): PostTemplateCard =>
  ({ slug, name: slug, about: '', useCases: '', styleTags, density, points: { min: 1, max: 1 }, watchOut: [], picture: '' });
const list = [card('a', ['bold'], 'short'), card('b', ['bold', 'retro'], 'detailed'), card('c', ['minimal'], 'normal')];

test('filters and a search work together, in the order of the search', () => {
  expect(shown(list, NO_FILTER, null).map((t) => t.slug)).toEqual(['a', 'b', 'c']);
  expect(shown(list, { style: 'bold', density: null }, ['c', 'b', 'gone', 'a']).map((t) => t.slug)).toEqual(['b', 'a']);
});
test('a filter offers only what still finds something', () => {
  expect(stylesOf(list, { style: 'bold', density: 'detailed' })).toEqual(['bold', 'retro']);
  expect(densitiesOf(list, { style: 'bold', density: null })).toEqual(['short', 'detailed']);
});
test('a taken name gets a number', () => expect(freeName('Iceberg', ['Iceberg', 'Iceberg 2'])).toBe('Iceberg 3'));

let answers: ((r: Response) => void)[];
beforeEach(() => { answers = []; useTemplates.setState(initialTemplatesState()); vi.stubGlobal('fetch', () => new Promise<Response>((r) => { answers.push(r); })); });
afterEach(() => vi.unstubAllGlobals());
const answer = (slugs: string[]) => new Response(JSON.stringify({ ranked: true, slugs }), { status: 200 });

test('typing asks nothing; the same words are asked once', async () => {
  const s = useTemplates.getState();
  s.setQuery('calm');
  expect(answers).toHaveLength(0);
  const first = s.search();
  answers[0]!(answer(['a']));
  await first;
  await s.search();
  expect(answers).toHaveLength(1);
});
test('an answer that comes after the search was cleared or replaced is dropped', async () => {
  const s = useTemplates.getState();
  s.setQuery('calm');
  const old = s.search();
  s.setQuery('loud');
  const next = s.search();
  answers[1]!(answer(['b']));
  await next;
  answers[0]!(answer(['a']));
  await old;
  expect(useTemplates.getState().found).toMatchObject({ text: 'loud', slugs: ['b'] });
  s.setQuery('');
  expect(useTemplates.getState().found).toBeNull();
});
