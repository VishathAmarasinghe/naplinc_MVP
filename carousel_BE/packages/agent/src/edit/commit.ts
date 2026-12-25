import { validateBlockData } from '@vb/blocks';
import type { Operation, OpResult } from '@vb/schema';
import { slidesAfter } from './carousel.ts';
import { styleSheetAfter } from './sheetSide.ts';
import { applyBatch } from '@vb/store';
import type { Runtime } from '../runtime.ts';
import type { Draft } from './draft.ts';

/**
 * Save the message's ops (`args.ops`, default every draft op) as one version (author agent). On 409 the same ops are applied once more to the latest
 * version; a second 409 throws. Afterwards the draft is based on the saved design with nothing pending.
 */
export async function commitDraft(rt: Runtime, draft: Draft, args: { label: string; ops?: Operation[] }): Promise<OpResult | null> {
  const ops = args.ops ?? draft.ops;
  if (!ops.length) return null;
  const { opened, sheet } = draft;
  const batch = (baseVersion: number) => applyBatch(rt.store, draft.projectId, { baseVersion, author: 'agent', ops, label: args.label }, {
    validateBlock: validateBlockData, asked: (op) => opened.has(op),
    sides: async ({ before, design, applied }) => {
      const [slides, styles] = await Promise.all([slidesAfter(rt, draft.projectId, applied), styleSheetAfter(rt.store, draft.projectId, { before, design, applied }, sheet)]);
      return { ...(slides === undefined ? {} : { slides }), ...(styles === undefined ? {} : { styles }) };
    },
  });
  let res = await batch(draft.base.version);
  if (res.status === 409) res = await batch(res.latest.version);
  if (res.status === 409) throw new Error('commitDraft: the design changed twice while saving; try again');
  if (res.status === 400) throw new Error('commitDraft: the batch was rejected');
  draft.reset(res.design);
  return res.result;
}
