import { afterEach, expect, test, vi } from 'vitest';
import { openaiEmbedder } from './embed.ts';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const embedder = openaiEmbedder({ openaiKey: 'k', embeddingModel: 'm' });
const ok = () => Response.json({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }] });

test('a dropped connection is tried again; the vectors come back in the order of the texts', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(new Response('', { status: 503 })).mockImplementation(async () => ok());
  vi.stubGlobal('fetch', fetch);
  const r = embedder.embed(['a', 'b']);
  await vi.runAllTimersAsync();
  expect(await r).toEqual([[1], [2]]);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('a refused key is not tried again, and its error does not repeat OpenAI\'s message', async () => {
  const fetch = vi.fn(async () => Response.json({ error: { code: 'invalid_api_key', message: 'Incorrect key: sk-abc' } }, { status: 401 }));
  vi.stubGlobal('fetch', fetch);
  await expect(embedder.embed(['a'])).rejects.toThrow(/^OpenAI refused the embedding: 401 invalid_api_key$/);
  expect(fetch).toHaveBeenCalledTimes(1);
});
