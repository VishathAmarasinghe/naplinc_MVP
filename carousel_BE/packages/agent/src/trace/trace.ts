import type { Storage } from '@vb/store';

export type TraceEntry = {
  at: string; node: string; branch?: string; promptVersion: string; model: string; system: string; user: string; output: unknown;
  inputTokens: number; cachedInputTokens: number; outputTokens: number; usd: number; ms: number; error?: string; attempt: number;
  /** The attempt failed because it ran out of time (vb4 P1.3). */
  timeout?: true;
};

export interface TraceSink { write(projectId: string, runId: string, entry: TraceEntry): Promise<void> }

/** Appends to projects/<id>/runs/<runId>/trace.jsonl. */
export function fileTraceSink(store: Storage): TraceSink {
  return { write: (projectId, runId, entry) => store.appendProjectLine(projectId, `runs/${runId}/trace.jsonl`, entry) };
}

export async function readTrace(store: Storage, projectId: string, runId: string): Promise<TraceEntry[]> {
  const buf = await store.readProjectFile(projectId, `runs/${runId}/trace.jsonl`);
  if (!buf) return [];
  return buf.toString('utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as TraceEntry);
}
