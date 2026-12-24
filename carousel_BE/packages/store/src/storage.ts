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

export type VersionInfo = { version: number; at: string; author: 'user' | 'agent'; label?: string };

/** The only writer of files. Every method validates project ids and relative paths. */
export interface Storage {
  root: string;
  listProjects(): Promise<ProjectMeta[]>;
  createProject(input: { name: string; design: Design }): Promise<ProjectMeta>;
  getProject(id: string): Promise<ProjectMeta>;
  loadDesign(id: string): Promise<Design>;
  saveVersion(id: string, design: Design, opts: { author: 'user' | 'agent'; label?: string }): Promise<ProjectMeta>;
  undo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  redo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  listVersions(id: string): Promise<VersionInfo[]>;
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
  /** For what belongs to the user and not to one project (their recent looks). */
  writeWorkspaceFile(rel: string, data: string | Buffer): Promise<void>;
  resolveFile(rel: string): string;
}
