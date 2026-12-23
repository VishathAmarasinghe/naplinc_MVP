import { expect, test } from 'vitest';
import { FakeToolTurn } from './fake.ts';
import { fakeResponsesFromJson } from './fakeFile.ts';

test('fake model file: { toolCalls, text } entries become FakeToolTurns and strings stay final replies', () => {
  const r = fakeResponsesFromJson([{ toolCalls: [{ name: 'read_design', args: {} }], text: 'Looking' }, 'Done.']);
  expect(r[0]).toBeInstanceOf(FakeToolTurn);
  expect((r[0] as FakeToolTurn).calls).toEqual([{ name: 'read_design', args: {} }]);
  expect((r[0] as FakeToolTurn).text).toBe('Looking');
  expect(r[1]).toBe('Done.');
  expect(() => fakeResponsesFromJson({})).toThrow(/a JSON list/);
  expect(() => fakeResponsesFromJson([{ text: 'x' }])).toThrow(/entry 0/);
});

test('fake model file: { json } entries become JSON replies (structured outputs such as the design review)', () => {
  const r = fakeResponsesFromJson([{ json: { summary: 'ok' } }]);
  expect(r[0]).toEqual({ summary: 'ok' });
});

test('fake model file: { queue, routes } answers matching requests by content and the rest from the queue', async () => {
  const { HumanMessage, SystemMessage } = await import('@langchain/core/messages');
  const { fakeScriptFromJson } = await import('./fakeFile.ts');
  const script = fakeScriptFromJson({ queue: ['From the queue.'], routes: [{ when: 'You are the strategist', json: { audience: 'x' } }] });
  expect(script.queue).toEqual(['From the queue.']);
  expect(script.route([new SystemMessage('You are the strategist for a post'), new HumanMessage('notes')])).toEqual({ audience: 'x' });
  expect(script.route([new SystemMessage('You edit one design'), new HumanMessage('hi')])).toBeUndefined();
  // a plain list still works
  expect(fakeScriptFromJson(['a']).queue).toEqual(['a']);
  expect(() => fakeScriptFromJson({ queue: [], routes: [{ when: '', json: {} }] })).toThrow(/route 0/);
});

test('fake model file: a route gives tool calls every time, or its replies one by one and then nothing', async () => {
  const { HumanMessage } = await import('@langchain/core/messages');
  const { fakeScriptFromJson } = await import('./fakeFile.ts');
  const script = fakeScriptFromJson({ routes: [
    { when: 'Polish', toolCalls: [{ name: 'submit_design', args: { review: 'ok' } }] },
    { when: 'Direction c2:', replies: [{ toolCalls: [{ name: 'draw_page', args: {} }] }, 'done'] },
  ] });
  const ask = (t: string) => script.route([new HumanMessage(t)]);
  expect(ask('Polish direction c1')).toEqual(new FakeToolTurn([{ name: 'submit_design', args: { review: 'ok' } }]));
  expect(ask('Polish direction c2')).toEqual(new FakeToolTurn([{ name: 'submit_design', args: { review: 'ok' } }]));
  // Earlier routes win: the polish of c2 never takes a draft reply.
  expect(ask('Direction c2: one tap')).toEqual(new FakeToolTurn([{ name: 'draw_page', args: {} }]));
  expect(ask('Direction c2: one tap')).toBe('done');
  expect(ask('Direction c2: one tap')).toBeUndefined();
  expect(() => fakeScriptFromJson({ routes: [{ when: 'x', replies: 'no' }] })).toThrow(/route 0: "replies" must be a list/);
});
