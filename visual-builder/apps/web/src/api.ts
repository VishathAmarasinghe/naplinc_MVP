import type { Asset, BrandKit, Design, OpBatch, OpResult, OpsLogEntry, ProjectMeta } from '@vb/schema';

export class ApiError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super(typeof body === 'object' && body && 'message' in body ? String((body as { message: unknown }).message) : `HTTP ${status}`);
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export type ProjectBundle = { meta: ProjectMeta; design: Design; assets: Record<string, Asset> };
export type MetaAndDesign = { meta: ProjectMeta; design: Design };
export type VersionInfo = { version: number; at: string; author: 'user' | 'agent'; label?: string };
export type OpsResponse = OpResult & { design: Design };

const p = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

/** One typed function per server endpoint; each throws ApiError on a non-2xx response. */
export const api = {
  listProjects: () => request<ProjectMeta[]>('GET', '/api/projects'),
  createProject: (input: { name: string; format: 'single' | 'carousel'; design?: Design }) => request<ProjectMeta>('POST', '/api/projects', input),
  getProject: (id: string) => request<ProjectBundle>('GET', p(id)),
  applyOps: (id: string, batch: OpBatch) => request<OpsResponse>('POST', `${p(id)}/ops`, batch),
  undo: (id: string) => request<MetaAndDesign>('POST', `${p(id)}/undo`),
  redo: (id: string) => request<MetaAndDesign>('POST', `${p(id)}/redo`),
  listVersions: (id: string) => request<VersionInfo[]>('GET', `${p(id)}/versions`),
  restoreVersion: (id: string, n: number) => request<MetaAndDesign>('POST', `${p(id)}/versions/${n}/restore`),
  listOps: (id: string) => request<OpsLogEntry[]>('GET', `${p(id)}/ops`),
  revertEntry: (id: string, entryId: string) => request<OpsResponse>('POST', `${p(id)}/ops/${encodeURIComponent(entryId)}/revert`),
  /** Multipart upload; the server checks the type and size and strips metadata. */
  uploadAsset: async (id: string, file: File): Promise<Asset> => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${p(id)}/assets`, { method: 'POST', body: form });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data);
    return data as Asset;
  },
  getBrand: () => request<BrandKit>('GET', '/api/brand'),
  searchIcons: (q: string, limit = 24) => request<{ name: string; score: number }[]>('GET', `/api/icons/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  iconSvgs: (names: string[]) => request<Record<string, string>>('GET', `/api/icons/svg?names=${names.map(encodeURIComponent).join(',')}`),
};
