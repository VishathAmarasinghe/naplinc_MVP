import { API_CONFIG } from '@/config/api.config';
import type {
  ContentRepurposeAnalyzeEvent,
  ContentRepurposeChatStreamEvent,
  ContentRepurposeGenerateBody,
} from './contentRepurposeTypes';
import type { PostGenerationStreamEvent } from './postGenerationStream';

async function consumeSse<T>(
  url: string,
  onEvent: (event: T) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/event-stream' },
    signal: options?.signal,
  });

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

  if (!res.body) throw new Error('No response body');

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
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.replace(/^data:\s?/, '').trim();
      if (!jsonStr) continue;
      onEvent(JSON.parse(jsonStr) as T);
    }
  }
}

import type { ContentRepurposeSessionOverviewItem } from './contentRepurposeApi';

export type ContentRepurposeOverviewStreamEvent =
  | {
      type: 'overview_snapshot';
      analyzing: ContentRepurposeSessionOverviewItem[];
      recentlyCompleted: ContentRepurposeSessionOverviewItem[];
    }
  | {
      type: 'session_analyzing';
      sessionId: string;
      sourceType: 'documents' | 'web' | 'notes';
      label: string;
      previewUrl: string | null;
      previewLabel: string | null;
      analysisStep: string | null;
    }
  | { type: 'session_step'; sessionId: string; analysisStep: string }
  | { type: 'session_ready'; sessionId: string }
  | { type: 'session_failed'; sessionId: string; message: string };

export async function consumeContentRepurposeOverviewStream(
  workspaceId: string,
  sourceType: 'documents' | 'web' | 'notes',
  onEvent: (event: ContentRepurposeOverviewStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const params = new URLSearchParams({ sourceType });
  const url = `${base}/workspaces/${workspaceId}/content-repurpose/sessions/overview/stream?${params}`;
  return consumeSse(url, onEvent, options);
}

export async function consumeContentRepurposeAnalyzeStream(
  workspaceId: string,
  sessionId: string,
  onEvent: (event: ContentRepurposeAnalyzeEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const url = `${base}/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/analyze/stream`;
  return consumeSse(url, onEvent, options);
}

export async function consumeContentRepurposeChatStream(
  workspaceId: string,
  sessionId: string,
  message: string,
  onEvent: (event: ContentRepurposeChatStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const url = `${base}/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/chat/stream`;

  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ message }),
    signal: options?.signal,
  });

  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let errText = await res.text();
    try {
      const j = JSON.parse(errText) as { error?: string };
      if (j?.error) errText = j.error;
    } catch {
      /* plain */
    }
    throw new Error(errText || `Request failed (${res.status})`);
  }

  if (!res.body) throw new Error('No response body');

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
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.replace(/^data:\s?/, '').trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr) as ContentRepurposeChatStreamEvent;
      onEvent(evt);
      if (evt.type === 'error') {
        throw new Error(evt.message);
      }
    }
  }
}

export async function consumeContentRepurposeGenerateStream(
  workspaceId: string,
  sessionId: string,
  body: ContentRepurposeGenerateBody,
  onEvent: (event: PostGenerationStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const url = `${base}/workspaces/${workspaceId}/content-repurpose/sessions/${sessionId}/generate/stream`;

  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
    signal: options?.signal,
  });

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

  if (!res.body) throw new Error('No response body');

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
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.replace(/^data:\s?/, '').trim();
      if (!jsonStr) continue;
      onEvent(JSON.parse(jsonStr) as PostGenerationStreamEvent);
    }
  }
}
