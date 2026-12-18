import { API_CONFIG } from '@/config/api.config';

const baseUrl = () => API_CONFIG.BASE_URL.replace(/\/$/, '');

/** Subset of backend ContentPlanningStreamEvent — extend as needed. */
export type ContentPlanningAgent2StreamEvent = {
  type: string;
  runId?: string;
  workspaceId?: string;
  planId?: string;
  timestamp?: string;
  agent?: string;
  label?: string;
  status?: string;
  summary?: string;
  pendingRoute?: string;
  rationale?: string;
  event?: string;
  toolName?: string;
  toolCallId?: string;
  preview?: string;
  node?: string;
  message?: string;
  final?: Record<string, unknown>;
};

export type Agent2StreamBody = {
  intake: Record<string, unknown>;
  agent2?: { includeKnowledgeIngestion?: boolean };
};

function parseSseDataLines(chunk: string): ContentPlanningAgent2StreamEvent[] {
  const out: ContentPlanningAgent2StreamEvent[] = [];
  const lines = chunk.split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (!t.startsWith('data:')) continue;
    const jsonStr = t.replace(/^data:\s?/, '').trim();
    if (!jsonStr) continue;
    try {
      out.push(JSON.parse(jsonStr) as ContentPlanningAgent2StreamEvent);
    } catch {
      /* skip malformed */
    }
  }
  return out;
}

/**
 * POST .../content-plans/:planId/runs/stream-agent2 — consumes SSE until the body closes.
 */
export async function consumeContentPlanningAgent2Stream(
  workspaceId: string,
  planId: string,
  body: Agent2StreamBody,
  onEvent: (event: ContentPlanningAgent2StreamEvent) => void,
  options?: { signal?: AbortSignal; idempotencyKey?: string }
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (options?.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(
      planId
    )}/runs/stream-agent2`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(body),
      signal: options?.signal,
    }
  );

  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let message = await res.text();
    try {
      const j = JSON.parse(message) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* plain */
    }
    throw new Error(message || `Request failed (${res.status})`);
  }

  if (!res.body) {
    throw new Error('No response body');
  }

  if (!contentType.includes('text/event-stream')) {
    const text = await res.text();
    try {
      const j = JSON.parse(text) as { error?: string };
      throw new Error(j.error || text);
    } catch (e) {
      if (e instanceof Error && e.message !== text) throw e;
      throw new Error(text || 'Unexpected response');
    }
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const events = parseSseDataLines(trimmed);
      for (const evt of events) {
        onEvent(evt);
      }
    }
  }

  if (buffer.trim()) {
    const events = parseSseDataLines(buffer);
    for (const evt of events) {
      onEvent(evt);
    }
  }
}
