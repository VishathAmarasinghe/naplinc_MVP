import { beforeEach, expect, test, vi } from 'vitest';
import type { WordsData } from './api';

const save = vi.fn(async (..._: unknown[]) => ({}));
vi.mock('./api', () => ({ api: { saveWords: (...a: unknown[]) => save(...a) } }));
const { editsNow, fieldsOf, flushWords, openWords, useWords, writeWord } = await import('./words');

const text = (id: string, t: string, factIds: string[] = []) => ({ id, text: t, factIds, kind: 'item', required: true, note: '' });
const data = { storyline: { version: 2, coverOptions: [], callToAction: null, slides: [
  { id: 'p1', title: text('c1', 'Your main tap'), texts: [] }, { id: 'p2', title: text('h1', 'One tap', ['f1']), texts: [text('t1', 'It saved 40 litres')] },
] }, facts: [], sources: [], open: [] } as unknown as WordsData;
beforeEach(() => { save.mockClear(); useWords.setState({ runId: null } as never); });

test('every text of every slide is a field; only what differs from the storyline is an edit', () => {
  expect(fieldsOf(data).map((s) => s.fields.map((f) => f.id))).toEqual([['c1'], ['h1', 't1']]);
  openWords('one', 'r1', data, undefined);
  writeWord('h1', 'One tap, three places');
  writeWord('t1', 'It saved 40 litres');
  expect(editsNow(useWords.getState().values)).toEqual([{ id: 'h1', text: 'One tap, three places' }]);
});

test('typing is saved, and sent at once before a message goes out', async () => {
  openWords('one', 'r1', data, undefined);
  writeWord('h1', 'Mine');
  await flushWords();
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]!.at(-1)).toEqual({ version: 2, edits: [{ id: 'h1', text: 'Mine' }] });
  await flushWords();
  expect(save).toHaveBeenCalledTimes(1);
});

test('a draft of these words is taken up again; one of older words is not', () => {
  openWords('one', 'r1', data, { version: 2, edits: [{ id: 'h1', text: 'Kept' }] });
  expect(useWords.getState().values.h1).toBe('Kept');
  useWords.setState({ runId: null } as never);
  openWords('one', 'r1', data, { version: 1, edits: [{ id: 'h1', text: 'Old' }] });
  expect(useWords.getState().values.h1 ?? 'One tap').toBe('One tap');
});
