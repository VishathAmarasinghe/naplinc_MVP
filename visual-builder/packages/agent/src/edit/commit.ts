import { validateBlockData } from '@vb/blocks';
import type { OpResult } from '@vb/schema';
import { applyBatch } from '@vb/store';
import type { Runtime } from '../runtime.ts';
import type { Draft } from './draft.ts';

/**
 * Save every op of the message as one version (author agent). On 409 the same ops are applied once more to the latest
 * version; a second 409 throws. Afterwards the draft is based on the saved design with nothing pending.
 */
export async function commitDraft(rt: Runtime, draft: Draft, args: { label: string }): Promise<OpResult | null> {
  const ops = draft.ops;
  if (!ops.length) return null;
  const batch = (baseVersion: number) => applyBatch(rt.store, draft.projectId, { baseVersion, author: 'agent', ops, label: args.label }, { validateBlock: validateBlockData });
  let res = await batch(draft.base.version);
  if (res.status === 409) res = await batch(res.latest.version);
  if (res.status === 409) throw new Error('commitDraft: the design changed twice while saving; try again');
  if (res.status === 400) throw new Error('commitDraft: the batch was rejected');
  draft.reset(res.design);
  return res.result;
}
