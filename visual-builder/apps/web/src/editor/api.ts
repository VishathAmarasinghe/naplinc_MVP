import type { Asset, OpBatch, OpResult, ProjectMeta, SkippedOp, Design } from '@vb/schema';
import { api as server, ApiError, type HardToRead, type OpsResponse, type ProjectBundle } from '../api.ts';

/** What the editor asks of the server. */
export { ApiError };
/** Lines of a style sheet that parts snap to. A post has none of its own, so the usual ones hold. */
export type SheetLines = { margin: number; titleTop: number; /** Text sizes by job (`title`, `body`, …). */ sizes?: Record<string, number> };
export type Saved = { meta: ProjectMeta; design: Design };
export type StaleBody = { error: 'stale'; latest: Design; meta: ProjectMeta };
export type RefusedBody = { error: 'invalid'; skipped: SkippedOp[] };
export type { HardToRead, ProjectBundle };

/** What the last saved batch did, for those who wait for it. */
let last: OpResult | null = null;
export const lastSaved = (): OpResult | null => last;

export const api = {
  getProject: server.getProject,
  async applyOps(id: string, batch: OpBatch): Promise<OpsResponse> {
    const res = await server.applyOps(id, batch);
    const { design: _design, meta: _meta, ...result } = res;
    last = result;
    return res;
  },
  /** `from`: the version it steps away from, so a repeated request does not take a second step. */
  step: server.step,
  versions: server.listVersions,
  versionPicture: server.versionPicture,
  restore: server.restoreVersion,
  upload: (id: string, file: File): Promise<Asset> => server.uploadAsset(id, file),
  findIcons: (q: string) => server.searchIcons(q, 48),
  iconSvgs: server.iconSvgs,
  reading: server.reading,
};
