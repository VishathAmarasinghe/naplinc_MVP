import type { SearchConfig } from '@vb/schema';

/** One question for the web: the step's model settings, the prompts, and the shape of the answer as JSON schema. */
export type SearchRequest = {
  model: string; effort?: 'low' | 'medium' | 'high'; system: string; user: string; schemaName: string; schema: Record<string, unknown>;
  contextSize: SearchConfig['contextSize']; maxCalls: number; timeoutMs: number;
};
export type FoundPage = { url: string; title?: string };
/** `pages`: every page the search itself returned or cited, not addresses the model wrote. `calls`: searches made, each paid for. */
export type SearchAnswer = { text: string; pages: FoundPage[]; calls: number; usage?: { input: number; cachedInput: number; output: number } };
export type SearchImpl = (req: SearchRequest) => Promise<SearchAnswer>;

export const RESPONSES_URL = 'https://api.openai.com/v1/responses';

type Annotation = { type?: string; url?: string; title?: string };
type OutputItem = {
  type?: string; action?: { type?: string; url?: string; sources?: { url?: string; title?: string }[] };
  content?: { type?: string; text?: string; annotations?: Annotation[] }[];
};
type ResponsesBody = {
  output?: OutputItem[]; error?: { message?: string } | null; status?: string; incomplete_details?: { reason?: string } | null;
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } };
};

function answerOf(body: ResponsesBody): SearchAnswer {
  const pages = new Map<string, FoundPage>();
  const add = (url: string | undefined, title?: string) => { if (url && !pages.get(url)?.title) pages.set(url, { url, ...(title ? { title } : {}) }); };
  let text = '';
  let calls = 0;
  for (const item of body.output ?? []) {
    if (item.type === 'web_search_call') {
      // Only a search is billed; opening a page it found is not.
      if (!item.action?.type || item.action.type === 'search') calls++;
      item.action?.sources?.forEach((s) => add(s.url, s.title));
      add(item.action?.url);
    }
    if (item.type !== 'message') continue;
    for (const c of item.content ?? []) {
      if (c.type !== 'output_text') continue;
      text += c.text ?? '';
      c.annotations?.forEach((a) => { if (a.type === 'url_citation') add(a.url, a.title); });
    }
  }
  const u = body.usage;
  return {
    text, pages: [...pages.values()], calls,
    ...(u ? { usage: { input: u.input_tokens ?? 0, cachedInput: u.input_tokens_details?.cached_tokens ?? 0, output: u.output_tokens ?? 0 } } : {}),
  };
}

/**
 * OpenAI's web search on the Responses API. The answer is asked for in a strict JSON shape; when the API refuses that
 * together with the search, the shape is described in the text instead, for the rest of this process.
 */
export function openAiSearch(apiKey: string, fetchImpl: typeof fetch = fetch): SearchImpl {
  let strict = true;
  return async (r) => {
    const send = async (withSchema: boolean) => {
      const res = await fetchImpl(RESPONSES_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: r.model, store: false, instructions: r.system,
          input: withSchema ? r.user : `${r.user}\n\nAnswer with one JSON object of this shape and nothing else:\n${JSON.stringify(r.schema)}`,
          tools: [{ type: 'web_search', search_context_size: r.contextSize }], tool_choice: 'required', max_tool_calls: r.maxCalls,
          include: ['web_search_call.action.sources'],
          ...(r.effort ? { reasoning: { effort: r.effort } } : {}),
          ...(withSchema ? { text: { format: { type: 'json_schema', name: r.schemaName, schema: r.schema, strict: true } } } : {}),
        }),
        signal: AbortSignal.timeout(r.timeoutMs),
      });
      const body = (await res.json().catch(() => null)) as ResponsesBody | null;
      if (!res.ok || !body) throw Object.assign(new Error(body?.error?.message ?? `The search request failed (${res.status})`), { status: res.status });
      return answerOf(body);
    };
    if (!strict) return send(false);
    try {
      return await send(true);
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status !== 400 || !/format|schema|json/i.test(e.message)) throw err;
      strict = false;
      return send(false);
    }
  };
}

/** The JSON object in an answer: all of it, or what stands between its first and last brace. */
export function jsonIn(text: string): unknown {
  for (const t of [text, text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]) {
    try { return JSON.parse(t); } catch { /* the next form */ }
  }
  return null;
}
