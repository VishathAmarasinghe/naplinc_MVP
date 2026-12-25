import type { Asset, BrandKit, ClaimReport, CopyChange, CopySheet, Design, Engine, Fact, OpBatch, OpResult, OpsLogEntry, PaletteColors, PostTemplateCard, ProjectMeta, RecentWork, RunEvent, TemplateSearch } from '@vb/schema';

export class ApiError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super(typeof body === 'object' && body && 'message' in body ? String((body as { message: unknown }).message) : `HTTP ${status}`);
    this.name = 'ApiError';
  }
}

/** A server that cannot be reached is an ApiError with status 0. */
async function reach(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch (e) {
    throw new ApiError(0, { message: `No connection to the server (${e instanceof Error ? e.message : String(e)})` });
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await reach(path, {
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
export type OpsResponse = OpResult & MetaAndDesign;

export type ExportFile = { pageId: string; name: string; url: string };

export type ChatEntry = { role: 'user' | 'assistant'; text: string; at: string; runId: string };
/** One model call of a run, as the server's trace.jsonl records it. */
export type TraceRow = {
  at: string; node: string; branch?: string; promptVersion: string; model: string;
  inputTokens: number; cachedInputTokens: number; outputTokens: number; usd: number; ms: number; error?: string; attempt: number;
};
export type ShotInfo = { name: string; pageId: string };

/** The interrupt a generation run waits on, as the server sends it (see @vb/agent interrupts.ts). */
export type QuestionData = { question: string; reason: string };
export type BriefFact = { id: string; claim: string; quote: string; sourceId: string; approved: boolean; conflictsWith?: string[] };
export type ApproveBriefData = {
  brief: { audience: string; coreMessage: string; angle: string; tone: string };
  facts: BriefFact[];
  conflicts: { factIds: string[]; note: string; preferredFactId: string }[];
  dropped: { claim: string; reason: string }[];
  sources: { id: string; label: string; publisher: string | null; url: string | null }[];
};
/** status: ready, ready_after_fix, fallback, needs_fix, failed or running; rounds: fix rounds it took. */
export type ConceptCard = { id: string; idea: string; strategy: string; /** family · theme · bold move (vb4 P2.1). */ direction?: string; status: string; rounds?: number; thumbnail: string; reason?: string };
export type PickConceptData = { concepts: ConceptCard[] };
/**
 * The words card of the two agents (@vb/agent approveCopyPayload): the words, the facts behind them, what is still wrong
 * (`open`), what changed since the user's last look, and the content agent's letter to the designer.
 */
export type ApproveCopyData = {
  copy: CopySheet; facts: Fact[]; conflicts: { factIds: string[]; note: string; preferredFactId: string }[]; dropped: { claim: string; reason: string }[];
  open: string[]; changes: CopyChange[]; message: string | null;
  sources: { id: string; label: string; publisher: string | null; url: string | null }[];
};
export type RunInterrupt =
  | { kind: 'question'; data: QuestionData }
  | { kind: 'approve_brief'; data: ApproveBriefData }
  | { kind: 'approve_copy'; data: ApproveCopyData }
  | { kind: 'pick_concept'; data: PickConceptData };
/** `engine` is 'team' for the two agents; `polishing`: the draft the designer polishes after the pick. */
export type RunRecord = { runId: string; projectId: string; status: string; interrupt?: RunInterrupt; mode: string; engine?: 'team'; polishing?: string; restarts?: number; updatedAt?: string };
export type CopyEdit = { id: string; text: string };
export type ResumeValue =
  | { kind: 'question'; answer: string | null }
  | { kind: 'approve_brief'; brief: { audience: string; coreMessage: string }; facts: { id: string; approved: boolean; claim: string }[] }
  | { kind: 'approve_copy'; action: 'approve'; version: number; edits: CopyEdit[] }
  | { kind: 'approve_copy'; action: 'change'; version: number; edits: CopyEdit[]; comment: string }
  | { kind: 'pick_concept'; action: 'pick'; conceptId: string; designHash?: string }
  | { kind: 'pick_concept'; action: 'more' };
export type { Engine };
export type ConceptPreview = { concept: { id: string; idea: string }; design: Design | null; designHash: string | null; checks: unknown };

/** Colours the user saved, for every post. */
export type OwnPalette = { slug: string; name: string; colors: PaletteColors };
/** `use`: a colour that reads there; null when only a calmer ground helps. `words`: only the words in the accent colour are the trouble. */
export type HardToRead = { pageId: string; nodeId: string; name: string; message: string; use: string | null; words?: string };

const p = (id: string) => `/api/projects/${encodeURIComponent(id)}`;
const run = (id: string, runId: string) => `${p(id)}/runs/${encodeURIComponent(runId)}`;

/** One typed function per server endpoint; each throws ApiError on a non-2xx response. */
export const api = {
  listProjects: () => request<ProjectMeta[]>('GET', '/api/projects'),
  recentWorks: (bin = false) => request<RecentWork[]>('GET', `/api/projects/recent${bin ? '?bin=1' : ''}`),
  rename: (id: string, name: string) => request<ProjectMeta>('PATCH', p(id), { name }),
  copy: (id: string) => request<ProjectMeta>('POST', `${p(id)}/copy`, {}),
  /** Into the bin, for BIN_DAYS. 409 while the agents work on it. */
  bin: (id: string) => request<ProjectMeta>('DELETE', p(id)),
  unbin: (id: string) => request<ProjectMeta>('POST', `${p(id)}/unbin`),
  palettes: () => request<OwnPalette[]>('GET', '/api/palettes'),
  savePalette: (name: string, colors: PaletteColors) => request<OwnPalette[]>('POST', '/api/palettes', { name, colors }),
  removePalette: (slug: string) => request<OwnPalette[]>('DELETE', `/api/palettes/${encodeURIComponent(slug)}`),
  /** The texts that are hard to read on what is drawn behind them, by the pixels. */
  reading: (id: string) => request<{ version: number; texts: HardToRead[] }>('POST', `${p(id)}/reading`, {}),
  createProject: (input: { name: string; format: 'single' | 'carousel'; design?: Design }) => request<ProjectMeta>('POST', '/api/projects', input),
  getProject: (id: string) => request<ProjectBundle>('GET', p(id)),
  applyOps: (id: string, batch: OpBatch) => request<OpsResponse>('POST', `${p(id)}/ops`, batch),
  /** `from`: the version it steps away from, so a repeated request does not take a second step. */
  step: (id: string, action: 'undo' | 'redo', from: number) => request<MetaAndDesign>('POST', `${p(id)}/${action}`, { from }),
  listVersions: (id: string) => request<VersionInfo[]>('GET', `${p(id)}/versions`),
  versionPicture: (id: string, n: number) => `${p(id)}/versions/${n}/picture`,
  restoreVersion: (id: string, n: number) => request<MetaAndDesign>('POST', `${p(id)}/versions/${n}/restore`),
  listOps: (id: string) => request<OpsLogEntry[]>('GET', `${p(id)}/ops`),
  revertEntry: (id: string, entryId: string) => request<OpsResponse>('POST', `${p(id)}/ops/${encodeURIComponent(entryId)}/revert`),
  /** Multipart upload; the server checks the type and size and strips metadata. */
  uploadAsset: async (id: string, file: File): Promise<Asset> => {
    const form = new FormData();
    form.append('file', file);
    const res = await reach(`${p(id)}/assets`, { method: 'POST', body: form });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data);
    return data as Asset;
  },
  getChat: (id: string) => request<ChatEntry[]>('GET', `${p(id)}/chat`),
  runEvents: (id: string, runId: string) => request<RunEvent[]>('GET', `${run(id, runId)}/events`),
  runTrace: (id: string, runId: string) => request<TraceRow[]>('GET', `${run(id, runId)}/trace`),
  runShots: (id: string, runId: string) => request<ShotInfo[]>('GET', `${run(id, runId)}/shots`),
  shotUrl: (id: string, runId: string, name: string) => `${run(id, runId)}/shots/${encodeURIComponent(name)}`,
  /** `stopped`: a two-agent run a server stop broke off; it can continue (POST /api/runs/:id/continue, streamed). */
  activeRun: (id: string) => request<{ run: RunRecord | null; stopped?: RunRecord | null }>('GET', `${p(id)}/runs/active`),
  conceptPreview: (id: string, conceptId: string) => request<ConceptPreview>('GET', `${p(id)}/concepts/${encodeURIComponent(conceptId)}`),
  cancelRun: (runId: string) => request<RunRecord>('POST', `/api/runs/${encodeURIComponent(runId)}/cancel`),
  /** "Stop and keep this": the designer stops polishing and the run saves the best version it has. */
  finishPolish: (runId: string) => request<{ ok: true }>('POST', `/api/runs/${encodeURIComponent(runId)}/finish-polish`),
  /** Checks the words of the saved design against the facts; only texts that changed since the last check are asked about. */
  checkClaims: (id: string) => request<ClaimReport>('POST', `${p(id)}/claims`),
  acceptClaim: (id: string, partId: string, accept: boolean) => request<ClaimReport>('POST', `${p(id)}/claims/accept`, { partId, accept }),
  /** 409 claims_open with the report while a text is overstated or unsupported. */
  exportPng: (id: string) => request<{ version: number; files: ExportFile[] }>('POST', `${p(id)}/export`, { format: 'png' }),
  templates: () => request<PostTemplateCard[]>('GET', '/api/templates/gallery'),
  /** Asks OpenAI for one small embedding: only on the user's Enter, never while typing. */
  searchTemplates: (text: string) => request<TemplateSearch>('POST', '/api/templates/gallery/search', { text }),
  startFromTemplate: (slug: string, name: string) => request<ProjectMeta>('POST', `/api/templates/${encodeURIComponent(slug)}/start`, { name }),
  getBrand: () => request<BrandKit>('GET', '/api/brand'),
  searchIcons: (q: string, limit = 24) => request<{ name: string; score: number }[]>('GET', `/api/icons/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  iconSvgs: (names: string[]) => request<Record<string, string>>('GET', `/api/icons/svg?names=${names.map(encodeURIComponent).join(',')}`),
};
