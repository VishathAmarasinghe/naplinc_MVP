import type { IndexSettings } from './settings.ts';

export type Embedder = { model: string; embed(texts: string[]): Promise<number[][]> };

const TRIES = 4;

/** The request again after a network failure, a timeout, a rate limit or a server error; any other answer is final. */
async function fetchRetry(url: string, init: RequestInit): Promise<Response> {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) }).catch((e: Error) => e);
    const final = !(res instanceof Error) && res.status !== 429 && res.status < 500;
    if (final || i === TRIES) {
      if (res instanceof Error) throw new Error(`OpenAI cannot be reached (${(res.cause as { code?: string } | undefined)?.code ?? res.message})`);
      return res;
    }
    await new Promise((r) => setTimeout(r, 500 * 2 ** (i - 1)));
  }
}

export function openaiEmbedder({ openaiKey, embeddingModel }: Pick<IndexSettings, 'openaiKey' | 'embeddingModel'>): Embedder {
  return {
    model: embeddingModel,
    async embed(texts) {
      if (!openaiKey) throw new Error('no OPENAI_API_KEY (set it, or OPENAI_ENV_FILE, in .env)');
      const res = await fetchRetry('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { authorization: `Bearer ${openaiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: embeddingModel, input: texts }),
      });
      if (!res.ok) {
        const error = (await res.json().catch(() => null) as { error?: { code?: string; type?: string } } | null)?.error;
        // Not the message: it may repeat part of the key.
        throw new Error(`OpenAI refused the embedding: ${res.status} ${error?.code ?? error?.type ?? ''}`.trim());
      }
      const { data } = await res.json() as { data: { index: number; embedding: number[] }[] };
      if (data.length !== texts.length) throw new Error(`OpenAI returned ${data.length} embeddings for ${texts.length} texts`);
      return [...data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
    },
  };
}
