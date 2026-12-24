import { MAX_GENERATED_IMAGES } from '@vb/schema';
import type { BranchPicture } from '../../graph/types.ts';
import type { Runtime } from '../../runtime.ts';
import type { Storage } from '@vb/store';

/**
 * The pictures of a run, counted in one place for all its drafts: two drafts cannot both take the last one, and a tool
 * call that runs again after a crash gets the picture it already paid for.
 */
type Slot = { made?: BranchPicture };
/** By the store, not the runtime: each step of a run may have a runtime of its own (look.ts). */
const slots = new WeakMap<Storage, Map<string, Promise<Map<string, Slot>>>>();

const fileOf = (runId: string) => `runs/${runId}/pictures.json`;

function slotsOf(rt: Runtime, projectId: string, runId: string): Promise<Map<string, Slot>> {
  let runs = slots.get(rt.store);
  if (!runs) slots.set(rt.store, runs = new Map());
  let mine = runs.get(runId);
  if (!mine) {
    mine = rt.store.readProjectFile(projectId, fileOf(runId)).then((buf) => new Map(Object.entries(buf ? (JSON.parse(buf.toString('utf8')) as Record<string, Slot>) : {})));
    runs.set(runId, mine);
  }
  return mine;
}

export async function picturesLeft(rt: Runtime, projectId: string, runId: string): Promise<number> {
  return rt.models.canMakeImages ? Math.max(0, MAX_GENERATED_IMAGES - (await slotsOf(rt, projectId, runId)).size) : 0;
}

/** Makes the picture of one tool call, once. Null when the run has no picture left. A failed one gives its place back. */
export async function pictureOnce(rt: Runtime, projectId: string, runId: string, callId: string, make: () => Promise<BranchPicture>): Promise<BranchPicture | null> {
  const mine = await slotsOf(rt, projectId, runId);
  const before = mine.get(callId)?.made;
  if (before) return before;
  if (!rt.models.canMakeImages || (!mine.has(callId) && mine.size >= MAX_GENERATED_IMAGES)) return null;
  // Taken before anything is waited for, so a draft beside this one sees it.
  mine.set(callId, {});
  let made: BranchPicture | undefined;
  try {
    made = await make();
  } finally {
    if (made?.assetId) mine.set(callId, { made });
    else mine.delete(callId);
  }
  await rt.store.writeProjectFile(projectId, fileOf(runId), JSON.stringify(Object.fromEntries([...mine].filter(([, s]) => s.made)), null, 2));
  return made;
}
