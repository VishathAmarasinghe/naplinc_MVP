import type { Asset, BrandKit, Design, OpBatch, OpResult, ProjectMeta, SkippedOp } from '@vb/schema';

/** An answer that is not a success. `status` 0: the server could not be reached. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    const said = body && typeof body === 'object' && 'message' in body ? String((body as { message: unknown }).message) : null;
    super(said ?? (status === 0 ? 'No connection to the server' : `The server answered ${status}`));
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch (e) {
    throw new ApiError(0, { message: `No connection to the server (${e instanceof Error ? e.message : String(e)})` });
  }
  const text = await res.text().catch(() => '');
  let data: unknown = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* the proxy answers in plain text when the backend is down */ }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export type ProjectState = 'making' | 'waiting' | 'stopped' | 'empty' | 'ready';
export type ProjectInfo = ProjectMeta & { updatedAt: string; state: ProjectState; slides: number; cover: string | null };
/** Lines of the carousel's own style sheet that parts snap to. */
export type SheetLines = { margin: number; titleTop: number };
export type ProjectBundle = { meta: ProjectMeta; design: Design; assets: Record<string, Asset>; sheet: SheetLines | null };
export type Saved = { meta: ProjectMeta; design: Design };
export type StaleBody = { error: 'stale'; latest: Design; meta: ProjectMeta };
export type RefusedBody = { error: 'invalid'; skipped: SkippedOp[] };

const p = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

export const api = {
  listProjects: (bin = false) => request<ProjectInfo[]>('GET', `/api/projects${bin ? '?bin=1' : ''}`),
  getProject: (id: string) => request<ProjectBundle>('GET', p(id)),
  rename: (id: string, name: string) => request<ProjectMeta>('PATCH', p(id), { name }),
  copy: (id: string) => request<ProjectMeta>('POST', `${p(id)}/copy`),
  bin: (id: string) => request<ProjectMeta>('DELETE', p(id)),
  unbin: (id: string) => request<ProjectMeta>('POST', `${p(id)}/unbin`),
  applyOps: (id: string, batch: OpBatch) => request<OpResult & Saved>('POST', `${p(id)}/ops`, batch),
  /** `from`: the version it steps away from, so a repeated request does not take a second step. */
  step: (id: string, action: 'undo' | 'redo', from: number) => request<Saved>('POST', `${p(id)}/${action}`, { from }),
  brand: () => request<BrandKit>('GET', '/api/brand'),
  iconSvgs: (names: string[]) => request<Record<string, string>>('GET', `/api/icons/svg?names=${names.map(encodeURIComponent).join(',')}`),
};
