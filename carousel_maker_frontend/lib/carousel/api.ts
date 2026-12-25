import type { ClaimReport, Operation, FontChoice, GroundChoice, Asset, BrandKit, BrandPicture, OwnBrand, OwnBrandInput, Design, GalleryTemplate, OpBatch, OpResult, PaletteColors, ProjectMeta, SkippedOp, SlideChoices, Storyline, CopySheet, CopyChange, Fact, RunEvent, TemplatePlan, TemplateSlidePlan, TemplateTake } from '@vb/schema';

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
export type Saved = { meta: ProjectMeta; design: Design; /** The step changed the text of the post too, which nobody sees on the slides. */ post?: true };
export type StaleBody = { error: 'stale'; latest: Design; meta: ProjectMeta };
export type RefusedBody = { error: 'invalid'; skipped: SkippedOp[] };

/** `fix`: what the server tried and found good. `colours`: for words that are hard to read, the ones that read there; `use` null when only a calmer ground helps. */
export type Problem = {
  kind: 'cut' | 'hard' | 'small' | 'overlap'; pageId: string; nodeId: string; name: string; message: string;
  fix?: Operation[]; colours?: { use: string | null; words?: string; ratio?: number };
};
export type PostInfo = { version: number; text: string; max: number; altTexts: { pageId: string; text: string }[] };
export type ExportFormat = 'pdf' | 'zip' | 'png';
export type Exported = { version: number; files: { pageId?: string; name: string; url: string; bytes: number }[]; postText: string; altTexts: PostInfo['altTexts'] };
/** Why an export was refused: words the facts do not support, or a name from the template that is not the user's. */
export type ExportStop = { error: 'claims_open'; report: ClaimReport } | { error: 'foreign_name'; parts: { pageId: string; partId: string; text: string }[] };
export type OwnPalette = { slug: string; name: string; colors: PaletteColors };

export type TemplateDraft = { design: Design; slides: TemplateSlidePlan[] };

// ---------- the chat ----------

export type About = { slide?: { id: string; no: number }; parts?: { id: string; name: string }[]; pictures?: { id: string; name: string }[]; files?: string[] };
export type ChatInfo = { id: string; name: string; createdAt: string; usedAt: string; changes: number; deletedAt?: string };
export type ChatTurn = { role: 'user' | 'note'; text: string; at: string; runId: string; about?: About; button?: true; events: RunEvent[] };
/** The job the agents work on now: its turn, the conversation it belongs to, and the carousel it makes when it makes one. */
export type LiveJob = { turnId: string; chatId: string; runId: string | null };
/** What the user changed in the words and did not send yet. It belongs to one version of them. */
export type WordsDraft = { version: number; edits: { id: string; text: string }[] };
export type RunInfo = {
  runId: string; status: string; updatedAt: string;
  /** What a waiting one asks. */
  interrupt?: { kind: 'question' | 'approve_copy' | 'pick_concept'; data: unknown };
  /** The slides of the look that was picked, and the pictures there were of them. */
  drawing?: { conceptId: string; slides: { id: string; title: string }[]; pictures: Record<string, string> };
  draft?: WordsDraft;
};
/** The options of a new carousel, as the message carries them. */
export type StartOptions = {
  slides?: number; research?: 'auto' | 'off'; files?: string[];
  look?: { colors?: PaletteColors; fonts?: { heading: FontChoice; body: FontChoice }; background?: GroundChoice; template?: string; name?: string; handle?: string; logo?: string; photo?: string | false };
};
export type UploadedFile = { id: string; name: string; type: string; pages: number | null; truncated: boolean; words: number };
export type WordsData = {
  storyline: Storyline; copy: CopySheet; facts: Fact[]; dropped: unknown[]; open: string[]; changes: CopyChange[]; message: string | null;
  sources: { id: string; label: string; publisher: string | null; url: string | null }[];
};
export type LooksData = { /** Missing in carousels made before step D. */ slides?: { id: string; title: string }[]; concepts: { pictures?: Record<string, string>; id: string; idea: string; direction?: string; status: string; thumbnail: string; reason?: string }[] };
export type Answer =
  | { kind: 'question'; answer: string | null }
  | { kind: 'approve_copy'; action: 'approve'; version: number; edits: { id: string; text: string }[] }
  | { kind: 'approve_copy'; action: 'change'; version: number; edits: { id: string; text: string }[]; comment: string }
  | { kind: 'pick_concept'; action: 'pick'; conceptId: string }
  | { kind: 'pick_concept'; action: 'mix'; conceptId: string; coverOf: string }
  | { kind: 'pick_concept'; action: 'more' };

const t = (slug: string) => `/api/templates/${encodeURIComponent(slug)}`;
const p = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

export const api = {
  listProjects: (bin = false) => request<ProjectInfo[]>('GET', `/api/projects${bin ? '?bin=1' : ''}`),
  getProject: (id: string) => request<ProjectBundle>('GET', p(id)),
  create: (name: string) => request<ProjectMeta>('POST', '/api/projects', { name, format: 'carousel' }),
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
  problems: (id: string, pages: string[]) => request<{ version: number; problems: Problem[] }>('POST', `${p(id)}/problems`, { pages }),
  post: (id: string) => request<PostInfo>('GET', `${p(id)}/post`),
  savePost: (id: string, text: string) => request<PostInfo>('PUT', `${p(id)}/post`, { text }),
  export: (id: string, format: ExportFormat) => request<Exported>('POST', `${p(id)}/export`, { format }),
  acceptClaims: (id: string, partId: string[], accept = true) => request<ClaimReport>('POST', `${p(id)}/claims/accept`, { partId, accept }),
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
  chats: (id: string, words = '') => request<{ chats: ChatInfo[]; live: LiveJob | null }>('GET', `${p(id)}/chats?q=${encodeURIComponent(words)}`),
  chatPage: (id: string, chat: string, before?: number) => request<{ turns: ChatTurn[]; from: number; undone: string[] }>('GET', `${p(id)}/chats/${chat}${before === undefined ? '' : `?before=${before}`}`),
  renameChat: (id: string, chat: string, name: string) => request<ChatInfo>('PATCH', `${p(id)}/chats/${chat}`, { name }),
  binChat: (id: string, chat: string) => request<ChatInfo>('DELETE', `${p(id)}/chats/${chat}`),
  unbinChat: (id: string, chat: string) => request<ChatInfo>('POST', `${p(id)}/chats/${chat}/unbin`),
  /** The making of a carousel that waits for an answer or works, and one that a stop of the server broke off. */
  run: (id: string) => request<{ run: RunInfo | null; stopped: RunInfo | null }>('GET', `${p(id)}/runs/active`),
  saveWords: (id: string, runId: string, draft: WordsDraft) => request<unknown>('PUT', `${p(id)}/runs/${encodeURIComponent(runId)}/words`, draft),
  /** A document the content agent reads. */
  uploadFile: (id: string, file: File) => { const form = new FormData(); form.append('file', file); return request<UploadedFile>('POST', `${p(id)}/sources`, form); },
  stop: (runId: string) => request<unknown>('POST', `/api/runs/${encodeURIComponent(runId)}/cancel`),
  revert: (id: string, entryId: string) => request<OpResult & Saved>('POST', `${p(id)}/ops/${encodeURIComponent(entryId)}/revert`),
  iconSvgs: (names: string[]) => request<Record<string, string>>('GET', `/api/icons/svg?names=${names.map(encodeURIComponent).join(',')}`),
};
