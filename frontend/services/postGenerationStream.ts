import { API_CONFIG } from '@/config/api.config';
import type { TextPostGenerationPayload } from './postGenerationTypes';

export type StreamStepId = 'normalize' | 'brief' | 'writer' | 'validate';

export type PostGenerationStreamEvent =
  | { type: 'run'; runId: string }
  /** Incremental decoded `post_text` while the writer model streams JSON (server OpenAI streaming). */
  | { type: 'post_text_preview'; text: string }
  | {
      type: 'step';
      step: StreamStepId;
      status: 'started' | 'completed' | 'failed';
      detail?: Record<string, unknown>;
    }
  | {
      type: 'done';
      runId: string;
      normalized: unknown;
      brief: unknown;
      draft: unknown;
      final: {
        postText: string;
        hookLine: string;
        ctaLine: string;
        variants?: string[];
      };
      validation: { ok: boolean; issues: string[] };
    }
  | { type: 'error'; message: string; code?: string };

/**
 * POST SSE: reads `data: {...}\n\n` chunks until the stream closes.
 */
export async function consumePostGenerationStream(
  workspaceId: string,
  payload: TextPostGenerationPayload,
  onEvent: (event: PostGenerationStreamEvent) => void,
  options?: { signal?: AbortSignal }
): Promise<void> {
  const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const url = `${base}/workspaces/${workspaceId}/post-generation-runs/stream`;

  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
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
      const evt = JSON.parse(jsonStr) as PostGenerationStreamEvent;
      onEvent(evt);
    }
  }
}
