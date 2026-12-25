import type { Asset, Design, OpsLogEntry, ProjectMeta } from '@vb/schema';

export class PathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PathError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export type VersionInfo = { version: number; at: string; author: 'user' | 'agent'; label?: string; batchId?: string };

/** The only writer of files. Every method validates project ids and relative paths. */
export interface Storage {
  root: string;
  listProjects(): Promise<ProjectMeta[]>;
  /** Every project with the time of its last change, newest change first. */
  listRecent(): Promise<{ meta: ProjectMeta; changedAt: string }[]>;
  createProject(input: { name: string; design: Design }): Promise<ProjectMeta>;
  getProject(id: string): Promise<ProjectMeta>;
  loadDesign(id: string): Promise<Design>;
  saveVersion(id: string, design: Design, opts: { author: 'user' | 'agent'; label?: string; batchId?: string }): Promise<ProjectMeta>;
  undo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  redo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  listVersions(id: string): Promise<VersionInfo[]>;
  /** Who made a version, when and why; null when nothing was noted. */
  versionInfo(id: string, n: number): Promise<VersionInfo | null>;
  loadVersion(id: string, n: number): Promise<Design>;
  restoreVersion(id: string, n: number): Promise<{ meta: ProjectMeta; design: Design }>;
  appendOps(id: string, entry: OpsLogEntry): Promise<void>;
  readOpsLog(id: string): Promise<OpsLogEntry[]>;
  saveAsset(
    id: string,
    files: { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp' },
    meta: Pick<Asset, 'mime' | 'width' | 'height' | 'brightness' | 'rights' | 'prompt' | 'alt'>,
  ): Promise<Asset>;
  listAssets(id: string): Promise<Record<string, Asset>>;
  writeProjectFile(id: string, rel: string, data: string | Buffer): Promise<void>;
  readProjectFile(id: string, rel: string): Promise<Buffer | null>;
  appendProjectLine(id: string, rel: string, value: unknown): Promise<void>;
  readWorkspaceFile(rel: string): Promise<Buffer | null>;
  resolveFile(rel: string): string;
}
