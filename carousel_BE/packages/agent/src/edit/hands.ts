import { findNode, chainOf, type ApplyOutcome } from '@vb/ops';
import { collectIconNames } from '@vb/renderer';
import { firstBrand, type Asset } from '@vb/schema';
import { brandKit } from '@vb/store';
import { runHands, SIGN_ICONS, type BenchStep, type HandCommand } from '@vb/hands/node';
import { z } from 'zod';
import { signedName } from '../look.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { LoopState } from '../tools/types.ts';

/**
 * The tools of the editor, used by the agent (docs/carousel-frontend-plan.md 5.10, rule 4: one code for hand and AI). The
 * commands run on the drawn slides in the server's browser; what they change goes into the draft like any other edit.
 */
export type HandsOutcome = Pick<ApplyOutcome, 'applied' | 'skipped' | 'opened'> & { steps: BenchStep[]; notices: string[] };

const BRAND = new Set<HandCommand['do']>(['brand', 'who', 'sign', 'form']);
const Lines = z.object({ margin: z.number(), sizes: z.record(z.number()).optional() });

/** What new parts follow: the sheet of this message, or the one that is saved. */
async function linesOf(s: LoopState) {
  if (s.draft.sheet) return Lines.parse(s.draft.sheet);
  const buf = await s.rt.store.readSide(s.projectId, 'styles');
  try { return buf ? Lines.safeParse(JSON.parse(buf.toString('utf8'))).data ?? null : null; } catch { return null; }
}

export async function useHands(s: LoopState, commands: HandCommand[], opts: { asked: boolean; here: boolean }): Promise<HandsOutcome> {
  const { rt, projectId } = s;
  const design = s.draft.design;
  const kit = brandKit(rt.store, firstBrand(rt.brand));
  const pictures: Partial<Record<'photo' | 'logo', Asset>> = {};
  const own = commands.some((c) => BRAND.has(c.do)) ? await kit.read() : null;
  // Copied into the carousel only when they are needed.
  if (own && commands.some((c) => c.do === 'brand' || c.do === 'who')) {
    for (const which of ['photo', 'logo'] as const) { const a = own[which] ? await kit.assetIn(projectId, which) : null; if (a) pictures[which] = a; }
  }
  const [assets, ctx, sheet, signed] = await Promise.all([rt.store.listAssets(projectId), serverRenderCtx(rt, projectId, 'canvas'), linesOf(s), signedName(rt, projectId)]);
  const names = [...new Set([...collectIconNames(design), ...SIGN_ICONS, ...commands.flatMap((c) => (c.do === 'icon' ? [c.icon] : []))])];
  const out = await runHands(rt.measurer, {
    design, commands, ...opts, sheet, signed, assets, kit: own, pictures,
    draw: {
      brand: rt.brand, filesBaseUrl: ctx.filesBaseUrl, urls: Object.fromEntries(Object.keys(assets).map((id) => [id, ctx.assetUrl(id)])),
      icons: Object.fromEntries(names.flatMap((n) => { const svg = ctx.icon(n); return svg === undefined ? [] : [[n, svg]]; })),
    },
  });
  const done = s.draft.apply(out.ops, opts.asked ? () => true : undefined);
  return { applied: done.applied, opened: done.opened, skipped: [...out.skipped, ...done.skipped], steps: out.steps, notices: [...new Set(out.steps.flatMap((x) => x.notices))] };
}

/** Why some of these parts cannot be changed: they are not there, or the user locked them as a whole. */
export function cannot(s: LoopState, ids: string[]): string[] {
  const design = s.draft.design;
  return [...new Set(ids)].flatMap((id) => {
    const hit = findNode(design, id);
    if (!hit) return [`there is no part "${id}"`];
    return chainOf(hit.page.root, id).some((n) => n.pinned) ? [`${id} is locked as a whole by the user: only they can unlock it`] : [];
  });
}
