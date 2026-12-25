import type { RunEvent } from '@vb/schema';
import { ApiError } from '../api';

export type Numbered = { n: number | null; event: RunEvent };

/** One block of an event stream; null for comments. */
export function parseBlock(block: string): Numbered | null {
  const field = (name: string) => block.split('\n').filter((l) => l.startsWith(`${name}:`)).map((l) => l.slice(name.length + 1).replace(/^ /, ''));
  const data = field('data').join('\n');
  const id = field('id')[0];
  return data ? { n: id === undefined ? null : Number(id), event: JSON.parse(data) as RunEvent } : null;
}

/** Reads a stream of events (EventSource cannot POST). Throws ApiError on another answer than success, or when the connection breaks. */
export async function readEvents(path: string, body: unknown, onEvent: (e: Numbered) => void, signal: AbortSignal, onOpen?: (turnId: string | null) => void): Promise<void> {
  const lost = (e: unknown) => (signal.aborted ? e : new ApiError(0, { message: `No connection to the server (${e instanceof Error ? e.message : String(e)})` }));
  const res = await fetch(path, body === undefined ? { signal } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }).catch((e: unknown) => { throw lost(e); });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* the proxy answers in plain text when the backend is down */ }
    throw new ApiError(res.status, data);
  }
  onOpen?.(res.headers.get('x-turn'));
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  const take = (block: string) => { const e = parseBlock(block); if (e) onEvent(e); };
  for (;;) {
    const { value, done } = await reader.read().catch((e: unknown) => { throw lost(e); });
    if (done) break;
    buf += value.replace(/\r\n?/g, '\n');
    for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) { take(buf.slice(0, i)); buf = buf.slice(i + 2); }
  }
  take(buf);
}
