import { API_CONFIG } from '@/config/api.config';
import type { IdeationChatSessionApiDto } from '@/services/ideationChatService';
import type { ConversationSessionState } from '@/components/contentCreation/conversation/types';

export type IdeationChatStreamEvent =
  | { type: 'delta'; text: string }
  | {
      type: 'meta';
      extractedContext: ConversationSessionState['extractedContext'];
      readinessScore: number;
      generationReady: boolean;
    }
  | { type: 'done'; session: IdeationChatSessionApiDto }
  | { type: 'error'; message: string; code?: string };

export async function consumeIdeationChatMessageStream(
  workspaceId: string,
  sessionId: string,
  content: string,
  onEvent: (event: IdeationChatStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const url = `${base}/workspaces/${workspaceId}/ideation-chat/sessions/${sessionId}/messages/stream`;

  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ content }),
    signal: options?.signal,
  });

  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let message = await res.text();
    try {
      const j = JSON.parse(message) as { error?: string };
      if (j?.error) message = j.error;
    } catch {
      /* plain text */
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
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.replace(/^data:\s?/, '').trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr) as IdeationChatStreamEvent;
      onEvent(evt);
      if (evt.type === 'error') {
        throw new Error(evt.message);
      }
    }
  }
}
