import { iconCandidates } from '@vb/assets';
import { validateBlockData } from '@vb/blocks';
import { apply, describeOp, describeSkipped } from '@vb/ops';
import {
  DrawPageArgsSchema, EditPageArgsSchema, GoBackArgsSchema, ICON_CANDIDATES, TEAM_LIMITS,
  type DrawPageArgs, type EditPageArgs, type GoBackArgs, type LostItem,
} from '@vb/schema';
import { toOperations } from '../../../edit/toOperations.ts';
import type { TeamTool } from '../../loop.ts';
import { wordsIn } from '../../messages.ts';
import { drawVersion, editVersion, loadDesign, showVersion } from '../page.ts';
import { versionOf, type DesignCtx, type DesignWork } from '../state.ts';

/**
 * The look comes before the change: without a written review nothing is done (plan A6). It costs a step, so the prompt
 * and the field's description say it first.
 */
export const noReview = (review: string): string | null => (wordsIn(review) >= TEAM_LIMITS.reviewMinWords
  ? null
  : 'Not done: your review says too little. Look at the last picture first and write in `review` what you see, what is wrong, and what you do about it and why.');

const NO_PAGE = 'There is no page yet. Draw it first with draw_page.';
const notPlanned = (w: DesignWork) => (w.conceptId ? null : 'Plan the three directions first, with plan_directions.');

export function drawPageTool(ctx: DesignCtx): TeamTool<DrawPageArgs, DesignWork> {
  return {
    name: 'draw_page',
    description: `Draw the whole page as HTML. You get its picture, what blocks it, measurements, and the list of parts. At most ${TEAM_LIMITS.fullDraws} times per draft and ${TEAM_LIMITS.polishDraws} more when you polish: the first time, and again only when the composition itself must change. For everything else use edit_page, which keeps what already works.`,
    schema: DrawPageArgsSchema,
    label: (a) => (a.review.trim() ? 'Drawing the page again' : 'Drawing the page'),
    run: async (args, w) => {
      const early = notPlanned(w) ?? (w.versions.length ? noReview(args.review) : null);
      if (early) return { text: early };
      if (w.draws >= w.drawLimit) return { text: `Not drawn: the page was drawn ${w.draws} times, which is the limit${w.stage === 'polish' ? ' for this design' : ''}. Improve it with edit_page, or go back to a better version.` };
      return drawVersion(ctx, w, args);
    },
  };
}

export function editPageTool(ctx: DesignCtx): TeamTool<EditPageArgs, DesignWork> {
  return {
    name: 'edit_page',
    description: [
      'Change parts of the current page by id; one call may hold many changes. You get the new picture, and a close-up when you redraw a drawing. Operations:',
      '- set: a value at a path of a part. valueJson is JSON; null removes the value. Paths: style.<css property>, attrs.<svg attribute>, name, role; move.x and move.y (the whole offset from where the layout puts the part, not a change to add: for a part with position:absolute set style.left and style.top instead); icon, size, color (icons); footerNote on the page p1.',
      '- setRuns: the whole text of a part again, as pieces with an optional mark ("accent" colours the words, "primary" puts a filled marker behind them).',
      '- replaceHtml: redraw one drawing or decorative group without touching the rest. A drawing must hold everything it uses, its defs too.',
      '- insertHtml: add a new part inside parentId, after the part afterId; null puts it last, on top.',
      '- move: put a part into another parent. delete: remove a part.',
    ].join('\n'),
    schema: EditPageArgsSchema,
    label: (a) => a.summary.trim() || 'Improving the page',
    run: async (args, w) => {
      const early = notPlanned(w) ?? (w.current === null ? NO_PAGE : noReview(args.review));
      if (early) return { text: early };
      const { rt, s } = ctx;
      const before = await loadDesign(ctx, w.conceptId!, w.current!);
      const lost: LostItem[] = [];
      const themed = args.ops.filter((op) => op.op === 'setToken');
      const { ops, invalid } = toOperations(args.ops.filter((op) => op.op !== 'setToken'), before, {
        iconSearch: (q) => iconCandidates(rt.icons, q, ICON_CANDIDATES), assetIds: new Set(Object.keys(await rt.store.listAssets(s.projectId))), onLost: (l) => lost.push(...l), plainValues: true,
      });
      const out = apply(before, ops, { author: 'agent', validateBlock: validateBlockData });
      const refused = [
        ...themed.map((op) => `setToken ${op.name}: the theme's colours are the brand's and stay as they are`),
        ...invalid.map((i) => `${i.op.op} ${'id' in i.op ? i.op.id : 'parentId' in i.op ? i.op.parentId : ''}: ${i.reason}`), ...out.skipped.map((k) => describeSkipped(k, before)),
      ];
      const report = refused.length ? `Not done:\n${refused.map((r) => `- ${r}`).join('\n')}` : '';
      if (!out.applied.length) return { text: `Nothing changed; you are still at version ${w.current}.${report ? `\n\n${report}` : ' No operation was given.'}` };
      const drawn = out.applied.find((op) => op.op === 'replace' || op.op === 'insert');
      return editVersion(ctx, w, {
        review: args.review, design: out.design, lost, note: [`Done:\n${out.applied.map((op) => `- ${describeOp(op, before)}`).join('\n')}`, report].filter(Boolean).join('\n\n'),
        ...(drawn && 'node' in drawn ? { closeUp: drawn.node.id } : {}),
      });
    },
  };
}

export function goBackTool(ctx: DesignCtx): TeamTool<GoBackArgs, DesignWork> {
  return {
    name: 'go_back',
    description: 'Return to an earlier version of this page when the last changes made it worse. It comes back exactly as it was, and you go on from there.',
    schema: GoBackArgsSchema,
    label: (a) => `Going back to version ${a.version}`,
    run: async (args, w) => {
      const v = versionOf(w, args.version);
      if (!v) return { text: w.versions.length ? `There is no version ${args.version}. Versions: ${w.versions.map((x) => x.n).join(', ')}.` : NO_PAGE };
      if (v.n === w.current) return { text: `You are at version ${v.n} already.` };
      return showVersion(ctx, w, v);
    },
  };
}
