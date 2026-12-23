import { apply, type ApplyOptions } from '@vb/ops';
import type { Design, OpBatch, OpResult, OpsLogEntry, SkippedOp } from '@vb/schema';
import { KeyedMutex } from './mutex.ts';
import type { Storage } from './storage.ts';

const mutex = new KeyedMutex();

/** Run work on one project while no other batch, undo, redo or restore runs on it. */
export function withProjectLock<T>(store: Storage, projectId: string, fn: () => Promise<T>): Promise<T> {
  return mutex.run(`${store.root}\0${projectId}`, fn);
}

export type ApplyBatchResult =
  | { status: 200; result: OpResult; design: Design }
  | { status: 409; latest: Design }
  | { status: 400; skipped: SkippedOp[] };

export type ApplyBatchOptions = {
  validateBlock?: ApplyOptions['validateBlock'];
  /** For reverting a change: in a user batch, `conflict` skips do not cause a 400. */
  tolerateConflicts?: boolean;
  /** false: a user batch does not lock what it touches (reverting an agent change). */
  autoLock?: boolean;
};

/** The single "apply a batch" service: stale check, apply, save a version, log the entry. */
export function applyBatch(store: Storage, projectId: string, batch: OpBatch, opts: ApplyBatchOptions): Promise<ApplyBatchResult> {
  return withProjectLock(store, projectId, async () => {
    const meta = await store.getProject(projectId);
    const design = await store.loadDesign(projectId);
    if (batch.baseVersion !== meta.head) return { status: 409, latest: design };

    const out = apply(design, batch.ops, {
      author: batch.author,
      ...(opts.validateBlock ? { validateBlock: opts.validateBlock } : {}),
      ...(opts.autoLock === false ? { autoLock: false } : {}),
    });
    if (batch.author === 'user') {
      const blocking = out.skipped.filter((s) => !(opts.tolerateConflicts && s.reason === 'conflict'));
      if (blocking.length > 0) return { status: 400, skipped: out.skipped };
    }
    if (out.applied.length === 0) {
      return { status: 200, result: { version: meta.head, applied: [], skipped: out.skipped, entryId: null }, design };
    }

    const saved = await store.saveVersion(projectId, out.design, { author: batch.author, ...(batch.label ? { label: batch.label } : {}) });
    const entryId = `e${(await store.readOpsLog(projectId)).length + 1}`;
    const entry: OpsLogEntry = {
      id: entryId, version: saved.head, baseVersion: batch.baseVersion, author: batch.author, at: new Date().toISOString(),
      ...(batch.label ? { label: batch.label } : {}),
      ops: batch.ops, applied: out.applied, skipped: out.skipped, inverse: out.inverse,
    };
    await store.appendOps(projectId, entry);
    return {
      status: 200,
      result: { version: saved.head, applied: out.applied, skipped: out.skipped, entryId },
      design: { ...out.design, version: saved.head },
    };
  });
}
