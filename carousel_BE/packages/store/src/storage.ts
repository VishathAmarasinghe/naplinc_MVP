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

/**
 * What belongs to a version beside its design: the style sheet its slides share, what each slide was made from, and the text of the post. A
 * version names the version that wrote each of them, so undo, redo and restore bring back all of it together.
 */
export const SIDES = ['styles', 'slides', 'post'] as const;
export type Side = (typeof SIDES)[number];
/** Per side the version whose file holds it; 0 is the file from before sides had versions. */
export type SideVersions = Partial<Record<Side, number>>;

export type VersionInfo = { version: number; at: string; author: 'user' | 'agent'; label?: string; batchId?: string; sides?: SideVersions };
export type SaveOptions = { author: 'user' | 'agent'; label?: string; batchId?: string; /** New contents (JSON, the post as plain text); a side left out stays as it was. */ sides?: Partial<Record<Side, string>> };

/** The only writer of files. Every method validates project ids and relative paths. */
export interface Storage {
  root: string;
  /** The last edited first, each with its `updatedAt`. Without the bin, unless `bin` asks for it alone. */
  listProjects(opts?: { bin?: boolean }): Promise<ProjectMeta[]>;
  createProject(input: { name: string; design: Design }): Promise<ProjectMeta>;
  getProject(id: string): Promise<ProjectMeta>;
  renameProject(id: string, name: string): Promise<ProjectMeta>;
  /** The carousel as it is now, with its pictures and sources; without its versions, runs and chat. */
  copyProject(id: string, name: string): Promise<ProjectMeta>;
  /** Puts a project into the bin or takes it out. */
  binProject(id: string, inBin: boolean): Promise<ProjectMeta>;
  /** Removes what has been in the bin since before `before` for good; gives the ids. */
  emptyBin(before: Date): Promise<string[]>;
  loadDesign(id: string): Promise<Design>;
  saveVersion(id: string, design: Design, opts: SaveOptions): Promise<ProjectMeta>;
  /** The style sheet or slide information that belongs to a version (default: the current one). */
  readSide(id: string, side: Side, version?: number): Promise<Buffer | null>;
  undo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  redo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  listVersions(id: string): Promise<VersionInfo[]>;
  versionInfo(id: string, n: number): Promise<VersionInfo | null>;
  loadVersion(id: string, n: number): Promise<Design>;
  restoreVersion(id: string, n: number): Promise<{ meta: ProjectMeta; design: Design }>;
  appendOps(id: string, entry: OpsLogEntry): Promise<void>;
  readOpsLog(id: string): Promise<OpsLogEntry[]>;
  saveAsset(
    id: string,
    files: { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp' },
    meta: Pick<Asset, 'mime' | 'width' | 'height' | 'brightness' | 'rights' | 'prompt' | 'alt' | 'from'>,
  ): Promise<Asset>;
  listAssets(id: string): Promise<Record<string, Asset>>;
  writeProjectFile(id: string, rel: string, data: string | Buffer): Promise<void>;
  readProjectFile(id: string, rel: string): Promise<Buffer | null>;
  appendProjectLine(id: string, rel: string, value: unknown): Promise<void>;
  removeProjectFile(id: string, rel: string): Promise<void>;
  readWorkspaceFile(rel: string): Promise<Buffer | null>;
  /** For what belongs to the user and not to one project (their recent looks). */
  writeWorkspaceFile(rel: string, data: string | Buffer): Promise<void>;
  resolveFile(rel: string): string;
}
