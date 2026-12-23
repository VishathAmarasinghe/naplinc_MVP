import { expect, test } from 'vitest';
import { jsonIn, openAiSearch, type SearchRequest } from './search.ts';

const req: SearchRequest = { model: 'gpt-6-luna', effort: 'low', system: 's', user: 'Question: x', schemaName: 'research', schema: { type: 'object' }, contextSize: 'medium', maxCalls: 2, timeoutMs: 1000 };
const body = {
  output: [
    { type: 'web_search_call', action: { type: 'search', sources: [{ url: 'https://a.example/1' }] } },
    { type: 'web_search_call', action: { type: 'open_page', url: 'https://a.example/2' } },
    { type: 'message', content: [{ type: 'output_text', text: '{"ok":true}', annotations: [{ type: 'url_citation', url: 'https://a.example/1', title: 'One' }] }] },
  ],
  usage: { input_tokens: 10, output_tokens: 5, input_tokens_details: { cached_tokens: 4 } },
};
const server = (answers: { status: number; body: unknown }[], sent: Record<string, any>[] = []) => (async (_url: string, init: RequestInit) => {
  sent.push(JSON.parse(String(init.body)));
  const a = answers.shift()!;
  return new Response(JSON.stringify(a.body), { status: a.status });
}) as unknown as typeof fetch;

test('an answer: its text, every page the search returned, the paid searches and the tokens', async () => {
  const sent: Record<string, any>[] = [];
  expect(await openAiSearch('k', server([{ status: 200, body }], sent))(req)).toEqual({
    text: '{"ok":true}', pages: [{ url: 'https://a.example/1', title: 'One' }, { url: 'https://a.example/2' }], calls: 1, usage: { input: 10, cachedInput: 4, output: 5 },
  });
  expect(sent[0]).toMatchObject({ model: 'gpt-6-luna', store: false, max_tool_calls: 2, tools: [{ type: 'web_search', search_context_size: 'medium' }], text: { format: { type: 'json_schema', strict: true } } });
});

test('when the API refuses a strict shape together with search, the shape is asked for in words, from then on at once', async () => {
  const sent: Record<string, any>[] = [];
  const search = openAiSearch('k', server([{ status: 400, body: { error: { message: 'text.format json_schema is not supported with web_search' } } }, { status: 200, body }, { status: 200, body }], sent));
  await search(req);
  await search(req);
  expect(sent.map((s) => !!s['text'])).toEqual([true, false, false]);
  expect(sent[1]!['input']).toContain('Answer with one JSON object of this shape');
});

test('any other refusal is thrown with its status, so the client can decide to try again', async () => {
  await expect(openAiSearch('k', server([{ status: 429, body: { error: { message: 'slow down' } } }]))(req)).rejects.toMatchObject({ status: 429, message: 'slow down' });
  await expect(openAiSearch('k', server([{ status: 400, body: { error: { message: 'unknown model' } } }]))(req)).rejects.toMatchObject({ status: 400 });
});

test('jsonIn reads an object with words around it, and gives null for none', () => {
  expect(jsonIn('Here it is:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  expect(jsonIn('no object')).toBeNull();
});
