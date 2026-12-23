import type { Storage } from '@vb/store';

export type ChatEntry = { role: 'user' | 'assistant'; text: string; at: string; runId: string };

export const appendChat = (store: Storage, projectId: string, e: Omit<ChatEntry, 'at'>) =>
  store.appendProjectLine(projectId, 'chat.jsonl', { ...e, at: new Date().toISOString() });

export async function readChat(store: Storage, projectId: string): Promise<ChatEntry[]> {
  const buf = await store.readProjectFile(projectId, 'chat.jsonl');
  if (!buf) return [];
  return buf.toString('utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as ChatEntry);
}
