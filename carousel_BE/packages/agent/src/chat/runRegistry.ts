export interface RunRegistry {
  /** false when the project already has an active run. */
  begin(projectId: string, runId: string, kind: 'chat' | 'generate'): boolean;
  end(projectId: string, runId: string): void;
  active(projectId: string): string | null;
}

export function createRunRegistry(): RunRegistry {
  const runs = new Map<string, { runId: string; kind: 'chat' | 'generate' }>();
  return {
    begin(projectId, runId, kind) {
      if (runs.has(projectId)) return false;
      runs.set(projectId, { runId, kind });
      return true;
    },
    end(projectId, runId) { if (runs.get(projectId)?.runId === runId) runs.delete(projectId); },
    active: (projectId) => runs.get(projectId)?.runId ?? null,
  };
}

export const newRunId = () => 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
