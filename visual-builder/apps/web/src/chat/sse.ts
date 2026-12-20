import type { RunEvent } from '@vb/schema';
import { ApiError } from '../api.ts';

export type ChatBody = {
  projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null; format: 'single' | 'carousel'; platform?: string;
  /** Check ids of the problems the request is about. */
  problems?: string[];
};

/** Parses one SSE block (lines up to a blank line); returns the event, or null for comments and empty blocks. */
function parseBlock(block: string): RunEvent | null {
  const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n');
  return data ? (JSON.parse(data) as RunEvent) : null;
}

/** POST /api/chat and call onEvent for each RunEvent in the SSE stream (EventSource cannot POST). Throws ApiError on a non-2xx answer. */
export function postChat(body: ChatBody, onEvent: (e: RunEvent) => void, signal?: AbortSignal): Promise<void> {
  return postEvents('/api/chat', body, onEvent, signal);
}

/** POST a JSON body to an endpoint that answers with an SSE stream of RunEvents (chat, run resume). */
export async function postEvents(path: string, body: unknown, onEvent: (e: RunEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const text = await res.text();
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* keep the text */ }
    throw new ApiError(res.status, data);
  }
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value.replace(/\r\n?/g, '\n');
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const e = parseBlock(buf.slice(0, i));
      buf = buf.slice(i + 2);
      if (e) onEvent(e);
    }
  }
  const last = parseBlock(buf.replace(/\r\n?/g, '\n'));
  if (last) onEvent(last);
}
