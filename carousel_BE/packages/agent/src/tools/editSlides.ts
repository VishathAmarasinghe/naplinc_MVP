import { describeSkipped, numberOps, orderOps, planSlides } from '@vb/ops';
import { newPageId } from '@vb/hands/node';
import { EditSlidesArgsSchema, MIN_SLIDES, type EditSlidesArgs } from '@vb/schema';
import { isStepIn, readSlides, slideNumber, textsOf } from '../edit/carousel.ts';
import { askedFor, openedLine } from './asked.ts';
import { textOutput, type AgentTool } from './types.ts';

/** Words that may speak of an order or a count, which only a reader can put right. */
const SPEAKS_OF_ORDER = /\b(first|second|third|fourth|fifth|next|last|previous|then|above|below|before|after|one|two|three|four|five|six|seven|eight|nine|ten|\d+\s+(steps?|ways?|mistakes?|reasons?|rules?|tips?|things?|points?|slides?))\b/i;
const SHOWN_MAX = 8;

/** Moves, swaps, deletes and copies slides. The cover stays first and the closing last; page and step numbers follow by code. */
export const editSlidesTool: AgentTool<EditSlidesArgs> = {
  name: 'edit_slides',
  description: 'Move, swap, delete or copy whole slides, or add an empty one. Page numbers and step numbers are put right by code. The cover stays first and the closing stays last. Changes run in the order given, new slides last; the answer names their ids.',
  schema: EditSlidesArgsSchema,
  label: (a) => a.summary || 'Changing the order of the slides',
  async run({ changes, asked }, s) {
    const before = s.draft.design;
    const [cover, closing] = [before.pages[0]!.id, before.pages.at(-1)!.id];
    let order = before.pages.map((p) => p.id);
    const gone: string[] = [];
    const refuse = (why: string) => textOutput(`Nothing was changed: ${why}`);
    const news = changes.filter((c) => c.op === 'copy' || c.op === 'empty');
    for (const c of changes) {
      if (c.op === 'copy' || c.op === 'empty') continue;
      const named = [c.pageId, ...(c.op === 'swap' ? [c.withPageId] : c.op === 'move' ? [c.afterPageId] : [])];
      const unknown = named.find((id) => !order.includes(id));
      if (unknown) return refuse(`there is no slide "${unknown}". The slides are ${order.join(', ')}.`);
      const fixed = (c.op === 'swap' ? named : [c.pageId]).find((id) => id === cover || id === closing);
      if (fixed) return refuse(`${fixed} is the ${fixed === cover ? 'cover' : 'closing'}, which stays where it is. To change what it says, edit it or draw it again.`);
      if (c.op === 'move') {
        if (c.afterPageId === closing) return refuse('no slide comes after the closing.');
        if (c.afterPageId === c.pageId) continue;
        order = order.filter((id) => id !== c.pageId);
        order.splice(order.indexOf(c.afterPageId) + 1, 0, c.pageId);
      } else if (c.op === 'swap') order = order.map((id) => (id === c.pageId ? c.withPageId : id === c.withPageId ? c.pageId : id));
      else { order = order.filter((id) => id !== c.pageId); gone.push(c.pageId); }
    }
    if (order.length < MIN_SLIDES && gone.length) return refuse(`a carousel has at least ${MIN_SLIDES} slides.`);
    const snap = s.draft.snapshot();
    const wish = askedFor(asked, s.message);
    const deleted = s.draft.apply(gone.map((pageId) => ({ op: 'deletePage' as const, pageId })), wish.asked ? () => true : undefined);
    if (deleted.skipped.length) {
      s.draft.restore(snap);
      return refuse(`${deleted.skipped.map((k) => describeSkipped(k, before)).join('; ')}. ${wish.asked ? 'Ask them to open the lock of that part first.' : `${wish.note} The user edited that slide by hand. When their message asks to delete this slide, quote those words in "asked"; otherwise ask them.`.trim()}`);
    }
    s.draft.apply(orderOps(before.pages.map((p) => p.id).filter((id) => !gone.includes(id)), order));
    const numbers = s.draft.apply(numberOps(before, s.draft.design, isStepIn(await readSlides(s.rt, s.projectId))));
    s.skipped.push(...numbers.skipped);
    // New slides by the code of the slide strip: before the closing, with the numbers of all slides put right.
    const saved = await readSlides(s.rt, s.projectId);
    const isStep = new Set(Object.keys(saved).filter(isStepIn(saved)));
    const made: string[] = [];
    for (const c of news) {
      const as = newPageId();
      const plan = planSlides(s.draft.design, c.op === 'copy' ? { op: 'duplicate', pageId: c.pageId, as } : { op: 'add', afterId: c.afterPageId, as }, (id) => isStep.has(id));
      if (!plan.ok) { s.draft.restore(snap); return refuse(plan.why); }
      s.skipped.push(...s.draft.apply(plan.ops).skipped);
      made.push(as);
      if (c.op === 'copy' && isStep.has(c.pageId)) isStep.add(as);
    }
    const now = s.draft.design;
    const speak = now.pages.flatMap((p) => textsOf(p).filter((t) => SPEAKS_OF_ORDER.test(t.text)).map((t) => `- ${p.id} ${t.id}: "${t.text}"`)).slice(0, SHOWN_MAX);
    return textOutput([
      `The slides are now: ${now.pages.map((p) => `${slideNumber(now, p.id)} ${p.id}`).join(', ')}.${numbers.applied.length ? ` Numbers put right: ${numbers.applied.length}.` : ''}`,
      made.length ? `New: ${made.map((id) => `${slideNumber(now, id)} (${id})`).join(', ')}.` : '',
      openedLine(deleted),
      numbers.skipped.length ? `Numbers the user edited by hand were left: ${numbers.skipped.map((k) => ('id' in k.op ? k.op.id : '')).join(', ')}.` : '',
      speak.length ? `These words may speak of the old order or number of slides. Read them, and change only what is wrong now:\n${speak.join('\n')}` : '',
    ].filter(Boolean).join('\n'));
  },
};
