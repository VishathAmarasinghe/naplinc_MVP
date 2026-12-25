import { randomBytes } from 'node:crypto';
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { AssetSchema, DesignSchema, ProjectMetaSchema, type Asset, type Design, type OpsLogEntry, type ProjectMeta } from '@vb/schema';
import { appendLine, readIfExists, writeFileAtomic, writeJsonAtomic } from './atomic.ts';
import { assertProjectId, inside, slug, versionFile, versionMetaFile } from './paths.ts';
import { KeyedMutex } from './mutex.ts';
import { NotFoundError, SIDES, type SaveOptions, type Side, type SideVersions, type Storage, type VersionInfo } from './storage.ts';

const PROJECT_DIRS = ['versions', 'source', 'concepts', 'assets', 'exports', 'runs', 'checks'];

const sideFile = (side: Side, version: number) => `source/${side}/${version}.${side === 'post' ? 'txt' : 'json'}`;
/** Where a side was kept before every version had its own. */
const OLD_SIDE: Record<Side, string> = { styles: 'source/style.json', slides: 'source/slides.json', post: 'source/post.txt' };

/**
 * Project folders under `<root>/projects/<id>/`. Write order for a new version: `versions/NNNN.json`,
 * its `.meta.json`, `design.json`, then `project.json` last. The design is always loaded from the
 * version file `project.json` names, so a crash before `project.json` is written leaves the old head.
 */
export class FileStore implements Storage {
  private readonly assetLock = new KeyedMutex();

  constructor(readonly root: string) {}

  private projectDir(id: string): string {
    assertProjectId(id);
    return join(this.root, 'projects', id);
  }

  private file(id: string, rel: string): string {
    return inside(this.projectDir(id), rel);
  }

  private async writeMeta(meta: ProjectMeta): Promise<void> {
    await writeJsonAtomic(this.file(meta.id, 'project.json'), meta);
  }

  async listProjects(opts: { bin?: boolean } = {}): Promise<ProjectMeta[]> {
    let names: string[];
    try {
      names = await readdir(join(this.root, 'projects'));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    const metas: ProjectMeta[] = [];
    for (const name of names) {
      const buf = /^[a-z0-9-]{1,64}$/.test(name) ? await readIfExists(join(this.root, 'projects', name, 'project.json')) : null;
      const parsed = buf ? ProjectMetaSchema.safeParse(JSON.parse(buf.toString())) : null;
      if (!parsed?.success || !!parsed.data.deletedAt !== !!opts.bin) continue;
      const meta = parsed.data;
      metas.push(meta.updatedAt ? meta : { ...meta, updatedAt: (await this.versionInfo(meta.id, meta.head))?.at || meta.createdAt });
    }
    return metas.sort((a, b) => b.updatedAt!.localeCompare(a.updatedAt!) || a.id.localeCompare(b.id));
  }

  async createProject(input: { name: string; design: Design }): Promise<ProjectMeta> {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const suffix = [...randomBytes(6)].map((b) => alphabet[b % alphabet.length]).join('');
    const id = `${slug(input.name)}-${suffix}`;
    const dir = this.projectDir(id);
    for (const d of PROJECT_DIRS) await mkdir(join(dir, d), { recursive: true });
    const design = DesignSchema.parse({ ...structuredClone(input.design), version: 1 });
    const at = new Date().toISOString();
    await writeJsonAtomic(this.file(id, `versions/${versionFile(1)}`), design);
    await writeJsonAtomic(this.file(id, `versions/${versionMetaFile(1)}`), { version: 1, at, author: 'user', label: 'Created' } satisfies VersionInfo);
    await writeJsonAtomic(this.file(id, 'design.json'), design);
    const meta: ProjectMeta = { id, name: input.name, createdAt: at, head: 1, latest: 1, undo: [], redo: [], updatedAt: at };
    await this.writeMeta(meta);
    return meta;
  }

  private async changeMeta(id: string, change: (meta: ProjectMeta) => ProjectMeta): Promise<ProjectMeta> {
    const next = ProjectMetaSchema.parse(change(await this.getProject(id)));
    await this.writeMeta(next);
    return next;
  }

  renameProject(id: string, name: string): Promise<ProjectMeta> {
    return this.changeMeta(id, (m) => ({ ...m, name, updatedAt: new Date().toISOString() }));
  }

  async copyProject(id: string, name: string): Promise<ProjectMeta> {
    const design = await this.loadDesign(id);
    const copy = await this.createProject({ name, design });
    // The copy starts with one version of its own, so what belonged to the numbers of the old one stays behind.
    const old = SIDES.map((side) => this.file(id, `source/${side}`));
    for (const dir of ['assets', 'source']) {
      await cp(this.file(id, dir), this.file(copy.id, dir), { recursive: true, filter: (from) => !old.includes(from) }).catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT') throw e; });
    }
    for (const side of SIDES) {
      const now = await this.readSide(id, side);
      if (now) await writeFileAtomic(this.file(copy.id, OLD_SIDE[side]), now);
    }
    return copy;
  }

  binProject(id: string, inBin: boolean): Promise<ProjectMeta> {
    return this.changeMeta(id, ({ deletedAt, ...m }) => (inBin ? { ...m, deletedAt: deletedAt ?? new Date().toISOString() } : m));
  }

  async emptyBin(before: Date): Promise<string[]> {
    const old = (await this.listProjects({ bin: true })).filter((m) => new Date(m.deletedAt!).getTime() < before.getTime());
    for (const m of old) await rm(this.projectDir(m.id), { recursive: true, force: true });
    return old.map((m) => m.id);
  }

  private async versionNumbers(id: string): Promise<number[]> {
    const files = await readdir(this.file(id, 'versions')).catch(() => [] as string[]);
    return files.map((f) => /^(\d{4})\.json$/.exec(f)).filter((m): m is RegExpExecArray => !!m).map((m) => Number(m[1])).sort((a, b) => a - b);
  }

  async getProject(id: string): Promise<ProjectMeta> {
    const buf = await readIfExists(this.file(id, 'project.json'));
    if (!buf) throw new NotFoundError(`project ${id} not found`);
    const meta = ProjectMetaSchema.parse(JSON.parse(buf.toString()));
    if (await readIfExists(this.file(id, `versions/${versionFile(meta.head)}`))) return meta;
    const existing = await this.versionNumbers(id);
    const fallback = existing[existing.length - 1];
    if (fallback === undefined) throw new NotFoundError(`project ${id} has no versions`);
    console.warn(`[store] project ${id}: head version ${meta.head} is missing; using version ${fallback}`);
    const keep = new Set(existing);
    return { ...meta, head: fallback, latest: Math.max(meta.latest, fallback), undo: meta.undo.filter((n) => keep.has(n) && n !== fallback), redo: meta.redo.filter((n) => keep.has(n)) };
  }

  async loadVersion(id: string, n: number): Promise<Design> {
    if (!Number.isInteger(n) || n < 1) throw new NotFoundError(`version ${n} not found`);
    const buf = await readIfExists(this.file(id, `versions/${versionFile(n)}`));
    if (!buf) throw new NotFoundError(`version ${n} of ${id} not found`);
    return DesignSchema.parse(JSON.parse(buf.toString()));
  }

  async loadDesign(id: string): Promise<Design> {
    const meta = await this.getProject(id);
    return this.loadVersion(id, meta.head);
  }

  /** Which files hold what belongs to a version. One saved before versions knew this: the newest style sheet on the way to it. */
  private async sidesOf(id: string, meta: ProjectMeta, n: number): Promise<SideVersions> {
    const known = (await this.versionInfo(id, n))?.sides;
    if (known) return known;
    const way = n === meta.head ? [n, ...[...meta.undo].reverse()] : Array.from({ length: n }, (_, i) => n - i);
    const newest = async (side: Side) => {
      for (const v of way) if (await readIfExists(this.file(id, sideFile(side, v)))) return v;
      return 0;
    };
    return { styles: await newest('styles'), slides: await newest('slides'), post: await newest('post') };
  }

  async readSide(id: string, side: Side, version?: number): Promise<Buffer | null> {
    const meta = await this.getProject(id);
    const v = (await this.sidesOf(id, meta, version ?? meta.head))[side];
    return (v ? await readIfExists(this.file(id, sideFile(side, v))) : null) ?? readIfExists(this.file(id, OLD_SIDE[side]));
  }

  async saveVersion(id: string, design: Design, opts: SaveOptions): Promise<ProjectMeta> {
    return this.writeVersion(await this.getProject(id), design, opts);
  }

  /** `like`: the version whose sides the new one keeps (default: the current one). */
  private async writeVersion(meta: ProjectMeta, design: Design, opts: SaveOptions, like = meta.head): Promise<ProjectMeta> {
    const { id } = meta;
    const n = meta.latest + 1;
    const sides = { ...(await this.sidesOf(id, meta, like)) };
    for (const side of SIDES) {
      const data = opts.sides?.[side];
      if (data === undefined) continue;
      await writeFileAtomic(this.file(id, sideFile(side, n)), data);
      sides[side] = n;
    }
    const saved = DesignSchema.parse({ ...structuredClone(design), version: n });
    const info: VersionInfo = { version: n, at: new Date().toISOString(), author: opts.author, ...(opts.label ? { label: opts.label } : {}), ...(opts.batchId ? { batchId: opts.batchId } : {}), sides };
    await writeJsonAtomic(this.file(id, `versions/${versionFile(n)}`), saved);
    await writeJsonAtomic(this.file(id, `versions/${versionMetaFile(n)}`), info);
    await writeJsonAtomic(this.file(id, 'design.json'), saved);
    const next: ProjectMeta = { ...meta, head: n, latest: n, undo: [...meta.undo, meta.head], redo: [], updatedAt: info.at };
    await this.writeMeta(next);
    return next;
  }

  private async moveHead(id: string, from: 'undo' | 'redo'): Promise<{ meta: ProjectMeta; design: Design } | null> {
    const meta = await this.getProject(id);
    const stack = [...meta[from]];
    const target = stack.pop();
    if (target === undefined) return null;
    const design = await this.loadVersion(id, target);
    const other = from === 'undo' ? 'redo' : 'undo';
    const next: ProjectMeta = { ...meta, head: target, [from]: stack, [other]: [...meta[other], meta.head], updatedAt: new Date().toISOString() };
    await writeJsonAtomic(this.file(id, 'design.json'), design);
    await this.writeMeta(next);
    return { meta: next, design };
  }

  undo(id: string) {
    return this.moveHead(id, 'undo');
  }

  redo(id: string) {
    return this.moveHead(id, 'redo');
  }

  async listVersions(id: string): Promise<VersionInfo[]> {
    const meta = await this.getProject(id);
    const out: VersionInfo[] = [];
    for (const n of await this.versionNumbers(id)) {
      if (n > meta.latest) continue; // orphan from an interrupted save
      out.push((await this.versionInfo(id, n)) ?? { version: n, at: '', author: 'user' });
    }
    return out;
  }

  async versionInfo(id: string, n: number): Promise<VersionInfo | null> {
    const buf = await readIfExists(this.file(id, `versions/${versionMetaFile(n)}`));
    return buf ? (JSON.parse(buf.toString()) as VersionInfo) : null;
  }

  async restoreVersion(id: string, n: number): Promise<{ meta: ProjectMeta; design: Design }> {
    const old = await this.loadVersion(id, n);
    const meta = await this.writeVersion(await this.getProject(id), old, { author: 'user', label: `Restored version ${n}` }, n);
    return { meta, design: await this.loadVersion(id, meta.head) };
  }

  async appendOps(id: string, entry: OpsLogEntry): Promise<void> {
    await appendLine(this.file(id, 'ops.jsonl'), entry);
  }

  async readOpsLog(id: string): Promise<OpsLogEntry[]> {
    const buf = await readIfExists(this.file(id, 'ops.jsonl'));
    if (!buf) return [];
    return buf.toString().split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as OpsLogEntry);
  }

  async listAssets(id: string): Promise<Record<string, Asset>> {
    await this.getProject(id);
    const buf = await readIfExists(this.file(id, 'assets/meta.json'));
    if (!buf) return {};
    const raw = JSON.parse(buf.toString()) as Record<string, unknown>;
    const out: Record<string, Asset> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = AssetSchema.parse(v);
    return out;
  }

  /** One at a time per project: two pictures made at once each get their own id. */
  async saveAsset(
    id: string,
    files: { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp' },
    meta: Pick<Asset, 'mime' | 'width' | 'height' | 'brightness' | 'rights' | 'prompt' | 'alt' | 'from'>,
  ): Promise<Asset> {
    return this.assetLock.run(id, () => this.writeAsset(id, files, meta));
  }

  private async writeAsset(id: string, files: Parameters<Storage['saveAsset']>[1], meta: Parameters<Storage['saveAsset']>[2]): Promise<Asset> {
    const assets = await this.listAssets(id);
    const max = Object.keys(assets).reduce((m, k) => Math.max(m, Number(/^a(\d+)$/.exec(k)?.[1] ?? 0)), 0);
    const assetId = `a${max + 1}`;
    const asset = AssetSchema.parse({
      id: assetId, file: `${assetId}.${files.ext}`, preview: `${assetId}.preview.${files.ext}`,
      mime: meta.mime, width: meta.width, height: meta.height, brightness: meta.brightness, createdAt: new Date().toISOString(),
      ...(meta.rights ? { rights: meta.rights } : {}), ...(meta.prompt ? { prompt: meta.prompt } : {}), ...(meta.alt ? { alt: meta.alt } : {}), ...(meta.from ? { from: meta.from } : {}),
    });
    await writeFileAtomic(this.file(id, `assets/${asset.file}`), files.original);
    await writeFileAtomic(this.file(id, `assets/${asset.preview}`), files.preview);
    await writeJsonAtomic(this.file(id, 'assets/meta.json'), { ...assets, [assetId]: asset });
    return asset;
  }

  async writeProjectFile(id: string, rel: string, data: string | Buffer): Promise<void> {
    const file = this.file(id, rel);
    await this.getProject(id);
    await writeFileAtomic(file, data);
  }

  async readProjectFile(id: string, rel: string): Promise<Buffer | null> {
    return readIfExists(this.file(id, rel));
  }

  async appendProjectLine(id: string, rel: string, value: unknown): Promise<void> {
    const file = this.file(id, rel);
    await this.getProject(id);
    await appendLine(file, value);
  }

  async removeProjectFile(id: string, rel: string): Promise<void> {
    await rm(this.file(id, rel), { force: true });
  }

  async readWorkspaceFile(rel: string): Promise<Buffer | null> {
    return readIfExists(this.resolveFile(rel));
  }

  async writeWorkspaceFile(rel: string, data: string | Buffer): Promise<void> {
    await writeFileAtomic(this.resolveFile(rel), data);
  }

  resolveFile(rel: string): string {
    return inside(this.root, rel);
  }
}
