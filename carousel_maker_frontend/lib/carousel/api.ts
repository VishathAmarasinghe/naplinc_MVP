import type { Asset, BrandKit, BrandPicture, OwnBrand, OwnBrandInput, Design, GalleryTemplate, OpBatch, OpResult, PaletteColors, ProjectMeta, SkippedOp, SlideChoices, TemplatePlan, TemplateSlidePlan, TemplateTake } from '@vb/schema';

/** An answer that is not a success. `status` 0: the server could not be reached. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    const said = body && typeof body === 'object' && 'message' in body ? String((body as { message: unknown }).message) : null;
    super(said ?? (status === 0 ? 'No connection to the server' : `The server answered ${status}`));
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      ...(body === undefined ? {} : form ? { body: body as FormData } : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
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
export type SheetLines = { margin: number; titleTop: number; /** Text sizes by job (`title`, `body`, …). */ sizes?: Record<string, number> };
export type ProjectBundle = { meta: ProjectMeta; design: Design; assets: Record<string, Asset>; sheet: SheetLines | null; /** Pages that are numbered steps. */ steps: string[]; /** The name and handle it was made with. */ signed: { name: string; handle: string } };
export type Version = { version: number; at: string; author: 'user' | 'agent'; label?: string };
export type Saved = { meta: ProjectMeta; design: Design };
export type StaleBody = { error: 'stale'; latest: Design; meta: ProjectMeta };
export type RefusedBody = { error: 'invalid'; skipped: SkippedOp[] };

/** `use`: a colour that reads there; null when only a calmer ground helps. */
export type HardToRead = { pageId: string; nodeId: string; name: string; message: string; ratio?: number; use: string | null };
export type OwnPalette = { slug: string; name: string; colors: PaletteColors };

export type TemplateDraft = { design: Design; slides: TemplateSlidePlan[] };

const t = (slug: string) => `/api/templates/${encodeURIComponent(slug)}`;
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
  versions: (id: string) => request<Version[]>('GET', `${p(id)}/versions`),
  versionPicture: (id: string, n: number) => `${p(id)}/versions/${n}/picture`,
  restore: (id: string, n: number) => request<Saved>('POST', `${p(id)}/versions/${n}/restore`),
  upload: (id: string, file: File) => { const form = new FormData(); form.append('file', file); return request<Asset>('POST', `${p(id)}/assets`, form); },
  reading: (id: string) => request<{ version: number; texts: HardToRead[] }>('POST', `${p(id)}/reading`, {}),
  palettes: () => request<OwnPalette[]>('GET', '/api/palettes'),
  savePalette: (name: string, colors: PaletteColors) => request<OwnPalette[]>('POST', '/api/palettes', { name, colors }),
  removePalette: (slug: string) => request<OwnPalette[]>('DELETE', `/api/palettes/${encodeURIComponent(slug)}`),
  findIcons: (q: string) => request<{ name: string }[]>('GET', `/api/icons/search?q=${encodeURIComponent(q)}&limit=48`),
  brand: () => request<BrandKit>('GET', '/api/brand'),
  ownBrand: () => request<OwnBrand>('GET', '/api/brand/kit'),
  saveOwnBrand: (input: OwnBrandInput) => request<OwnBrand>('PUT', '/api/brand/kit', input),
  uploadBrandPicture: (which: BrandPicture, file: File) => { const form = new FormData(); form.append('file', file); return request<OwnBrand>('POST', `/api/brand/kit/${which}`, form); },
  removeBrandPicture: (which: BrandPicture) => request<OwnBrand>('DELETE', `/api/brand/kit/${which}`),
  brandPictureUrl: (file: string) => `/files/brand/${encodeURIComponent(file)}`,
  /** The photo or logo of the brand as a picture of this carousel. */
  brandAsset: (id: string, which: BrandPicture) => request<Asset>('POST', `${p(id)}/brand/${which}`),
  templates: () => request<GalleryTemplate[]>('GET', '/api/templates/gallery'),
  /** Pasted words in a template, to look at first. Nothing is made yet. */
  templateDraft: (slug: string, text: string, choices: SlideChoices) => request<TemplateDraft>('POST', `${t(slug)}/draft`, { text, choices }),
  /** A new carousel. Without a text it has the sample words of the template. */
  startFromTemplate: (slug: string, input: { text?: string; choices?: SlideChoices } = {}) => request<ProjectMeta>('POST', `${t(slug)}/start`, input),
  /** What the template would change on this version of the carousel. */
  planTemplate: (id: string, input: { template: string; take: TemplateTake; pageId?: string; choices?: SlideChoices; version: number }) => request<TemplatePlan>('POST', `${p(id)}/template`, input),
  iconSvgs: (names: string[]) => request<Record<string, string>>('GET', `/api/icons/svg?names=${names.map(encodeURIComponent).join(',')}`),
};
