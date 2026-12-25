import { apply, type ApplyOptions } from '@vb/ops';
import type { Design, OpBatch, Operation, OpResult, OpsLogEntry, ProjectMeta, SkippedOp } from '@vb/schema';
import { KeyedMutex } from './mutex.ts';
import type { SaveOptions, Storage } from './storage.ts';

const mutex = new KeyedMutex();

/** Run work on one project while no other batch, undo, redo or restore runs on it. */
export function withProjectLock<T>(store: Storage, projectId: string, fn: () => Promise<T>): Promise<T> {
  return mutex.run(`${store.root}\0${projectId}`, fn);
}

export type ApplyBatchResult =
  /** `repeated`: this batch was saved before, and its answer was lost; nothing is applied twice. */
  | { status: 200; result: OpResult; design: Design; meta: ProjectMeta; repeated?: true }
  | { status: 409; latest: Design; meta: ProjectMeta }
  | { status: 400; skipped: SkippedOp[] };

export type ApplyBatchOptions = {
  validateBlock?: ApplyOptions['validateBlock'];
  /** For reverting a change: in a user batch, `conflict` skips do not cause a 400. */
  tolerateConflicts?: boolean;
  /** false: a user batch does not lock what it touches (reverting an agent change). */
  autoLock?: boolean;
  /** Agent ops that may change what was edited by hand (see ApplyOptions). */
  asked?: ApplyOptions['asked'];
  /** What the change does to the style sheet and the slide information, when it does anything. */
  sides?: (change: { before: Design; design: Design; applied: Operation[] }) => SaveOptions['sides'] | Promise<SaveOptions['sides']>;
};

/** The answer to a batch that is already saved, or null. The version's own record covers a stop between its save and its log line. */
async function savedBefore(store: Storage, meta: ProjectMeta, batchId: string): Promise<OpResult | null> {
  const entry = (await store.readOpsLog(meta.id)).find((e) => e.batchId === batchId);
  if (entry) return { version: entry.version, applied: entry.applied, skipped: entry.skipped, entryId: entry.id };
  return (await store.versionInfo(meta.id, meta.latest))?.batchId === batchId ? { version: meta.latest, applied: [], skipped: [], entryId: null } : null;
}

/** The single "apply a batch" service: repeat and stale check, apply, save a version, log the entry. */
export function applyBatch(store: Storage, projectId: string, batch: OpBatch, opts: ApplyBatchOptions): Promise<ApplyBatchResult> {
  return withProjectLock(store, projectId, async () => {
    const meta = await store.getProject(projectId);
    const design = await store.loadDesign(projectId);
    const before = batch.batchId ? await savedBefore(store, meta, batch.batchId) : null;
    if (before) return { status: 200, result: before, design, meta, repeated: true };
    if (batch.baseVersion !== meta.head) return { status: 409, latest: design, meta };

    const out = apply(design, batch.ops, {
      author: batch.author,
      ...(opts.validateBlock ? { validateBlock: opts.validateBlock } : {}),
      ...(opts.autoLock === false ? { autoLock: false } : {}),
      ...(opts.asked ? { asked: opts.asked } : {}),
    });
    if (batch.author === 'user') {
      const blocking = out.skipped.filter((s) => !(opts.tolerateConflicts && s.reason === 'conflict'));
      if (blocking.length > 0) return { status: 400, skipped: out.skipped };
    }
    if (out.applied.length === 0) {
      return { status: 200, result: { version: meta.head, applied: [], skipped: out.skipped, entryId: null }, design, meta };
    }

    const sides = await opts.sides?.({ before: design, design: out.design, applied: out.applied });
    const saved = await store.saveVersion(projectId, out.design, { ...(sides ? { sides } : {}), author: batch.author, ...(batch.label ? { label: batch.label } : {}), ...(batch.batchId ? { batchId: batch.batchId } : {}) });
    const entryId = `e${(await store.readOpsLog(projectId)).length + 1}`;
    const entry: OpsLogEntry = {
      id: entryId, version: saved.head, baseVersion: batch.baseVersion, author: batch.author, at: new Date().toISOString(),
      ...(batch.label ? { label: batch.label } : {}), ...(batch.batchId ? { batchId: batch.batchId } : {}),
      ops: batch.ops, applied: out.applied, skipped: out.skipped, inverse: out.inverse,
    };
    await store.appendOps(projectId, entry);
    return {
      status: 200,
      result: { version: saved.head, applied: out.applied, skipped: out.skipped, entryId },
      design: { ...out.design, version: saved.head },
      meta: saved,
    };
  });
}
