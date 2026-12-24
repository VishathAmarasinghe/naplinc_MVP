import { iconCandidates } from '@vb/assets';
import { validateBlockData } from '@vb/blocks';
import { apply, describeOp, describeSkipped } from '@vb/ops';
import {
  DrawPageArgsSchema, EditPageArgsSchema, GoBackArgsSchema, ICON_CANDIDATES, TEAM_LIMITS,
  type DrawPageArgs, type EditPageArgs, type GoBackArgs, type LostItem,
} from '@vb/schema';
import { toOperations } from '../../../edit/toOperations.ts';
import type { TeamTool, ToolAnswer } from '../../loop.ts';
import { progress, withOutcome } from '../progress.ts';
import { wordsIn } from '../../messages.ts';
import { drawVersion, editVersion, loadDesign, sharedParts, showVersion } from '../page.ts';
import { currentOf, forSlide, versionOf, type DesignCtx, type DesignWork } from '../state.ts';

/**
 * The look comes before the change: without a written review nothing is done (plan A6). It costs a step, so the prompt
 * and the field's description say it first.
 */
export const noReview = (review: string): string | null => (wordsIn(review) >= TEAM_LIMITS.reviewMinWords
  ? null
  : 'Not done: your review says too little. Look at the last picture first and write in `review` what you see, what is wrong, and what you do about it and why.');

const notDrawn = (slideId: string) => `${slideId} is not drawn yet. Draw it first with draw_page.`;
/** Why a slide cannot be worked on now, or null. */
export const notYours = (w: DesignWork, slideId: string): string | null => {
  if (!w.conceptId) return 'Plan the three directions first, with plan_directions.';
  return w.slides.includes(slideId) ? null : `"${slideId}" is not a slide you work on now. Yours: ${w.slides.join(', ')}.`;
};

/** A new picture ends with where the work stands: what was tried, what is open, what is left. */
const withProgress = (a: ToolAnswer<DesignWork>, w: DesignWork, left: number): ToolAnswer<DesignWork> => (a.patch ? { ...a, text: `${a.text}\n\n${progress({ ...w, ...a.patch }, left)}` } : a);

export function drawPageTool(ctx: DesignCtx): TeamTool<DrawPageArgs, DesignWork> {
  return {
    name: 'draw_page',
    description: 'Draw one whole slide as HTML, in a layout and on a background of the style sheet. You get its picture, what blocks it, measurements, and the list of parts. Your task says how many drawings you have: one for each slide, and again only when the composition itself must change. For everything else use edit_page, which keeps what already works.',
    schema: DrawPageArgsSchema,
    label: (a) => `Drawing ${a.slideId}${a.review.trim() ? ' again' : ''}`,
    run: async (args, w, { left }) => {
      const early = notYours(w, args.slideId) ?? (currentOf(w, args.slideId) ? noReview(args.review) : null);
      if (early) return { text: early };
      if (w.draws >= w.drawLimit) return { text: `Not drawn: your drawings are used up. Improve what is there with edit_page, or go back to a better version.` };
      return withProgress(await drawVersion(ctx, w, args), w, left);
    },
  };
}

export function editPageTool(ctx: DesignCtx): TeamTool<EditPageArgs, DesignWork> {
  return {
    name: 'edit_page',
    description: [
      'Change parts of one slide by id; one call may hold many changes. You get the new picture, and a close-up when you redraw a drawing. Operations:',
      '- set: a value at a path of a part. valueJson is JSON; null removes the value. Paths: style.<css property>, attrs.<svg attribute>, name, role; move.x and move.y (the whole offset from where the layout puts the part, not a change to add: for a part with position:absolute set style.left and style.top instead); icon, size, color (icons).',
      '- setRuns: the whole text of a part again, as pieces with an optional mark ("accent" colours the words, "primary" puts a filled marker behind them).',
      '- replaceHtml: redraw one drawing or decorative group without touching the rest. A drawing must hold everything it uses, its defs too.',
      '- insertHtml: add a new part inside parentId, after the part afterId; null puts it last, on top.',
      '- move: put a part into another parent. delete: remove a part.',
    ].join('\n'),
    schema: EditPageArgsSchema,
    label: (a) => a.summary.trim() || 'Improving the page',
    run: async (args, w, { left }) => {
      const now = currentOf(w, args.slideId);
      const early = notYours(w, args.slideId) ?? (now ? noReview(args.review) : notDrawn(args.slideId));
      if (early || !now) return { text: early! };
      const at = forSlide(ctx, args.slideId);
      const { rt, s } = at;
      const before = await loadDesign(at, w.conceptId!, now.n);
      const shared = sharedParts(at, before);
      const touches = (op: EditPageArgs['ops'][number]) => ('id' in op && shared.has(op.id)) || ('parentId' in op && shared.has(op.parentId));
      const lost: LostItem[] = [];
      const themed = args.ops.filter((op) => op.op === 'setToken');
      const held = args.ops.filter(touches);
      const { ops, invalid } = toOperations(args.ops.filter((op) => op.op !== 'setToken' && !touches(op)), before, {
        iconSearch: (q) => iconCandidates(rt.icons, q, ICON_CANDIDATES), assetIds: new Set(Object.keys(await rt.store.listAssets(s.projectId))), onLost: (l) => lost.push(...l), plainValues: true, footerNote: false,
      });
      const out = apply(before, ops, { author: 'agent', validateBlock: validateBlockData });
      const refused = [
        ...themed.map((op) => `setToken ${op.name}: the colours belong to the style sheet, for every slide`),
        ...held.map((op) => `${op.op} ${'id' in op ? op.id : op.op === 'insertHtml' ? op.parentId : ''}: the footer is the one of the first content slide, copied by code; change it there`),
        ...invalid.map((i) => `${i.op.op} ${'id' in i.op ? i.op.id : 'parentId' in i.op ? i.op.parentId : ''}: ${i.reason}`), ...out.skipped.map((k) => describeSkipped(k, before)),
      ];
      const report = refused.length ? `Not done:\n${refused.map((r) => `- ${r}`).join('\n')}` : '';
      if (!out.applied.length) return { text: `Nothing changed; ${args.slideId} is still at version ${now.n}.${report ? `\n\n${report}` : ' No operation was given.'}` };
      const drawn = out.applied.find((op) => op.op === 'replace' || op.op === 'insert');
      return withProgress(await editVersion(at, w, {
        review: args.review, intent: args, design: out.design, lost, note: [`Done:\n${out.applied.map((op) => `- ${describeOp(op, before)}`).join('\n')}`, report].filter(Boolean).join('\n\n'),
        ...(drawn && 'node' in drawn ? { closeUp: drawn.node.id } : {}),
      }), w, left);
    },
  };
}

export function goBackTool(ctx: DesignCtx): TeamTool<GoBackArgs, DesignWork> {
  return {
    name: 'go_back',
    description: 'Return to an earlier version of a slide when the last changes made it worse. It comes back exactly as it was, and you go on from there.',
    schema: GoBackArgsSchema,
    label: (a) => `Going back to version ${a.version} of ${a.slideId}`,
    run: async (args, w, { left }) => {
      const early = notYours(w, args.slideId);
      if (early) return { text: early };
      const v = versionOf(w, args.slideId, args.version);
      const mine = w.versions.filter((x) => x.slideId === args.slideId);
      if (!v) return { text: mine.length ? `${args.slideId} has no version ${args.version}. Versions: ${mine.map((x) => x.n).join(', ')}.` : notDrawn(args.slideId) };
      if (v.n === w.current[args.slideId]) return { text: `${args.slideId} is at version ${v.n} already.` };
      // Going back says it by itself: what it leaves was worse.
      const seen: DesignWork = { ...w, versions: withOutcome(w, args.slideId, 'worse') };
      return withProgress(await showVersion(forSlide(ctx, args.slideId), seen, versionOf(seen, args.slideId, args.version)!), seen, left);
    },
  };
}
