import { afterEach, expect, test, vi } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { ApiError } from '../api.ts';
import { postChat } from './sse.ts';

const body = { projectId: 'p1', message: 'hi', selection: null, format: 'single' as const };
const streamOf = (chunks: string[]) => new ReadableStream<Uint8Array>({
  start(c) { const enc = new TextEncoder(); for (const ch of chunks) c.enqueue(enc.encode(ch)); c.close(); },
});

afterEach(() => { vi.unstubAllGlobals(); });

test('sse parser handles events split across chunks', async () => {
  const wire = 'data: {"type":"message_delta","text":"Hel"}\n\ndata: {"type":"message_delta","text":"lo"}\n\n: ping\n\ndata: {"type":"done"}\n\n';
  const chunks = [wire.slice(0, 7), wire.slice(7, 30), wire.slice(30, 61), wire.slice(61, 62), wire.slice(62)];
  const fetchMock = vi.fn(async () => new Response(streamOf(chunks), { status: 200, headers: { 'content-type': 'text/event-stream' } }));
  vi.stubGlobal('fetch', fetchMock);
  const events: RunEvent[] = [];
  await postChat(body, (e) => events.push(e));
  expect(events).toEqual([{ type: 'message_delta', text: 'Hel' }, { type: 'message_delta', text: 'lo' }, { type: 'done' }]);
  expect(fetchMock).toHaveBeenCalledWith('/api/chat', expect.objectContaining({ method: 'POST', body: JSON.stringify(body) }));
});

test('CRLF line endings and a last event without a trailing blank line are parsed', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(streamOf(['data: {"type":"cost_update","totalUsd":0.01}\r\n\r\ndata: {"type":"done"}']), { status: 200 })));
  const events: RunEvent[] = [];
  await postChat(body, (e) => events.push(e));
  expect(events).toEqual([{ type: 'cost_update', totalUsd: 0.01 }, { type: 'done' }]);
});

test('a 409 busy answer throws ApiError with the status', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'busy', runId: 'r1' }), { status: 409 })));
  await expect(postChat(body, () => {})).rejects.toMatchObject({ status: 409 });
  await expect(postChat(body, () => {})).rejects.toBeInstanceOf(ApiError);
});
