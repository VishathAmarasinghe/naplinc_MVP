import { API_CONFIG } from '@/config/api.config';

const baseUrl = () => API_CONFIG.BASE_URL.replace(/\/$/, '');

export type PlanEditChatStreamEvent = {
  type: string;
  chatRunId?: string;
  sessionId?: string;
  workspaceId?: string;
  planId?: string;
  timestamp?: string;
  text?: string;
  phase?: string;
  turnKind?: string;
  label?: string;
  status?: string;
  toolName?: string;
  toolCallId?: string;
  preview?: string;
  summary?: string;
  ops?: unknown[];
  changedPaths?: string[];
  message?: string;
  errorCode?: string;
};

function parseSseDataLines(chunk: string): PlanEditChatStreamEvent[] {
  const out: PlanEditChatStreamEvent[] = [];
  const lines = chunk.split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (!t.startsWith('data:')) continue;
    const jsonStr = t.replace(/^data:\s?/, '').trim();
    if (!jsonStr) continue;
    try {
      out.push(JSON.parse(jsonStr) as PlanEditChatStreamEvent);
    } catch {
      /* skip */
    }
  }
  return out;
}

export type PlanEditChatStreamBody = {
  message: string;
  useKnowledgeRetrieval?: boolean;
  scope?: Record<string, unknown>;
};

/**
 * POST .../content-plans/:planId/chat/sessions/:sessionId/runs/stream — consumes SSE until body closes.
 */
export async function consumePlanEditChatStream(
  workspaceId: string,
  planId: string,
  sessionId: string,
  body: PlanEditChatStreamBody,
  onEvent: (event: PlanEditChatStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const res = await fetch(
    `${baseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/content-plans/${encodeURIComponent(
      planId
    )}/chat/sessions/${encodeURIComponent(sessionId)}/runs/stream`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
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
